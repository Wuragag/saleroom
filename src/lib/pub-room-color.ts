/**
 * Colour derivations for the "deal room" layout of the buyer-facing published
 * page: the brand hero band, the raised surfaces that sit on and below it
 * (rep card, bento tiles), status colours for the mutual action plan, and the
 * seller/buyer owner chips.
 *
 * Everything derives from the seller's two choices (accent + page
 * background) via the contrast helpers in pub-color.ts, so every accent —
 * including near-white ones like #ffff00 or #ffffff — stays readable. Pure and
 * unit-tested (src/lib/__tests__/pub-room-color.test.ts). Like pub-color.ts
 * these are derivations of user brand data, not app-chrome tokens, so the file
 * is allowlisted in scripts/check-design-tokens.mjs.
 */

import {
  accentInk,
  contrastRatio,
  deriveBrandRamp,
  ensureContrast,
  hexAlpha,
  hexToRgb,
  isDarkColor,
  mix,
  relativeLuminance,
} from "./pub-color";

const FALLBACK_ACCENT = "#64748b";
const WHITE = "#ffffff";
const BLACK = "#000000";
/** Near-black ink the accent is pulled toward for the hero band. */
const HERO_INK = "#05070b";
/** Share of the accent kept in the band base before contrast guarding. */
const HERO_ACCENT_SHARE = 0.38;
/** The band base must give plain white at least this much contrast. */
const HERO_MIN_WHITE_CONTRAST = 9;
/** …and the lightest point of the band gradient at least this much. */
const HERO_MIN_GLOW_CONTRAST = 7;
/** On dark pages the band must still read as a separate surface. */
const HERO_MIN_SEPARATION = 1.25;

/** Text colours guaranteed on the hero band. Solid hex unless noted. */
export interface HeroPalette {
  /** Band base colour (left/top of the gradient). */
  bg: string;
  /** Band gradient end colour (lightest region of the band). */
  glow: string;
  /** Title — ≥ 7:1 against both bg and glow. */
  heading: string;
  /** Subtitle — ≥ 4.5:1 against both. */
  subheading: string;
  /** Secondary text (labels, meta) — ≥ 4.5:1 against both. */
  muted: string;
  /** Accent-tinted text on the band (eyebrow) — ≥ 4.5:1 against both. */
  accent: string;
  /** Hairlines on the band (rgba). */
  divider: string;
  /** Soft chip fill on the band (rgba). */
  chip: string;
  /** Bottom edge of the band — a hairline on dark pages, else transparent. */
  edge: string;
}

function validHex(hex: string, fallback: string): string {
  return hexToRgb(hex) ? hex : fallback;
}

/** Repeatedly mix `color` toward `toward` (10% steps) until `ok(color)`. */
function nudge(color: string, toward: string, ok: (c: string) => boolean, step = 0.1): string {
  let c = color;
  for (let i = 0; i < 60 && !ok(c); i++) c = mix(c, toward, 1 - step);
  return c;
}

/** The lighter of two colours (the harder background for light text). */
function lighter(a: string, b: string): string {
  return relativeLuminance(a) >= relativeLuminance(b) ? a : b;
}

/**
 * Deep brand tone for the full-bleed hero band behind the title. The accent
 * is mixed toward near-black ink and then darkened until plain white clears
 * 9:1, so light text passes WCAG AA for every accent — a pale yellow or a
 * white brand colour still produces a dark, recognisably tinted band. On
 * dark page backgrounds the band is lifted just enough to read as its own
 * surface (while keeping white text ≥ 7:1).
 */
export function deriveHeroPalette(accentHex: string, pageBgHex: string): HeroPalette {
  const accent = validHex(accentHex, FALLBACK_ACCENT);
  const pageBg = validHex(pageBgHex, WHITE);
  const darkPage = isDarkColor(pageBg);

  let bg = nudge(
    mix(accent, HERO_INK, HERO_ACCENT_SHARE),
    BLACK,
    (c) => contrastRatio(WHITE, c) >= HERO_MIN_WHITE_CONTRAST
  );

  if (darkPage && contrastRatio(bg, pageBg) < HERO_MIN_SEPARATION) {
    // Lift toward the accent first (keeps the brand tint), then toward white.
    for (const toward of [accent, WHITE]) {
      let c = bg;
      for (let i = 0; i < 30; i++) {
        const next = mix(c, toward, 0.96);
        if (contrastRatio(WHITE, next) < HERO_MIN_GLOW_CONTRAST) break;
        c = next;
        if (contrastRatio(c, pageBg) >= HERO_MIN_SEPARATION) break;
      }
      bg = c;
      if (contrastRatio(bg, pageBg) >= HERO_MIN_SEPARATION) break;
    }
  }

  // Gradient end: a stronger dose of the accent, capped so white stays ≥ 7:1.
  let glowShare = 0.34;
  let glow = mix(accent, bg, glowShare);
  while (glowShare > 0 && contrastRatio(WHITE, glow) < HERO_MIN_GLOW_CONTRAST) {
    glowShare = Math.max(0, glowShare - 0.02);
    glow = mix(accent, bg, glowShare);
  }

  // Guard text against whichever stop is lighter, so it holds anywhere.
  const worst = lighter(bg, glow);
  const guard = (fg: string, min: number) => {
    const c = ensureContrast(fg, worst, min);
    // ensureContrast measures against one stop; re-check the other.
    return contrastRatio(c, bg) >= min && contrastRatio(c, glow) >= min ? c : WHITE;
  };

  return {
    bg,
    glow,
    heading: guard(mix(WHITE, accent, 0.94), 7),
    subheading: guard(mix(WHITE, worst, 0.84), 4.5),
    muted: guard(mix(WHITE, worst, 0.7), 4.5),
    accent: guard(mix(accent, WHITE, 0.5), 4.5),
    divider: hexAlpha(WHITE, 0.14),
    chip: hexAlpha(WHITE, 0.1),
    edge: darkPage ? hexAlpha(WHITE, 0.08) : "transparent",
  };
}

