"use client";

import { useEffect, useState } from "react";
import { Bell, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { apiClient, ApiError } from "@/lib/api-client";

/** Settings → Notifications: account-wide email preferences. */
export function NotificationSettings() {
  const [digest, setDigest] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiClient
      .get<{ digestEmails: boolean }>("/api/account/notifications")
      .then((r) => setDigest(r.digestEmails))
      .catch(() => toast.error("Couldn't load notification settings"));
  }, []);

  const toggle = async (next: boolean) => {
    const prev = digest;
    setDigest(next);
    setSaving(true);
    try {
      await apiClient.put("/api/account/notifications", { digestEmails: next });
    } catch (err) {
      setDigest(prev);
      toast.error(err instanceof ApiError ? err.message : "Couldn't save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Mail className="h-4 w-4" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-foreground">Daily buyer digest</h3>
            <p className="text-sm text-muted-foreground mt-0.5">
              One morning email with what buyers did on your pages in the last 24 hours —
              who read what, who&apos;s showing high intent, new people on your deals, and
              engaged buyers who have gone quiet. Skipped on days with nothing to report.
            </p>
            {digest === null ? (
              <Loader2 className="mt-3 h-4 w-4 animate-spin text-muted-foreground" aria-label="Loading" />
            ) : (
              <label className="mt-3 flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={digest}
                  disabled={saving}
                  onChange={(e) => void toggle(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border accent-primary"
                />
                <span className="text-sm text-foreground">Send me the daily digest</span>
              </label>
            )}
          </div>
        </div>
      </Card>
      <Card className="p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Bell className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Real-time alerts</h3>
            <p className="text-sm text-muted-foreground mt-0.5">
              Instant emails are set per page: open a page&apos;s Share dialog and turn on
              &ldquo;Email me when someone views this page&rdquo;. For a team channel, connect Slack under
              Integrations.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
