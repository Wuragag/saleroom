import Link from "next/link"
import { ArrowRight, Check, Lock } from "lucide-react"
import ArtImage from "./ArtImage"
import JsonLd from "./JsonLd"
import { breadcrumbJsonLd, type Crumb } from "@/lib/seo"
import { MCP_TRANSCRIPT } from "@/data/marketing/landing"
import { PRICING_ROWS, PRICING_TIERS, SEAT_MATH } from "@/data/marketing/pricing"
import type { ShotImage } from "@/data/marketing/shots"

/* ── Breadcrumb trail ──────────────────────────────────────────────── */
export function Crumbs({ crumbs }: { crumbs: (Omit<Crumb, "path"> & { path?: string })[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mk-crumbs">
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
  eyebrow,
  heading,
  subtitle,
  crumbs,
  note,
}: {
  /** The section this page belongs to ("Features", "Pricing"). */
  eyebrow: string
  heading: string
  subtitle: string
  /** Breadcrumb trail (BreadcrumbList JSON-LD; rendered when three levels deep). */
  crumbs: Crumb[]
  /** A short fact shown beside the eyebrow. */
  note?: string
}) {
  return (
    <section className="mk-page-hero" aria-labelledby="page-title">
      {crumbs.length > 1 && <JsonLd data={breadcrumbJsonLd(crumbs)} />}
      <div className="mk-container">
        <div className="mk-page-hero-top">
          {crumbs.length > 2 ? <Crumbs crumbs={crumbs} /> : <p className="mk-eyebrow">{eyebrow}</p>}
          {note && <span className="mk-small">{note}</span>}
        </div>
        <h1 id="page-title" className="mk-h1">{heading}</h1>
        <p className="mk-lead">{subtitle}</p>
      </div>
    </section>
  )
}

/* ── Section head: eyebrow, title, and a lead beside it ────────────── */
export function SectionHead({
  id,
  eyebrow,
  title,
  children,
  layout,
}: {
  id: string
  eyebrow: string
  title: React.ReactNode
  /** The lead paragraph. */
  children?: React.ReactNode
  layout?: "center" | "stack"
}) {
  return (
    <div className={`mk-head${layout ? ` ${layout}` : ""}`}>
      <p className="mk-eyebrow">{eyebrow}</p>
      <h2 id={id} className="mk-h2">{title}</h2>
      {children && <p className="mk-lead">{children}</p>}
    </div>
  )
}

/* ── A window frame around something from the product ──────────────── */
export function WindowBar({ title, secure = false }: { title: string; secure?: boolean }) {
  return (
    <div className="mk-window-bar" aria-hidden>
      <span className="mk-window-dots"><i /><i /><i /></span>
      <span className="mk-window-url">{secure && <Lock />}<span>{title}</span></span>
    </div>
  )
}

/* ── Screenshot figure ─────────────────────────────────────────────── */
export function Shot({
  image,
  alt,
  bar,
  secure = false,
  caption,
  priority = false,
  sizes = "(max-width: 900px) 100vw, 1160px",
}: {
  /** From SHOTS; phone-width source is picked automatically under 720px. */
  image: ShotImage
  alt: string
  /** Text in the window's title bar. */
  bar: string
  /** Show a padlock: the bar is a public URL. */
  secure?: boolean
  caption?: string
  priority?: boolean
  sizes?: string
}) {
  return (
    <figure className="mk-shot">
      <div className="mk-window">
        <WindowBar title={bar} secure={secure} />
        <div className="mk-window-view">
          <ArtImage image={image} alt={alt} sizes={sizes} priority={priority} />
        </div>
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}

/* ── Transcript: a connector session with the tool calls shown ─────── */
export function Transcript({ caption }: { caption?: string }) {
  return (
    <figure className="mk-chat-fig">
      <div className="mk-chat">
        <div className="mk-chat-head"><span>Claude, with the Dealbeam connector</span><i>tool calls shown</i></div>
        <ol>
          {MCP_TRANSCRIPT.map((line, i) =>
            line.who === "tool" ? (
              <li key={i} className="tool"><span>{line.name}</span><i>{line.note}</i></li>
            ) : (
              <li key={i} className={line.who}>{line.text}</li>
            ),
          )}
        </ol>
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}

/* ── Plans ─────────────────────────────────────────────────────────── */
const SAME_ON_EVERY_PLAN = (r: (typeof PRICING_ROWS)[number]) => r.values.every((v) => v === r.values[0])

/** Three plan cards, the rows every plan shares, and the per-seat sum. */
export function Plans() {
  const low = SEAT_MATH.seats * SEAT_MATH.perSeatLow
  const high = SEAT_MATH.seats * SEAT_MATH.perSeatHigh
  const differing = PRICING_ROWS.filter((r) => !SAME_ON_EVERY_PLAN(r))
  const shared = PRICING_ROWS.filter(SAME_ON_EVERY_PLAN)
  return (
    <>
      <div className="mk-plans">
        {PRICING_TIERS.map((t, i) => {
          const featured = t.key === "TEAM"
          return (
            <article key={t.key} className={`mk-plan${featured ? " featured" : ""}`} aria-label={`${t.name} plan`}>
              <div className="mk-plan-top">
                <h3 className="mk-plan-name">{t.name}</h3>
                {featured && <span className="mk-plan-tag">Any team size</span>}
              </div>
              <div>
                <p className="mk-plan-price"><b>{t.price}</b><span>{t.period}</span></p>
                <p className="mk-plan-fits">{t.fits}</p>
              </div>
              <Link href="/auth/signup" className={`mk-btn${featured ? " lime" : t.key === "FREE" ? " ghost" : ""}`}>{t.cta}</Link>
              <ul>
                {differing.map((r) => (
                  <li key={r.label} className={r.values[i] === "No" || r.values[i] === "None" ? "no" : undefined}>
                    <span>{r.short ?? r.label}</span>
                    <b>{r.values[i]}</b>
                  </li>
                ))}
              </ul>
            </article>
          )
        })}
      </div>
      <div className="mk-everyplan">
        <strong>On every plan</strong>
        <ul>
          {shared.map((r) => <li key={r.label}><Check aria-hidden />{r.label}</li>)}
        </ul>
      </div>
      <div className="mk-math">
        <div>
          <p className="label">{SEAT_MATH.seats} reps on a per-seat tool</p>
          <p className="sum mk-tnum">{SEAT_MATH.seats} × ${SEAT_MATH.perSeatLow}–${SEAT_MATH.perSeatHigh} = ${low}–${high} a month</p>
        </div>
        <div className="ours">
          <p className="label">{SEAT_MATH.seats} reps on Dealbeam Team</p>
          <p className="sum mk-tnum">{SEAT_MATH.ours} a month. Also for 40 reps.</p>
        </div>
      </div>
      <p className="mk-footnote">Prices in USD, billed monthly. {SEAT_MATH.source}</p>
    </>
  )
}

/** Every limit, side by side (/pricing). */
export function PlanTable({ headingId }: { headingId?: string }) {
  return (
    <div className="mk-compare-wrap">
      <table className="mk-compare" aria-labelledby={headingId}>
        <thead>
          <tr>
            <td />
            {PRICING_TIERS.map((t) => <th key={t.key} scope="col">{t.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {PRICING_ROWS.map((r) => (
            <tr key={r.label}>
              <th scope="row">
                {r.short ? <><span className="full">{r.label}</span><span className="short">{r.short}</span></> : r.label}
              </th>
              {r.values.map((v, i) => <td key={i} className={v === "No" || v === "None" ? "no" : undefined}>{v}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ── Questions: native disclosure, answers stay in the document ────── */
export function QuestionList({ entries }: { entries: { question: string; answer: string }[] }) {
  return (
    <div className="mk-faq">
      {entries.map((e, i) => (
        <details key={e.question} open={i === 0}>
          <summary>{e.question}</summary>
          <p>{e.answer}</p>
        </details>
      ))}
    </div>
  )
}

/* ── Closing panel (secondary pages) ───────────────────────────────── */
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
      <div className="mk-panel">
        <div className="mk-container">
          <h2 id="closing-title" className="mk-h2">{heading}</h2>
          <p className="mk-lead">{subtitle}</p>
          <Link href={ctaHref} className="mk-btn lime">{ctaLabel}<ArrowRight aria-hidden /></Link>
        </div>
      </div>
    </section>
  )
}
