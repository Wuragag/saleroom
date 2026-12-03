"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, MessageSquare, Send, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiClient, ApiError } from "@/lib/api-client";

interface SlackState {
  connected: boolean;
  webhook: string | null;
  notifyViews: boolean;
  notifyIntent: boolean;
  notifySignals: boolean;
  canEdit: boolean;
  teamScoped: boolean;
}

type ToggleKey = "notifyViews" | "notifyIntent" | "notifySignals";

const TOGGLES: { key: ToggleKey; label: string; hint: string }[] = [
  { key: "notifyIntent", label: "High-intent actions", hint: "A buyer clicks a call to action for the first time" },
  { key: "notifySignals", label: "New people", hint: "A link is forwarded, or someone new signs in at the email gate" },
  { key: "notifyViews", label: "Engaged visits", hint: "Someone spends 10+ seconds reading a page" },
];

/** Settings → Integrations: buyer alerts into a Slack channel (incoming webhook). */
export function SlackSettings() {
  const [state, setState] = useState<SlackState | null>(null);
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await apiClient.get<SlackState>("/api/integrations/slack"));
    } catch {
      toast.error("Couldn't load Slack settings");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (patch: Partial<Record<ToggleKey, boolean>> & { webhookUrl?: string }) => {
    setSaving(true);
    try {
      const next = await apiClient.put<SlackState>("/api/integrations/slack", patch);
      setState(next);
      if (patch.webhookUrl) {
        setUrl("");
        toast.success("Slack connected");
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save Slack settings");
    } finally {
      setSaving(false);
    }
  };

  const disconnect = async () => {
    setSaving(true);
    try {
      setState(await apiClient.delete<SlackState>("/api/integrations/slack"));
      toast.success("Slack disconnected");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't disconnect Slack");
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      await apiClient.post("/api/integrations/slack/test", {});
      toast.success("Test alert sent — check your Slack channel");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't send the test alert");
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card className="p-6">
      <div className="flex items-start gap-3 mb-4">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-info-subtle text-info-subtle-foreground">
          <MessageSquare className="h-4 w-4" />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">Slack alerts</h3>
            {state?.connected && <Badge variant="success">Connected</Badge>}
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Post buyer activity to a Slack channel the moment it happens
            {state?.teamScoped ? " — for every page your team shares." : "."}
          </p>
        </div>
      </div>

      {!state ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Loading" />
        </div>
      ) : (
        <div className="space-y-4">
          {state.connected ? (
            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 min-w-0 truncate rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                {state.webhook}
              </code>
              <Button variant="outline" size="sm" onClick={sendTest} disabled={testing}>
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Send test
              </Button>
              {state.canEdit && (
                <Button variant="ghost" size="sm" onClick={disconnect} disabled={saving}>
                  <Unplug className="h-3.5 w-3.5" />
                  Disconnect
                </Button>
              )}
            </div>
          ) : state.canEdit ? (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (url.trim()) void save({ webhookUrl: url.trim() });
              }}
            >
              <label htmlFor="slack-webhook" className="text-xs font-medium text-foreground">
                Incoming webhook URL
              </label>
              <div className="flex gap-2">
                <Input
                  id="slack-webhook"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://hooks.slack.com/services/…"
                  autoComplete="off"
                />
                <Button type="submit" disabled={saving || !url.trim()}>
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Connect
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                In Slack: Apps → <em>Incoming WebHooks</em> → <em>Add to Slack</em>, pick a channel,
                and paste the webhook URL here.
              </p>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">
              Ask a team owner to connect Slack for your team.
            </p>
          )}

          {state.connected && (
            <fieldset className="space-y-2 border-t border-border pt-4" disabled={!state.canEdit || saving}>
              <legend className="sr-only">Which alerts to post</legend>
              {TOGGLES.map((t) => (
                <label key={t.key} className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={state[t.key]}
                    onChange={(e) => void save({ [t.key]: e.target.checked })}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-border accent-primary"
                  />
                  <span>
                    <span className="block text-sm text-foreground">{t.label}</span>
                    <span className="block text-xs text-muted-foreground">{t.hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
        </div>
      )}
    </Card>
  );
}