/** Raised surfaces, status and owner colours for the deal-room components. */
export interface RoomColors {
  /** Card surface (rep card, bento tiles, plan list) — solid. */
  raise: string;
  /** Solid accent fill for the highlighted tile / primary buttons. */
  accentFill: string;
  /** Text on accentFill — ≥ 4.5:1 (or the best possible extreme). */
  onAccent: string;
  /** Secondary text on accentFill — ≥ 4.5:1 where onAccent allows it. */
  onAccentMuted: string;
  /** Hairline around accentFill when it barely differs from the surface. */
  accentFillEdge: string;
  ok: string;
  okWash: string;
  warn: string;
  warnWash: string;
  bad: string;
  badWash: string;
  /** Seller owner chip (accent-tinted). */
  sellerWash: string;
  sellerInk: string;
  /** Buyer owner chip (warm neutral, distinct from any accent). */
  buyerWash: string;
  buyerInk: string;
  /** Tint behind the plan's current ("up next") step — status, flag and
   *  owner text are guarded against it too. */
  currentRow: string;
  /** Plan checkbox border — ≥ 3:1 (UI component) on raise and currentRow. */
  stepBorder: string;
}

/** Nudges `ink` until it clears `min` against every background in `bgs`.
 *  The backgrounds share a lightness side, so the nudges converge. */
function guardAll(ink: string, bgs: string[], min: number): string {
  let out = ink;
  for (let pass = 0; pass < 4; pass++) {
    const weak = bgs.find((b) => contrastRatio(out, b) < min);
    if (!weak) return out;
    out = ensureContrast(out, weak, min);
  }
  return out;
}

/**
 * Deal-room surface and status colours. Status text (done / due soon /
 * overdue) and owner-chip text are guarded to ≥ 4.5:1 against their own wash
 * AND the raised surface they sit on.
 */
export function deriveRoomColors(accentHex: string, pageBgHex: string): RoomColors {
  const accent = validHex(accentHex, FALLBACK_ACCENT);
  const bg = validHex(pageBgHex, WHITE);
  const dark = isDarkColor(bg);

  const raise = dark
    ? mix(WHITE, bg, 0.05)
    : bg.toLowerCase() === WHITE
      ? WHITE
      : mix(WHITE, bg, 0.6);

  // Highlight fill: the accent itself when some ink clears 4.5:1 on it,
  // otherwise darkened until white does (mid-tone accents).
  const inkOk = (c: string) =>
    contrastRatio(WHITE, c) >= 4.5 || contrastRatio("#17171a", c) >= 4.5;
  let accentFill = inkOk(accent)
    ? accent
    : nudge(accent, BLACK, (c) => contrastRatio(WHITE, c) >= 4.5);
  // A dark accent on a dark page would vanish into the cards: highlight
  // with a light tint of it instead (dark ink on top).
  if (dark && contrastRatio(accentFill, raise) < 1.5) accentFill = mix(accent, WHITE, 0.12);
  const onAccent = accentInk(accentFill);
  const onAccentMuted = (() => {
    const c = ensureContrast(mix(onAccent, accentFill, 0.78), accentFill, 4.5);
    return contrastRatio(c, accentFill) >= 4.5 ? c : onAccent;
  })();

  const accentFillEdge =
    contrastRatio(accentFill, raise) < 1.5 ? hexAlpha(dark ? WHITE : BLACK, 0.14) : "transparent";

  const sellerWash = mix(accent, raise, dark ? 0.2 : 0.1);
  // Current-step tint: 70% seller wash on raise, eased back until the page's
  // body text (step meta, dates) still clears 4.5:1 on it.
  const body = deriveBrandRamp(accent, bg).body;
  let currentRow = mix(sellerWash, raise, 0.7);
  for (let w = 0.6; w >= 0 && contrastRatio(body, currentRow) < 4.5; w -= 0.1) {
    currentRow = mix(sellerWash, raise, w);
  }

  const status = (lightInk: string, darkInk: string) => {
    const base = dark ? darkInk : lightInk;
    const wash = mix(base, raise, dark ? 0.16 : 0.1);
    // Status text sits on its wash, the bare surface and the current-step
    // tint (the step that is overdue is usually the current one).
    return { ink: guardAll(base, [wash, raise, currentRow], 4.5), wash };
  };
  const ok = status("#15803d", "#4ade80");
  const warn = status("#9a5800", "#fbbf24");
  const bad = status("#b42318", "#f87171");

  // Seller ink is also the "Up next" flag on the current-step tint.
  const sellerInk = guardAll(accent, [sellerWash, currentRow], 4.5);
  const buyerWash = mix("#c28a55", raise, dark ? 0.22 : 0.16);
  const buyerInk = ensureContrast(dark ? "#e6c7a6" : "#6a4524", buyerWash, 4.5);
  const stepBorder = guardAll(mix(dark ? WHITE : BLACK, raise, 0.42), [raise, currentRow], 3);

  return {
    raise,
    accentFill,
    onAccent,
    onAccentMuted,
    accentFillEdge,
    ok: ok.ink,
    okWash: ok.wash,
    warn: warn.ink,
    warnWash: warn.wash,
    bad: bad.ink,
    badWash: bad.wash,
    sellerWash,
    sellerInk,
    buyerWash,
    buyerInk,
    currentRow,
    stepBorder,
  };
}
