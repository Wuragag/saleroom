import { ImageResponse } from "next/og"
import { APP_NAME } from "@/lib/constants"

export const alt = `${APP_NAME}: send the deal as one page, see who reads it`
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

/**
 * Social card (OpenGraph + Twitter) in the site's look: a forest-green
 * panel, the headline with its lime second line, and the brand mark.
 * Bricolage Grotesque (TrueType) is fetched from Google Fonts at build time;
 * the renderer's default sans is the fallback.
 */
async function loadFont(): Promise<ArrayBuffer | null> {
  try {
    // Satori reads TTF/OTF/WOFF but not WOFF2. Google serves TrueType to
    // clients that don't advertise a modern browser UA.
    const css = await fetch("https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600&display=swap", {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; og-image)" },
    }).then((r) => r.text())
    const url = css.match(/src: url\((https:[^)]+\.ttf)\)/)?.[1]
    if (!url) return null
    const res = await fetch(url)
    if (!res.ok) return null
    return await res.arrayBuffer()
  } catch {
    return null
  }
}

const FOREST = "#0C3B2E"
const FOREST_DEEP = "#072A20"
const LIME = "#C6F36B"
const ON_DARK = "#F3F6EF"

export default async function Image() {
  const font = await loadFont()
  const family = font ? "Bricolage Grotesque" : "sans-serif"
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: `linear-gradient(160deg, #11503E 0%, ${FOREST} 45%, ${FOREST_DEEP} 100%)`,
          color: ON_DARK,
          fontFamily: family,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", fontSize: 38, letterSpacing: -1 }}>
          <div style={{ display: "flex", width: 56, height: 56, borderRadius: 16, background: LIME, marginRight: 18, alignItems: "center", justifyContent: "center" }}>
            <div style={{ display: "flex", width: 34, height: 8, borderRadius: 4, background: FOREST, transform: "rotate(-45deg)" }} />
          </div>
          {APP_NAME}
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 86, lineHeight: 1.04, letterSpacing: -3 }}>
          <span>Send the deal as one page.</span>
          <span style={{ color: LIME }}>See who reads it.</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: "rgba(243,246,239,0.78)" }}>
          <span>Deal pages with buyer analytics</span>
          <span>Free · $79 a month for the whole team</span>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: font ? [{ name: "Bricolage Grotesque", data: font, style: "normal", weight: 600 }] : undefined,
    },
  )
}
