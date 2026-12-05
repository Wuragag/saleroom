"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { buildTabAnchors, tabIdForHash } from "@/lib/tab-anchor";

/** Sanitize a URL to prevent javascript: and data: XSS attacks */
function sanitizeUrl(url: string): string {
  if (!url) return "#";
  const trimmed = url.trim();
  // Block dangerous protocols
  if (/^\s*(javascript|data|vbscript)\s*:/i.test(trimmed)) return "#";
  // Auto-prefix protocol-less URLs
  if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith("/") && !trimmed.startsWith("mailto:") && !trimmed.startsWith("tel:")) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export interface PublishedTab {
  id: string;
  name: string;
  /** Sanitized HTML rendered server-side by renderPubHtml (src/lib/pub-html.ts). */
  html: string;
}

interface Link {
  id: string;
  label: string;
  url: string;
}

interface TabbedPageViewProps {
  tabs: PublishedTab[];
  links?: Link[];
  /** @deprecated Colours come from the --pub-* theme vars; kept for callers. */
  accentColor?: string;
  tabPlacement?: "top" | "left";
  /** Rendered under the active tab, inside the content column (e.g. the
   *  Mutual Action Plan), so it lines up with the content in every layout. */
  after?: ReactNode;
}

const TAB_FONT = "var(--pub-font-body, var(--font-dm-sans, sans-serif))";

/**
 * Buyer-facing tab switcher. The content arrives as ready HTML per tab, so
 * switching is a pure DOM swap. Tabs follow the WAI-ARIA tabs pattern
 * (roving tabindex, arrow keys) and mirror into the URL hash so a section
 * can be deep-linked ("…#pricing").
 */
