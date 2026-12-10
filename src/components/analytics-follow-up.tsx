import Link from "next/link";
import { Flame, UserRound } from "lucide-react";
import type { IntentLabel } from "@/lib/engagement-score";
import { INTENT_ACTIVE_DAYS } from "@/lib/engagement-score";
import { formatRelativeTime } from "@/lib/format-utils";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { IntentBadge } from "@/components/intent-badge";

export interface FollowUpBuyer {
  id: string;
  name: string | null;
  email: string | null;
  company: string | null;
  /** Short visitor id, shown for anonymous visitors (same as the buyer panel). */
  visitorHash: string;
  pageId: string;
  pageTitle: string;
  intent: IntentLabel;
  lastSeenAt: string;
  ctaClicked: boolean;
  pricingTabViewed: boolean;
  totalSessions: number;
}

function signals(b: FollowUpBuyer): string[] {
  const out: string[] = [];
  if (b.ctaClicked) out.push("Clicked CTA");
  if (b.pricingTabViewed) out.push("Viewed pricing");
  if (b.totalSessions > 1) out.push(`${b.totalSessions} visits`);
  return out;
}

/**
 * "Who should I call?" — the buyers across every accessible page who are High
 * Intent or Warm right now, hottest first. Each row opens that page's
 * analytics, where the buyer panel has the per-visitor detail.
 */
export function AnalyticsFollowUp({
  buyers,
  total,
  highIntentTotal,
  className,
}: {
  buyers: FollowUpBuyer[];
  /** All matching buyers, of which `buyers` is the top slice. */
  total: number;
  /** How many of `total` are High Intent. */
  highIntentTotal: number;
  className?: string;
}) {

  return (
    <section
      aria-labelledby="follow-up-heading"
      className={cn("bg-card border border-border rounded-xl shadow-elevation-1 flex flex-col", className)}
    >
      <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="follow-up-heading" className="text-sm font-semibold text-foreground">
            Follow up
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Engaged buyers active in the last {INTENT_ACTIVE_DAYS} days, hottest first
          </p>
        </div>
        {highIntentTotal > 0 && (
          <span className="shrink-0 text-xs font-medium text-success tabular-nums">
            {highIntentTotal} high intent
          </span>
        )}
      </div>

      {buyers.length === 0 ? (
        <EmptyState
          icon={Flame}
          title="No one to follow up with yet"
          description="Buyers who click a CTA, open pricing or read deeply show up here."
          className="py-10 px-5 flex-1"
        />
      ) : (
        <>
          <ul className="flex-1 divide-y divide-border border-t border-border">
            {buyers.map((b) => {
              const display = b.name || b.email;
              const sig = signals(b);
              return (
                <li key={b.id}>
                  <Link
                    href={`/analytics/${b.pageId}`}
                    className="flex items-start gap-3 px-5 py-3 hover:bg-muted/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    {display ? (
                      <Avatar name={display} size="sm" className="mt-0.5" />
                    ) : (
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-foreground truncate" title={display ?? undefined}>
                          {display ?? (
                            <>
                              Anonymous visitor{" "}
                              <span className="font-mono text-xs text-muted-foreground">#{b.visitorHash}</span>
                            </>
                          )}
                        </p>
                        <IntentBadge intent={b.intent} />
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5" title={b.pageTitle}>
                        {b.company ? `${b.company} · ` : ""}
                        {b.pageTitle}
                      </p>
                      <p className="text-2xs text-muted-foreground mt-1">
                        <span className="text-foreground/80">{formatRelativeTime(b.lastSeenAt)}</span>
                        {sig.map((s) => (
                          <span key={s}> · {s}</span>
                        ))}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          {total > buyers.length && (
            <p className="px-5 py-3 border-t border-border text-2xs text-muted-foreground">
              Showing {buyers.length} of {total}. Open a page to see all of its buyers.
            </p>
          )}
        </>
      )}
    </section>
  );
}
