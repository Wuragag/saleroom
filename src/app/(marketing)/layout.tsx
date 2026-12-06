import type { Metadata } from "next"
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google"
import Navbar from "@/components/marketing/Navbar"
import Footer from "@/components/marketing/Footer"
import JsonLd from "@/components/marketing/JsonLd"
import { APP_NAME } from "@/lib/constants"
import { SITE_DESCRIPTION, SITE_URL, organizationJsonLd, webSiteJsonLd } from "@/lib/seo"
import "./marketing.css"

// Bricolage Grotesque sets the headings; Instrument Sans carries everything
// else. Both load here so they don't weigh down the app chrome.
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-mk-display", display: "swap" })
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-mk-body", display: "swap" })

// All marketing pages are fully static — no server-side data fetching needed.
export const dynamic = "force-static"

const TITLE = `${APP_NAME}: send the deal as one page, see who reads it`

/**
 * Site-wide SEO defaults. Pages override title/description/canonical; the
 * OpenGraph image comes from ./opengraph-image.tsx (auto-wired by Next).
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: SITE_DESCRIPTION,
  applicationName: APP_NAME,
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    title: TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
    locale: "en_US",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: SITE_DESCRIPTION },
  keywords: [
    "deal page",
    "digital sales room",
    "sales proposal software",
    "mutual action plan",
    "proposal tracking",
    "buyer engagement analytics",
    "sales enablement",
  ],
}

/**
 * Marketing visual system: cream canvas, forest-green panels, a lime accent
 * and the product in window frames. Light only; styles live in ./marketing.css.
 */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={[organizationJsonLd(), webSiteJsonLd()]} />
      <div className={`mk-root ${display.variable} ${body.variable}`}>
        <a href="#main" className="mk-skip">Skip to content</a>
        <Navbar />
        <main id="main">{children}</main>
        <Footer />
      </div>
    </>
  )
}
