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

function run(cmd, args) {
  console.log(`\n> ${cmd} ${args.join(" ")}`);
  const result = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (shouldMigrate(process.env)) {
    run("npx", ["prisma", "migrate", "deploy"]);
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
