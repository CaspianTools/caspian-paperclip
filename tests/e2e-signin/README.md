# Sign-in browser suite

Playwright tests that drive real email/password sign-in against a throwaway
Paperclip instance. CI runs them on every pull request (`.github/workflows/browser-tests.yml`, job **Browser tests**).

```sh
pnpm exec playwright install chromium   # once
pnpm test:e2e:signin
E2E_ARGS="--grep wrong --headed" pnpm test:e2e:signin
```

What the suite does:

- `playwright.config.ts` writes a fresh instance config in a temp directory
  (`authenticated` mode, loopback only) and starts the server itself on port
  **9124** with an embedded Postgres on port **9150**. `reuseExistingServer` is
  off, so it never attaches to a developer's running Paperclip.
- Every provider key, telemetry endpoint and `DATABASE_URL` is unset before the
  server starts. Telemetry is disabled. No test reaches a live service.
- `seed.setup.ts` signs up a made-up owner, accepts the first-admin bootstrap
  invite, and creates a company with one backlog task (no agent, so no model
  call).
- `sign-in.spec.ts` covers the public pages, the sign-in form, a wrong password,
  an unknown email, landing on the board after sign-in, a deep link through
  sign-in, and commenting on a task.

Reports go to `playwright-report/e2e-signin/` and traces to
`test-results/e2e-signin/` at the repository root (kept only for failures).
