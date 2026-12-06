import type { Metadata } from "next"
import { USE_CASES } from "@/data/marketing/use-cases"
import { Closing, PageHero } from "@/components/marketing/shared"
import { pageTitle } from "@/lib/seo"

const DESCRIPTION = "What sellers send as a Dealbeam page: proposals, mutual action plans, call recaps, security reviews, onboarding, quarterly reviews and founder-led sales. And what each one tells you back."

export const metadata: Metadata = {
  title: pageTitle("Use cases"),
  description: DESCRIPTION,
  alternates: { canonical: "/use-cases" },
  openGraph: { title: pageTitle("Use cases"), description: DESCRIPTION, url: "/use-cases" },
}

export default function UseCasesPage() {
  return (
    <>
      <PageHero
        formNo="Use cases"
        purpose="Schedule of pages, by the job they do"
        heading="What people send, and what comes back."
        subtitle="The same page works from the first proposal to the renewal. What changes is the tabs, and the question your copy answers."
        crumbs={[{ name: "Home", path: "/" }, { name: "Use cases", path: "/use-cases" }]}
        note={`${USE_CASES.length} entries`}
      />
      <section className="mk-page-body" aria-label="Use cases">
        <div className="mk-container">
          <ol className="mk-index">
            {USE_CASES.map((uc, i) => (
              <li key={uc.title}>
                <article className="mk-index-row">
                  <span className="n">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    <h2 className="mk-h3">{uc.title}</h2>
                    <p className="mk-small">{uc.who}</p>
                  </div>
                  <div className="desc">
                    <p>{uc.description}</p>
                    <span className="meta">Your copy tells you: {uc.learn}</span>
                    <span className="meta quiet">Tabs: {uc.tabs.join(" · ")}</span>
                  </div>
                  <span />
                </article>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <Closing heading="Pick one and send it this week." subtitle="Your first page is free. No card required." />
    </>
  )
}
