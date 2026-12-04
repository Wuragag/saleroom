/**
 * The marketing site prints product rules verbatim (the score table, intent
 * labels, plan limits, MCP tool names, template tabs). These tests pin that
 * copy to the code, so a change to the product fails here until the site is
 * updated too.
 */
import { readdirSync, readFileSync } from "fs"
import { join } from "path"
import { describe, expect, it } from "vitest"
import {
  computeSessionScore,
  HIGH_INTENT_SCORE,
  INTENT_ACTIVE_DAYS,
  INTENT_DORMANT_DAYS,
  MIN_SCORED_TAB_SECONDS,
  visitorScoreFrom,
  WARM_SCORE,
} from "@/lib/engagement-score"
import { PLAN_LIMITS } from "@/lib/plan-limits"
import { COUNTING_RULES, INTENT_ROWS, LANDING_TEMPLATES, MCP_TRANSCRIPT, SCORE_FOOTNOTE, SCORE_ROWS } from "@/data/marketing/landing"
import { PRICING_ROWS, PRICING_TIERS } from "@/data/marketing/pricing"
import { FEATURES } from "@/data/marketing/features"

const base = {
  uniqueTabsViewed: 0,
  pricingTabViewed: false,
  ctaClicked: false,
  fileDownloaded: false,
  isReturn: false,
  durationSeconds: 0,
}
const delta = (patch: Partial<typeof base>) => computeSessionScore({ ...base, ...patch }) - computeSessionScore(base)

describe("score table on the landing page", () => {
  it("lists the weights computeSessionScore uses", () => {
    const actual = [
      `+${computeSessionScore(base)}`,
      `+${delta({ uniqueTabsViewed: 1 })} each`,
      `+${delta({ uniqueTabsViewed: 1, pricingTabViewed: true })}`,
      `+${delta({ ctaClicked: true })}`,
      `+${delta({ fileDownloaded: true })}`,
      `+${delta({ durationSeconds: 60 })} / +${delta({ durationSeconds: 180 })}`,
      `+${delta({ isReturn: true })}`,
    ]
    expect(SCORE_ROWS.map((r) => r.points)).toEqual(actual)
  })

  it("caps tab points at four tabs", () => {
    expect(delta({ uniqueTabsViewed: 5 })).toBe(delta({ uniqueTabsViewed: 4 }))
    expect(SCORE_ROWS[1].signal).toContain("up to four")
  })

  it("states the cap and the visitor bonus", () => {
    expect(computeSessionScore({ ...base, uniqueTabsViewed: 9, pricingTabViewed: true, ctaClicked: true, fileDownloaded: true, isReturn: true, durationSeconds: 999 })).toBe(100)
    expect(visitorScoreFrom(50, 2) - 50).toBe(5)
    expect(visitorScoreFrom(50, 9) - 50).toBe(10)
    expect(SCORE_FOOTNOTE).toContain("100")
    expect(SCORE_FOOTNOTE).toContain("plus 5 for each extra session up to 10")
  })

  it("prints the intent thresholds", () => {
    const text = INTENT_ROWS.map((r) => r.rule).join(" ")
    expect(text).toContain(`${HIGH_INTENT_SCORE} or more`)
    expect(text).toContain(`${WARM_SCORE} or more`)
    expect(text).toContain(`under ${WARM_SCORE}`)
    expect(text).toContain(`last ${INTENT_ACTIVE_DAYS} days`)
    expect(text).toContain(`${INTENT_ACTIVE_DAYS} to ${INTENT_DORMANT_DAYS} days`)
    expect(text).toContain(`more than ${INTENT_DORMANT_DAYS} days`)
  })

  it("prints the per-tab minimum", () => {
    const words = ["zero", "one", "two", "three", "four", "five"]
    const rule = COUNTING_RULES.map((r) => `${r.title} ${r.body}`).join(" ")
    expect(rule).toContain(`${MIN_SCORED_TAB_SECONDS} seconds`)
    expect(rule.toLowerCase()).toContain(`${words[MIN_SCORED_TAB_SECONDS]} seconds`)
  })
})

describe("plan table", () => {
  const show = (n: number) => (n === -1 ? "Unlimited" : n.toLocaleString("en-US"))
  const yes = (b: boolean) => (b ? "Yes" : "No")
  const row = (label: string) => PRICING_ROWS.find((r) => r.label === label)!.values
  const plans = PRICING_TIERS.map((t) => PLAN_LIMITS[t.key])

  it("matches PLAN_LIMITS", () => {
    expect(row("Deal pages")).toEqual(plans.map((p) => show(p.maxPages)))
    expect(row("Tabs per page")).toEqual(plans.map((p) => show(p.maxTabsPerPage)))
    expect(row("People in the workspace")).toEqual(plans.map((p) => show(p.maxTeamMembers)))
    expect(row("Open deals in the pipeline")).toEqual(plans.map((p) => show(p.maxDeals)))
    expect(row("AI credits each month")).toEqual(plans.map((p) => show(p.aiCreditsPerMonth)))
    expect(row("Synced blocks")).toEqual(plans.map((p) => (p.maxSyncedBlocks === 0 ? "None" : show(p.maxSyncedBlocks))))
    expect(row("Password-protected pages")).toEqual(plans.map((p) => yes(p.passwordProtection)))
    expect(row("Remove the Dealbeam badge")).toEqual(plans.map((p) => yes(p.hideBranding)))
  })
})

describe("MCP claims", () => {
  const dir = join(process.cwd(), "src/lib/mcp")
  const tools = new Set(
    readdirSync(dir)
      .filter((f) => f.endsWith("-tools.ts"))
      .flatMap((f) => [...readFileSync(join(dir, f), "utf8").matchAll(/registerTool\(\s*"([a-z_]+)"/g)].map((m) => m[1])),
  )

  it("names only real tools in the transcript", () => {
    for (const line of MCP_TRANSCRIPT) if (line.who === "tool") expect(tools).toContain(line.name)
  })

  it("states the tool count", () => {
    const assistants = FEATURES.find((f) => f.slug === "assistants")!
    expect(assistants.detailBody.join(" ")).toContain(`${tools.size} tools`)
    expect(assistants.highlights.join(" ")).toContain(`${tools.size} tools`)
  })
})

describe("template list", () => {
  it("uses the seeded template names and tabs", () => {
    const seed = readFileSync(join(process.cwd(), "prisma/seed.ts"), "utf8")
    const tabsByConst = new Map<string, string[]>()
    let current = ""
    const lines = seed.split("\n")
    for (let i = 0; i < lines.length; i++) {
      const head = lines[i].match(/^const ([a-zA-Z]+Tabs) = \[/)
      if (head) {
        current = head[1]
        tabsByConst.set(current, [])
      }
      if (current && /^ {2}tab\($/.test(lines[i])) tabsByConst.get(current)!.push(lines[i + 1].trim().replace(/^"|",?$/g, ""))
    }
    for (const t of LANDING_TEMPLATES) {
      const block = seed.match(new RegExp(`name: "${t.title}",[\\s\\S]*?tabs: ([a-zA-Z]+Tabs)`))
      expect(block, t.title).not.toBeNull()
      expect(t.tabs, t.title).toEqual(tabsByConst.get(block![1]))
    }
  })
})
