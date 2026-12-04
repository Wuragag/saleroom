"use client";

import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { apiClient, ApiError } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/format-utils";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/section-label";

interface Summary {
  text: string;
  generatedAt: string;
}

/** AI activity brief for a deal: generated on demand (1 AI credit), cached on the deal. */
export function DealSummaryCard({ dealId, initial }: { dealId: string; initial: Summary | null }) {
  const [summary, setSummary] = useState<Summary | null>(initial);
  const [loading, setLoading] = useState(false);

  const generate = async () => {
    setLoading(true);
    try {
      setSummary(await apiClient.post<Summary>(`/api/deals/${dealId}/summary`, {}));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't summarize this deal");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <SectionLabel>AI deal brief</SectionLabel>
          {summary && (
            <p className="mt-0.5 text-2xs text-muted-foreground">
              Updated {formatRelativeTime(summary.generatedAt)}
            </p>
          )}
        </div>
        <Button variant="ai" size="sm" onClick={generate} disabled={loading}>
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          {summary ? "Refresh" : "Summarize"}
        </Button>
      </div>
      {summary ? (
        <p className="whitespace-pre-line px-4 py-3 text-sm leading-relaxed text-foreground">
          {summary.text}
        </p>
      ) : (
        <p className="px-4 py-4 text-sm text-muted-foreground">
          Get a short brief on where this deal stands, what buyers did recently,
          the risks, and suggested next steps. Uses 1 AI credit.
        </p>
      )}
    </div>
  );
}
