import { cache } from "react";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { APP_NAME } from "@/lib/constants";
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
import { AnalyticsTracker } from "@/components/analytics-tracker";
import { PublishedFormHydrator } from "@/components/published-form";
import { BuyerPrivacyNotice } from "@/components/buyer-privacy-notice";
import { BuyerAnalyticsTracker } from "@/components/buyer-analytics-tracker";
import { MapViewer } from "@/components/map-viewer";
import { PubFontLinks } from "@/components/pub-font-links";
import { resolveSyncedBlocks } from "@/lib/resolve-synced-blocks";
import { getTeamBrandKit } from "@/lib/brand-kit";
import { getTeamPlan, PLAN_LIMITS } from "@/lib/plan-limits";
import { parseDocJson, renderPubHtml } from "@/lib/pub-html";
import { serializeMap } from "@/lib/map-serialize";
import { buyerGateState } from "@/lib/page-gate";

// This route renders per request: it reads cookies (ref + password tokens)
// and search params, which opt Next out of static caching regardless of
// `revalidate`. The hint is kept so ISR kicks back in at 60s should those
// reads ever move to middleware. Analytics tracking is client-side for the
// same reason.
export const revalidate = 60;

// Shared by generateMetadata and the page body — cache() dedupes the query
// within a single request.
const getPublishedPage = cache((slug: string) =>
  prisma.page.findFirst({
    where: { slug, published: true },
    include: {
      tabs: { orderBy: { order: "asc" } },
      // The rep card ("Your contact") shows the page owner.
      user: { select: { name: true, lastName: true, email: true, avatarUrl: true } },
    },
  })
);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublishedPage(slug);
  if (!page) return {};

  // Deal pages are share-by-link — keep them out of search indexes.
  const robots = { index: false, follow: false };

  // Gated pages must not leak their title/subtitle in previews — a declined
  // gate or any link-unfurling bot (Slack, mail scanners) would see it.
  if (page.password || page.requireEmail) {
    const title = "Private page";
    const description = page.password
      ? `This page is password-protected. Shared via ${APP_NAME}.`
      : `A page was shared with you via ${APP_NAME}.`;
    return {
      title,
      description,
      robots,
      openGraph: { title, description, type: "website", siteName: APP_NAME },
      twitter: { card: "summary_large_image", title, description },
    };
  }

  const description =
    page.subtitle || page.eyebrow || `A page shared with you via ${APP_NAME}`;
  return {
    title: page.title,
    description,
    robots,
    openGraph: {
      title: page.title,
      description,
      type: "website",
      siteName: APP_NAME,
    },
    twitter: { card: "summary_large_image", title: page.title, description },
  };
}

