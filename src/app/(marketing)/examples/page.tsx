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
        formNo="Templates"
        purpose="Schedule of pages to start from"
        heading="Eight pages to start from."
        subtitle="Each one ships with the tabs a buyer expects and placeholders where your facts go. The publish check stops you sending one with a placeholder left in. Save your own pages as team templates."
        crumbs={[{ name: "Home", path: "/" }, { name: "Templates", path: "/examples" }]}
        note="Included on every plan"
      />
      <section className="mk-page-body" aria-label="Templates">
        <div className="mk-container">
          <ol className="mk-index">
            {LANDING_TEMPLATES.map((t, i) => (
              <li key={t.title}>
                <article className="mk-index-row">
                  <span className="n">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <h2 className="mk-h3">{t.title}</h2>
                    <p className="mk-small">{t.kind}</p>
                  </div>
                  <div className="desc">
                    <p>{t.use}</p>
                    <span className="meta">Tabs: {t.tabs.join(" · ")}</span>
                  </div>
                  <span />
                </article>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <Closing heading="Start from one of these, or from a blank page." subtitle="Your first page is free. No card required." />
    </>
  )
}
