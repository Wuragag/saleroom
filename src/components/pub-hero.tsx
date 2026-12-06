import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import {
  PUB_TITLE_STYLE,
  PUB_LOGO_STYLE,
  PUB_EYEBROW_STYLE,
  PUB_SUBTITLE_STYLE,
} from "@/components/page-shell";

export type HeroLayout = "left" | "centered" | "compact";

export interface PageHeroParts {
  logo?: ReactNode;
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
}

export interface HeroLayoutStyles {
  layout: HeroLayout;
  logo: CSSProperties;
  eyebrow: CSSProperties;
  title: CSSProperties;
  subtitle: CSSProperties;
}

export function normalizeHeroLayout(heroLayout?: string | null): HeroLayout {
  return heroLayout === "centered" || heroLayout === "compact" ? heroLayout : "left";
}

/**
 * Per-element style overrides for the seller-chosen hero layout. Exported so
 * the editor's editable hero fields can apply the same overrides and stay
 * WYSIWYG with the published output. (Band spacing and the grid arrangement
 * live in globals.css under .pub-hero[data-layout].)
 */
export function heroLayoutStyles(heroLayout?: string | null): HeroLayoutStyles {
  const layout = normalizeHeroLayout(heroLayout);
  if (layout === "centered") {
    return {
      layout,
      logo: {},
      eyebrow: { textAlign: "center" },
      title: { textAlign: "center", marginLeft: "auto", marginRight: "auto" },
      subtitle: {
        textAlign: "center",
        marginLeft: "auto",
        marginRight: "auto",
      },
    };
  }
  if (layout === "compact") {
    return {
      layout,
      logo: { height: "24px" },
      eyebrow: { marginBottom: "12px" },
      title: { fontSize: "clamp(1.75rem, 1rem + 2.4vw, 2.75rem)", lineHeight: 1.1 },
      subtitle: { fontSize: "1rem", lineHeight: 1.5, marginTop: "12px" },
    };
  }
  return { layout, logo: {}, eyebrow: {}, title: {}, subtitle: {} };
}

/**
 * The static hero elements (logo, eyebrow, title, subtitle) shared by
 * /p/[slug], /preview/[id] and the editor's read-only view, so the three
 * surfaces can't drift. Colours come from the --pub-* vars, which the hero
 * band (.pub-on-hero) re-points at its own contrast-safe palette — so the
 * same elements work on the brand band and on an overlay cover.
 */
export function buildPageHero(opts: {
  title: string;
  eyebrow?: string | null;
  subtitle?: string | null;
  logoUrl?: string | null;
  heroLayout?: string | null;
}): PageHeroParts {
  const { title, eyebrow, subtitle, logoUrl } = opts;
  const ls = heroLayoutStyles(opts.heroLayout);
  return {
    logo: logoUrl ? (
      <Image
        src={logoUrl}
        alt="Logo"
        width={180}
        height={36}
        style={{ ...PUB_LOGO_STYLE, ...ls.logo }}
      />
    ) : undefined,
    eyebrow: eyebrow ? (
      <span style={{ ...PUB_EYEBROW_STYLE, ...ls.eyebrow }}>{eyebrow}</span>
    ) : undefined,
    title: (
      <h1 className="pub-title" style={{ ...PUB_TITLE_STYLE, ...ls.title }}>
        {title}
      </h1>
    ),
    subtitle: subtitle ? (
      <p style={{ ...PUB_SUBTITLE_STYLE, ...ls.subtitle }}>{subtitle}</p>
    ) : undefined,
  };
}