export default async function PublishedPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ name?: string; company?: string; ref?: string }>;
}) {
  const { slug } = await params;
  const resolvedSearchParams = await searchParams;
  const page = await getPublishedPage(slug);

  if (!page) notFound();

  // ── Ref token tracking ──
  // A `?ref=` request never reaches this component: middleware redirects it
  // to /api/ref first (see src/middleware.ts), which validates the token,
  // sets the tracking cookie, and redirects back here without the query
  // param. That's more reliable than redirecting from inside this ISR-cached
  // page — a searchParams-conditional redirect() here didn't consistently
  // take effect once `revalidate` was in play.

  // Gate state. The ref cookie (set by /api/ref or the email gate) only
  // counts when it is a real PageContact token for this page — a cookie of
  // the right name with any value must not open the gate. The password
  // cookie is an expiring HMAC (see src/lib/page-gate.ts).
  const cookieStore = await cookies();
  const gate = await buyerGateState(page, cookieStore);
  const refToken = gate.refToken;

  // ── Email gate ──
  if (!gate.emailOk) {
    // No valid ref → show email gate, themed like the page behind it
    const { EmailGate } = await import("@/components/email-gate");
    return (
      <EmailGate
        pageId={page.id}
        slug={page.slug}
        pageStyle={{
          accentColor: page.accentColor,
          background: page.background,
          font: page.font,
          headingFont: page.headingFont,
          themeRadius: page.themeRadius,
          themeDepth: page.themeDepth,
          logoUrl: page.logoUrl,
        }}
      />
    );
  }

  // ── Password gate ──
  if (!gate.passwordOk) {
    redirect(`/p/${page.slug}/password`);
  }

  const bgHex = getBgHex(page.background);
  const fontStyle = getFontStyle(page.font);
  const accentColor = getAccentColor(page.accentColor);
  const isDark = isDarkBackground(page.background);

  // Every tab is rendered to final HTML here (synced blocks resolved, unknown
  // block types dropped, sanitized) so the buyer bundle carries no editor
  // schema and nothing re-renders on hydration. The Mutual Action Plan loads
  // alongside so the buyer never sees a loading skeleton.
  const [tabs, mapRecord] = await Promise.all([
    Promise.all(
      page.tabs.map(async (tab) => {
        const resolved = await resolveSyncedBlocks(parseDocJson(tab.content), page.teamId);
        const { html, dropped } = renderPubHtml(resolved, { isDark, accentColor });
        if (dropped.length > 0) {
          console.warn(
            `[p/${page.slug}] tab "${tab.name}" contains block types this build can't render (dropped): ${dropped.join(", ")}`
          );
        }
        return { id: tab.id, name: tab.name, html };
      })
    ),
    prisma.mutualActionPlan.findUnique({
      where: { pageId: page.id },
      include: { items: { orderBy: { order: "asc" } } },
    }),
  ]);

  const links = (() => { try { return JSON.parse(page.links ?? "[]"); } catch { return []; } })();

  // Respect the page's layout width setting
  const maxWidth = getMaxWidth(page.layoutWidth);

  // Personalization params — sanitize to prevent social-engineering phishing
  // (React auto-escapes HTML, but we still limit length and strip suspicious content)
  const sanitizeParam = (val: string | undefined, maxLen: number): string | null => {
    if (!val) return null;
    const cleaned = val.trim().slice(0, maxLen).replace(/[<>]/g, "");
    return cleaned || null;
  };
  const personName = sanitizeParam(resolvedSearchParams.name, 60);
  const personCompany = sanitizeParam(resolvedSearchParams.company, 80);

  // Theme CSS variables — consumed by .pub-content CSS in globals.css
  const cssVars = getPubCssVars({
    accentColor,
    background: page.background,
    font: page.font,
    headingFont: page.headingFont,
    themeRadius: page.themeRadius,
    themeDepth: page.themeDepth,
  });

  // White-label: hide the "Powered by" badge when the team's brand kit asks
  // for it AND the plan allows it (server-enforced, so a downgrade re-shows
  // the badge within the ISR window).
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
  // Seller can switch the rep card off (Design → Hero → Contact card).
  const rep = page.showContact ? toPubRep(page.user) : null;

  // Deal-at-a-glance: derived from the plan server-side (same "now" is
  // handed to the client components so hydration matches).
  const initialMap = serializeMap(mapRecord);
  const nowIso = new Date().toISOString();
  const hasSummary = summarizeMap(initialMap, new Date(nowIso)) !== null;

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
      showBranding={showBranding}
      documentTheme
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
      personalization={
        personName ? (
          <p className="pub-hero-chip" style={{ margin: 0 }}>
            <span className="sr-mask">
              Prepared for <strong>{personName}</strong>
              {personCompany ? ` · ${personCompany}` : ""}
            </span>
          </p>
        ) : undefined
      }
      logo={hero.logo}
      eyebrow={hero.eyebrow}
      title={hero.title}
      subtitle={hero.subtitle}
      rep={rep ? <PubRepCard rep={rep} subject={page.title} /> : undefined}
      bento={hasSummary ? <PubBento map={initialMap} nowIso={nowIso} /> : undefined}
      trailing={
        <>
          <AnalyticsTracker pageId={page.id} />
          <BuyerAnalyticsTracker
            pageId={page.id}
            initialTabId={tabs[0]?.id}
            initialTabName={tabs[0]?.name}
            refToken={refToken ?? undefined}
            recordingEnabled={page.recordingEnabled}
          />
          <PublishedFormHydrator pageId={page.id} accentColor={accentColor} />
          <BuyerPrivacyNotice pageId={page.id} recordingEnabled={page.recordingEnabled} accentColor={accentColor} />
          {hasSummary && <PubNextBar map={initialMap} nowIso={nowIso} />}
        </>
      }
    >
      {/* Tabs + content; the Mutual Action Plan sits in the content column
          (server-rendered, buyer items toggle live) */}
      <TabbedPageView
        tabs={tabs}
        links={links}
        accentColor={accentColor}
        tabPlacement={page.tabPlacement as "top" | "left"}
        after={
          <MapViewer
            // keyed: RSC elements passed as props are checked like list children
            key="map"
            slug={slug}
            accentColor={accentColor}
            isDark={isDark}
            initialMap={initialMap}
            nowIso={nowIso}
          />
        }
      />
    </PageShell>
    </>
  );
}
