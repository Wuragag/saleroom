import type { Metadata } from "next"
import { Archivo, Courier_Prime } from "next/font/google"
import Navbar from "@/components/marketing/Navbar"
import Footer from "@/components/marketing/Footer"
import JsonLd from "@/components/marketing/JsonLd"
import { APP_NAME } from "@/lib/constants"
import { SITE_DESCRIPTION, SITE_URL, organizationJsonLd, webSiteJsonLd } from "@/lib/seo"
import "./marketing.css"

// Archivo carries all structure (variable width: condensed for display,
// normal for prose). Courier Prime appears only for values "typed into the
// form". Both load here so they don't weigh down the app chrome.
const sans = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-mk-sans",
  display: "swap",
})
const typed = Courier_Prime({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-mk-typed",
  display: "swap",
})

// All marketing pages are fully static — no server-side data fetching needed.
export const dynamic = "force-static"

const TITLE = `${APP_NAME}: your buyer gets the page, you keep the copy`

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
 * Marketing visual system ("two copies"): white paper, canary seller's copy,
 * carbon-blue print. Light only; styles live in ./marketing.css.
 */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={[organizationJsonLd(), webSiteJsonLd()]} />
      <div className={`mk-root ${sans.variable} ${typed.variable}`}>
        <a href="#main" className="mk-skip">Skip to content</a>
        <Navbar />
        <main id="main">{children}</main>
        <Footer />
      </div>
    </>
  )
}
