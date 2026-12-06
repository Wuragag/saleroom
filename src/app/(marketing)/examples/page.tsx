import type { Metadata } from "next"
import { LANDING_TEMPLATES } from "@/data/marketing/landing"
import { Closing, PageHero } from "@/components/marketing/shared"
import { pageTitle } from "@/lib/seo"

const DESCRIPTION = "The eight templates that ship with Dealbeam: call recap, business proposal, mutual action plan, competitor battle card, customer onboarding, quarterly business review, executive one-pager and ROI case study."

export const metadata: Metadata = {
  title: pageTitle("Templates"),
  description: DESCRIPTION,
  alternates: { canonical: "/examples" },
  openGraph: { title: pageTitle("Templates"), description: DESCRIPTION, url: "/examples" },
}

export default function ExamplesPage() {
  return (
    <>
      <PageHero
        eyebrow="Templates"
        heading="Eight pages to start from."
        subtitle="Each one ships with the tabs a buyer expects and placeholders where your facts go. The publish check stops you sending one with a placeholder left in. Save your own pages as team templates."
        crumbs={[{ name: "Home", path: "/" }, { name: "Templates", path: "/examples" }]}
        note="Included on every plan"
      />
      <section className="mk-page-body" aria-label="Templates">
        <div className="mk-container">
          <div className="mk-tiles four">
            {LANDING_TEMPLATES.map((t) => (
              <article key={t.title} className="mk-tile plain">
                <div className="mk-tile-body">
                  <span className="mk-tile-kind">{t.kind}</span>
                  <h2>{t.title}</h2>
                  <p>{t.use}</p>
                  <ul className="mk-tabs" aria-label="Tabs">{t.tabs.map((tab) => <li key={tab}>{tab}</li>)}</ul>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
      <Closing heading="Start from one of these, or from a blank page." subtitle="Your first page is free. No card required." />
    </>
  )
}
