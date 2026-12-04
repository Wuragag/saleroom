import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { SELF_HEALING_MIGRATIONS, shouldMigrate } from "../../../scripts/build.mjs";

// Preview builds share the production database on Vercel; a branch migration
// applied from a preview broke every deploy on 2026-12-03 (P3009).
describe("build: when prisma migrate deploy runs", () => {
  it("runs on Vercel production builds", () => {
    expect(shouldMigrate({ VERCEL_ENV: "production" })).toBe(true);
  });

  it("skips previews, development and non-Vercel builds", () => {
    expect(shouldMigrate({ VERCEL_ENV: "preview" })).toBe(false);
    expect(shouldMigrate({ VERCEL_ENV: "development" })).toBe(false);
    expect(shouldMigrate({})).toBe(false);
  });

  it("PRISMA_MIGRATE_ON_BUILD=1 opts an environment with its own DB in", () => {
    expect(shouldMigrate({ VERCEL_ENV: "preview", PRISMA_MIGRATE_ON_BUILD: "1" })).toBe(true);
  });

  it("PRISMA_MIGRATE_ON_BUILD=0 opts out, production included", () => {
    expect(shouldMigrate({ VERCEL_ENV: "production", PRISMA_MIGRATE_ON_BUILD: "0" })).toBe(false);
  });

  it("ignores other flag values", () => {
    expect(shouldMigrate({ VERCEL_ENV: "preview", PRISMA_MIGRATE_ON_BUILD: "true" })).toBe(false);
  });
});

// These migrations re-create objects production already has (applied by
// preview builds under other migration names). They must stay idempotent or
// the next production deploy fails with 42701 and records a P3009 — and the
// build re-runs them after a recorded failure (SELF_HEALING_MIGRATIONS), which
// is only safe because of this.
describe("migrations that must stay idempotent against production", () => {
  const read = (name: string) =>
    readFileSync(path.join(__dirname, "../../../prisma/migrations", name, "migration.sql"), "utf8")
      .split("\n")
      .filter((line) => !line.trim().startsWith("--"))
      .join("\n");

  it("the build only self-heals these migrations", () => {
    expect(SELF_HEALING_MIGRATIONS).toEqual([
      "20261204000000_recording_streams",
      "20261204010000_intent_signals",
    ]);
  });

  for (const name of SELF_HEALING_MIGRATIONS) {
    it(`${name} guards every ADD COLUMN / CREATE INDEX / DROP INDEX`, () => {
      const sql = read(name);
      expect(sql).not.toMatch(/ADD COLUMN\s+(?!IF NOT EXISTS)/i);
      expect(sql).not.toMatch(/CREATE (UNIQUE )?INDEX\s+(?!IF NOT EXISTS)/i);
      expect(sql).not.toMatch(/DROP INDEX\s+(?!IF EXISTS)/i);
    });
  }
});
