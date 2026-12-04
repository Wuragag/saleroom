import { Resend } from "resend";
import { APP_NAME, EMAIL_FROM } from "./constants";
import { alertDetails, alertHeadline, type BuyerAlert } from "./buyer-alerts-format";

const FROM = EMAIL_FROM;
const APP_URL = process.env.NEXTAUTH_URL ?? "http://localhost:3000";

/**
 * Escape text for interpolation into email HTML. Names, page titles and team
 * names are user-controlled; unescaped, anyone could set their name to markup
 * and have Dealbeam deliver it (a "shared a page" email is sent to arbitrary
 * addresses), i.e. phishing content under our sending domain.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Strip CR/LF so user text in a subject line can't break header framing. */
function subjectSafe(value: string): string {
  return value.replace(/[\r\n]+/g, " ").slice(0, 200);
}

interface EmailContent {
  /** Already-escaped HTML for the heading. */
  heading: string;
  /** Already-escaped HTML for the body paragraph. */
  body: string;
  cta?: { url: string; label: string };
  /** Already-escaped HTML for the small print. */
  footer?: string;
}

function layout({ heading, body, cta, footer }: EmailContent): string {
  const button = cta
    ? `
      <a href="${escapeHtml(cta.url)}"
         style="display:inline-block;background:#09090b;color:#fff;font-size:14px;font-weight:600;padding:10px 24px;border-radius:8px;text-decoration:none;">
        ${escapeHtml(cta.label)}
      </a>`
    : "";
  const small = footer
    ? `
      <p style="font-size:12px;color:#a1a1aa;margin:24px 0 0;line-height:1.5;">
        ${footer}
      </p>`
    : "";
  return `
<!DOCTYPE html>
<html>
  <body style="font-family:sans-serif;background:#f4f4f5;margin:0;padding:40px 16px;">
    <div style="max-width:420px;margin:0 auto;background:#fff;border:1px solid #e4e4e7;border-radius:16px;padding:32px;">
      <h1 style="font-size:20px;font-weight:700;margin:0 0 8px;color:#09090b;">
        ${heading}
      </h1>
      <p style="font-size:14px;color:#71717a;margin:0 0 24px;line-height:1.5;">
        ${body}
      </p>${button}${small}
    </div>
  </body>
</html>`;
}

/**
 * Send through Resend. Without RESEND_API_KEY:
 *  - in development, log a summary (and the link, so flows can be tested);
 *  - in production, fail closed. Links in these emails are credentials (reset,
 *    invite, verification); writing them to logs would hand them to anyone
 *    with log access, and silently "sending" nothing hides the misconfig.
 */
async function deliver(
  kind: string,
  to: string,
  subject: string,
  html: string,
  link?: string
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(`RESEND_API_KEY is not set; refusing to drop the ${kind} email`);
    }
    console.log(`\n[${kind} — dev mode]\nTo: ${to}\nSubject: ${subject}${link ? `\nLink: ${link}` : ""}\n`);
    return;
  }
  // Lazy-init so an empty key doesn't crash at module load time
  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({ from: FROM, to, subject: subjectSafe(subject), html });
}

export async function sendPasswordResetEmail(email: string, token: string): Promise<void> {
  const resetUrl = `${APP_URL}/auth/reset-password?token=${encodeURIComponent(token)}`;
  await deliver(
    "Password Reset",
    email,
    `Reset your ${APP_NAME} password`,
    layout({
      heading: "Reset your password",
      body: `Someone requested a password reset for your ${escapeHtml(APP_NAME)} account.
        Click the button below to choose a new password. This link expires in
        <strong>1 hour</strong>.`,
      cta: { url: resetUrl, label: "Reset password" },
      footer: `If you didn&#39;t request this, you can safely ignore this email.
        Your password won&#39;t change until you click the link above.`,
    }),
    resetUrl
  );
}

