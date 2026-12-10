"use client";

import type { ReactNode } from "react";
import { BarChart3 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { niceAxisMax, type DailyPoint } from "@/lib/analytics-overview";
import { cn } from "@/lib/utils";

interface ViewsChartProps {
  points: DailyPoint[];
  title?: string;
  /** Units + time frame, e.g. "Page views per day, last 30 days". */
  description: string;
  /** Right side of the header (e.g. a range selector). */
  actions?: ReactNode;
  emptyText?: string;
  className?: string;
}

// Points are UTC day keys; format in UTC so the label is the bucket's own day
// and server and browser render the same text.
function dateOf(key: string) {
  return new Date(`${key}T00:00:00Z`);
}
function fullDate(key: string) {
  return dateOf(key).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
function axisDate(key: string, short: boolean) {
  return dateOf(key).toLocaleDateString(
    "en-US",
    short ? { weekday: "short", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" }
  );
}

const plural = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "view" : "views"}`;

export function ViewsChart({
  points,
  title = "Views",
  description,
  actions,
  emptyText = "No views in this period",
  className,
}: ViewsChartProps) {
  const total = points.reduce((s, p) => s + p.count, 0);
  const peak = points.reduce<DailyPoint | null>((best, p) => (!best || p.count > best.count ? p : best), null);
  const axisMax = niceAxisMax(peak?.count ?? 0);
  const n = points.length;
  // Label roughly every week on long ranges, every day on short ones.
  const labelEvery = n <= 7 ? 1 : n <= 31 ? 5 : 14;
  const gap = n <= 7 ? "gap-2" : n <= 31 ? "gap-1" : "gap-px";

  return (
    <div className={cn("bg-card border border-border rounded-xl p-5 flex flex-col shadow-elevation-1", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        </div>
        <div className="flex items-center gap-3">
          {total > 0 && (
            <p className="text-right">
              <span className="block font-display text-heading text-foreground tabular-figures leading-none">
                {total.toLocaleString("en-US")}
              </span>
              <span className="text-2xs text-muted-foreground">total</span>
            </p>
          )}
          {actions}
        </div>
      </div>

      {total === 0 ? (
        <div className="flex flex-1 min-h-44 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
          <BarChart3 className="h-6 w-6 opacity-40" aria-hidden="true" />
          {emptyText}
        </div>
      ) : (
        <div
          className="flex flex-1 min-h-44"
          role="img"
          aria-label={`${title}: ${plural(total)} over ${n} days${
            peak ? `, peak ${plural(peak.count)} on ${fullDate(peak.date)}` : ""
          }.`}
        >
          {/* Y axis */}
          <div className="relative w-8 shrink-0 mb-5 text-2xs text-muted-foreground tabular-nums" aria-hidden="true">
            <span className="absolute right-2 top-0 -translate-y-1/2">{axisMax.toLocaleString("en-US")}</span>
            <span className="absolute right-2 top-1/2 -translate-y-1/2">{(axisMax / 2).toLocaleString("en-US")}</span>
            <span className="absolute right-2 bottom-0 translate-y-1/2">0</span>
          </div>

          <div className="flex-1 min-w-0 flex flex-col">
            {/* Plot */}
            <div className="relative flex-1">
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none" aria-hidden="true">
                <div className="border-t border-dashed border-border" />
                <div className="border-t border-dashed border-border" />
                <div className="border-t border-border" />
              </div>
              <div className={cn("relative h-full flex items-end", gap)}>
                {points.map((p) => (
                  <Tooltip key={p.date} delayDuration={0}>
                    <TooltipTrigger asChild>
                      <div className="group flex-1 h-full flex items-end justify-center cursor-default">
                        <div
                          className={cn(
                            "w-full max-w-12 rounded-t-sm transition-colors",
                            p.count > 0 ? "bg-chart-1/75 group-hover:bg-chart-1" : "bg-transparent group-hover:bg-muted"
                          )}
                          style={{ height: p.count > 0 ? `${Math.max(2, (p.count / axisMax) * 100)}%` : "100%" }}
                        />
                      </div>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <p className="font-medium">{plural(p.count)}</p>
                      <p className="text-primary-foreground/70">{fullDate(p.date)}</p>
                    </TooltipContent>
                  </Tooltip>
                ))}
              </div>
            </div>

            {/* X axis */}
            <div className={cn("flex h-5 pt-1.5", gap)} aria-hidden="true">
              {points.map((p, i) => (
                <div key={p.date} className="relative flex-1 min-w-0">
                  {(i % labelEvery === 0) && (
                    <span
                      className={cn(
                        "absolute whitespace-nowrap text-2xs text-muted-foreground",
                        // Short ranges label each (centred) bar; long ranges mark where a week starts.
                        n <= 7 ? "left-1/2 -translate-x-1/2" : "left-0"
                      )}
                    >
                      {axisDate(p.date, n <= 7)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
