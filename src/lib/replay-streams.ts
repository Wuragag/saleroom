/**
 * Session-replay stream planning — pure, no DB access.
 *
 * Every page load records into its own stream (SessionRecording.streamId).
 * Streams that follow each other in time (a reload, a return within the
 * 30-minute resume window) each start with a full DOM snapshot, so they
 * replay correctly when concatenated. Streams that overlap in time (the same
 * session open in two browser tabs) must not be interleaved — the replayer
 * would jump between two unrelated DOMs. `planReplayGroups` packs streams
 * into the fewest sequential, non-overlapping groups; each group is one
 * playable replay.
 */

export interface ReplayStreamSpan {
  streamId: string;
  /** createdAt of the stream's first stored chunk */
  firstAt: Date;
  /** createdAt of the stream's last stored chunk */
  lastAt: Date;
  eventCount: number;
}

export interface ReplayGroup {
  streamIds: string[];
  startedAt: Date;
  endedAt: Date;
  eventCount: number;
}

/** Stream ids are client-generated: accept only short opaque tokens. */
export function isValidStreamId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(value);
}

export function planReplayGroups(streams: ReplayStreamSpan[]): ReplayGroup[] {
  const ordered = [...streams].sort(
    (a, b) => a.firstAt.getTime() - b.firstAt.getTime() || a.streamId.localeCompare(b.streamId)
  );
  const groups: ReplayGroup[] = [];
  for (const s of ordered) {
    // First group that has finished before this stream started.
    const target = groups.find((g) => g.endedAt.getTime() <= s.firstAt.getTime());
    if (target) {
      target.streamIds.push(s.streamId);
      target.endedAt = s.lastAt;
      target.eventCount += s.eventCount;
    } else {
      groups.push({
        streamIds: [s.streamId],
        startedAt: s.firstAt,
        endedAt: s.lastAt,
        eventCount: s.eventCount,
      });
    }
  }
  return groups;
}
