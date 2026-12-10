"use client";

import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  Eye,
  FileText,
  Link2,
  Share2,
  Target,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Change } from "@/lib/analytics-overview";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const iconMap: Record<string, LucideIcon> = {
  Activity, Eye, Clock, Link2, FileText, Users, Target, Share2,
};

export interface StatCard {
  label: string;
  value: string;
  icon: string;
  description: string;
  /** Change against the previous period; omit for metrics with no comparison. */
  change?: Change;
}

function ChangeLine({ change, comparison }: { change: Change; comparison: string }) {
  let body: ReactNode;
  switch (change.kind) {
    case "up":
    case "down": {
      const Icon = change.kind === "up" ? ArrowUpRight : ArrowDownRight;
      body = (
        <span
          className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
            change.kind === "up" ? "text-success" : "text-destructive"
          }`}
        >
          <Icon className="h-3 w-3" aria-hidden="true" />
          <span className="sr-only">{change.kind === "up" ? "Up" : "Down"}</span>
          {change.pct}%
        </span>
      );
      break;
    }
    case "flat":
      body = <span className="font-semibold">No change</span>;
      break;
    case "new":
      body = <span className="font-semibold">New</span>;
      break;
    case "none":
      return <p className="mt-2 text-2xs text-muted-foreground">No activity in either period</p>;
  }
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-1 text-2xs text-muted-foreground">
      <span className="whitespace-nowrap">{body}</span>
      <span className="whitespace-nowrap">{comparison}</span>
    </p>
  );
}

export function AnalyticsStatCards({
  cards,
  comparison = "vs previous period",
}: {
  cards: StatCard[];
  /** Text after the change figure, e.g. "vs previous 30 days". */
  comparison?: string;
}) {
  // Static class lookup — Tailwind can't resolve interpolated class names.
  const lgCols =
    cards.length === 4 ? "lg:grid-cols-4" :
    cards.length === 5 ? "lg:grid-cols-5" :
    "lg:grid-cols-6";
  return (
    <div className={`grid grid-cols-2 sm:grid-cols-3 ${lgCols} gap-4 mb-6`}>
      {cards.map(({ label, value, icon, description, change }) => {
        const Icon = iconMap[icon] ?? Eye;
        return (
          <Tooltip key={label}>
            <TooltipTrigger asChild>
              <div
                tabIndex={0}
                className="bg-card border border-border rounded-xl p-4 cursor-default shadow-elevation-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-muted-foreground truncate">{label}</p>
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
                </div>
                <p className="mt-2 font-display text-display text-foreground tabular-figures leading-none">
                  {value}
                </p>
                {change && <ChangeLine change={change} comparison={comparison} />}
              </div>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-[220px] text-center">
              <p>{description}</p>
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