/**
 * Confirm ownership of an address: at signup (`kind: "signup"`) or for an
 * email change, where the link goes to the NEW address and the change only
 * takes effect when it is clicked.
 */
export async function sendEmailVerificationEmail(
  email: string,
  token: string,
  kind: "signup" | "change"
): Promise<void> {
  const url = `${APP_URL}/api/auth/verify-email?token=${encodeURIComponent(token)}`;
  const isChange = kind === "change";
  await deliver(
    "Email Verification",
    email,
    isChange ? `Confirm your new ${APP_NAME} email` : `Confirm your ${APP_NAME} email`,
    layout({
      heading: isChange ? "Confirm your new email" : "Confirm your email",
      body: isChange
        ? `Someone asked to change the email on a ${escapeHtml(APP_NAME)} account to
          <strong>${escapeHtml(email)}</strong>. The change only happens if you click
          the button below. This link expires in <strong>24 hours</strong>.`
        : `Confirm that <strong>${escapeHtml(email)}</strong> is your address to finish
          setting up your ${escapeHtml(APP_NAME)} account. This link expires in
          <strong>24 hours</strong>.`,
      cta: { url, label: isChange ? "Confirm new email" : "Confirm email" },
      footer: "If you didn&#39;t request this, you can safely ignore this email.",
    }),
    url
  );
}

/** Heads-up to the OLD address when an email change is requested. */
export async function sendEmailChangeNoticeEmail(
  oldEmail: string,
  newEmail: string
): Promise<void> {
  await deliver(
    "Email Change Notice",
    oldEmail,
    `Your ${APP_NAME} email is being changed`,
    layout({
      heading: "Email change requested",
      body: `Someone signed in to your ${escapeHtml(APP_NAME)} account asked to change its
        email to <strong>${escapeHtml(newEmail)}</strong>. Nothing changes until that
        address confirms.`,
      footer: `If this wasn&#39;t you, reset your password right away — that signs out
        every session — and contact support.`,
    })
  );
}

/** Heads-up after a password change or reset. */
export async function sendPasswordChangedEmail(email: string): Promise<void> {
  await deliver(
    "Password Changed",
    email,
    `Your ${APP_NAME} password was changed`,
    layout({
      heading: "Your password was changed",
      body: `The password for your ${escapeHtml(APP_NAME)} account was just changed. Every
        other session was signed out, and personal API keys and connected AI assistants
        (Settings &rarr; Integrations) were disconnected; reconnect the ones you still use.`,
      footer: "If this wasn&#39;t you, reset your password right away and contact support.",
    })
  );
}

export async function sendApiKeyCreatedEmail(email: string, keyName: string, prefix: string): Promise<void> {
  await deliver(
    "API Key Created",
    email,
    `A new ${APP_NAME} API key was created`,
    layout({
      heading: "A new API key was created",
      body: `An API key named <strong>${escapeHtml(keyName)}</strong> (${escapeHtml(prefix)}&hellip;)
        was just created on your ${escapeHtml(APP_NAME)} account. It can read and change your
        workspace until it is revoked in Settings &rarr; Integrations.`,
      footer: "If this wasn&#39;t you, revoke the key, change your password and contact support.",
    })
  );
}

export async function sendAccountExistsEmail(email: string): Promise<void> {
  const signIn = `${APP_URL}/auth/signin`;
  const reset = `${APP_URL}/auth/forgot-password`;
  await deliver(
    "Account Exists",
    email,
    `You already have a ${APP_NAME} account`,
    layout({
      heading: "You already have an account",
      body: `Someone (hopefully you) tried to sign up for ${escapeHtml(APP_NAME)} with this
        address, which already has an account. Sign in instead, or
        <a href="${escapeHtml(reset)}">reset your password</a> if you forgot it.`,
      cta: { label: "Sign in", url: signIn },
      footer: "If this wasn&#39;t you, you can ignore this email; nothing changed.",
    })
  );
}

