import Link from "next/link"
import { APP_NAME } from "@/lib/constants"

const COLS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "How it reads", href: "/#your-copy" },
      { label: "Features", href: "/features" },
      { label: "Templates", href: "/examples" },
      { label: "Use cases", href: "/use-cases" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    title: "Straight answers",
    links: [
      { label: "How a read is scored", href: "/#score" },
      { label: "What isn't built yet", href: "/#not-built" },
      { label: "Questions", href: "/#questions" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", href: "/auth/signin" },
      { label: "Start free", href: "/auth/signup" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", href: "/legal/privacy" },
      { label: "Terms", href: "/legal/terms" },
      { label: "Cookies", href: "/legal/cookies" },
      { label: "DPA", href: "/legal/dpa" },
      { label: "KVKK", href: "/legal/kvkk" },
      { label: "US privacy rights", href: "/legal/privacy#us-state-privacy" },
    ],
  },
]

export default function Footer() {
  return (
    <footer className="mk-footer">
      <div className="mk-container">
        <div className="mk-footer-cols">
          <div className="mk-footer-col brand">
            <Link href="/" className="mk-brand">{APP_NAME}</Link>
            <p className="mk-small" style={{ maxWidth: 300, marginTop: 6 }}>
              Deal pages in two copies. One goes to the buyer, one stays with you.
            </p>
          </div>
          {COLS.map((col) => (
            <nav key={col.title} className="mk-footer-col" aria-label={col.title}>
              <h2>{col.title}</h2>
              {col.links.map((l) => <Link key={l.label} href={l.href}>{l.label}</Link>)}
            </nav>
          ))}
        </div>
        <div className="mk-footer-base">
          <span className="mk-small">&copy; {new Date().getFullYear()} {APP_NAME}</span>
          <span className="mk-small">Screenshots on this site are the product, with a demo workspace.</span>
        </div>
      </div>
    </footer>
  )
}
