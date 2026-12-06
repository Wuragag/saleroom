/**
 * Dealbeam: marketing landing page (/).
 *
 * A centred hero with the product in one window (buyer's view / your view),
 * then the product walked in sections: the buyer's page, your analytics, the
 * deal, writing it, pricing, what isn't built, questions. Every screenshot is
 * the real product with a demo workspace; every number is pinned to the code
 * by src/lib/__tests__/marketing-claims.test.ts. Sections carry `data-part`
 * so the closing card (VisitReceipt) can score this visit the product's way.
 * Structured data: SoftwareApplication (with offers) + FAQPage; Organization
 * and WebSite come from the layout.
 */
import type { Metadata } from "next"
import Link from "next/link"
import {
  ArrowRight,
  BellRing,
  Check,
  CircleSlash,
  Columns3,
  FileText,
  FileUp,
  Forward,
  Hash,
  KeyRound,
  LayoutPanelTop,
  Link2,
  Link2Off,
  ListChecks,
  Mail,
  MessagesSquare,
  MousePointerClick,
  PenLine,
  Smartphone,
  Sunrise,
  UserPlus,
  Video,
  type LucideIcon,
} from "lucide-react"
import ArtImage from "@/components/marketing/ArtImage"
import HeroStage from "@/components/marketing/HeroStage"
import JsonLd from "@/components/marketing/JsonLd"
import VisitReceipt from "@/components/marketing/VisitReceipt"
import { Plans, QuestionList, SectionHead, Shot, Transcript } from "@/components/marketing/shared"
import {
  ALERT_CHANNELS,
  ALERTS,
  BUYER_FIELDS,
  COUNTING_RULES,
  DEAL,
  FEATURE_LIST_FOR_SCHEMA,
  HERO,
  HERO_FACTS,
  INTENT_ROWS,
  LANDING_FAQ,
  NOT_BUILT,
  SCORE_FOOTNOTE,
  SCORE_ROWS,
  WAYS_IN,
} from "@/data/marketing/landing"
import { PRICING_TIERS } from "@/data/marketing/pricing"
import { SHOTS } from "@/data/marketing/shots"
import { faqJsonLd, softwareApplicationJsonLd } from "@/lib/seo"

export const metadata: Metadata = {
  alternates: { canonical: "/" },
}

/** Icons run parallel to the data arrays they sit beside. */
const BUYER_ICONS: LucideIcon[] = [Link2, Smartphone, LayoutPanelTop, ListChecks, KeyRound, Link2Off, Video]
const ALERT_ICONS: LucideIcon[] = [BellRing, MousePointerClick, Forward, UserPlus, Sunrise]
const WAY_ICONS: LucideIcon[] = [PenLine, FileUp, MessagesSquare]
const BADGE_CLASS: Record<string, string> = { "High Intent": "high", Warm: "warm", Cooling: "cooling" }

