import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { getTeamPlan, PLAN_LIMITS } from "@/lib/plan-limits";
import { verifyImpersonateToken } from "@/lib/impersonation";
import { IMPERSONATION_SESSION_TTL_MS } from "@/lib/impersonation-guard";
import { recordAudit } from "@/lib/audit-log";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { verifyAndConsumeMfa } from "@/lib/mfa";
import {
  SESSION_IDLE_TIMEOUT_S,
  SESSION_UPDATE_AGE_S,
  SESSION_ABSOLUTE_MAX_MS,
  sessionPastAbsoluteLifetime,
} from "@/lib/session-policy";
import { isUsed, markUsed } from "@/lib/single-use";

/**
 * Second sign-in step for users with two-factor authentication. The codes
 * reach the client (`signIn(...).code`) so the form can ask for the
 * authenticator code; they only follow a correct password.
 */
class MfaRequired extends CredentialsSignin {
  code = "mfa_required";
}
class MfaInvalid extends CredentialsSignin {
  code = "mfa_invalid";
}

// Sign-in throttling counts FAILED attempts only (a correct password never
// burns budget), in escalating windows that approximate exponential backoff:
//  - per account + IP: 5 failures / 15 min — stops a single guesser fast;
//  - per account: 20 / hour and 50 / day — caps distributed guessing, while
//    an attacker spamming junk for someone else's email has to sustain 20+
//    failures an hour (from many IPs) to keep them locked out.
const signInFailuresAcctIp = rateLimit({ limit: 5, window: "15m", prefix: "signin-fail-acct-ip" });
const signInFailuresAcctHour = rateLimit({ limit: 20, window: "1h", prefix: "signin-fail-acct-h" });
const signInFailuresAcctDay = rateLimit({ limit: 50, window: "1d", prefix: "signin-fail-acct-d" });

// How often a live session re-checks the database: that the user still
// exists, that its sessionVersion still matches (a password change/reset or
// email change bumps it, revoking every other session), and for impersonated
// sessions that the impersonating admin is still an admin.
const SESSION_RECHECK_MS = 5 * 60 * 1000;

