import { prisma } from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { TabbedPageView } from "@/components/tabbed-page-view";
import { getBgHex, getFontStyle, getAccentColor } from "@/lib/page-styles";
import { getPubCssVars, getMaxWidth, isDarkBackground } from "@/lib/pub-theme";
import { PageShell } from "@/components/page-shell";
import { PubCover } from "@/components/pub-cover";
import { buildPageHero } from "@/components/pub-hero";
import { PubRepCard, toPubRep } from "@/components/pub-rep";
import { PubBento } from "@/components/pub-bento";
import { PubNextBar } from "@/components/pub-next-bar";
import { summarizeMap } from "@/lib/map-summary";
import { PublishedFormHydrator } from "@/components/published-form";
import { MapViewer } from "@/components/map-viewer";
import { PubFontLinks } from "@/components/pub-font-links";
import { resolveSyncedBlocks } from "@/lib/resolve-synced-blocks";
import { getTeamBrandKit } from "@/lib/brand-kit";
import { getTeamPlan, PLAN_LIMITS } from "@/lib/plan-limits";
import { parseDocJson, renderPubHtml } from "@/lib/pub-html";
import { serializeMap } from "@/lib/map-serialize";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Pencil } from "lucide-react";

/** Fixed height of the sticky preview banner (px, border included); the tab strip sticks below it. */
const PREVIEW_BANNER_H = 46;

