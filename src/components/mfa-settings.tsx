"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signOut } from "next-auth/react";
import { Copy, Download, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiClient, ApiError } from "@/lib/api-client";
import { APP_NAME } from "@/lib/constants";

interface MfaStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesLeft: number;
}

type Flow =
  | { kind: "closed" }
  | { kind: "enable-password" }
  | { kind: "enable-code"; secret: string; otpauthUri: string }
  | { kind: "codes"; codes: string[]; reauth: boolean }
  | { kind: "disable" }
  | { kind: "regenerate" };

function groupSecret(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

/**
 * Settings → Account: two-factor authentication (TOTP). See lib/mfa.ts and
 * /api/account/mfa. Turning it on or off signs every session out, this one
 * included, so the next sign-in uses the new setting.
 */
export function MfaSettings() {
  const searchParams = useSearchParams();
  const required = searchParams.get("mfa") === "required";
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [flow, setFlow] = useState<Flow>({ kind: "closed" });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setStatus(await apiClient.get<MfaStatus>("/api/account/mfa"));
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function open(next: Flow) {
    setPassword("");
    setCode("");
    setError(null);
    setFlow(next);
  }

  async function run<T>(fn: () => Promise<T>): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function startSetup() {
    const res = await run(() =>
      apiClient.post<{ secret: string; otpauthUri: string }>("/api/account/mfa", { action: "setup", password })
    );
    if (res) open({ kind: "enable-code", ...res });
  }

  async function confirmSetup() {
    const res = await run(() =>
      apiClient.post<{ recoveryCodes: string[] }>("/api/account/mfa", { action: "confirm", code })
    );
    if (res) open({ kind: "codes", codes: res.recoveryCodes, reauth: true });
  }

  async function regenerate() {
    const res = await run(() =>
      apiClient.post<{ recoveryCodes: string[] }>("/api/account/mfa", { action: "regenerate", password, code })
    );
    if (res) {
      open({ kind: "codes", codes: res.recoveryCodes, reauth: false });
      void load();
    }
  }

  async function disable() {
    const res = await run(() => apiClient.delete("/api/account/mfa", { password, code }));
    if (res !== null) {
      toast.success("Two-factor authentication is off. Sign in again to continue.");
      await signOut({ callbackUrl: "/auth/signin" });
    }
  }

  async function finishCodes(reauth: boolean) {
    if (reauth) {
      toast.success("Two-factor authentication is on. Sign in again with the next code your app shows.");
      await signOut({ callbackUrl: "/auth/signin" });
      return;
    }
    open({ kind: "closed" });
  }

  function copyCodes(codes: string[]) {
    void navigator.clipboard.writeText(codes.join("\n")).then(() => toast.success("Recovery codes copied"));
  }

  function downloadCodes(codes: string[]) {
    const blob = new Blob(
      [`${APP_NAME} recovery codes\nEach code works once.\n\n${codes.join("\n")}\n`],
      { type: "text/plain" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${APP_NAME.toLowerCase()}-recovery-codes.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const errorBox = error && (
    <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {error}
    </div>
  );

  const passwordField = (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-foreground" htmlFor="mfa-password">
        Your password
      </label>
      <Input
        id="mfa-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
    </div>
  );

  const codeField = (label: string) => (
    <div className="space-y-1.5">
      <label className="text-sm font-medium text-foreground" htmlFor="mfa-code">
        {label}
      </label>
      <Input
        id="mfa-code"
        inputMode="text"
        autoComplete="one-time-code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="123456"
      />
    </div>
  );

  return (
    <>
      <Card className={`p-6 ${required && !status?.enabled ? "border-warning" : ""}`}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground mb-1 flex items-center gap-2">
              Two-factor authentication
              {status && (
                <Badge variant={status.enabled ? "success" : "neutral"}>{status.enabled ? "On" : "Off"}</Badge>
              )}
            </h3>
            <p className="text-sm text-muted-foreground">
              {status?.enabled
                ? `Signing in needs a code from your authenticator app. ${status.recoveryCodesLeft} recovery code${status.recoveryCodesLeft === 1 ? "" : "s"} left.`
                : "Protect your account with a code from an authenticator app (Google Authenticator, 1Password, Authy…) on every sign-in."}
            </p>
            {required && !status?.enabled && (
              <p className="mt-2 text-sm text-warning-subtle-foreground">
                Admin access requires two-factor authentication. Turn it on to open the admin console.
              </p>
            )}
          </div>
          {status && !status.enabled && (
            <Button size="sm" onClick={() => open({ kind: "enable-password" })}>
              <ShieldCheck className="h-4 w-4" />
              Turn on
            </Button>
          )}
        </div>
        {status?.enabled && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => open({ kind: "regenerate" })}>
              <KeyRound className="h-4 w-4" />
              New recovery codes
            </Button>
            <Button variant="outline" size="sm" onClick={() => open({ kind: "disable" })}>
              Turn off
            </Button>
          </div>
        )}
      </Card>

      <Dialog open={flow.kind !== "closed"} onOpenChange={(o) => { if (!o && !busy && flow.kind !== "codes") open({ kind: "closed" }); }}>
        <DialogContent>
          {flow.kind === "enable-password" && (
            <>
              <DialogHeader>
                <DialogTitle>Turn on two-factor authentication</DialogTitle>
                <DialogDescription>Confirm your password to start.</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                {errorBox}
                {passwordField}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => open({ kind: "closed" })} disabled={busy}>Cancel</Button>
                <Button onClick={() => void startSetup()} disabled={busy || !password}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Continue
                </Button>
              </DialogFooter>
            </>
          )}

          {flow.kind === "enable-code" && (
            <>
              <DialogHeader>
                <DialogTitle>Add {APP_NAME} to your authenticator</DialogTitle>
                <DialogDescription>
                  In your authenticator app, add an account with this setup key (time-based), or open the link on the
                  device that has the app. Then enter the 6-digit code it shows.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                {errorBox}
                <div className="rounded-lg border border-border bg-muted px-3 py-2 font-mono text-sm text-foreground break-all select-all">
                  {groupSecret(flow.secret)}
                </div>
                <a href={flow.otpauthUri} className="text-sm text-primary underline underline-offset-2">
                  Open in authenticator app
                </a>
                {codeField("6-digit code")}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => open({ kind: "closed" })} disabled={busy}>Cancel</Button>
                <Button onClick={() => void confirmSetup()} disabled={busy || code.trim().length < 6}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Turn on
                </Button>
              </DialogFooter>
            </>
          )}

          {flow.kind === "codes" && (
            <>
              <DialogHeader>
                <DialogTitle>Save your recovery codes</DialogTitle>
                <DialogDescription>
                  If you lose your phone, each of these codes signs you in once instead of an authenticator code. Store
                  them somewhere safe — they won&apos;t be shown again. When you sign in again, wait for your app to
                  show a new code: the one you just used won&apos;t work twice.
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted p-3 font-mono text-sm text-foreground">
                {flow.codes.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => copyCodes(flow.codes)}>
                  <Copy className="h-4 w-4" />
                  Copy
                </Button>
                <Button variant="outline" size="sm" onClick={() => downloadCodes(flow.codes)}>
                  <Download className="h-4 w-4" />
                  Download
                </Button>
              </div>
              <DialogFooter>
                <Button onClick={() => void finishCodes(flow.reauth)}>
                  {flow.reauth ? "I've saved them — sign in again" : "Done"}
                </Button>
              </DialogFooter>
            </>
          )}

          {(flow.kind === "disable" || flow.kind === "regenerate") && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {flow.kind === "disable" ? "Turn off two-factor authentication?" : "Create new recovery codes?"}
                </DialogTitle>
                <DialogDescription>
                  {flow.kind === "disable"
                    ? "Your account will be protected by your password only."
                    : "Your old recovery codes stop working."}{" "}
                  Confirm with your password and a code from your authenticator (or a recovery code).
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                {errorBox}
                {passwordField}
                {codeField("Authentication code")}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => open({ kind: "closed" })} disabled={busy}>Cancel</Button>
                <Button
                  variant={flow.kind === "disable" ? "destructive" : "default"}
                  onClick={() => void (flow.kind === "disable" ? disable() : regenerate())}
                  disabled={busy || !password || !code.trim()}
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {flow.kind === "disable" ? "Turn off" : "Create new codes"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
