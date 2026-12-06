import type { Metadata } from "next"
import { FAQ as PRICING_FAQ } from "@/data/marketing/pricing"
import { Closing, PageHero, PlanTable, QuestionList } from "@/components/marketing/shared"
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
        formNo="Pricing"
        purpose="Schedule of plans and limits"
        heading="One price for the workspace."
        subtitle="Start free with one page. Pay a flat monthly price when the second deal needs one. Buyers never count toward anything."
        crumbs={[{ name: "Home", path: "/" }, { name: "Pricing", path: "/pricing" }]}
        note="USD, monthly, cancel any time"
      />
      <section className="mk-page-body" aria-labelledby="page-title">
        <div className="mk-container">
          <PlanTable headingId="page-title" />
        </div>
      </section>
      <section className="mk-part" aria-labelledby="pricing-faq-title">
        <div className="mk-container">
          <h2 id="pricing-faq-title" className="mk-h2 mk-mb-6">Terms, written out.</h2>
          <QuestionList entries={PRICING_FAQ} />
        </div>
      </section>
      <Closing heading="Start with one page. Pay when you need two." subtitle="No card required. Upgrade or cancel from Settings." />
    </>
  )
}
