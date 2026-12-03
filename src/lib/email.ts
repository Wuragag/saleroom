import { Resend } from "resend";
import { APP_NAME, EMAIL_FROM } from "./constants";

const FROM = EMAIL_FROM;
const APP_URL = process.env.NEXTAUTH_URL ?? "http://localhost:3000";

export async function sendPasswordResetEmail(
  email: string,
  token: string
): Promise<void> {
  const resetUrl = `${APP_URL}/auth/reset-password?token=${token}`;

  // Dev fallback: log to console when no API key is configured
  if (!process.env.RESEND_API_KEY) {
    console.log(`\n[Password Reset — dev mode]\nEmail: ${email}\nLink: ${resetUrl}\n`);
    return;
  }

  // Lazy-init so an empty key doesn't crash at module load time
  const resend = new Resend(process.env.RESEND_API_KEY);

  await resend.emails.send({
    from: FROM,
    to: email,
    subject: `Reset your ${APP_NAME} password`,
    html: `
<!DOCTYPE html>
<html>
  <body style="font-family:sans-serif;background:#f4f4f5;margin:0;padding:40px 16px;">
    <div style="max-width:420px;margin:0 auto;background:#fff;border:1px solid #e4e4e7;border-radius:16px;padding:32px;">
      <h1 style="font-size:20px;font-weight:700;margin:0 0 8px;color:#09090b;">
        Reset your password
      </h1>
      <p style="font-size:14px;color:#71717a;margin:0 0 24px;line-height:1.5;">
        Someone requested a password reset for your ${APP_NAME} account.
        Click the button below to choose a new password. This link expires in
        <strong>1 hour</strong>.
      </p>
      <a href="${resetUrl}"
         style="display:inline-block;background:#09090b;color:#fff;font-size:14px;font-weight:600;padding:10px 24px;border-radius:8px;text-decoration:none;">
        Reset password
      </a>
      <p style="font-size:12px;color:#a1a1aa;margin:24px 0 0;line-height:1.5;">
        If you didn&apos;t request this, you can safely ignore this email.
        Your password won&apos;t change until you click the link above.
      </p>
    </div>
  </body>
</html>`,
  });
}

export async function sendSharePageEmail(
  email: string,
  pageUrl: string,
  pageName: string,
  senderName: string,
  recipientName?: string
): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.log(
      `\n[Share Page — dev mode]\nEmail: ${email}\nPage: ${pageName}\nSender: ${senderName}\nLink: ${pageUrl}\n`
    );
    return;
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const greeting = recipientName ? `Hi ${recipientName},` : "Hi,";

  await resend.emails.send({
    from: FROM,
    to: email,
    subject: `${senderName} shared "${pageName}" with you`,
    html: `
<!DOCTYPE html>
<html>
  <body style="font-family:sans-serif;background:#f4f4f5;margin:0;padding:40px 16px;">
    <div style="max-width:420px;margin:0 auto;background:#fff;border:1px solid #e4e4e7;border-radius:16px;padding:32px;">
      <h1 style="font-size:20px;font-weight:700;margin:0 0 8px;color:#09090b;">
        ${senderName} shared a page with you
      </h1>
      <p style="font-size:14px;color:#71717a;margin:0 0 24px;line-height:1.5;">
        ${greeting} <strong>${senderName}</strong> shared
        <strong>&ldquo;${pageName}&rdquo;</strong> with you on ${APP_NAME}.
      </p>
      <a href="${pageUrl}"
         style="display:inline-block;background:#09090b;color:#fff;font-size:14px;font-weight:600;padding:10px 24px;border-radius:8px;text-decoration:none;">
        View page
      </a>
      <p style="font-size:12px;color:#a1a1aa;margin:24px 0 0;line-height:1.5;">
        This link is unique to you. If you weren&apos;t expecting this, you can safely ignore this email.
      </p>
    </div>
  </body>
</html>`,
  });
}

