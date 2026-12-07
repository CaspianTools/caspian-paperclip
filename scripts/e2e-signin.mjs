#!/usr/bin/env node
// Runs the sign-in browser suite (tests/e2e-signin). Extra Playwright
// arguments come from E2E_ARGS, for example:
//   E2E_ARGS="--grep wrong --headed" pnpm test:e2e:signin
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const playwrightCli = require.resolve("@playwright/test/cli");

const extraArgs = (process.env.E2E_ARGS ?? "")
  .match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)
  ?.map((arg) => arg.replace(/^(["'])(.*)\1$/, "$2")) ?? [];

const result = spawnSync(
  process.execPath,
  [playwrightCli, "test", "--config", "tests/e2e-signin/playwright.config.ts", ...extraArgs, ...process.argv.slice(2)],
  { cwd: repoRoot, stdio: "inherit" },
);
process.exit(result.status ?? 1);
