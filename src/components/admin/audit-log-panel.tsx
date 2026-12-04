"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import type { AuditLogRow } from "@/lib/audit-log";

function actionVariant(action: string): BadgeProps["variant"] {
  if (action.endsWith("_failed") || action.endsWith(".deleted") || action.includes("disabled")) return "danger";
  if (action.startsWith("admin.") || action.startsWith("impersonation.")) return "warning";
  if (action.startsWith("auth.")) return "info";
  return "neutral";
}

/**
 * Admin console → Audit log: the security trail from lib/audit-log.ts,
 * newest first, filterable by action. Read-only by design.
 */
export function AuditLogPanel() {
  const [entries, setEntries] = useState<AuditLogRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [action, setAction] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    async (from: string | null, replace: boolean) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (from) qs.set("cursor", from);
        if (action.trim()) qs.set("action", action.trim());
        const res = await apiClient.get<{ entries: AuditLogRow[]; nextCursor: string | null }>(
          `/api/admin/audit-log?${qs.toString()}`
        );
        setEntries((prev) => (replace ? res.entries : [...prev, ...res.entries]));
        setCursor(res.nextCursor);
      } finally {
        setLoading(false);
      }
    },
    [action]
  );

  useEffect(() => {
    void load(null, true);
  }, [load]);

  return (
    <div className="space-y-4">
      <input
        type="text"
        value={action}
        onChange={(e) => setAction(e.target.value)}
        placeholder="Filter by action, e.g. auth.sign_in_failed"
        aria-label="Filter by action"
        className="w-full max-w-sm px-3 py-2 text-sm rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
      />
      <div className="rounded-xl border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Time</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Action</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Actor</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">IP</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Details</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id} className="border-t border-border align-top">
                <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                  {new Date(e.createdAt).toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  <Badge variant={actionVariant(e.action)} className="rounded-full text-2xs font-mono">
                    {e.action}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-foreground">{e.actorEmail || e.actorId || "system"}</td>
                <td className="px-4 py-3 text-muted-foreground font-mono text-2xs">{e.ip || "—"}</td>
                <td className="px-4 py-3 text-muted-foreground font-mono text-2xs break-all">
                  {Object.keys(e.meta).length ? JSON.stringify(e.meta) : ""}
                  {e.targetUserId ? ` target=${e.targetUserId}` : ""}
                </td>
              </tr>
            ))}
            {!loading && entries.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center py-12 text-muted-foreground">
                  No audit entries.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {loading && (
          <div className="py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground mx-auto" />
          </div>
        )}
      </div>
      {cursor && !loading && (
        <Button variant="outline" size="sm" onClick={() => void load(cursor, false)}>
          Load more
        </Button>
      )}
    </div>
  );
}
