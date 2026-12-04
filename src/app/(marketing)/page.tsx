/**
 * Dealbeam: marketing landing page (/).
 *
 * Built as a paper form in two copies (see marketing.css): the hero puts the
 * buyer's page over the seller's canary copy, then numbered Parts walk the
 * product. Every screenshot is the real product with a demo workspace; every
 * number is pinned to the code by src/lib/__tests__/marketing-claims.test.ts.
 * Structured data: SoftwareApplication (with offers) + FAQPage; Organization
 * and WebSite come from the layout.
 */
import type { Metadata } from "next"
import Link from "next/link"
import JsonLd from "@/components/marketing/JsonLd"
import CopySheets from "@/components/marketing/CopySheets"
import VisitReceipt from "@/components/marketing/VisitReceipt"
import { FormBar, PartLabel, PlanTable, QuestionList, Shot } from "@/components/marketing/shared"
import {
  ALERT_CHANNELS,
  ALERTS,
  BUYER_FIELDS,
  COUNTING_RULES,
  DEAL,
  FEATURE_LIST_FOR_SCHEMA,
  HERO,
  INTENT_ROWS,
  LANDING_FAQ,
  MCP_TRANSCRIPT,
  NOT_BUILT,
  SCORE_FOOTNOTE,
  SCORE_ROWS,
  WAYS_IN,
} from "@/data/marketing/landing"
import { PRICING_TIERS } from "@/data/marketing/pricing"
import { faqJsonLd, softwareApplicationJsonLd } from "@/lib/seo"

