import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { expect, test as setup } from "@playwright/test";
import { BASE_URL, CONFIG_PATH, OWNER, SEED_COMPANY, SEED_TASK, type SeedData, seedFilePath } from "./fixtures";

const REPO_ROOT = path.resolve(import.meta.dirname, "../..");

// Issue the first-admin ("bootstrap CEO") invite straight into the throwaway
// database, with the same helper the upstream multi-user suite uses.
function createBootstrapInvite(): string {
  const output = execFileSync(
    process.execPath,
    [
      path.join(REPO_ROOT, "cli/node_modules/tsx/dist/cli.mjs"),
      path.join(REPO_ROOT, "packages/db/scripts/create-auth-bootstrap-invite.ts"),
      "--config",
      CONFIG_PATH,
      "--base-url",
      BASE_URL,
    ],
    { cwd: REPO_ROOT, encoding: "utf8", env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" } },
  ).trim();
  const inviteUrl = output.split(/\r?\n/).pop() ?? "";
  const token = inviteUrl.match(/\/invite\/([^/\s]+)$/)?.[1];
  if (!token) throw new Error(`Bootstrap helper printed no invite URL: ${output}`);
  return token;
}

setup("seed a made-up owner, company and task", async ({ playwright }) => {
  // Better Auth checks the Origin of state-changing requests.
  const api = await playwright.request.newContext({
    baseURL: BASE_URL,
    extraHTTPHeaders: { Origin: BASE_URL },
  });
  try {
    const health = await (await api.get("/api/health")).json();
    expect(health.deploymentMode).toBe("authenticated");
    expect(health.bootstrapStatus).not.toBe("ready");

    const signUp = await api.post("/api/auth/sign-up/email", { data: OWNER });
    expect(signUp.ok(), await signUp.text()).toBe(true);

    const token = createBootstrapInvite();
    const accept = await api.post(`/api/invites/${token}/accept`, { data: { requestType: "human" } });
    expect(accept.ok(), await accept.text()).toBe(true);

    const companyRes = await api.post("/api/companies", { data: { name: SEED_COMPANY } });
    expect(companyRes.ok(), await companyRes.text()).toBe(true);
    const company = await companyRes.json();

    // Unassigned backlog work: no agent, so no provider call is ever made.
    const taskRes = await api.post(`/api/companies/${company.id}/issues`, {
      data: { title: SEED_TASK, status: "backlog" },
    });
    expect(taskRes.ok(), await taskRes.text()).toBe(true);
    const task = await taskRes.json();

    const seed: SeedData = {
      companyId: company.id,
      issuePrefix: company.issuePrefix,
      taskIdentifier: task.identifier,
    };
    fs.writeFileSync(seedFilePath(), JSON.stringify(seed, null, 2));
  } finally {
    await api.dispose();
  }
});
