import { ImageResponse } from "next/og"
import { APP_NAME } from "@/lib/constants"

export const alt = `${APP_NAME}: your buyer gets the page, you keep the copy`
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

/**
 * Social card (OpenGraph + Twitter) in the site's "two copies" look: a form
 * bar, the headline with its carbon-blue second line, and a canary strip for
 * the seller's copy. Archivo Narrow (TrueType) is fetched from Google Fonts
 * at build time; the renderer's default sans is the fallback.
 */
async function loadFont(): Promise<ArrayBuffer | null> {
  try {
    // Satori reads TTF/OTF/WOFF but not WOFF2. Google serves TrueType to
    // clients that don't advertise a modern browser UA.
    const css = await fetch("https://fonts.googleapis.com/css2?family=Archivo+Narrow:wght@700&display=swap", {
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

const INK = "#141414"
const CARBON = "#2B3A8C"
const CANARY = "#FFF1A8"

export default async function Image() {
  const font = await loadFont()
  const family = font ? "Archivo Narrow" : "sans-serif"
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#FFFFFF", color: INK, fontFamily: family }}>
        <div style={{ display: "flex", flexDirection: "column", padding: "56px 64px 0", flex: 1 }}>
          <div style={{ display: "flex", borderTop: `6px solid ${INK}`, borderBottom: `2px solid ${INK}`, fontSize: 24, padding: "10px 0" }}>
            <span style={{ width: 240 }}>{APP_NAME}</span>
            <span style={{ flex: 1, borderLeft: `2px solid ${INK}`, paddingLeft: 18 }}>Deal page, in two copies</span>
            <span style={{ color: "#474747" }}>dealbeam.com</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 104, lineHeight: 0.96, letterSpacing: -1, marginTop: 64 }}>
            <span>Your buyer gets the page.</span>
            <span style={{ color: CARBON }}>You keep the copy.</span>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", background: CANARY, borderTop: `2px solid ${INK}`, padding: "22px 64px", fontSize: 26, color: CARBON }}>
          <span>Copy 2 · Who read which part, for how long</span>
          <span>Free · $79 a month for the whole team</span>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: font ? [{ name: "Archivo Narrow", data: font, style: "normal", weight: 700 }] : undefined,
    },
  )
}