export default async function PreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin");

  // Fetch by ID — no published filter so drafts work too
  const page = await prisma.page.findUnique({
    where: { id },
    include: {
      tabs: { orderBy: { order: "asc" } },
      user: { select: { name: true, lastName: true, email: true, avatarUrl: true } },
    },
  });

  if (!page) notFound();
  if (page.userId !== session.user.id) notFound();

  const bgHex = getBgHex(page.background);
  const fontStyle = getFontStyle(page.font);
  const accentColor = getAccentColor(page.accentColor);
  const isDark = isDarkBackground(page.background);

  // Same pipeline as /p/[slug]: synced references resolve, tabs render to
  // final HTML, and the MAP is fetched here (the public /p/[slug]/map
  // endpoint only serves published pages).
  const [tabs, mapRecord] = await Promise.all([
    Promise.all(
      page.tabs.map(async (tab) => {
        const resolved = await resolveSyncedBlocks(parseDocJson(tab.content), page.teamId);
        const { html } = renderPubHtml(resolved, { isDark, accentColor });
        return { id: tab.id, name: tab.name, html };
      })
    ),
    prisma.mutualActionPlan.findUnique({
      where: { pageId: page.id },
      include: { items: { orderBy: { order: "asc" } } },
    }),
  ]);
  const initialMap = serializeMap(mapRecord);
  const links = (() => {
    try {
      return JSON.parse(page.links ?? "[]");
    } catch {
      return [];
    }
  })();

  const maxWidth = getMaxWidth(page.layoutWidth);
  const cssVars = getPubCssVars({
    accentColor,
    background: page.background,
    font: page.font,
    headingFont: page.headingFont,
    themeRadius: page.themeRadius,
    themeDepth: page.themeDepth,
  });

  // Mirror the published page's white-label state so the preview is faithful
  let showBranding = true;
  if (page.teamId) {
    const [kit, plan] = await Promise.all([
      getTeamBrandKit(page.teamId),
      getTeamPlan(page.teamId),
    ]);
    showBranding = !(kit?.hideBranding && PLAN_LIMITS[plan].hideBranding);
  }

  // Hero elements — on the brand band, or on the cover in overlay layout
  const overlayHero = Boolean(page.coverImage) && page.coverLayout === "overlay";
  const hero = buildPageHero({
    title: page.title,
    eyebrow: page.eyebrow,
    subtitle: page.subtitle,
    logoUrl: page.logoUrl,
    heroLayout: page.heroLayout,
  });
  const rep = page.showContact ? toPubRep(page.user) : null;
  const nowIso = new Date().toISOString();
  const hasSummary = summarizeMap(initialMap, new Date(nowIso)) !== null;

  const previewBanner = (
    <div
      className="sticky top-0 z-50 w-full flex items-center justify-between gap-3 px-5 text-xs font-medium"
      style={{
        // Fixed height (border included) so the sticky tab strip can sit
        // exactly below it at every width: --pub-sticky-top below.
        height: PREVIEW_BANNER_H,
        background: isDark ? "rgba(30,20,0,0.92)" : "rgba(255,248,220,0.97)",
        borderBottom: "1px solid rgba(234,179,8,0.35)",
        backdropFilter: "blur(10px)",
        WebkitBackdropFilter: "blur(10px)",
        color: isDark ? "#fbbf24" : "#92400e",
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: "0.5rem", minWidth: 0 }}>
        <span style={{
          flexShrink: 0,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: "1.25rem",
          height: "1.25rem",
          borderRadius: "9999px",
          background: isDark ? "rgba(251,191,36,0.2)" : "rgba(234,179,8,0.2)",
          fontSize: "0.625rem",
          fontWeight: 700,
        }}>
          ◉
        </span>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          Preview mode — changes are saved automatically but this page is{" "}
          {page.published ? "published" : "not yet published"}.
        </span>
      </span>
      <Link
        href={`/editor/${page.id}`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.375rem",
          padding: "0.25rem 0.75rem",
          borderRadius: "6px",
          background: isDark ? "rgba(251,191,36,0.15)" : "rgba(234,179,8,0.18)",
          border: `1px solid ${isDark ? "rgba(251,191,36,0.3)" : "rgba(234,179,8,0.4)"}`,
          color: isDark ? "#fbbf24" : "#92400e",
          fontWeight: 600,
          textDecoration: "none",
          fontSize: "0.75rem",
          flexShrink: 0,
          whiteSpace: "nowrap",
        }}
      >
        <Pencil style={{ width: "0.75rem", height: "0.75rem" }} />
        Back to editor
      </Link>
    </div>
  );

  return (
    <>
    <PubFontLinks fontKeys={[page.font, page.headingFont]} />
    <PageShell
      bgHex={bgHex}
      fontStyle={fontStyle}
      cssVars={cssVars}
      accentColor={accentColor}
      isDark={isDark}
      maxWidth={maxWidth}
      banner={previewBanner}
      showBranding={showBranding}
      documentTheme
      // The sticky preview banner sits above the sticky tab strip
      style={{ "--pub-sticky-top": `${PREVIEW_BANNER_H}px` } as CSSProperties}
      heroLayout={page.heroLayout}
      tabPlacement={page.tabPlacement}
      coverImage={
        page.coverImage && !overlayHero ? (
          <PubCover src={page.coverImage} coverHeight={page.coverHeight} />
        ) : undefined
      }
      overlayCover={
        page.coverImage && overlayHero
          ? { src: page.coverImage, coverHeight: page.coverHeight }
          : undefined
      }
      logo={hero.logo}
      eyebrow={hero.eyebrow}
      title={hero.title}
      subtitle={hero.subtitle}
      rep={rep ? <PubRepCard rep={rep} subject={page.title} /> : undefined}
      bento={hasSummary ? <PubBento map={initialMap} nowIso={nowIso} /> : undefined}
      trailing={
        <>
          <PublishedFormHydrator pageId={page.id} accentColor={accentColor} preview />
          {hasSummary && <PubNextBar map={initialMap} nowIso={nowIso} />}
        </>
      }
    >
      <TabbedPageView
        tabs={tabs}
        links={links}
        accentColor={accentColor}
        tabPlacement={page.tabPlacement as "top" | "left"}
        after={
          // Mutual Action Plan — read-only in preview
          <MapViewer
            // keyed: RSC elements passed as props are checked like list children
            key="map"
            slug={page.slug}
            accentColor={accentColor}
            isDark={isDark}
            initialMap={initialMap}
            nowIso={nowIso}
            readOnly
          />
        }
      />
    </PageShell>
    </>
  );
}
