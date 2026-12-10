import { Flame, Snowflake, Sun, TrendingDown, type LucideIcon } from "lucide-react";
import type { IntentLabel } from "@/lib/engagement-score";
import { INTENT_BADGE_VARIANT, INTENT_DESCRIPTION } from "@/lib/intent-display";
import { Badge } from "@/components/ui/badge";

const INTENT_ICON: Record<IntentLabel, LucideIcon> = {
  "High Intent": Flame,
  Warm: Sun,
  Cooling: TrendingDown,
  Cold: Snowflake,
};

/** Intent pill used wherever a buyer's intent label is shown. */
export function IntentBadge({ intent, className }: { intent: IntentLabel; className?: string }) {
  const Icon = INTENT_ICON[intent] ?? Snowflake;
  return (
    <Badge
      variant={INTENT_BADGE_VARIANT[intent] ?? "neutral"}
      className={`gap-1 rounded-full whitespace-nowrap ${className ?? ""}`}
      title={INTENT_DESCRIPTION[intent]}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {intent}
    </Badge>
  );
}
