"use client";

import { useState } from "react";
import { Loader2, ShieldCheck, ShieldAlert, Eye, PencilLine, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiClient, ApiError } from "@/lib/api-client";
import type { ClientPresentation } from "@/lib/oauth";

interface ConsentRequest {
  response_type: "code";
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  code_challenge_method: "S256";
  state?: string;
  scope: string;
  resource?: string;
}

interface Props {
  appName: string;
  client: { id: string; name: string; uri: string; logoUri: string; redirectUri: string };
  user: { name: string; email: string };
  request: ConsentRequest;
  /** Verified / unverified, from the redirect host (lib/oauth.ts presentClient). */
  presentation: ClientPresentation;
}

const PERMISSIONS = [
  { icon: Eye, text: "See your pages, deals, contacts and buyer engagement", write: false },
  { icon: PencilLine, text: "Create and edit pages, deals and action plans", write: true },
  { icon: Share2, text: "Publish pages and share tracked links on your behalf", write: true },
];

function clientHost(uri: string): string {
  try {
    const url = new URL(uri);
    // Custom-scheme redirects (native apps) have no host; show the scheme.
    return url.host || url.protocol.replace(/:$/, "");
  } catch {
    return "";
  }
}

export function OAuthConsent({ appName, client, user, request, presentation }: Props) {
  const [busy, setBusy] = useState<"allow" | "deny" | null>(null);
  const [error, setError] = useState("");

  async function decide(approved: boolean) {
    setBusy(approved ? "allow" : "deny");
    setError("");
    try {
      const { redirectTo } = await apiClient.post<{ redirectTo: string }>(
        "/api/oauth/authorize",
        { ...request, approved }
      );
      window.location.assign(redirectTo);
    } catch (err) {
      setBusy(null);
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    }
  }

  // Anyone can register a client with any name, so the consent screen names
  // the destination the authorization is actually sent to.
  const redirectHost = clientHost(client.redirectUri);
  const siteHost = clientHost(client.uri);
  const name = presentation.displayName;
  const unverifiedWeb = !presentation.verified && presentation.kind === "web";

  return (
    <div className="max-w-md w-full bg-card border border-border rounded-xl p-8">
      <div className="flex items-center gap-3 mb-6">
        <div
          className={
            unverifiedWeb
              ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-warning-subtle text-warning"
              : "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          }
        >
          {unverifiedWeb ? <ShieldAlert className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
        </div>
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-foreground leading-tight">
            Connect {name} to {appName}
          </h1>
          <p className="text-xs text-muted-foreground truncate">
            {presentation.verified ? "Verified · " : ""}Sends access to{" "}
            <span className="font-medium text-foreground">{redirectHost}</span>
            {siteHost && siteHost !== redirectHost ? ` · site: ${siteHost}` : ""}
          </p>
        </div>
      </div>

      {unverifiedWeb && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-warning/30 bg-warning-subtle px-3 py-2.5 text-small text-warning-subtle-foreground"
        >
          {appName} hasn&apos;t verified this app. Its name was chosen by whoever registered
          it{client.name !== name ? ` (it calls itself "${client.name}")` : ""}, and access goes
          to <span className="font-medium">{redirectHost}</span>. Only allow it if you set
          it up yourself on that site. Links that open this screen out of the blue are a
          common phishing trick.
        </div>
      )}
      {presentation.kind === "local" && (
        <p className="mb-4 text-small text-muted-foreground">
          Access goes to an app on this computer ({redirectHost}), such as a desktop
          assistant or command-line tool you are setting up.
        </p>
      )}

      <p className="text-sm text-muted-foreground mb-4">
        <span className="font-medium text-foreground">{name}</span> is asking to
        access your {appName} workspace as{" "}
        <span className="font-medium text-foreground">{user.email}</span>. It will be
        able to:
      </p>

      <ul className="space-y-2.5 mb-6">
        {/* A grant without the "write" scope gets the read-only tool set
            (lib/mcp/server.ts), so only list what it can actually do. */}
        {PERMISSIONS.filter((perm) => !perm.write || request.scope.split(" ").includes("write")).map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-2.5 text-sm text-foreground">
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <span>{text}</span>
          </li>
        ))}
      </ul>

      <p className="text-xs text-muted-foreground mb-6">
        Everything it does is limited to what you can do yourself. Only continue if
        you started this from <span className="font-medium text-foreground">{redirectHost}</span>.
        You can disconnect it any time from Settings → Integrations.
      </p>

      {error && (
        <p className="mb-4 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <div className="flex gap-2">
        <Button
          variant="outline"
          className="flex-1"
          disabled={busy !== null}
          onClick={() => decide(false)}
        >
          {busy === "deny" && <Loader2 className="h-4 w-4 animate-spin" />}
          Cancel
        </Button>
        <Button className="flex-1" disabled={busy !== null} onClick={() => decide(true)}>
          {busy === "allow" && <Loader2 className="h-4 w-4 animate-spin" />}
          Allow access
        </Button>
      </div>
    </div>
  );
}