// Compared against when the email has no account, so a miss costs the same
// bcrypt time as a wrong password and response timing can't enumerate users.
const DUMMY_HASH = "$2b$12$azhdriSbubHfpCuQ20WdUuz3roHjY.DFw0GqNDTokKO.RtR9Q/tmy";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        otp: { label: "Authentication code" },
        impersonateToken: { label: "Impersonate Token" },
      },
      async authorize(credentials, request) {
        // ── Impersonation path ──────────────────────────────────────────────
        if (credentials?.impersonateToken) {
          const payload = verifyImpersonateToken(
            credentials.impersonateToken as string
          );
          if (!payload) return null;

          // Single-use: consume the token's nonce. A replay collides on the
          // primary key and is rejected, so a still-valid signed token can't be
          // reused. (Cleanup of expired rows happens opportunistically.)
          try {
            await prisma.usedImpersonationToken.create({
              data: { nonce: payload.nonce, expiresAt: new Date(payload.exp) },
            });
          } catch {
            return null;
          }

          const [target, admin] = await Promise.all([
            prisma.user.findUnique({ where: { id: payload.targetUserId } }),
            prisma.user.findUnique({
              where: { id: payload.adminId },
              select: { id: true, name: true, email: true, isAdmin: true },
            }),
          ]);
          if (!target || !admin) return null;
          // The minting user must still be an admin at consume time, and an
          // admin account can never be impersonated (that would let one admin
          // act as another, with the other's admin rights).
          if (!admin.isAdmin || target.isAdmin) return null;

          await recordAudit({
            actorId: admin.id,
            actorEmail: admin.email,
            action: "impersonation.session_started",
            targetUserId: target.id,
          });

          return {
            id: target.id,
            email: target.email,
            name: target.name,
            image: target.avatarUrl || null,
            onboardingCompleted: target.onboardingCompleted,
            sessionVersion: target.sessionVersion,
            impersonatedBy: admin.id,
            impersonatedByName: admin.name,
            impersonatedByEmail: admin.email,
          };
        }

        // ── Normal email/password path ───────────────────────────────────────
        if (!credentials?.email || !credentials?.password) return null;

        const normalizedEmail = (credentials.email as string).toLowerCase().trim();

        const ip = request ? getClientIp(request) : "unknown";
        const acctIpKey = `${normalizedEmail}|${ip}`;
        const budgets = await Promise.all([
          signInFailuresAcctIp.check(acctIpKey),
          signInFailuresAcctHour.check(normalizedEmail),
          signInFailuresAcctDay.check(normalizedEmail),
        ]);
        if (budgets.some((b) => !b.success)) return null;

        const user = await prisma.user.findUnique({
          where: { email: normalizedEmail },
        });

        const valid = await bcrypt.compare(
          String(credentials.password),
          user?.password ?? DUMMY_HASH
        );
        const countFailure = () =>
          Promise.all([
            signInFailuresAcctIp.limit(acctIpKey),
            signInFailuresAcctHour.limit(normalizedEmail),
            signInFailuresAcctDay.limit(normalizedEmail),
          ]);
        const auditReq = request instanceof Request ? request : null;
        if (!user || !user.password || !valid) {
          await countFailure();
          // Unknown addresses aren't logged: anyone can type one, and the
          // row would be attacker-chosen data with no account behind it.
          if (user) {
            await recordAudit({
              actorId: "",
              actorEmail: user.email,
              targetUserId: user.id,
              action: "auth.sign_in_failed",
              request: auditReq,
              meta: { reason: "bad_password" },
            });
          }
          return null;
        }

        // ── Second factor ─────────────────────────────────────────────────
        let mfaMethod: string | null = null;
        if (user.mfaEnabledAt) {
          const otp = typeof credentials.otp === "string" ? credentials.otp.trim() : "";
          if (!otp) throw new MfaRequired();
          mfaMethod = await verifyAndConsumeMfa(user.id, otp.slice(0, 64));
          if (!mfaMethod) {
            await countFailure();
            await recordAudit({
              actorId: "",
              actorEmail: user.email,
              targetUserId: user.id,
              action: "auth.mfa_failed",
              request: auditReq,
            });
            throw new MfaInvalid();
          }
          if (mfaMethod === "recovery") {
            await recordAudit({
              actorId: user.id,
              actorEmail: user.email,
              action: "auth.mfa_recovery_code_used",
              request: auditReq,
            });
          }
        }

        await recordAudit({
          actorId: user.id,
          actorEmail: user.email,
          action: "auth.sign_in",
          request: auditReq,
          meta: { mfa: mfaMethod ?? "none" },
        });

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.avatarUrl || null,
          onboardingCompleted: user.onboardingCompleted,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
  events: {
    // Sign-out only clears the browser's cookie; a JWT copied elsewhere would
    // stay valid until it expired. Record the session id so the recheck
    // above refuses it (within SESSION_RECHECK_MS). The marker lives as long
    // as the session could.
    async signOut(message) {
      const token = "token" in message ? message.token : null;
      if (!token || typeof token.sid !== "string") return;
      const authTime = typeof token.authTime === "number" ? token.authTime : Date.now();
      try {
        await markUsed("signout", token.sid, new Date(authTime + SESSION_ABSOLUTE_MAX_MS));
      } catch (err) {
        console.error("[auth] sign-out revocation failed", err);
      }
    },
  },
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id;
        token.image = user.image;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        token.onboardingCompleted = (user as any).onboardingCompleted ?? false;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        token.sessionVersion = (user as any).sessionVersion ?? 0;
        token.authTime = Date.now();
        // Stable id of this sign-in (Auth.js's own jti changes on every
        // re-encode), so signing out can revoke this one session.
        token.sid = globalThis.crypto.randomUUID();

        // Fetch team membership (deterministic: earliest joined)
        const membership = await prisma.teamMember.findFirst({
          where: { userId: user.id as string },
          select: { teamId: true, role: true },
          orderBy: { createdAt: "asc" },
        });
        token.teamId = membership?.teamId ?? null;
        token.teamRole = membership?.role ?? null;

        // Fetch billing plan
        if (membership?.teamId) {
          const plan = await getTeamPlan(membership.teamId);
          token.plan = plan;
          token.planLimits = PLAN_LIMITS[plan];
        } else {
          token.plan = "FREE";
          token.planLimits = PLAN_LIMITS.FREE;
        }

        // Fetch admin status
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id as string },
          select: { isAdmin: true },
        });
        token.isAdmin = dbUser?.isAdmin ?? false;

        // Impersonation metadata (only set when signing in via impersonate token)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const u = user as any;
        if (u.impersonatedBy) {
          token.impersonatedBy = u.impersonatedBy;
          token.impersonatedByName = u.impersonatedByName;
          token.impersonatedByEmail = u.impersonatedByEmail;
          // Impersonation is short-lived whatever the JWT's own lifetime.
          token.impersonationExpiresAt = Date.now() + IMPERSONATION_SESSION_TTL_MS;
        }
      }
      const now = Date.now();
      // Absolute lifetime (lib/session-policy.ts): re-authenticate weekly
      // however active the session is. Tokens from before the policy get
      // their clock started now instead of being cut off at deploy.
      if (typeof token.authTime !== "number") token.authTime = now;
      if (typeof token.sid !== "string") token.sid = globalThis.crypto.randomUUID();
      if (sessionPastAbsoluteLifetime(token.authTime, now)) return null;
      if (
        token.impersonatedBy &&
        (typeof token.impersonationExpiresAt !== "number" || now > token.impersonationExpiresAt)
      ) {
        return null;
      }
      // A session JWT must not outlive what it was issued for: re-check the
      // DB at most every SESSION_RECHECK_MS and, on any mismatch, return null
      // so Auth.js invalidates the session.
      const verifiedAt = typeof token.verifiedAt === "number" ? token.verifiedAt : 0;
      if (token.id && !user && now - verifiedAt > SESSION_RECHECK_MS) {
        const [current, signedOut] = await Promise.all([
          prisma.user.findUnique({
            where: { id: token.id as string },
            select: { sessionVersion: true },
          }),
          isUsed("signout", token.sid as string),
        ]);
        // Deleted account, or a password/email change since this was issued.
        if (!current || current.sessionVersion !== (token.sessionVersion ?? 0)) return null;
        // This session was signed out: a copy of its cookie (stolen, or left
        // in another tab) stops working at the next recheck.
        if (signedOut) return null;
        if (token.impersonatedBy) {
          const admin = await prisma.user.findUnique({
            where: { id: token.impersonatedBy as string },
            select: { isAdmin: true },
          });
          if (!admin?.isAdmin) return null;
        }
        token.verifiedAt = now;
      } else if (user) {
        token.verifiedAt = now;
      }
      // When client calls update(), refresh user data from DB
      if (trigger === "update" && token.id) {
        const fresh = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { name: true, email: true, avatarUrl: true, onboardingCompleted: true, isAdmin: true },
        });
        if (fresh) {
          token.name = fresh.name;
          token.email = fresh.email;
          token.image = fresh.avatarUrl || null;
          token.onboardingCompleted = fresh.onboardingCompleted;
          token.isAdmin = fresh.isAdmin;
        }
        // Refresh team membership (deterministic: earliest joined)
        const membership = await prisma.teamMember.findFirst({
          where: { userId: token.id as string },
          select: { teamId: true, role: true },
          orderBy: { createdAt: "asc" },
        });
        token.teamId = membership?.teamId ?? null;
        token.teamRole = membership?.role ?? null;

        // Refresh billing plan
        if (membership?.teamId) {
          const plan = await getTeamPlan(membership.teamId);
          token.plan = plan;
          token.planLimits = PLAN_LIMITS[plan];
        } else {
          token.plan = "FREE";
          token.planLimits = PLAN_LIMITS.FREE;
        }
      }
      return token;
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id as string;
      if (token.image) session.user.image = token.image as string;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (session.user as any).onboardingCompleted = token.onboardingCompleted ?? false;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (session.user as any).teamId = token.teamId ?? null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (session.user as any).teamRole = token.teamRole ?? null;
      // Billing
      session.user.plan = (token.plan as "FREE" | "PRO" | "TEAM") ?? "FREE";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      session.user.planLimits = token.planLimits as any ?? PLAN_LIMITS.FREE;
      session.user.isAdmin = (token.isAdmin as boolean) ?? false;
      // Impersonation
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (session.user as any).impersonatedBy = (token.impersonatedBy as string) ?? null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (session.user as any).impersonatedByName = (token.impersonatedByName as string) ?? null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (session.user as any).impersonatedByEmail = (token.impersonatedByEmail as string) ?? null;
      return session;
    },
  },
  pages: {
    signIn: "/auth/signin",
  },
  // Idle timeout: the JWT lapses SESSION_IDLE_TIMEOUT_S after the last
  // refresh (re-issued on use at most every SESSION_UPDATE_AGE_S).
  session: { strategy: "jwt", maxAge: SESSION_IDLE_TIMEOUT_S, updateAge: SESSION_UPDATE_AGE_S },
});
