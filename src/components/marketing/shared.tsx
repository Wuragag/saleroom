import Link from "next/link"
import ArtImage from "./ArtImage"
import JsonLd from "./JsonLd"
import { breadcrumbJsonLd, type Crumb } from "@/lib/seo"
import { MCP_TRANSCRIPT } from "@/data/marketing/landing"
import { PRICING_ROWS, PRICING_TIERS, SEAT_MATH } from "@/data/marketing/pricing"
import type { ShotImage } from "@/data/marketing/shots"

/* ── Form bar: the ruled strip at the top of every page ────────────── */
export function FormBar({ left, middle, right }: { left: React.ReactNode; middle: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mk-formbar">
      <p>{left}</p>
      <div>{middle}</div>
      {right ? <p>{right}</p> : null}
    </div>
  )
}

/* ── Breadcrumb trail, for pages three levels deep ─────────────────── */
export function Crumbs({ crumbs }: { crumbs: (Omit<Crumb, "path"> & { path?: string })[] }) {
  return (
    <nav aria-label="Breadcrumb">
      {crumbs.map((c, i) => (
        <span key={c.name}>
          {i > 0 && <span aria-hidden>/</span>}
          {i === crumbs.length - 1 ? <span aria-current="page">{c.name}</span> : c.path ? <Link href={c.path}>{c.name}</Link> : <span>{c.name}</span>}
        </span>
      ))}
    </nav>
  )
}

/* ── Page hero (secondary pages) ───────────────────────────────────── */
export function PageHero({
  formNo,
  purpose,
  heading,
  subtitle,
  crumbs,
  note,
}: {
  /** Left cell of the form bar ("Features", "Pricing"). */
  formNo: string
  /**
   * Middle cell on a top-level page: what this form is, in a few words. The
   * header already says where you are, so a two-level trail isn't repeated
   * here; pages three levels deep show their breadcrumb instead.
   */
  purpose?: string
  heading: string
  subtitle: string
  /** Breadcrumb trail (BreadcrumbList JSON-LD; rendered when three levels deep). */
  crumbs: Crumb[]
  /** Right cell of the form bar: something the heading doesn't already say. */
  note?: string
}) {
  return (
    <section className="mk-page-hero" aria-labelledby="page-title">
      {crumbs.length > 1 && <JsonLd data={breadcrumbJsonLd(crumbs)} />}
      <div className="mk-container">
        <FormBar left={formNo} middle={crumbs.length > 2 || !purpose ? <Crumbs crumbs={crumbs} /> : purpose} right={note} />
        <h1 id="page-title" className="mk-h1">{heading}</h1>
        <p className="mk-lead">{subtitle}</p>
      </div>
    </section>
  )
}

/* ── Part label: black box + title, like a section of a paper form ── */
export function PartLabel({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <p className="mk-part-label">
      <b>Part {n}</b>
      {children}
    </p>
  )
}

/* ── Screenshot figure ─────────────────────────────────────────────── */
export function Shot({
  image,
  alt,
  fig,
  caption,
  phone = false,
  priority = false,
  sizes = "(max-width: 900px) 100vw, 1180px",
}: {
  /** From SHOTS. Seller-side screens carry `carbon` and print on canary. */
  image: ShotImage
  alt: string
  fig?: string
  caption?: string
  /** A phone capture, shown narrow. */
  phone?: boolean
  priority?: boolean
  sizes?: string
}) {
  const img = <ArtImage image={image} alt={alt} sizes={sizes} priority={priority} />
  return (
    <figure className={`mk-shot${phone ? " phone" : ""}${image.carbon ? " carbon" : ""}`}>
      <div className="mk-shot-frame">{image.carbon ? <div className="mk-carbon">{img}</div> : img}</div>
      {caption && (
        <figcaption>
          {fig && <b>Fig. {fig}</b>}
          {caption}
        </figcaption>
      )}
    </figure>
  )
}

/* ── Transcript: a connector session with the tool calls shown ─────── */
export function Transcript({ fig, caption }: { fig?: string; caption?: string }) {
  return (
    <figure className="mk-transcript">
      <div className="mk-transcript-head">Claude, with the Dealbeam connector <span>tool calls shown</span></div>
      <ol>
        {MCP_TRANSCRIPT.map((line, i) =>
          line.who === "tool" ? (
            <li key={i} className="tool"><span>{line.name}</span><i>{line.note}</i></li>
          ) : (
            <li key={i} className={line.who}>{line.text}</li>
          ),
        )}
      </ol>
      {caption && (
        <figcaption>
          {fig && <b>Fig. {fig} </b>}
          {caption}
        </figcaption>
      )}
    </figure>
  )
}

/* ── Plans: one table with every limit written out ─────────────────── */
export function PlanTable({ headingId }: { headingId?: string }) {
  const low = SEAT_MATH.seats * SEAT_MATH.perSeatLow
  const high = SEAT_MATH.seats * SEAT_MATH.perSeatHigh
  return (
    <>
      <div className="mk-plans-wrap">
        <table className="mk-plans" aria-labelledby={headingId}>
          <thead>
            <tr>
              <td />
              {PRICING_TIERS.map((t) => (
                <th key={t.key} scope="col">
                  <span className="mk-plan-name">{t.name}</span>
                  <span className="mk-plan-price">{t.price}<small>{t.period}</small></span>
                  <span className="mk-plan-fits">{t.fits}</span>
                  <Link href="/auth/signup" className={`mk-btn small${t.key === "FREE" ? "" : " ghost"}`}>{t.cta}</Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PRICING_ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row">
                  {r.short ? <><span className="full">{r.label}</span><span className="short">{r.short}</span></> : r.label}
                </th>
                {r.values.map((v, i) => <td key={i}>{v}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mk-math">
        <div>
          <p className="label">{SEAT_MATH.seats} reps on a per-seat tool</p>
          <p className="sum">{SEAT_MATH.seats} × ${SEAT_MATH.perSeatLow}–${SEAT_MATH.perSeatHigh} = ${low}–${high} a month</p>
        </div>
        <div>
          <p className="label">{SEAT_MATH.seats} reps on Dealbeam Team</p>
          <p className="sum">{SEAT_MATH.ours} a month. Also for 40 reps.</p>
        </div>
      </div>
      <p className="mk-footnote">Prices in USD, billed monthly. {SEAT_MATH.source}</p>
    </>
  )
}

/* ── Questions: plain prose, no accordion ──────────────────────────── */
export function QuestionList({ entries }: { entries: { question: string; answer: string }[] }) {
  return (
    <dl className="mk-qa">
      {entries.map((e) => (
        <div key={e.question}>
          <dt>{e.question}</dt>
          <dd>{e.answer}</dd>
        </div>
      ))}
    </dl>
  )
}

/* ── Closing row (secondary pages) ─────────────────────────────────── */
export function Closing({
  heading,
  subtitle,
  ctaLabel = "Make a page, free",
  ctaHref = "/auth/signup",
}: {
  heading: string
  subtitle: string
  ctaLabel?: string
  ctaHref?: string
}) {
  return (
    <section className="mk-closing" aria-labelledby="closing-title">
      <div className="mk-container">
        <h2 id="closing-title" className="mk-h2">{heading}</h2>
        <p className="mk-lead">{subtitle}</p>
        <Link href={ctaHref} className="mk-btn">{ctaLabel}</Link>
      </div>
    </section>
  )
}
