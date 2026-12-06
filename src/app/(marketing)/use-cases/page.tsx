import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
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
        eyebrow="Use cases"
        heading="What people send, and what comes back."
        subtitle="The same page works from the first proposal to the renewal. What changes is the tabs, and the question the analytics answer."
        crumbs={[{ name: "Home", path: "/" }, { name: "Use cases", path: "/use-cases" }]}
      />
      <section className="mk-page-body" aria-label="Use cases">
        <div className="mk-container">
          <div className="mk-tiles three">
            {USE_CASES.map((uc) => (
              <article key={uc.title} className="mk-tile plain">
                <div className="mk-tile-body">
                  <span className="mk-tile-kind">{uc.who}</span>
                  <h2>{uc.title}</h2>
                  <p>{uc.description}</p>
                  <p className="mk-tile-learn"><b>You learn</b>{uc.learn}</p>
                  <ul className="mk-tabs" aria-label="Typical tabs">{uc.tabs.map((t) => <li key={t}>{t}</li>)}</ul>
                </div>
              </article>
            ))}
            <Link href="/examples" className="mk-tile cta">
              <h2>Start any of these from a template.</h2>
              <p>Eight templates ship with the tabs a buyer expects. A blank page covers everything else.</p>
              <span className="mk-tile-more">See the templates<ArrowRight aria-hidden /></span>
            </Link>
          </div>
        </div>
      </section>
      <Closing heading="Pick one and send it this week." subtitle="Your first page is free. No card required." />
    </>
  )
}
