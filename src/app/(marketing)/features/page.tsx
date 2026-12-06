import type { Metadata } from "next"
import Link from "next/link"
import { FEATURES } from "@/data/marketing/features"
import { Closing, PageHero } from "@/components/marketing/shared"
import { pageTitle } from "@/lib/seo"

const DESCRIPTION = "What Dealbeam does: the page builder, sharing and access, buyer analytics, AI Write and import, action plans and deals, the Claude and ChatGPT connector, and team brand."

export const metadata: Metadata = {
  title: pageTitle("Features"),
  description: DESCRIPTION,
  alternates: { canonical: "/features" },
  openGraph: { title: pageTitle("Features"), description: DESCRIPTION, url: "/features" },
}

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        formNo="Features"
        purpose="Schedule of what is built"
        heading="Seven parts, all shipped."
        subtitle="Each one is built, documented and in the product today. What isn't built yet is listed on the home page, under Part 6."
        crumbs={[{ name: "Home", path: "/" }, { name: "Features", path: "/features" }]}
        note={`${FEATURES.length} entries, each with its own page`}
      />
      <section className="mk-page-body" aria-label="Feature list">
        <div className="mk-container">
          <ol className="mk-index">
            {FEATURES.map((f, i) => (
              <li key={f.slug}>
                <Link href={`/features/${f.slug}`} className="mk-index-row">
                  <span className="n">{String(i + 1).padStart(2, "0")}</span>
                  <h2 className="mk-h3">{f.title}</h2>
                  <p>{f.description}</p>
                  <span className="arrow" aria-hidden>→</span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <Closing heading="See it on your own deal." subtitle="Free until you need a second page. No card, and no sign-up for your buyer." />
    </>
  )
}