export async function sendMfaDisabledEmail(email: string): Promise<void> {
  await deliver(
    "MFA Disabled",
    email,
    `Two-factor authentication was turned off on your ${APP_NAME} account`,
    layout({
      heading: "Two-factor authentication was turned off",
      body: `Two-factor authentication was just turned off for your ${escapeHtml(APP_NAME)} account,
        and every session was signed out.`,
      footer: "If you didn&#39;t ask for this, reset your password right away and contact support.",
    })
  );
}

export async function sendSharePageEmail(
  email: string,
  pageUrl: string,
  pageName: string,
  senderName: string,
  recipientName?: string
): Promise<void> {
  const sender = escapeHtml(senderName);
  const greeting = recipientName ? `Hi ${escapeHtml(recipientName)},` : "Hi,";
  await deliver(
    "Share Page",
    email,
    `${senderName} shared "${pageName}" with you`,
    layout({
      heading: `${sender} shared a page with you`,
      body: `${greeting} <strong>${sender}</strong> shared
        <strong>&ldquo;${escapeHtml(pageName)}&rdquo;</strong> with you on ${escapeHtml(APP_NAME)}.`,
      cta: { url: pageUrl, label: "View page" },
      footer: "This link is unique to you. If you weren&#39;t expecting this, you can safely ignore this email.",
    }),
    pageUrl
  );
}

export async function sendTeamInviteEmail(
  email: string,
  token: string,
  teamName: string,
  inviterName: string
): Promise<void> {
  const inviteUrl = `${APP_URL}/invite/${encodeURIComponent(token)}`;
  await deliver(
    "Team Invite",
    email,
    `${inviterName} invited you to join ${teamName} on ${APP_NAME}`,
    layout({
      heading: "You&#39;re invited!",
      body: `<strong>${escapeHtml(inviterName)}</strong> invited you to join
        <strong>${escapeHtml(teamName)}</strong> on ${escapeHtml(APP_NAME)}. Click the button below
        to accept the invitation. This link expires in
        <strong>7 days</strong>.`,
      cta: { url: inviteUrl, label: "Accept invitation" },
      footer: "If you weren&#39;t expecting this invite, you can safely ignore this email.",
    }),
    inviteUrl
  );
}

/** Same as escapeHtml — kept for the digest and alert callers. */
export const escapeEmailHtml = escapeHtml;

/** Who an alert is about: contact name, else email, else "Someone" — plain text, unescaped. */
export function viewNotificationWho(input: { visitorName: string | null; visitorEmail: string | null }): string {
  return input.visitorName?.trim() || input.visitorEmail?.trim() || "Someone";
}

const ALERT_CTA: Record<BuyerAlert["kind"], string> = {
  view: "See what they're reading",
  intent: "Open analytics",
  forwarded: "See who opened it",
  new_stakeholder: "Open analytics",
};

/**
 * Owner email for a buyer alert (engaged view, CTA click, forwarded link,
 * new stakeholder). Same headline/details as the Slack message. Names and
 * labels in it are visitor-written: every value is escaped, and the subject
 * goes through deliver()'s header-safe path.
 */
export async function sendBuyerAlertEmail(email: string, alert: BuyerAlert): Promise<void> {
  const subject = alertHeadline(alert);
  const details = alertDetails(alert);
  await deliver(
    "Buyer Alert",
    email,
    subject,
    layout({
      heading: escapeHtml(subject),
      body: details.length ? details.map((d) => escapeHtml(d)).join("<br>") : "Open your analytics to see what they engage with.",
      cta: { url: alert.analyticsUrl, label: ALERT_CTA[alert.kind] },
      footer: `You&#39;re receiving this because buyer alerts (&ldquo;Email me when
        someone views this page&rdquo;) are on for this page. Turn them off in
        the page&#39;s share settings.`,
    }),
    alert.analyticsUrl
  );
}