export const metadata: Metadata = {
  alternates: { canonical: "/" },
}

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
          <FormBar left={HERO.formNo} middle={HERO.formTitle} right={HERO.formNote} />
          <h1 id="hero-title" className="mk-display mk-hero-title">
            {HERO.title.map((line) => <span key={line}>{line}</span>)}
          </h1>
          <div className="mk-hero-body">
            <p className="mk-lead">{HERO.lead}</p>
            <div className="mk-hero-cta">
              <Link href={HERO.cta.href} className="mk-btn">{HERO.cta.label}</Link>
              <ul className="mk-terms">{HERO.terms.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
          </div>
          <CopySheets />
        </div>
      </section>

      {/* ── Part 1: the buyer's copy ─────────────────────────────────── */}
      <section id="buyers-copy" data-part="1. The buyer's copy" className="mk-part" aria-labelledby="p1-title">
        <div className="mk-container">
          <PartLabel n={1}>The buyer&apos;s copy</PartLabel>
          <div className="mk-part-intro">
            <h2 id="p1-title" className="mk-h2">It opens like a web page, because it is one.</h2>
            <p className="mk-body">
              Your buyer gets one link on your brand. No attachment to download, no portal to sign up for, nothing that
              goes out of date in someone&apos;s inbox. Edit the page and every reader sees the current version.
            </p>
          </div>
          <div className="mk-split wide-left">
            <dl className="mk-fields">
              {BUYER_FIELDS.map((f, i) => (
                <div key={f.label} className={`mk-field${i === BUYER_FIELDS.length - 1 ? " full" : ""}`}>
                  <dt><span>{i + 1}</span>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              ))}
            </dl>
            <Shot
              phone
              fig="1"
              src="/marketing/buyer-mobile.webp"
              width={780}
              height={1688}
              sizes="340px"
              alt="The Northwind proposal on a phone: the Next steps tab with the mutual action plan, Path to signature, 3 of 6 steps done."
              caption="The Next steps tab on a phone, with the action plan both sides tick off."
            />
          </div>
        </div>
      </section>

      {/* ── Part 2: your copy ────────────────────────────────────────── */}
      <section id="your-copy" data-part="2. Your copy" className="mk-part canary" aria-labelledby="p2-title">
        <div className="mk-container">
          <PartLabel n={2}>Your copy</PartLabel>
          <div className="mk-part-intro">
            <h2 id="p2-title" className="mk-h2 mk-carbon-text">Every read, counted the strict way.</h2>
            <p className="mk-body">
              Your copy shows each person who opened the page, how long they spent on each tab, how far they scrolled,
              and whether they came back. The rules below decide what counts. They are the product&apos;s rules, printed
              here in full.
            </p>
          </div>

          <Shot
            carbon
            fig="2"
            src="/marketing/seller-visitors.webp"
            width={2352}
            height={1900}
            alt="Dealbeam buyer analytics for the Northwind page: section engagement per tab, a summary of 5 visitors, 2 returning, 1 high intent, and a visitor table with Maya Chen expanded to show her per-tab reading and three sessions."
            caption="The Northwind proposal, nine days after it was sent. Maya Chen's row is open."
          />

          <div className="mk-split" style={{ marginTop: 64 }}>
            <div>
              <h3 className="mk-h3" style={{ marginBottom: 14 }}>What counts as reading</h3>
              <ol className="mk-rules">
                {COUNTING_RULES.map((r) => (
                  <li key={r.title}><strong>{r.title}</strong><span>{r.body}</span></li>
                ))}
              </ol>
            </div>
            <div id="score">
              <table className="mk-ledger">
                <caption>How a visit is scored</caption>
                <thead><tr><th scope="col">Signal</th><th scope="col" className="pts">Points</th></tr></thead>
                <tbody>
                  {SCORE_ROWS.map((r) => (
                    <tr key={r.signal}><td>{r.signal}</td><td className="pts">{r.points}</td></tr>
                  ))}
                </tbody>
              </table>
              <p className="mk-footnote">{SCORE_FOOTNOTE}</p>
              <table className="mk-ledger" style={{ marginTop: 36 }}>
                <caption>What the label means</caption>
                <tbody>
                  {INTENT_ROWS.map((r) => (
                    <tr key={r.label}><th scope="row">{r.label}</th><td className="rule">{r.rule}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mk-split wide-right" style={{ marginTop: 72 }}>
            <div>
              <h3 className="mk-h3">What reaches you without opening the app</h3>
              <p className="mk-body" style={{ marginTop: 12 }}>{ALERT_CHANNELS}</p>
            </div>
            <dl className="mk-rows">
              {ALERTS.map((a) => (
                <div key={a.when}><dt>{a.when}</dt><dd>{a.what}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ── Part 3: the deal ─────────────────────────────────────────── */}
      <section id="deal" data-part="3. The deal" className="mk-part" aria-labelledby="p3-title">
        <div className="mk-container">
          <PartLabel n={3}>The deal</PartLabel>
          <div className="mk-part-intro">
            <h2 id="p3-title" className="mk-h2">{DEAL.title}</h2>
            <p className="mk-body">{DEAL.body[0]}</p>
          </div>
          <Shot
            fig="3"
            {...DEAL.image}
            caption="The Northwind deal: four of four stakeholders engaged, three of six plan steps done."
          />
          <div className="mk-split" style={{ marginTop: 40 }}>
            <p className="mk-body">{DEAL.body[1]}</p>
            <p className="mk-body">{DEAL.limits}</p>
          </div>
        </div>
      </section>

      {/* ── Part 4: writing it ───────────────────────────────────────── */}
      <section id="writing" data-part="4. Writing it" className="mk-part" aria-labelledby="p4-title">
        <div className="mk-container">
          <PartLabel n={4}>Writing it</PartLabel>
          <div className="mk-part-intro">
            <h2 id="p4-title" className="mk-h2">Start from what you already have.</h2>
            <p className="mk-body">Call notes, last quarter&apos;s PDF, or a sentence. Whatever you start from, you end up with a page you can edit block by block.</p>
          </div>
          <div className="mk-ways">
            {WAYS_IN.map((w, i) => (
              <div key={w.title}>
                <span className="n">{String.fromCharCode(97 + i)}.</span>
                <h3 className="mk-h3">{w.title}</h3>
                <p className="mk-body">{w.body}</p>
              </div>
            ))}
          </div>
          <div className="mk-split wide-right">
            <div>
              <h3 className="mk-h3">From a chat with your assistant</h3>
              <p className="mk-body" style={{ marginTop: 12 }}>
                Dealbeam runs an MCP server with its own sign-in, so it installs as a connector in claude.ai and ChatGPT,
                or with a personal key in Claude Code and Cursor. The assistant can read and write what you can, and no
                more. It can&apos;t delete, change billing or set passwords, and it can&apos;t email someone new until you
                say yes.
              </p>
            </div>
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
            </figure>
          </div>
        </div>
      </section>

      {/* ── Part 5: price ────────────────────────────────────────────── */}
      <section id="price" data-part="5. Price" data-pricing="true" className="mk-part" aria-labelledby="p5-title">
        <div className="mk-container">
          <PartLabel n={5}>Price</PartLabel>
          <div className="mk-part-intro">
            <h2 id="p5-title" className="mk-h2">One price for the workspace. Nothing per seat.</h2>
            <p className="mk-body">
              Start on Free with one page. Pay when the second deal needs one. Every plan gets the full buyer analytics;
              the paid plans add pages, people and the badge removal.
            </p>
          </div>
          <PlanTable headingId="p5-title" />
        </div>
      </section>

      {/* ── Part 6: not built ────────────────────────────────────────── */}
      <section id="not-built" data-part="6. Not built yet" className="mk-part rose" aria-labelledby="p6-title">
        <div className="mk-container">
          <PartLabel n={6}>Not on this form</PartLabel>
          <div className="mk-part-intro">
            <h2 id="p6-title" className="mk-h2">What Dealbeam doesn&apos;t do yet.</h2>
            <p className="mk-body">If one of these decides it for you, better to know now than in week two.</p>
          </div>
          <dl className="mk-notbuilt">
            {NOT_BUILT.map((n) => (
              <div key={n.item}><dt>{n.item}</dt><dd>{n.detail}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── Part 7: questions ────────────────────────────────────────── */}
      <section id="questions" data-part="7. Questions" className="mk-part" aria-labelledby="p7-title">
        <div className="mk-container">
          <PartLabel n={7}>Questions</PartLabel>
          <h2 id="p7-title" className="mk-h2" style={{ marginBottom: 40 }}>Asked before you buy.</h2>
          <QuestionList entries={LANDING_FAQ} />
        </div>
      </section>

      {/* ── Close: sign here + the visit receipt ─────────────────────── */}
      <section className="mk-part" aria-labelledby="close-title">
        <div className="mk-container">
          <div className="mk-close">
            <div>
              <h2 id="close-title" className="mk-h1">Send the next proposal as a page.</h2>
              <p className="mk-lead" style={{ marginTop: 20 }}>
                The Free plan has no time limit. Your buyer will never be asked to sign up for anything.
              </p>
              <div className="mk-sign">
                <div className="mk-sign-line"><span className="mk-sign-x" aria-hidden>×</span></div>
                <Link href="/auth/signup" className="mk-btn">Make a page, free</Link>
              </div>
            </div>
            <VisitReceipt />
          </div>
        </div>
      </section>
    </>
  )
}
