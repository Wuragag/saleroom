import { describe, expect, it } from "vitest";
import { deriveHeroPalette, deriveRoomColors } from "../pub-room-color";
import { contrastRatio, deriveBrandRamp } from "../pub-color";
import { BACKGROUND_OPTIONS, ACCENT_COLORS, THEME_PRESETS, DEFAULT_PAGE_STYLE } from "../page-styles";
import { PRESET_COLORS } from "../color-palettes";

// Every accent a seller can end up with: presets, legacy named accents, theme
// presets, the default ink, plus the hard cases (near-white, neon, pastels).
const ACCENTS = [
  ...PRESET_COLORS,
  ...Object.values(ACCENT_COLORS),
  ...THEME_PRESETS.map((p) => p.accentColor),
  DEFAULT_PAGE_STYLE.accentColor,
  "#ffff00",
  "#ffffff",
  "#fefefe",
  "#ffd1dc",
  "#fde68a",
  "#a7f3d0",
  "#bae6fd",
  "#00ff00",
  "#00ffff",
  "#ff00ff",
  "#808080",
  "#000000",
  "#0f172a",
  "#030712",
  "not-a-color",
];
const BACKGROUNDS = BACKGROUND_OPTIONS.map((b) => b.hex);

describe("deriveHeroPalette", () => {
  for (const bg of BACKGROUNDS) {
    it(`keeps hero text AA on the band for every accent (page ${bg})`, () => {
      for (const accent of ACCENTS) {
        const p = deriveHeroPalette(accent, bg);
        for (const stop of [p.bg, p.glow]) {
          expect(contrastRatio("#ffffff", stop), `${accent} white`).toBeGreaterThanOrEqual(7);
          expect(contrastRatio(p.heading, stop), `${accent} heading`).toBeGreaterThanOrEqual(7);
          expect(contrastRatio(p.subheading, stop), `${accent} subheading`).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(p.muted, stop), `${accent} muted`).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(p.accent, stop), `${accent} eyebrow`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }

  it("is a deep tone of the accent, not plain black", () => {
    const p = deriveHeroPalette("#2563eb", "#ffffff");
    // Blue stays dominant in the band base
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.bg.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(g);
    expect(contrastRatio("#ffffff", p.bg)).toBeGreaterThanOrEqual(9);
  });

  it("darkens near-white accents enough for light text", () => {
    for (const accent of ["#ffff00", "#ffffff", "#ffd1dc"]) {
      const p = deriveHeroPalette(accent, "#ffffff");
      expect(contrastRatio("#ffffff", p.bg)).toBeGreaterThanOrEqual(9);
    }
  });

  it("separates the band from dark page backgrounds", () => {
    for (const bg of BACKGROUND_OPTIONS.filter((b) => b.dark).map((b) => b.hex)) {
      for (const accent of ["#0f172a", "#030712", "#000000", "#17171a", "#7c3aed"]) {
        const p = deriveHeroPalette(accent, bg);
        expect(contrastRatio(p.bg, bg), `${accent} on ${bg}`).toBeGreaterThanOrEqual(1.2);
        expect(p.edge).not.toBe("transparent");
      }
    }
  });

  it("has no hairline edge on light pages", () => {
    expect(deriveHeroPalette("#2563eb", "#ffffff").edge).toBe("transparent");
  });

  it("falls back for invalid input", () => {
    const p = deriveHeroPalette("nope", "also-nope");
    expect(p.bg).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("deriveRoomColors", () => {
  for (const bg of BACKGROUNDS) {
    it(`keeps tile, status and chip text AA (page ${bg})`, () => {
      for (const accent of ACCENTS) {
        const c = deriveRoomColors(accent, bg);
        expect(contrastRatio(c.onAccent, c.accentFill), `${accent} onAccent`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.onAccentMuted, c.accentFill), `${accent} onAccentMuted`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.sellerInk, c.sellerWash), `${accent} seller`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(c.buyerInk, c.buyerWash), `${accent} buyer`).toBeGreaterThanOrEqual(4.5);
        for (const [ink, wash] of [
          [c.ok, c.okWash],
          [c.warn, c.warnWash],
          [c.bad, c.badWash],
        ]) {
          expect(contrastRatio(ink, wash)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(ink, c.raise)).toBeGreaterThanOrEqual(4.5);
          // Overdue / due-soon text on the current ("up next") step
          expect(contrastRatio(ink, c.currentRow), `${accent} status on current`).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrastRatio(c.sellerInk, c.currentRow), `${accent} up-next flag`).toBeGreaterThanOrEqual(4.5);
        const body = deriveBrandRamp(accent === "not-a-color" ? "#64748b" : accent, bg).body;
        expect(contrastRatio(body, c.currentRow), `${accent} body on current`).toBeGreaterThanOrEqual(4.5);
        // Checkbox outline is a UI component: 3:1 on both row surfaces
        expect(contrastRatio(c.stepBorder, c.raise), `${accent} box`).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(c.stepBorder, c.currentRow), `${accent} box current`).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it("uses white cards on a white page and lifts cards on dark pages", () => {
    expect(deriveRoomColors("#2563eb", "#ffffff").raise).toBe("#ffffff");
    const dark = deriveRoomColors("#2563eb", "#030712");
    expect(contrastRatio(dark.raise, "#030712")).toBeGreaterThan(1.05);
  });

  it("lifts a dark accent's highlight fill off a dark page", () => {
    for (const accent of ["#0f172a", "#030712", "#000000", "#17171a"]) {
      for (const bg of ["#030712", "#0f172a"]) {
        const c = deriveRoomColors(accent, bg);
        expect(contrastRatio(c.accentFill, c.raise), `${accent} on ${bg}`).toBeGreaterThanOrEqual(1.5);
      }
    }
  });

  it("keeps the brand accent as the highlight fill when it can carry text", () => {
    expect(deriveRoomColors("#2563eb", "#ffffff").accentFill).toBe("#2563eb");
    expect(deriveRoomColors("#ffff00", "#ffffff").accentFill).toBe("#ffff00");
  });
});
