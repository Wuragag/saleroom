import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import ArtImage from "@/components/marketing/ArtImage"
import { FEATURES } from "@/data/marketing/features"
import { MCP_TRANSCRIPT } from "@/data/marketing/landing"
import { Closing, PageHero } from "@/components/marketing/shared"
import { pageTitle } from "@/lib/seo"

const DESCRIPTION = "What Dealbeam does: the page builder, sharing and access, buyer analytics, AI Write and import, action plans and deals, the Claude and ChatGPT connector, and team brand."

export const metadata: Metadata = {
  title: pageTitle("Features"),
  description: DESCRIPTION,
  alternates: { canonical: "/features" },
  openGraph: { title: pageTitle("Features"), description: DESCRIPTION, url: "/features" },
}

/** The tool calls from the sample connector session, shown where a feature has no screen. */
const TOOL_NAMES = MCP_TRANSCRIPT.flatMap((l) => (l.who === "tool" ? [l.name] : []))

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        eyebrow="Features"
        heading="Seven parts, all shipped."
        subtitle="Each one is built, documented and in the product today. What isn't built yet is listed on the home page, under “What Dealbeam doesn't do yet”."
        crumbs={[{ name: "Home", path: "/" }, { name: "Features", path: "/features" }]}
      />
      <section className="mk-page-body" aria-label="Feature list">
        <div className="mk-container">
          <div className="mk-tiles three">
            {FEATURES.map((f, i) => (
              <Link key={f.slug} href={`/features/${f.slug}`} className={`mk-tile${i === 0 ? " wide" : ""}`}>
                {f.image ? (
                  <div className="mk-tile-media">
                    <ArtImage image={f.image} alt="" sizes={i === 0 ? "(max-width: 1000px) 100vw, 640px" : "(max-width: 720px) 100vw, 400px"} priority={i === 0} />
                  </div>
                ) : (
                  <div className="mk-tile-media dark" aria-hidden>
                    {TOOL_NAMES.map((n) => <span key={n}>{n}</span>)}
                  </div>
                )}
                <div className="mk-tile-body">
                  <h2>{f.title}</h2>
                  <p>{f.description}</p>
                  <span className="mk-tile-more">Read more<ArrowRight aria-hidden /></span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <Closing heading="See it on your own deal." subtitle="Free until you need a second page. No card, and no sign-up for your buyer." />
    </>
  )
}