export async function sendTeamInviteEmail(
  email: string,
  token: string,
  teamName: string,
  inviterName: string
): Promise<void> {
  const inviteUrl = `${APP_URL}/invite/${token}`;

  // Dev fallback: log to console when no API key is configured
  if (!process.env.RESEND_API_KEY) {
    console.log(
      `\n[Team Invite — dev mode]\nEmail: ${email}\nTeam: ${teamName}\nInvited by: ${inviterName}\nLink: ${inviteUrl}\n`
    );
    return;
  }

  const resend = new Resend(process.env.RESEND_API_KEY);

  await resend.emails.send({
    from: FROM,
    to: email,
    subject: `${inviterName} invited you to join ${teamName} on ${APP_NAME}`,
    html: `
<!DOCTYPE html>
<html>
  <body style="font-family:sans-serif;background:#f4f4f5;margin:0;padding:40px 16px;">
    <div style="max-width:420px;margin:0 auto;background:#fff;border:1px solid #e4e4e7;border-radius:16px;padding:32px;">
      <h1 style="font-size:20px;font-weight:700;margin:0 0 8px;color:#09090b;">
        You&apos;re invited!
      </h1>
      <p style="font-size:14px;color:#71717a;margin:0 0 24px;line-height:1.5;">
        <strong>${inviterName}</strong> invited you to join
        <strong>${teamName}</strong> on ${APP_NAME}. Click the button below
        to accept the invitation. This link expires in
        <strong>7 days</strong>.
      </p>
      <a href="${inviteUrl}"
         style="display:inline-block;background:#09090b;color:#fff;font-size:14px;font-weight:600;padding:10px 24px;border-radius:8px;text-decoration:none;">
        Accept invitation
      </a>
      <p style="font-size:12px;color:#a1a1aa;margin:24px 0 0;line-height:1.5;">
        If you weren&apos;t expecting this invite, you can safely ignore this email.
      </p>
    </div>
  </body>
</html>`,
  });
}

/** Minimal HTML escaping for values interpolated into email markup. */
export function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface ViewNotificationInput {
  pageTitle: string;
  /** Deep link to the page's analytics */
  analyticsUrl: string;
  /** Known contact (personal link / email gate), else null = anonymous */
  visitorName: string | null;
  visitorEmail: string | null;
  /** 1 = first visit */
  visitNumber: number;
  /** Human-readable signals so far, e.g. "Clicked “Book a call”" */
  signals: string[];
}

/** "Maya Chen", "maya@acme.com" or "Someone" — plain text, unescaped. */
export function viewNotificationWho(input: Pick<ViewNotificationInput, "visitorName" | "visitorEmail">): string {
  return input.visitorName?.trim() || input.visitorEmail?.trim() || "Someone";
}

export async function sendViewNotificationEmail(
  email: string,
  input: ViewNotificationInput
): Promise<void> {
  const who = viewNotificationWho(input);
  const visit =
    input.visitNumber <= 1 ? "first visit" : `visit #${input.visitNumber}`;
  const subject = `${who} is reading "${input.pageTitle}" (${visit})`;

  if (!process.env.RESEND_API_KEY) {
    console.log(
      `\n[View Notification — dev mode]\nEmail: ${email}\nSubject: ${subject}\nSignals: ${input.signals.join("; ") || "—"}\nAnalytics: ${input.analyticsUrl}\n`
    );
    return;
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const title = escapeEmailHtml(input.pageTitle);
  const whoHtml = escapeEmailHtml(who);
  const emailLine =
    input.visitorName && input.visitorEmail
      ? `<span style="color:#a1a1aa;">(${escapeEmailHtml(input.visitorEmail)})</span>`
      : "";
  const signals = input.signals.length
    ? `<ul style="font-size:14px;color:#3f3f46;margin:0 0 24px;padding-left:18px;line-height:1.6;">${input.signals
        .map((sig) => `<li>${escapeEmailHtml(sig)}</li>`)
        .join("")}</ul>`
    : "";

  await resend.emails.send({
    from: FROM,
    to: email,
    subject,
    html: `
<!DOCTYPE html>
<html>
  <body style="font-family:sans-serif;background:#f4f4f5;margin:0;padding:40px 16px;">
    <div style="max-width:420px;margin:0 auto;background:#fff;border:1px solid #e4e4e7;border-radius:16px;padding:32px;">
      <h1 style="font-size:20px;font-weight:700;margin:0 0 8px;color:#09090b;">
        ${whoHtml} is on your page
      </h1>
      <p style="font-size:14px;color:#71717a;margin:0 0 16px;line-height:1.5;">
        ${whoHtml} ${emailLine} is reading <strong>&ldquo;${title}&rdquo;</strong> right now &mdash; ${visit}.
      </p>
      ${signals}
      <a href="${escapeEmailHtml(input.analyticsUrl)}"
         style="display:inline-block;background:#09090b;color:#fff;font-size:14px;font-weight:600;padding:10px 24px;border-radius:8px;text-decoration:none;">
        See what they&apos;re reading
      </a>
      <p style="font-size:12px;color:#a1a1aa;margin:24px 0 0;line-height:1.5;">
        You&apos;re receiving this because view notifications are enabled for this
        page. Turn them off in the page&apos;s share settings.
      </p>
    </div>
  </body>
</html>`,
  });
}
