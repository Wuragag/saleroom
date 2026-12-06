import type { Metadata } from "next"
import { FAQ as PRICING_FAQ } from "@/data/marketing/pricing"
import { Closing, PageHero, Plans, PlanTable, QuestionList, SectionHead } from "@/components/marketing/shared"
import JsonLd from "@/components/marketing/JsonLd"
import { faqJsonLd, pageTitle } from "@/lib/seo"

const DESCRIPTION = "Dealbeam pricing: Free for one deal page, Pro at $29 a month for up to three people, Team at $79 a month with no member limit. Flat prices for the workspace, nothing per seat."

export const metadata: Metadata = {
  title: pageTitle("Pricing"),
  description: DESCRIPTION,
  alternates: { canonical: "/pricing" },
  openGraph: { title: pageTitle("Pricing"), description: DESCRIPTION, url: "/pricing" },
}

export default function PricingPage() {
  return (
    <>
      <JsonLd data={faqJsonLd(PRICING_FAQ)} />
      <PageHero
        eyebrow="Pricing"
        heading="One price for the workspace."
        subtitle="Start free with one page. Pay a flat monthly price when the second deal needs one. Buyers never count toward anything."
        crumbs={[{ name: "Home", path: "/" }, { name: "Pricing", path: "/pricing" }]}
        note="USD, monthly, cancel any time"
      />
      <section className="mk-page-body" aria-label="Plans">
        <div className="mk-container">
          <Plans />
        </div>
      </section>
      <section className="mk-section" aria-labelledby="compare-title">
        <div className="mk-container">
          <SectionHead id="compare-title" eyebrow="Compare" title="Every limit, side by side.">
            The same numbers the product enforces. Nothing is hidden behind a sales call.
          </SectionHead>
          <PlanTable headingId="compare-title" />
        </div>
      </section>
      <section className="mk-section flush" aria-labelledby="pricing-faq-title">
        <div className="mk-container">
          <div className="mk-split">
            <div className="sticky">
              <p className="mk-eyebrow">Questions</p>
              <h2 id="pricing-faq-title" className="mk-h2">Terms, written out.</h2>
            </div>
            <QuestionList entries={PRICING_FAQ} />
          </div>
        </div>
      </section>
      <Closing heading="Start with one page. Pay when you need two." subtitle="No card required. Upgrade or cancel from Settings." />
    </>
  )
}
