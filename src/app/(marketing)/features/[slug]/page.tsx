import type { Metadata } from "next"
import { notFound } from "next/navigation"
import Link from "next/link"
import { ArrowRight, Check } from "lucide-react"
import { FEATURES } from "@/data/marketing/features"
import { Closing, PageHero, Shot, Transcript } from "@/components/marketing/shared"
import { pageTitle } from "@/lib/seo"

export function generateStaticParams() {
  return FEATURES.map((f) => ({ slug: f.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const feature = FEATURES.find((f) => f.slug === slug)
  if (!feature) return { title: pageTitle("Feature") }
  const title = pageTitle(feature.title)
  return {
    title,
    description: feature.description,
    alternates: { canonical: `/features/${feature.slug}` },
    openGraph: { title, description: feature.description, url: `/features/${feature.slug}` },
  }
}

export default async function FeatureDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const index = FEATURES.findIndex((f) => f.slug === slug)
  if (index === -1) notFound()
  const feature = FEATURES[index]
  const next = FEATURES[(index + 1) % FEATURES.length]

  return (
    <>
      <PageHero
        eyebrow="Features"
        heading={feature.detailHeading}
        subtitle={feature.description}
        note={`Feature ${index + 1} of ${FEATURES.length}`}
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Features", path: "/features" },
          { name: feature.title, path: `/features/${feature.slug}` },
        ]}
      />
      <section className="mk-page-body" aria-labelledby="detail-title">
        <div className="mk-container">
          {feature.image ? (
            <Shot image={feature.image} alt={feature.image.alt} bar={`Dealbeam · ${feature.title}`} caption={feature.caption} priority />
          ) : (
            <Transcript caption={feature.caption} />
          )}
          <div className="mk-detail">
            <div>
              <h2 id="detail-title" className="mk-h2">How it works</h2>
              {feature.detailBody.map((p) => <p key={p} className="mk-body">{p}</p>)}
            </div>
            <div className="mk-card pad-lg">
              <h3>What&apos;s included</h3>
              <ul className="mk-checklist">{feature.highlights.map((h) => <li key={h}><Check aria-hidden />{h}</li>)}</ul>
            </div>
          </div>
          <Link href={`/features/${next.slug}`} className="mk-next">
            <span><small>Next feature</small><b>{next.title}</b></span>
            <ArrowRight aria-hidden />
          </Link>
        </div>
      </section>
      <Closing heading="Try it on a real deal." subtitle="Free until you need a second page. No card required." />
    </>
  )
}
