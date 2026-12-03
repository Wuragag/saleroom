"use client";

import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SectionLabel } from "@/components/ui/section-label";
import { formatRelativeTime } from "@/lib/format-utils";
import { INTENT_BADGE_VARIANT } from "@/lib/intent-display";
import type { BuyingCommittee, CommitteeMember } from "@/types";

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

function MemberRow({ m }: { m: CommitteeMember }) {
  const display = m.name || m.email;
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <Avatar name={display} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{display}</p>
        <p className="truncate text-2xs text-muted-foreground">
          {[m.title, m.name ? m.email : null, m.roomsEngaged > 1 ? `${m.roomsEngaged} rooms` : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        {m.status === "discovered" && (
          <Badge variant="ai">{m.viaGate ? "New · email gate" : "Not on deal"}</Badge>
        )}
        {m.forwarded && <Badge variant="info">Possibly forwarded</Badge>}
        {m.intent ? (
          <>
            <Badge variant={INTENT_BADGE_VARIANT[m.intent]}>{m.intent}</Badge>
            {m.lastSeenAt && (
              <span className="whitespace-nowrap text-2xs text-muted-foreground">
                {formatRelativeTime(m.lastSeenAt)}
              </span>
            )}
          </>
        ) : (
          <Badge variant="warning">Not engaged</Badge>
        )}
      </div>
    </div>
  );
}

/**
 * Buying-committee coverage: which stakeholders engaged, which went silent,
 * and who showed up that the seller never added (email gate / forwarded link).
 */
export function DealCommitteeCard({ committee }: { committee: BuyingCommittee }) {
  const { members, stakeholderCount, engagedStakeholderCount, discoveredCount, anonymousVisitors } =
    committee;
  if (members.length === 0 && anonymousVisitors === 0) return null;

  const summary = [
    stakeholderCount > 0
      ? `${engagedStakeholderCount} of ${plural(stakeholderCount, "stakeholder")} engaged`
      : null,
    discoveredCount > 0 ? plural(discoveredCount, "new person", "new people") : null,
    anonymousVisitors > 0 ? plural(anonymousVisitors, "anonymous visitor") : null,
  ].filter(Boolean);
  const coverage = stakeholderCount > 0 ? engagedStakeholderCount / stakeholderCount : null;

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="space-y-2 border-b border-border px-4 py-3">
        <SectionLabel>Buying committee</SectionLabel>
        <p className="text-sm text-foreground">{summary.join(" · ")}</p>
        {coverage !== null && (
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="meter"
            aria-label="Stakeholders engaged"
            aria-valuemin={0}
            aria-valuemax={stakeholderCount}
            aria-valuenow={engagedStakeholderCount}
          >
            <div
              className={coverage >= 0.5 ? "h-full bg-success" : "h-full bg-warning"}
              style={{ width: `${Math.round(coverage * 100)}%` }}
            />
          </div>
        )}
      </div>
      {members.length > 0 ? (
        <div className="divide-y divide-border">
          {members.map((m) => (
            <MemberRow key={m.email} m={m} />
          ))}
        </div>
      ) : (
        <p className="px-4 py-4 text-sm text-muted-foreground">
          Only anonymous visitors so far. Share personal links or turn on the
          email gate to see who is reading.
        </p>
      )}
    </div>
  );
}
