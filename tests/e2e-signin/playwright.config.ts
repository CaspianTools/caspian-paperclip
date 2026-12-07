import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

// Sign-in browser suite (CaspianTools). It boots its own throwaway Paperclip
// instance in `authenticated` mode — real email/password sign-in through
// Better Auth — on a dedicated port, with an embedded Postgres in a temp
// directory. Nothing here talks to a live service: every provider key is
// blanked and telemetry is off.
//
// Ports are fixed so this suite never collides with the other CaspianTools
// repositories' browser tests on the same machine: app 9124, embedded
// Postgres 9150.
export const PORT = Number(process.env.PAPERCLIP_SIGNIN_E2E_PORT ?? 9124);
const DB_PORT = Number(process.env.PAPERCLIP_SIGNIN_E2E_DB_PORT ?? 9150);
export const BASE_URL = `http://127.0.0.1:${PORT}`;

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");

// Playwright re-evaluates this file in every worker. Create the temp home once
// in the main process and hand it to the workers through the environment.
const PAPERCLIP_HOME =
  process.env.PAPERCLIP_SIGNIN_E2E_HOME ??
  fs.mkdtempSync(path.join(os.tmpdir(), "paperclip-signin-e2e-"));
process.env.PAPERCLIP_SIGNIN_E2E_HOME = PAPERCLIP_HOME;
const INSTANCE_ID = "signin-e2e";
const INSTANCE_ROOT = path.join(PAPERCLIP_HOME, "instances", INSTANCE_ID);
export const CONFIG_PATH = path.join(INSTANCE_ROOT, "config.json");

