import fs from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

// playwright.config.ts sets these in the main process; workers inherit them.
export const BASE_URL = `http://127.0.0.1:${Number(process.env.PAPERCLIP_SIGNIN_E2E_PORT ?? 9124)}`;
export const CONFIG_PATH = requireEnv("PAPERCLIP_CONFIG");

// A made-up owner for the throwaway instance. Not a real person or account.
export const OWNER = {
  name: "Test Owner",
  email: "owner@signin-e2e.test",
  password: "signin-e2e-owner-password",
};
export const SEED_COMPANY = "Caspian Test Co";
export const SEED_TASK = "Review the onboarding checklist";

export type SeedData = {
  companyId: string;
  issuePrefix: string;
  taskIdentifier: string;
};

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set: run this suite through tests/e2e-signin/playwright.config.ts`);
  return value;
}

export function seedFilePath(): string {
  return path.join(requireEnv("PAPERCLIP_SIGNIN_E2E_HOME"), "seed.json");
}

export function readSeed(): SeedData {
  return JSON.parse(fs.readFileSync(seedFilePath(), "utf8")) as SeedData;
}

export async function openSignIn(page: Page) {
  await page.goto("/auth");
  await expect(page.getByRole("heading", { name: "Sign in to Paperclip" })).toBeVisible();
}

export async function signIn(page: Page, email = OWNER.email, password = OWNER.password) {
  await openSignIn(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign In" }).click();
}
