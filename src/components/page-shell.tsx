import type { CSSProperties, ReactNode } from "react";
import { getAccentGradients, PUB_WIDE_WIDTH } from "@/lib/pub-theme";
import { APP_NAME } from "@/lib/constants";
import { PubCoverBackdrop, coverMinHeight } from "@/components/pub-cover";

/** Rail width + gap of the left tab placement (tabbed-page-view.tsx, editor). */
const LEFT_RAIL_SPACE = "216px";

interface PageShellProps {
  bgHex: string;
  fontStyle: CSSProperties;
  cssVars: CSSProperties;
  accentColor: string;
  isDark: boolean;
  /** Reading-column width (layoutWidth: narrow/default/wide). */
  maxWidth: string;
  /** Full-width strip above everything (e.g. preview banner) */
  banner?: ReactNode;
  /** "Standard" cover strip rendered above the hero band (PubCover, or the
   *  editor's cover editor). */
  coverImage?: ReactNode;
  /** Whether a standard cover image is actually shown (the editor always
   *  fills `coverImage` with its upload affordance). Defaults to !!coverImage. */
  hasCover?: boolean;
  /** "Title on cover" layout: the cover image becomes the band background. */
  overlayCover?: { src: string; coverHeight?: string | null };
  /** Seller-chosen hero arrangement: left (default), centered, compact. */
  heroLayout?: string | null;
  /** Chip row at the top of the band (e.g. "Prepared for Dana · Acme"). */
  personalization?: ReactNode;
  /** Logo slot, rendered above the eyebrow */
  logo?: ReactNode;
  /** Small uppercase label above the title (hero eyebrow) */
  eyebrow?: ReactNode;
  /** Page title slot (h1.pub-title on published pages, editable in the editor). */
  title?: ReactNode;
  /** Hero subtitle rendered under the title */
  subtitle?: ReactNode;
  /** Rep card on the right of the band (below the text on phones). */
  rep?: ReactNode;
  /** "Deal at a glance" bento overlapping the bottom of the band. */
  bento?: ReactNode;
  /** Tab placement — the left rail widens the body container by its own width. */
  tabPlacement?: string | null;
  children: ReactNode;
  /** Rendered after the footer (trackers, hydrators, pickers) */
  trailing?: ReactNode;
  /** Extra styles merged onto <main> (e.g. --page-accent in the editor) */
  style?: CSSProperties;
  /** "Powered by" footer badge; hidden for plans with white-label branding */
  showBranding?: boolean;
  /** Entrance motion for the hero/bento (off in the editor). */
  motion?: boolean;
  /**
   * Paint the page background on <html> too (overscroll, rubber-banding) and
   * set color-scheme so native controls/scrollbars match a dark page. Only
   * for the buyer-facing routes — the editor keeps the app chrome behind it.
   */
  documentTheme?: boolean;
}

/**
 * Shared published-page shell — the "deal room" layout: a full-bleed brand
 * hero band (logo, eyebrow, title, subtitle, rep card) on a wide container,
 * an optional bento summary lifted over its bottom edge, then the readable
 * content column and footer. Used by /p/[slug], /preview/[id] and the
 * WYSIWYG editor so all three look identical; the band re-points the
 * --pub-* text vars (.pub-on-hero) so editable hero fields inherit
 * contrast-safe colours automatically.
 */