export default function MarketingPage() {
  return (
    <>
      <JsonLd
        data={[
          softwareApplicationJsonLd({
            offers: PRICING_TIERS.map((t) => ({ name: t.name, priceMonthly: t.priceMonthly })),
            featureList: FEATURE_LIST_FOR_SCHEMA,
          }),
          faqJsonLd(LANDING_FAQ),
        ]}
      />

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section className="mk-hero" aria-labelledby="hero-title">
        <div className="mk-container">
          <div className="mk-hero-copy">
            <Link href="/features/assistants" className="mk-pill">
              <b>Connector</b>Works inside Claude and ChatGPT<ArrowRight aria-hidden />
            </Link>
            <h1 id="hero-title" className="mk-display mk-hero-title">
              <span>{HERO.title[0]}</span>
              <span className="mk-accent">{HERO.title[1]}</span>
            </h1>
            <p className="mk-lead">{HERO.lead}</p>
            <div className="mk-cta">
              <Link href={HERO.cta.href} className="mk-btn">{HERO.cta.label}<ArrowRight aria-hidden /></Link>
              <Link href={HERO.secondary.href} className="mk-btn ghost">{HERO.secondary.label}</Link>
            </div>
            <ul className="mk-terms">{HERO.terms.map((t) => <li key={t}><Check aria-hidden />{t}</li>)}</ul>
          </div>
          <HeroStage />
        </div>
        <div className="mk-hero-base">
          <div className="mk-container">
            <dl className="mk-facts">
              {HERO_FACTS.map((f) => (
                <div key={f.label}><dt>{f.value}</dt><dd>{f.label}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ── The buyer's page ─────────────────────────────────────────── */}
      <section id="buyer-page" data-part="The buyer's page" className="mk-section" aria-labelledby="buyer-title">
        <div className="mk-container">
          <SectionHead id="buyer-title" eyebrow="For your buyer" title={<>It opens like a web&nbsp;page, because it is one.</>}>
            Your buyer gets one link on your brand. No attachment to download, no portal to sign up for, nothing that
            goes out of date in someone&apos;s inbox. Edit the page and every reader sees the current version.
          </SectionHead>
          <div className="mk-bento">
            <figure className="mk-bento-phone">
              <figcaption>
                <strong>The top of the page, on a phone</strong>
                Who to contact, the next step, and how far the plan has got.
              </figcaption>
              <div className="mk-phone">
                <div>
                  <ArtImage
                    image={SHOTS.buyerPhone}
                    sizes="310px"
                    alt="The Northwind proposal on a phone: the seller's green band with the title, a contact card for Ana Ortega with an Email button, the next step (IT security review, due Dec 9), plan progress at 50% and the target close date."
                  />
                </div>
              </div>
            </figure>
            <div className="mk-bento-cards">
              {BUYER_FIELDS.map((f, i) => {
                const Icon = BUYER_ICONS[i]
                return (
                  <div key={f.label} className={`mk-card${i === 2 ? " wide" : ""}`}>
                    <span className="mk-icon"><Icon aria-hidden /></span>
                    <div>
                      <h3>{f.label}</h3>
                      <p>{f.value}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ── Your analytics ───────────────────────────────────────────── */}
      <section id="analytics" data-part="Your analytics" className="mk-panel" aria-labelledby="analytics-title">
        <div className="mk-container">
          <SectionHead id="analytics-title" eyebrow="For you" title={<>Every read, counted <span className="mk-accent">the strict way.</span></>}>
            You see each person who opened the page, how long they spent on each tab, how far they scrolled, and whether
            they came back. The rules below decide what counts. They are the product&apos;s rules, printed here in full.
          </SectionHead>

          <Shot
            image={SHOTS.visitors}
            bar="Dealbeam · Northwind proposal · Analytics"
            alt="Dealbeam buyer analytics for the Northwind page: section engagement per tab, a summary of 5 visitors, 2 returning, 1 high intent, and a visitor table with Maya Chen expanded to show her per-tab reading and three sessions."
            caption="The Northwind proposal, nine days after it was sent. Maya Chen's row is open."
          />

          <div className="mk-grid-12" style={{ marginTop: "var(--s-8)" }}>
            <div className="mk-card pad-lg mk-span-7">
              <h3>What counts as reading</h3>
              <ol className="mk-rules">
                {COUNTING_RULES.map((r) => (
                  <li key={r.title}><strong>{r.title}</strong><span>{r.body}</span></li>
                ))}
              </ol>
            </div>
            <div id="score" className="mk-card pad-lg mk-span-5">
              <h3>How a visit is scored</h3>
              <table className="mk-score">
                <thead><tr><th scope="col">Signal</th><th scope="col" className="pts">Points</th></tr></thead>
                <tbody>
                  {SCORE_ROWS.map((r) => (
                    <tr key={r.signal}><td>{r.signal}</td><td className="pts">{r.points}</td></tr>
                  ))}
                </tbody>
              </table>
              <p className="mk-foot">{SCORE_FOOTNOTE}</p>
            </div>
            <div className="mk-labels">
              {INTENT_ROWS.map((r) => (
                <div key={r.label} className="mk-card">
                  <span className={`mk-badge ${BADGE_CLASS[r.label] ?? ""}`}>{r.label}</span>
                  <p>{r.rule}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Alerts ───────────────────────────────────────────────────── */}
      <section className="mk-section" aria-labelledby="alerts-title">
        <div className="mk-container">
          <div className="mk-split">
            <div className="sticky">
              <p className="mk-eyebrow">Alerts</p>
              <h2 id="alerts-title" className="mk-h2">What reaches you without opening the app.</h2>
              <p className="mk-lead">{ALERT_CHANNELS}</p>
              <div className="mk-channels">
                <span className="mk-chip"><Mail aria-hidden />Email</span>
                <span className="mk-chip"><Hash aria-hidden />Slack webhook</span>
                <span className="mk-chip"><Sunrise aria-hidden />Daily digest</span>
              </div>
            </div>
            <dl className="mk-list">
              {ALERTS.map((a, i) => {
                const Icon = ALERT_ICONS[i]
                return (
                  <div key={a.when}>
                    <span className="mk-icon"><Icon aria-hidden /></span>
                    <div><dt>{a.when}</dt><dd>{a.what}</dd></div>
                  </div>
                )
              })}
            </dl>
          </div>
        </div>
      </section>

      {/* ── The deal ─────────────────────────────────────────────────── */}
      <section id="deal" data-part="The deal" className="mk-section flush" aria-labelledby="deal-title">
        <div className="mk-container">
          <SectionHead id="deal-title" eyebrow="The deal" title={DEAL.title}>{DEAL.body[0]}</SectionHead>
          <Shot
            image={DEAL.image}
            alt={DEAL.imageAlt}
            bar="Dealbeam · Deals · Northwind Logistics"
            caption="The Northwind deal: four of four stakeholders engaged, three of six plan steps done."
          />
          <div className="mk-notes">
            <div className="mk-card">
              <span className="mk-icon"><FileText aria-hidden /></span>
              <div><h3>AI deal brief</h3><p>{DEAL.body[1]}</p></div>
            </div>
            <div className="mk-card">
              <span className="mk-icon"><Columns3 aria-hidden /></span>
              <div><h3>Keep your CRM</h3><p>{DEAL.limits}</p></div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Writing it ───────────────────────────────────────────────── */}
      <section id="writing" data-part="Writing it" className="mk-section flush" aria-labelledby="writing-title">
        <div className="mk-container">
          <SectionHead id="writing-title" eyebrow="Writing it" title="Start from what you already have.">
            Call notes, last quarter&apos;s PDF, or a sentence. Whatever you start from, you end up with a page you can
            edit block by block.
          </SectionHead>
          <div className="mk-ways">
            {WAYS_IN.map((w, i) => {
              const Icon = WAY_ICONS[i]
              return (
                <div key={w.title} className="mk-card">
                  <div className="top">
                    <span className="mk-icon"><Icon aria-hidden /></span>
                    <span className="step">{i + 1} of {WAYS_IN.length}</span>
                  </div>
                  <h3>{w.title}</h3>
                  <p>{w.body}</p>
                </div>
              )
            })}
          </div>
          <div className="mk-assist">
            <div>
              <p className="mk-eyebrow">Claude and ChatGPT</p>
              <h3 className="mk-h2" style={{ fontSize: "clamp(28px, 3vw, 40px)" }}>From a chat with your assistant.</h3>
              <p className="mk-body">
                Dealbeam runs an MCP server with its own sign-in, so it installs as a connector in claude.ai and ChatGPT,
                or with a personal key in Claude Code and Cursor. The assistant can read and write what you can, and no
                more. It can&apos;t delete, change billing or set passwords, and it can&apos;t email someone new until you
                say yes.
              </p>
              <Link href="/features/assistants" className="mk-btn ghost small">How the connector works<ArrowRight aria-hidden /></Link>
            </div>
            <Transcript />
          </div>
        </div>
      </section>

      {/* ── Pricing ──────────────────────────────────────────────────── */}
      <section id="pricing" data-part="Pricing" data-pricing="true" className="mk-section flush" aria-labelledby="pricing-title">
        <div className="mk-container">
          <SectionHead id="pricing-title" eyebrow="Pricing" layout="center" title="One price for the workspace. Nothing per seat.">
            Start on Free with one page. Pay when the second deal needs one. Every plan gets the full buyer analytics;
            the paid plans add pages, people and the badge removal.
          </SectionHead>
          <Plans />
        </div>
      </section>

      {/* ── Not built ────────────────────────────────────────────────── */}
      <section id="not-built" data-part="Not built yet" className="mk-panel sand" aria-labelledby="notbuilt-title">
        <div className="mk-container">
          <SectionHead id="notbuilt-title" eyebrow="Straight answers" title="What Dealbeam doesn&rsquo;t do yet.">
            If one of these decides it for you, better to know now than in week two.
          </SectionHead>
          <dl className="mk-notbuilt">
            {NOT_BUILT.map((n) => (
              <div key={n.item}><dt><CircleSlash aria-hidden />{n.item}</dt><dd>{n.detail}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── Questions ────────────────────────────────────────────────── */}
      <section id="questions" data-part="Questions" className="mk-section" aria-labelledby="questions-title">
        <div className="mk-container">
          <div className="mk-split">
            <div className="sticky">
              <p className="mk-eyebrow">Questions</p>
              <h2 id="questions-title" className="mk-h2">Asked before you buy.</h2>
              <p className="mk-lead">Short answers. The longer ones are on the pricing and feature pages.</p>
            </div>
            <QuestionList entries={LANDING_FAQ} />
          </div>
        </div>
      </section>

      {/* ── Close: the last call to action + this visit, scored ───────── */}
      <section className="mk-closing" aria-labelledby="close-title">
        <div className="mk-panel">
          <div className="mk-container" style={{ display: "block", textAlign: "left" }}>
            <div className="mk-close">
              <div>
                <h2 id="close-title" className="mk-h1">Send the next proposal as a page.</h2>
                <p className="mk-lead">
                  The Free plan has no time limit. Your buyer will never be asked to sign up for anything.
                </p>
                <div className="mk-cta">
                  <Link href={HERO.cta.href} className="mk-btn lime">{HERO.cta.label}<ArrowRight aria-hidden /></Link>
                  <Link href="/pricing" className="mk-btn on-dark">See pricing</Link>
                </div>
                <ul className="mk-terms">{HERO.terms.map((t) => <li key={t}><Check aria-hidden />{t}</li>)}</ul>
              </div>
              <VisitReceipt />
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
