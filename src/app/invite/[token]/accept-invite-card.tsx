"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { apiClient, ApiError } from "@/lib/api-client";
import { APP_NAME } from "@/lib/constants";
import type { WorkspaceExit } from "@/lib/team-membership";

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export function AcceptInviteCard({
  token,
  teamName,
  inviterName,
  emailMatches,
  emailVerified,
  workspaceExit,
}: {
  token: string;
  teamName: string;
  inviterName: string;
  emailMatches: boolean;
  emailVerified: boolean;
  workspaceExit: WorkspaceExit;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const router = useRouter();
  const { update } = useSession();

  const deletes =
    workspaceExit.kind === "delete" && workspaceExit.pages + workspaceExit.deals > 0
      ? workspaceExit
      : null;
  const blockedReason =
    !emailMatches
      ? "This invite was issued to a different email address. Sign in with the invited address to accept it."
      : workspaceExit.kind === "blocked"
        ? `You own ${workspaceExit.teamName}, which has other members. Transfer ownership before joining another team.`
        : workspaceExit.kind === "paid"
          ? `${workspaceExit.teamName} has an active paid plan. Cancel it in Billing first — joining deletes that workspace, and the plan would keep billing.`
          : null;

  async function handleAccept() {
    setLoading(true);
    setError("");

    try {
      await apiClient.post("/api/team/invite/accept", {
        token,
        confirmWorkspaceDeletion: consent,
      });

      // Refresh session to pick up new team membership
      await update();
      router.push("/");
    } catch (err) {
      if (err instanceof ApiError && err.code === "CONFIRM_WORKSPACE_DELETION") {
        // The workspace changed since this page loaded — show the new summary.
        router.refresh();
      }
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setLoading(false);
    }
  }

  async function resendVerification() {
    setError("");
    try {
      await apiClient.post("/api/auth/verify-email/send", {});
      setVerificationSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send the email. Please try again.");
    }
  }

  return (
    <div className="max-w-sm w-full bg-card border border-border rounded-xl p-8 text-center">
      <h1 className="text-lg font-semibold text-foreground mb-2">
        Join {teamName}
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        {inviterName} invited you to join <strong>{teamName}</strong> on{" "}
        {APP_NAME}.
      </p>

      {blockedReason ? (
        <p className="text-sm text-destructive mb-4">{blockedReason}</p>
      ) : !emailVerified ? (
        <div className="mb-4 rounded-lg border border-border bg-warning-subtle p-3 text-left text-sm text-foreground">
          <p className="mb-2">Confirm your email address before accepting this invite.</p>
          {verificationSent ? (
            <p className="text-muted-foreground">
              Check your inbox for the confirmation link, then reload this page.
            </p>
          ) : (
            <button
              type="button"
              onClick={resendVerification}
              className="text-sm font-medium text-primary hover:underline"
            >
              Send confirmation email
            </button>
          )}
        </div>
      ) : (
        <>
          {workspaceExit.kind === "leave" && (
            <p className="mb-4 text-left text-sm text-muted-foreground">
              You&apos;ll leave <strong>{workspaceExit.teamName}</strong>. Your pages and
              deals there stay with that team.
            </p>
          )}
          {deletes && (
            <div className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-left text-sm text-foreground">
              <p className="mb-2">
                Joining deletes your current workspace <strong>{deletes.teamName}</strong>,
                including {plural(deletes.pages, "page")} and {plural(deletes.deals, "deal")}.
                This can&apos;t be undone.
              </p>
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>I understand — delete it and join {teamName}</span>
              </label>
            </div>
          )}
        </>
      )}

      {error && <p className="text-sm text-destructive mb-4">{error}</p>}

      <button
        onClick={handleAccept}
        disabled={loading || Boolean(blockedReason) || !emailVerified || (Boolean(deletes) && !consent)}
        className="w-full inline-flex items-center justify-center rounded-lg bg-primary text-primary-foreground text-sm font-semibold h-10 px-4 hover:bg-primary/90 transition-colors disabled:opacity-50"
      >
        {loading ? "Joining..." : "Accept invitation"}
      </button>
    </div>
  );
}
