/**
 * Session replay endpoints — opt-in per page (Page.recordingEnabled).
 *
 * POST /api/buyer/session/[sessionId]/recording?s=<streamId>&c=<chunkIndex>
 *   Ingest one rrweb event chunk (public tracking endpoint, mirrors the other
 *   buyer/* write routes: bot-filtered, rate-limited, published+opt-in gated).
 *   The request body is the events array. Each page load records into its own
 *   stream, so a session resumed in a second tab never overwrites the first
 *   tab's chunks. The body is parsed and re-serialized before storage so every
 *   stored chunk is a canonical JSON array (GET relies on that to stitch).
 *
 * GET /api/buyer/session/[sessionId]/recording?group=<n>
 *   Owner/team-authenticated read. Streams are packed into sequential,
 *   non-overlapping groups (src/lib/replay-streams.ts); one group is one
 *   playable replay. The response lists every group so the player can offer
 *   "Tab 1 / Tab 2" when the buyer had the page open twice at once.
 *
 * Chunks are stored in Postgres (SessionRecording.data), not Blob storage —
 * this project's Vercel Blob store is provisioned public-only, and recording
 * data (buyer DOM/mouse activity) should carry the same authenticated-read-only
 * privacy model as the rest of the buyer analytics data rather than live at a
 * bare (if unguessable) public URL.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkPageAccess } from "@/lib/team-auth";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { withErrorHandler } from "@/lib/api-error";
import { isBotUserAgent } from "@/lib/bot-detect";
import { isValidStreamId, planReplayGroups } from "@/lib/replay-streams";
import { BUYER_WRITE_TOKEN_HEADER, verifyBuyerWriteToken } from "@/lib/buyer-write-token";
import { pageAuthSecret } from "@/lib/page-gate";

// Rate limit: 20 chunk uploads per minute per IP (client flushes ~every 20s)
const limiter = rateLimit({ limit: 20, window: "60s", prefix: "recording" });

const MAX_EVENTS_PER_CHUNK = 2000;
const MAX_PAYLOAD_BYTES = 3 * 1024 * 1024; // 3MB per chunk (Postgres TOAST handles this fine)
// Hard caps per session (all streams together): at a ~20s flush cadence 120
// chunks is ~40 minutes; the byte cap stops a DOM-heavy page (or a hostile
// client) from parking hundreds of MB per session.
const MAX_CHUNKS_PER_SESSION = 120;
const MAX_BYTES_PER_SESSION = 40 * 1024 * 1024;

export const POST = withErrorHandler(async (
  req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) => {
  if (isBotUserAgent(req.headers.get("user-agent"))) {
    return NextResponse.json({ skipped: true });
  }

  const ip = getClientIp(req);
  const { success } = await limiter.limit(ip);
  if (!success) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const { sessionId } = await params;
  const cParam = req.nextUrl.searchParams.get("c");
  const chunkIndex = Number(cParam);
  // Guard explicitly: Number(null) and Number("") are both 0, which would
  // silently write to chunk 0 when the param is missing.
  if (cParam === null || cParam === "" || !Number.isInteger(chunkIndex) || chunkIndex < 0) {
    return NextResponse.json({ error: "chunkIndex required" }, { status: 400 });
  }
  // Only the client that started the session holds its write token. 404
  // (not 403) makes the recorder stop instead of retrying.
  if (!verifyBuyerWriteToken(sessionId, req.headers.get(BUYER_WRITE_TOKEN_HEADER), pageAuthSecret())) {
    return NextResponse.json({ error: "Recording not available" }, { status: 404 });
  }
  // Pre-stream clients send no `s`: they keep writing the legacy stream.
  const sParam = req.nextUrl.searchParams.get("s");
  const streamId = sParam === null ? "" : sParam;
  if (streamId !== "" && !isValidStreamId(streamId)) {
    return NextResponse.json({ error: "invalid stream" }, { status: 400 });
  }
  // Cap check before reading the body — no point buffering a 3MB chunk to drop it.
  if (chunkIndex >= MAX_CHUNKS_PER_SESSION) {
    return NextResponse.json({ ok: true, capped: true });
  }

  const rawBody = await req.text();
  // Byte-accurate size gate (rawBody.length counts UTF-16 code units, which
  // undercounts multi-byte content by up to ~3x).
  if (Buffer.byteLength(rawBody, "utf8") > MAX_PAYLOAD_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  // Body is the events array; a malformed body throws → withErrorHandler → 400.
  const events = JSON.parse(rawBody) as unknown[];
  if (!Array.isArray(events) || events.length === 0) {
    return NextResponse.json({ error: "events required" }, { status: 400 });
  }
  if (events.length > MAX_EVENTS_PER_CHUNK) {
    return NextResponse.json({ error: "Too many events in chunk" }, { status: 400 });
  }
  // Canonical form: GET stitches chunks by stripping the outer brackets, which
  // is only safe for a compact array with nothing around it (a stray trailing
  // newline used to corrupt the whole replay).
  const data = JSON.stringify(events);
  const byteSize = Buffer.byteLength(data, "utf8");

  const session = await prisma.buyerSession.findUnique({
    where: { id: sessionId },
    select: { id: true, pageId: true },
  });
  if (!session) {
    return NextResponse.json({ error: "Recording not available" }, { status: 404 });
  }

  const key = { sessionId_streamId_chunkIndex: { sessionId, streamId, chunkIndex } };
  const [page, usage, existingChunk] = await Promise.all([
    prisma.page.findUnique({
      where: { id: session.pageId },
      select: { published: true, recordingEnabled: true },
    }),
    prisma.sessionRecording.aggregate({
      where: { sessionId },
      _count: { _all: true },
      _sum: { byteSize: true },
    }),
    prisma.sessionRecording.findUnique({ where: key, select: { byteSize: true } }),
  ]);
  if (!page?.published || !page.recordingEnabled) {
    return NextResponse.json({ error: "Recording not available" }, { status: 404 });
  }
  // A rewrite of an existing chunk (the larger pagehide copy of an in-flight
  // interval flush) replaces that row: it adds no row and only its byte delta.
  const rowsAfter = usage._count._all + (existingChunk ? 0 : 1);
  const bytesAfter = (usage._sum.byteSize ?? 0) - (existingChunk?.byteSize ?? 0) + byteSize;
  if (rowsAfter > MAX_CHUNKS_PER_SESSION || bytesAfter > MAX_BYTES_PER_SESSION) {
    return NextResponse.json({ ok: true, capped: true });
  }

  // Make duplicate chunk writes "larger wins". The client can have an interval
  // flush in flight when pagehide sends a final keepalive for the same index;
  // without this guard, the smaller interval response can arrive last and
  // overwrite the more complete final payload.
  const updated = await prisma.sessionRecording.updateMany({
    where: { sessionId, streamId, chunkIndex, eventCount: { lt: events.length } },
    data: { data, eventCount: events.length, byteSize },
  });

  if (updated.count === 0) {
    try {
      await prisma.sessionRecording.create({
        data: { sessionId, streamId, chunkIndex, data, eventCount: events.length, byteSize },
      });
    } catch (err) {
      const existing = await prisma.sessionRecording.findUnique({
        where: key,
        select: { eventCount: true },
      });
      if (!existing) throw err;
      if (existing.eventCount < events.length) {
        await prisma.sessionRecording.update({
          where: key,
          data: { data, eventCount: events.length, byteSize },
        });
      }
    }
  }

  return NextResponse.json({ ok: true });
});

export const GET = withErrorHandler(async (
  req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) => {
  const { sessionId } = await params;

  const session = await prisma.buyerSession.findUnique({
    where: { id: sessionId },
    select: { id: true, pageId: true },
  });
  if (!session) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  const access = await checkPageAccess(session.pageId, "view");
  if (!access.authorized) {
    const status = !access.session ? 401 : access.reason === "Page not found" ? 404 : 403;
    return NextResponse.json({ error: access.reason }, { status });
  }

  // Plan groups from chunk metadata only — no recording data loaded yet.
  const spans = await prisma.sessionRecording.groupBy({
    by: ["streamId"],
    where: { sessionId },
    _min: { createdAt: true },
    _max: { createdAt: true },
    _sum: { eventCount: true },
  });
  const groups = planReplayGroups(
    spans.map((s) => ({
      streamId: s.streamId,
      firstAt: s._min.createdAt ?? new Date(0),
      lastAt: s._max.createdAt ?? new Date(0),
      eventCount: s._sum.eventCount ?? 0,
    }))
  );

  const requested = Number.parseInt(req.nextUrl.searchParams.get("group") ?? "0", 10);
  const groupIndex = Number.isInteger(requested) && requested >= 0 && requested < groups.length
    ? requested
    : 0;
  const group = groups[groupIndex];

  const chunks = group
    ? await prisma.sessionRecording.findMany({
        where: { sessionId, streamId: { in: group.streamIds } },
        select: { streamId: true, chunkIndex: true, data: true, eventCount: true },
      })
    : [];
  // Streams in group order, chunks in index order within each stream.
  const streamOrder = new Map(group?.streamIds.map((id, i) => [id, i]) ?? []);
  chunks.sort(
    (a, b) =>
      (streamOrder.get(a.streamId) ?? 0) - (streamOrder.get(b.streamId) ?? 0) ||
      a.chunkIndex - b.chunkIndex
  );

  // Each chunk.data is a canonical JSON array string ("[...]"). Stitch them
  // into one array by dropping the outer brackets — no parse/re-stringify.
  const inner = chunks
    .map((c) => c.data.trim()) // legacy rows were stored verbatim
    .filter((d) => d.length > 2 && d.startsWith("[") && d.endsWith("]"))
    .map((d) => d.slice(1, -1))
    .join(",");
  const eventCount = chunks.reduce((n, c) => n + c.eventCount, 0);
  const groupsMeta = groups.map((g) => ({
    startedAt: g.startedAt.toISOString(),
    endedAt: g.endedAt.toISOString(),
    eventCount: g.eventCount,
  }));

  return new NextResponse(
    `{"events":[${inner}],"eventCount":${eventCount},"group":${groupIndex},"groups":${JSON.stringify(groupsMeta)}}`,
    {
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
      },
    }
  );
});