export function TabbedPageView({
  tabs,
  links = [],
  tabPlacement = "top",
  after,
}: TabbedPageViewProps) {
  const [activeTabId, setActiveTabId] = useState(tabs[0]?.id ?? "");
  // Key changes on tab switch to trigger CSS fade animation
  const [contentKey, setContentKey] = useState(0);
  const anchors = useMemo(() => buildTabAnchors(tabs), [tabs]);
  const tabButtons = useRef(new Map<string, HTMLButtonElement>());
  const scrollerRef = useRef<HTMLDivElement>(null);
  // The left placement is a vertical rail only from 768px up (globals.css);
  // below that it is the same horizontal strip as "top".
  const [railVertical, setRailVertical] = useState(true);
  useEffect(() => {
    if (tabPlacement !== "left") return;
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setRailVertical(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [tabPlacement]);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const showTabs = tabs.length > 1;
  const hasLinks = links.length > 0;

  // Notify the buyer analytics tracker (decoupled via custom event)
  const notifyTracker = (tab: PublishedTab) => {
    window.dispatchEvent(
      new CustomEvent("sr:tab_view", {
        detail: { tabId: tab.id, tabName: tab.name },
      })
    );
  };

  // Deep link: "#pricing" opens the matching tab. The hash never reaches the
  // server, so the first tab is what gets server-rendered and the switch
  // happens on mount.
  useEffect(() => {
    const id = tabIdForHash(window.location.hash, anchors);
    if (!id || id === tabs[0]?.id) return;
    const tab = tabs.find((t) => t.id === id);
    if (!tab) return;
    setActiveTabId(id);
    setContentKey((k) => k + 1);
    notifyTracker(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the active pill visible in the horizontally scrolling strip
  // (phones). Only scrollLeft moves — never the page.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const btn = tabButtons.current.get(activeTabId);
    if (!scroller || !btn || scroller.scrollWidth <= scroller.clientWidth) return;
    if (!scroller.contains(btn)) return;
    const pad = 24;
    const box = scroller.getBoundingClientRect();
    const r = btn.getBoundingClientRect();
    if (r.left - pad < box.left) scroller.scrollLeft -= box.left - r.left + pad;
    else if (r.right + pad > box.right) scroller.scrollLeft += r.right - box.right + pad;
  }, [activeTabId]);

  const handleTabChange = (tabId: string) => {
    if (tabId === activeTabId) return;
    const tab = tabs.find((t) => t.id === tabId);
    if (!tab) return;
    setActiveTabId(tabId);
    setContentKey((k) => k + 1);
    notifyTracker(tab);
    // Keep the URL shareable: the first tab is the bare link, others carry
    // their #anchor. replaceState so the back button isn't spammed.
    const { pathname, search } = window.location;
    const anchor = anchors.get(tabId);
    const url =
      tabId === tabs[0]?.id || !anchor
        ? `${pathname}${search}`
        : `${pathname}${search}#${anchor}`;
    window.history.replaceState(window.history.state, "", url);
  };

  // Roving tabindex + arrow-key navigation (WAI-ARIA tabs pattern)
  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const n = tabs.length;
    let next: number;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = (index + 1) % n;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = (index - 1 + n) % n;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = n - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    const tab = tabs[next];
    handleTabChange(tab.id);
    tabButtons.current.get(tab.id)?.focus();
  };

  const anchorFor = (tab: PublishedTab) => anchors.get(tab.id) ?? tab.id;

  /** ARIA + interaction props shared by both tab-bar layouts. */
  const tabProps = (tab: PublishedTab, index: number) => {
    const isActive = tab.id === activeTab?.id;
    const anchor = anchorFor(tab);
    return {
      id: `tab-${anchor}`,
      role: "tab" as const,
      "aria-selected": isActive,
      "aria-controls": `panel-${anchor}`,
      tabIndex: isActive ? 0 : -1,
      ref: (el: HTMLButtonElement | null) => {
        if (el) tabButtons.current.set(tab.id, el);
        else tabButtons.current.delete(tab.id);
      },
      onClick: () => handleTabChange(tab.id),
      onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => handleTabKeyDown(e, index),
    };
  };

  /* Tab content with fade-in on change. The HTML is already sanitized. */
  const panel = activeTab ? (
    <div
      key={contentKey}
      id={showTabs ? `panel-${anchorFor(activeTab)}` : undefined}
      role={showTabs ? "tabpanel" : undefined}
      aria-labelledby={showTabs ? `tab-${anchorFor(activeTab)}` : undefined}
      className="pub-tab-content"
    >
      <div className="pub-content" dangerouslySetInnerHTML={{ __html: activeTab.html }} />
    </div>
  ) : null;

  /** External links — reused in every layout */
  const linkItems = (className: string) =>
    links.map((link) => (
      <a
        key={link.id}
        href={sanitizeUrl(link.url)}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        style={{ fontFamily: TAB_FONT }}
      >
        <ExternalLink aria-hidden="true" />
        <span>{link.label}</span>
      </a>
    ));

  /** Pill tabs (WAI-ARIA tablist). */
  const tabList = (orientation: "horizontal" | "vertical", className: string) => (
    <div
      className={`pub-tab-bar ${className}`}
      role="tablist"
      aria-label="Page sections"
      aria-orientation={orientation}
    >
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          type="button"
          {...tabProps(tab, index)}
          className="pub-nav-tab"
          style={{ fontFamily: TAB_FONT }}
        >
          <span>{tab.name}</span>
        </button>
      ))}
    </div>
  );

  /** Sticky, horizontally scrollable pill strip. With the left placement the
   *  same element is restyled into a sticky vertical rail on wider screens
   *  (globals.css), so there is only ever one tablist. */
  const strip = (orientation: "horizontal" | "vertical") => (
    <div className="pub-tabstrip">
      <div className="pub-nav-scroll" ref={scrollerRef}>
        {tabList(orientation, "pub-nav")}
        {hasLinks && <div className="pub-nav-links">{linkItems("pub-nav-link")}</div>}
      </div>
    </div>
  );

  /* ── No tabs (single section) ── */
  if (!showTabs) {
    return (
      <div className="pub-tabs" data-placement="single">
        {hasLinks && <div className="pub-links-row">{linkItems("pub-nav-link")}</div>}
        {panel}
        {after}
      </div>
    );
  }

  /* ── Left placement ── */
  /* Desktop: sticky rail. Phones: the same sticky pill strip as top. */
  if (tabPlacement === "left") {
    return (
      <div className="pub-tabs" data-placement="left">
        {strip(railVertical ? "vertical" : "horizontal")}
        <div className="pub-tabs-main">
          {panel}
          {after}
        </div>
      </div>
    );
  }

  /* ── Top placement (default) ── */
  return (
    <div className="pub-tabs" data-placement="top">
      {strip("horizontal")}
      {panel}
      {after}
    </div>
  );
}
