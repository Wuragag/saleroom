#!/usr/bin/env node
// `npm run build`: prisma migrate deploy (only where allowed) → prisma generate → next build.
//
// Preview and Production on Vercel used to share one database, so every push to
// any branch applied that branch's migrations to production. A half-finished
// branch migration then failed (P3009) and blocked every deploy until someone
// fixed `_prisma_migrations` by hand (2026-12-03 incident).
//
// Rule: migrations run only when
//   - VERCEL_ENV=production, or
//   - PRISMA_MIGRATE_ON_BUILD=1, for an environment that has its OWN database
//     (e.g. Preview once it points at a Neon branch). Set it per Vercel
//     environment, never on one that shares the production DATABASE_URL.
// PRISMA_MIGRATE_ON_BUILD=0 turns migrations off everywhere, production included.
// Everything else (previews, local `npm run build`, CI) builds without
// touching the database schema.

import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export function shouldMigrate(env) {
  const flag = env.PRISMA_MIGRATE_ON_BUILD;
  if (flag === "0") return false;
  if (flag === "1") return true;
  return env.VERCEL_ENV === "production";
}

// Migrations rewritten to be fully idempotent after the 2026-12-03 incident.
// If one of them is recorded as FAILED (P3009), it is safe to mark it rolled
// back and let `migrate deploy` re-run it: every statement is a no-op where
// the object already exists. Never add a migration here unless it is.
export const SELF_HEALING_MIGRATIONS = [
  "20261204000000_recording_streams",
  "20261204010000_intent_signals",
];

/**
 * `prisma migrate deploy`, recovering once from P3009 when the failed
 * migration is one of SELF_HEALING_MIGRATIONS: mark it rolled back, re-run.
 */
function migrateDeploy() {
  const first = spawnSync("npx", ["prisma", "migrate", "deploy"], {
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  const out = `${first.stdout ?? ""}${first.stderr ?? ""}`;
  process.stdout.write(out);
  if (first.error) throw first.error;
  if (first.status === 0) return;
  const failed = out.includes("P3009")
    ? SELF_HEALING_MIGRATIONS.filter((name) => out.includes(name))
    : [];
  if (failed.length === 0) process.exit(first.status ?? 1);
  for (const name of failed) {
    console.log(`[build] ${name} is recorded as failed; it is idempotent, re-running it.`);
    run("npx", ["prisma", "migrate", "resolve", "--rolled-back", name]);
  }
  run("npx", ["prisma", "migrate", "deploy"]);
}

function run(cmd, args) {
  console.log(`\n> ${cmd} ${args.join(" ")}`);
  const result = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (shouldMigrate(process.env)) {
    migrateDeploy();
  } else {
    console.log(
      `[build] Skipping prisma migrate deploy (VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}, ` +
        `PRISMA_MIGRATE_ON_BUILD=${process.env.PRISMA_MIGRATE_ON_BUILD ?? "unset"}). ` +
        "Migrations run only on production builds or when PRISMA_MIGRATE_ON_BUILD=1.",
    );
  }
  run("npx", ["prisma", "generate"]);
  run("npx", ["next", "build"]);
}