if (!fs.existsSync(CONFIG_PATH)) {
  fs.mkdirSync(INSTANCE_ROOT, { recursive: true });
  const config = {
    $meta: { version: 1, updatedAt: new Date().toISOString(), source: "onboard" },
    database: {
      mode: "embedded-postgres",
      embeddedPostgresDataDir: path.join(INSTANCE_ROOT, "db"),
      embeddedPostgresPort: DB_PORT,
      backup: {
        enabled: false,
        intervalMinutes: 60,
        retentionDays: 1,
        dir: path.join(INSTANCE_ROOT, "data", "backups"),
      },
    },
    logging: { mode: "file", logDir: path.join(INSTANCE_ROOT, "logs") },
    server: {
      deploymentMode: "authenticated",
      exposure: "private",
      bind: "loopback",
      host: "127.0.0.1",
      port: PORT,
      allowedHostnames: [],
      serveUi: true,
    },
    telemetry: { enabled: false },
    updates: { checkEnabled: false },
    auth: { baseUrlMode: "explicit", publicBaseUrl: BASE_URL, disableSignUp: false },
    storage: {
      provider: "local_disk",
      localDisk: { baseDir: path.join(INSTANCE_ROOT, "data", "storage") },
      s3: { bucket: "paperclip", region: "us-east-1", prefix: "", forcePathStyle: false },
    },
    secrets: {
      provider: "local_encrypted",
      strictMode: false,
      localEncrypted: { keyFilePath: path.join(INSTANCE_ROOT, "secrets", "master.key") },
    },
  };
  fs.writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`);
}

// Specs read these to find the throwaway instance.
process.env.PAPERCLIP_HOME = PAPERCLIP_HOME;
process.env.PAPERCLIP_INSTANCE_ID = INSTANCE_ID;
process.env.PAPERCLIP_CONFIG = CONFIG_PATH;

// Every credential that could reach a real service is blanked. The suite needs
// none of them, and a developer's shell must not leak one into the server.
const BLANKED_SECRETS = [
  "DATABASE_URL",
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
  "CLAUDE_CODE_OAUTH_TOKEN",
  "OPENAI_API_KEY",
  "OPENROUTER_API_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_API_KEY",
  "GOOGLE_APPLICATION_CREDENTIALS",
  "CURSOR_API_KEY",
  "DAYTONA_API_KEY",
  "E2B_API_KEY",
  "GITHUB_TOKEN",
  "GH_TOKEN",
  "AGENTMAIL_API_KEY",
  "RESEND_API_KEY",
  "SENDGRID_API_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "SLACK_BOT_TOKEN",
  "SLACK_SIGNING_SECRET",
  "DISCORD_BOT_TOKEN",
  "TELEGRAM_BOT_TOKEN",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_SESSION_TOKEN",
  "SENTRY_DSN",
  "SENTRY_DSN_BACKEND",
  "SENTRY_DSN_FRONTEND",
  "SENTRY_AUTH_TOKEN",
  "PAPERCLIP_TELEMETRY_BACKEND_URL",
  "PAPERCLIP_TELEMETRY_BACKEND_TOKEN",
  "PAPERCLIP_TELEMETRY_ENDPOINT",
  "PAPERCLIP_FEEDBACK_EXPORT_BACKEND_URL",
  "PAPERCLIP_FEEDBACK_EXPORT_BACKEND_TOKEN",
  "PAPERCLIP_MANAGED_RUNTIME_PUBLIC_URL",
  "PAPERCLIP_PUBLIC_URL",
  "PAPERCLIP_AUTH_PUBLIC_BASE_URL",
  "BETTER_AUTH_URL",
  "BETTER_AUTH_BASE_URL",
] as const;

// Playwright merges process.env into webServer.env, so unset them here rather
// than passing "" (an empty DATABASE_URL would be read as a connection string).
for (const key of BLANKED_SECRETS) delete process.env[key];

export default defineConfig({
  testDir: ".",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 1 : 0,
  // One throwaway instance, one seeded owner: keep the run serial.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: BASE_URL,
    headless: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "seed", testMatch: /seed\.setup\.ts$/ },
    {
      name: "chromium",
      testMatch: /.*\.spec\.ts$/,
      dependencies: ["seed"],
      use: { browserName: "chromium" },
    },
  ],
  webServer: {
    cwd: REPO_ROOT,
    // Serve the built UI rather than Vite middleware: faster and closer to
    // what ships. Build into the server's first-choice static directory so a
    // stale package build cannot shadow the UI under test.
    command:
      "pnpm --filter @paperclipai/ui build --outDir ../server/ui-dist --emptyOutDir && " +
      `node cli/node_modules/tsx/dist/cli.mjs cli/src/index.ts run --config "${CONFIG_PATH}"`,
    url: `${BASE_URL}/api/health`,
    // Always a fresh throwaway instance: never attach to a developer's server.
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "pipe",
    stderr: "pipe",
    env: {
      NODE_ENV: "test",
      PORT: String(PORT),
      HOST: "127.0.0.1",
      PAPERCLIP_HOME,
      PAPERCLIP_INSTANCE_ID: INSTANCE_ID,
      PAPERCLIP_CONFIG: CONFIG_PATH,
      PAPERCLIP_DEPLOYMENT_MODE: "authenticated",
      PAPERCLIP_DEPLOYMENT_EXPOSURE: "private",
      PAPERCLIP_BIND: "loopback",
      PAPERCLIP_UI_DEV_MIDDLEWARE: "false",
      PAPERCLIP_OPEN_ON_LISTEN: "false",
      PAPERCLIP_NO_BROWSER: "true",
      PAPERCLIP_TELEMETRY_DISABLED: "1",
      DO_NOT_TRACK: "1",
      PAPERCLIP_DB_BACKUP_ENABLED: "false",
      // Better Auth allows 3 sign-ins per 10 seconds per client; the suite
      // signs in more often than that from one address. Test server only.
      PAPERCLIP_AUTH_RATE_LIMIT_ENABLED: "false",
      BETTER_AUTH_SECRET: "signin-e2e-better-auth-secret-not-a-real-key",
      PAPERCLIP_AGENT_JWT_SECRET: "signin-e2e-agent-jwt-secret",
      PAPERCLIP_DECISION_SIGNING_SECRET: "signin-e2e-decision-signing-secret",
      PAPERCLIP_TOOL_ACTION_SIGNING_SECRET: "signin-e2e-tool-action-signing-secret",
    },
  },
  outputDir: "../../test-results/e2e-signin",
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "../../playwright-report/e2e-signin" }],
  ],
});
