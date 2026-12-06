import type { Metadata } from "next"
import { notFound } from "next/navigation"
import Link from "next/link"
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
        formNo={`Feature ${index + 1} of ${FEATURES.length}`}
        heading={feature.detailHeading}
        subtitle={feature.description}
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Features", path: "/features" },
          { name: feature.title, path: `/features/${feature.slug}` },
        ]}
      />
      <section className="mk-page-body" aria-labelledby="detail-title">
        <div className="mk-container">
          {feature.image ? (
            <Shot image={feature.image} alt={feature.image.alt} fig="1" caption={feature.caption} priority />
          ) : (
            <Transcript fig="1" caption={feature.caption} />
          )}
          <div className="mk-detail">
            <div>
              <h2 id="detail-title" className="mk-h3">How it works</h2>
              {feature.detailBody.map((p) => <p key={p} className="mk-body">{p}</p>)}
            </div>
            <div>
              <h2 className="mk-h3">What&apos;s included</h2>
              <ul className="mk-checklist">{feature.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
            </div>
          </div>
        </div>
      </section>
      <section className="mk-next" aria-label="Next feature">
        <div className="mk-container">
          <p className="mk-eyebrow">Next</p>
          <Link href={`/features/${next.slug}`}>
            <span className="mk-h2">{next.title} →</span>
          </Link>
        </div>
      </section>
      <Closing heading="Try it on a real deal." subtitle="Free until you need a second page. No card required." />
    </>
  )
}
