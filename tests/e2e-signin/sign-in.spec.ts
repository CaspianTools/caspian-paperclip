import { expect, test } from "@playwright/test";
import { OWNER, SEED_COMPANY, SEED_TASK, openSignIn, readSeed, signIn } from "./fixtures";

test.describe("public pages", () => {
  test("health endpoint reports an authenticated instance that is ready", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.ok()).toBe(true);
    const health = await res.json();
    expect(health.deploymentMode).toBe("authenticated");
    expect(health.bootstrapStatus).toBe("ready");
  });

  test("a signed-out visitor is sent to the sign-in page", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/auth(\?|$)/);
    await expect(page.getByRole("heading", { name: "Sign in to Paperclip" })).toBeVisible();
  });

  test("board API refuses a signed-out request", async ({ request }) => {
    const res = await request.get("/api/companies");
    expect([401, 403]).toContain(res.status());
    expect(await res.text()).not.toContain("Caspian Test Co");
  });
});

test.describe("sign-in form", () => {
  test("shows email, password and the sign-in button, and switches to sign-up", async ({ page }) => {
    await openSignIn(page);
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();

    await page.getByRole("button", { name: "Create one" }).click();
    await expect(page.getByRole("heading", { name: "Create your Paperclip account" })).toBeVisible();
    await expect(page.getByLabel("Name")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create Account" })).toBeVisible();
  });

  test("a wrong password is refused", async ({ page }) => {
    await signIn(page, OWNER.email, "definitely-not-the-password");
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/auth/);
    const session = await page.request.get("/api/auth/get-session");
    expect(await session.text()).not.toContain(OWNER.email);
  });

  test("an unknown email is refused", async ({ page }) => {
    await signIn(page, "nobody@signin-e2e.test", OWNER.password);
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/auth/);
  });
});

test.describe("signed in", () => {
  test("signing in lands on the company board", async ({ page }) => {
    const seed = readSeed();
    await signIn(page);
    await expect(page).not.toHaveURL(/\/auth/);
    await expect(page).toHaveURL(new RegExp(`/${seed.issuePrefix}(/|$)`));
    await expect(page.getByText(SEED_COMPANY).first()).toBeVisible();
  });

  test("a signed-in owner opens a task and its comment survives a reload", async ({ page }) => {
    const seed = readSeed();
    await signIn(page);
    await expect(page).not.toHaveURL(/\/auth/);

    await page.goto(`/${seed.issuePrefix}/issues/${seed.taskIdentifier}`);
    await expect(page.getByRole("heading", { name: SEED_TASK, exact: true })).toBeVisible();

    const comment = `Checked by the browser suite at ${Date.now()}`;
    const composer = page.getByTestId("task-chat-composer-input");
    await expect(composer).toBeVisible();
    await composer.click();
    await page.keyboard.type(comment);
    await page.keyboard.press("Enter");
    await expect(page.getByText(comment, { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole("heading", { name: SEED_TASK, exact: true })).toBeVisible();
    await expect(page.getByText(comment, { exact: true })).toBeVisible();
  });

  test("a deep link survives sign-in", async ({ page }) => {
    const seed = readSeed();
    const target = `/${seed.issuePrefix}/issues/${seed.taskIdentifier}`;
    await page.goto(target);
    await expect(page).toHaveURL(/\/auth/);
    await page.getByLabel("Email").fill(OWNER.email);
    await page.getByLabel("Password").fill(OWNER.password);
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(new RegExp(`${target}$`));
    await expect(page.getByRole("heading", { name: SEED_TASK, exact: true })).toBeVisible();
  });
});
