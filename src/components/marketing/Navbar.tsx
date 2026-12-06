"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useId, useState } from "react"
import { APP_NAME } from "@/lib/constants"
import { BrandMark } from "./BrandMark"

const NAV_LINKS = [
  { label: "How it works", href: "/#analytics" },
  { label: "Features", href: "/features" },
  { label: "Templates", href: "/examples" },
  { label: "Pricing", href: "/pricing" },
]

/**
 * Sticky header on a blurred cream bar: brand, four links, sign in, one
 * button. Under 900px the links fold into a disclosure menu.
 */
export default function Navbar() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const menuId = useId()

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  const isCurrent = (href: string) => !href.includes("#") && (pathname === href || pathname.startsWith(`${href}/`))

  return (
    <header className="mk-header">
      <div className="mk-container">
        <nav className="mk-nav" aria-label="Main">
          <Link href="/" className="mk-brand"><BrandMark />{APP_NAME}</Link>
          <div className="mk-nav-links">
            {NAV_LINKS.map((l) => (
              <Link key={l.href} href={l.href} aria-current={isCurrent(l.href) ? "page" : undefined}>{l.label}</Link>
            ))}
          </div>
          <div className="mk-nav-actions">
            <Link href="/auth/signin" className="signin">Sign in</Link>
            <Link href="/auth/signup" className="mk-btn small">Start free</Link>
            <button
              type="button"
              className="mk-btn small ghost mk-menu-btn"
              aria-expanded={open}
              aria-controls={menuId}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? "Close" : "Menu"}
            </button>
          </div>
        </nav>
        <div id={menuId} className="mk-menu" data-open={open ? "true" : "false"}>
          {NAV_LINKS.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
          <Link href="/auth/signin">Sign in</Link>
        </div>
      </div>
    </header>
  )
}
