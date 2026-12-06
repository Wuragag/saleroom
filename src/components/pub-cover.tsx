import type { CSSProperties } from "react";
import NextImage from "next/image";
import { getCoverHeight } from "@/lib/pub-theme";

interface PubCoverProps {
  src: string;
  coverHeight?: string | null;
}

/**
 * Published-page cover image in the "standard" layout: a full-bleed strip
 * above the brand hero band. Shared by /p/[slug], /preview/[id] and the
 * editor's read-only mode, with the seller-chosen height scale.
 */
export function PubCover({ src, coverHeight }: PubCoverProps) {
  const height = getCoverHeight(coverHeight, "standard");
  return (
    <div
      className="pub-cover relative z-10 w-full"
      style={{ "--pub-cover-h": `${height}px` } as CSSProperties}
    >
      <NextImage src={src} alt="" fill sizes="100vw" priority style={{ objectFit: "cover" }} />
    </div>
  );
}

/**
 * "Title on cover" (overlay) layout: the cover image becomes the hero
 * band's background, under a scrim strong enough for the band's light text.
 * Rendered by PageShell inside the band; the band takes its min-height from
 * `coverMinHeight`.
 */
export function PubCoverBackdrop({ src }: { src: string }) {
  return (
    <div aria-hidden="true" className="pub-hero-backdrop">
      <NextImage src={src} alt="" fill sizes="100vw" priority style={{ objectFit: "cover" }} />
      <div className="pub-hero-scrim" />
    </div>
  );
}

/** Overlay-band min height (px) for the seller's cover-height choice. */
export function coverMinHeight(coverHeight?: string | null): number {
  return getCoverHeight(coverHeight, "overlay");
}
