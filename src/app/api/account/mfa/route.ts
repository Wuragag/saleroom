/**
 * /api/account/mfa — two-factor authentication for the signed-in user.
 *
 * GET                                        → status
 * POST { action: "setup", password }         → { secret, otpauthUri } (pending)
 * POST { action: "confirm", code }           → { recoveryCodes } (turns MFA on)
 * POST { action: "regenerate", password, code } → { recoveryCodes }
 * DELETE { password, code }                  → turns MFA off
 *
 * Every change re-checks the password (a stolen session must not be able to
 * enrol its own authenticator or switch MFA off), turning MFA on or off bumps
 * sessionVersion so every session signs out (the user signs in again with
 * the new setting), and each change is audited (lib/audit-log.ts).
 */
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { withErrorHandler, safeJson } from "@/lib/api-error";
import { refuseWhileImpersonating } from "@/lib/impersonation-guard";
import { rateLimit } from "@/lib/rate-limit";
import { recordAudit } from "@/lib/audit-log";
import { getUserTeamId } from "@/lib/team-auth";
import {
  confirmMfaSetup,
  disableMfa,
  recoveryCodesLeft,
  regenerateRecoveryCodes,
  startMfaSetup,
  verifyAndConsumeMfa,
} from "@/lib/mfa";

// Password and code checks: tight per user.
const limiter = rateLimit({ limit: 10, window: "5m", prefix: "account-mfa" });

type Body = { action?: unknown; password?: unknown; code?: unknown };

type MfaUser = {
  id: string;
  email: string;
  password: string | null;
  mfaEnabledAt: Date | null;
  mfaPendingSecret: string | null;
  mfaRecoveryCodes: string;
};

async function currentUser(): Promise<{ error: NextResponse } | { user: MfaUser }> {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  const refused = refuseWhileImpersonating(session);
  if (refused) return { error: refused };
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      password: true,
      mfaEnabledAt: true,
      mfaPendingSecret: true,
      mfaRecoveryCodes: true,
    },
  });
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  return { user };
}

async function passwordOk(hash: string | null, password: unknown): Promise<boolean> {
  return !!hash && typeof password === "string" && !!password && (await bcrypt.compare(password, hash));
}

const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 64) : "");

export const GET = withErrorHandler(async () => {
  const r = await currentUser();
  if ("error" in r) return r.error;
  return NextResponse.json({
    enabled: !!r.user.mfaEnabledAt,
    enabledAt: r.user.mfaEnabledAt?.toISOString() ?? null,
    recoveryCodesLeft: r.user.mfaEnabledAt ? recoveryCodesLeft(r.user.mfaRecoveryCodes) : 0,
  });
});

export const POST = withErrorHandler(async (request: Request) => {
  const r = await currentUser();
  if ("error" in r) return r.error;
  const { user } = r;
  const { success } = await limiter.limit(`user:${user.id}`);
  if (!success) {
    return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  }
  const body = (await safeJson<Body>(request)) ?? {};
  const action = body.action;
  const teamId = await getUserTeamId(user.id);
  const audit = { actorId: user.id, actorEmail: user.email, teamId, request };

  if (action === "setup") {
    if (user.mfaEnabledAt) {
      return NextResponse.json({ error: "Two-factor authentication is already on" }, { status: 409 });
    }
    if (!(await passwordOk(user.password, body.password))) {
      return NextResponse.json({ error: "Password is incorrect" }, { status: 400 });
    }
    return NextResponse.json(await startMfaSetup(user.id, user.email));
  }

  if (action === "confirm") {
    const codes = await confirmMfaSetup(user.id, str(body.code));
    if (!codes) {
      return NextResponse.json(
        { error: "That code didn't match. Check your authenticator app's time and try again." },
        { status: 400 }
      );
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { sessionVersion: { increment: 1 } },
    });
    await recordAudit({ ...audit, action: "auth.mfa_enabled" });
    return NextResponse.json({ recoveryCodes: codes, reauthenticate: true });
  }

  if (action === "regenerate") {
    if (!user.mfaEnabledAt) {
      return NextResponse.json({ error: "Two-factor authentication is off" }, { status: 409 });
    }
    if (!(await passwordOk(user.password, body.password)) || !(await verifyAndConsumeMfa(user.id, str(body.code)))) {
      return NextResponse.json({ error: "Password or code is incorrect" }, { status: 400 });
    }
    const codes = await regenerateRecoveryCodes(user.id);
    await recordAudit({ ...audit, action: "auth.mfa_recovery_codes_regenerated" });
    return NextResponse.json({ recoveryCodes: codes });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
});

export const DELETE = withErrorHandler(async (request: Request) => {
  const r = await currentUser();
  if ("error" in r) return r.error;
  const { user } = r;
  const { success } = await limiter.limit(`user:${user.id}`);
  if (!success) {
    return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  }
  if (!user.mfaEnabledAt) return NextResponse.json({ ok: true });
  const body = (await safeJson<Body>(request)) ?? {};
  if (!(await passwordOk(user.password, body.password)) || !(await verifyAndConsumeMfa(user.id, str(body.code)))) {
    return NextResponse.json({ error: "Password or code is incorrect" }, { status: 400 });
  }
  await disableMfa(user.id);
  await prisma.user.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });
  await recordAudit({
    actorId: user.id,
    actorEmail: user.email,
    teamId: await getUserTeamId(user.id),
    request,
    action: "auth.mfa_disabled",
  });
  return NextResponse.json({ ok: true, reauthenticate: true });
});