export function PageShell({
  bgHex,
  fontStyle,
  cssVars,
  accentColor,
  isDark,
  maxWidth,
  banner,
  coverImage,
  hasCover,
  overlayCover,
  heroLayout,
  personalization,
  logo,
  eyebrow,
  title,
  subtitle,
  rep,
  bento,
  tabPlacement,
  children,
  trailing,
  style,
  showBranding = true,
  motion = true,
  documentTheme = false,
}: PageShellProps) {
  const layout = heroLayout === "centered" || heroLayout === "compact" ? heroLayout : "left";
  const coverMode = overlayCover ? "overlay" : (hasCover ?? Boolean(coverImage)) ? "standard" : "none";
  const bodyWidth = tabPlacement === "left" ? `calc(${maxWidth} + ${LEFT_RAIL_SPACE})` : maxWidth;
  return (
    <main
      className="pub-room min-h-screen w-full relative"
      data-motion={motion ? undefined : "off"}
      data-dark={isDark ? "" : undefined}
      style={
        {
          backgroundColor: bgHex,
          ...fontStyle,
          ...cssVars,
          "--pub-col": maxWidth,
          "--pub-wide": PUB_WIDE_WIDTH,
          ...style,
        } as CSSProperties
      }
    >
      {documentTheme && (
        // bgHex comes from BACKGROUND_OPTIONS (validated key → hex), never user input
        <style
          dangerouslySetInnerHTML={{
            __html: `html{background-color:${bgHex};color-scheme:${isDark ? "dark" : "light"}}`,
          }}
        />
      )}
      {banner}

      {!overlayCover && coverImage}

      {/* Radial gradient depth accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{ background: getAccentGradients(accentColor, isDark) }}
      />

      {/* ── Brand hero band ── */}
      <header
        className="pub-hero"
        data-layout={layout}
        data-cover={coverMode}
        data-bento={bento ? "" : undefined}
        data-plate={isDark ? undefined : ""}
        style={
          overlayCover
            ? ({ "--pub-cover-h": `${coverMinHeight(overlayCover.coverHeight)}px` } as CSSProperties)
            : undefined
        }
      >
        {overlayCover && <PubCoverBackdrop src={overlayCover.src} />}
        <div className="pub-wrap pub-hero-inner">
          {personalization && <div className="pub-hero-top pub-on-hero">{personalization}</div>}
          <div className="pub-hero-grid" data-rep={rep ? "" : undefined}>
            <div className="pub-hero-text pub-on-hero">
              {logo && <div className="pub-hero-logo">{logo}</div>}
              {eyebrow}
              {title}
              {subtitle}
            </div>
            {rep}
          </div>
        </div>
      </header>

      {bento && <div className="pub-wrap pub-bento-wrap">{bento}</div>}

      {/* ── Reading column ── */}
      <div className="pub-body relative z-10 mx-auto px-6" style={{ maxWidth: bodyWidth }}>
        {children}
      </div>

      {/* ── Footer ── */}
      <footer
        className="relative z-10 py-10 text-center"
        style={{ borderTop: "1px solid var(--pub-header-border)" }}
      >
        {showBranding && (
          // The badge is the product's growth loop: every shared page links
          // back to the marketing site (utm-tagged so signups attribute).
          <a
            href="/?utm_source=powered_by&utm_medium=shared_page"
            target="_blank"
            rel="noopener"
            className="pub-powered-by select-none"
            style={{
              fontFamily: "var(--font-dm-sans, sans-serif)",
              fontSize: "0.6875rem",
              fontWeight: 500,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "var(--pub-muted-color)",
            }}
          >
            Powered by {APP_NAME}
          </a>
        )}
        {/* Transparency link is not part of branding: it stays on white-label pages too. */}
        <a
          href="/legal/privacy#buyers"
          target="_blank"
          rel="noopener"
          className="select-none"
          style={{
            display: "inline-block",
            marginLeft: showBranding ? "1.25rem" : 0,
            fontFamily: "var(--font-dm-sans, sans-serif)",
            fontSize: "0.6875rem",
            fontWeight: 500,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "var(--pub-muted-color)",
          }}
        >
          Privacy
        </a>
      </footer>

      {trailing}
    </main>
  );
}

/** Published page title styles — shared between the h1 and the editor's editable title */
export const PUB_TITLE_STYLE: CSSProperties = {
  // Heading font when a pairing is set (Design → Typography), else body font
  fontFamily: "var(--pub-font-heading, var(--pub-font-body, inherit))",
  fontSize: "clamp(2.25rem, 1.25rem + 3.2vw, 3.75rem)",
  fontWeight: "var(--pub-title-weight, 600)" as CSSProperties["fontWeight"],
  letterSpacing: "-0.025em",
  lineHeight: 1.06,
  color: "var(--pub-heading-color)",
  maxWidth: "18em",
  overflowWrap: "break-word",
  textWrap: "balance",
  marginBottom: 0,
  marginTop: 0,
};

/** Hero eyebrow — small uppercase brand label above the title */
export const PUB_EYEBROW_STYLE: CSSProperties = {
  fontFamily: "var(--pub-font-body, inherit)",
  fontSize: "0.8125rem",
  fontWeight: 600,
  lineHeight: "20px",
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: "var(--pub-accent-safe, var(--pub-accent))",
  marginBottom: "16px",
  display: "block",
  overflowWrap: "break-word",
};

/** Hero subtitle under the title */
export const PUB_SUBTITLE_STYLE: CSSProperties = {
  fontFamily: "var(--pub-font-body, inherit)",
  fontSize: "1.125rem",
  fontWeight: 400,
  lineHeight: 1.56,
  color: "var(--pub-subheading-color)",
  maxWidth: "36rem",
  marginTop: "20px",
  marginBottom: 0,
  overflowWrap: "break-word",
};

/** Published logo image styles (the band's .pub-hero-logo wrapper spaces it) */
export const PUB_LOGO_STYLE: CSSProperties = {
  height: "32px",
  width: "auto",
  maxWidth: "100%",
  objectFit: "contain",
  display: "block",
};
