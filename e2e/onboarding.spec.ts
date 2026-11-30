import { expect, test, type Page } from "@playwright/test";

/**
 * Onboarding checks.
 *
 * The unauthenticated redirect runs in the normal suite. The flow tests need a
 * real Supabase user + FastAPI backend, so they follow the same opt-in as the
 * authenticated responsive suite:
 *
 *   E2E_FULL_STACK=1 E2E_EMAIL=you@example.com E2E_PASSWORD=secret npm run test:e2e
 */
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const fullStackEnabled = process.env.E2E_FULL_STACK === "1" && Boolean(email && password);

const VIEWPORTS = [
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
];

async function overflowPx(page: Page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    return Math.max(doc.scrollWidth, document.body.scrollWidth) - doc.clientWidth;
  });
}

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email!);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/\/(dashboard|onboarding)/, { timeout: 30_000 });
}

test.describe("onboarding access", () => {
  test("signed-out visitors are sent to login without overflow", async ({ page }) => {
    await page.goto("/onboarding/welcome", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/login/);
    await expect(page.getByLabel("Email address")).toBeVisible();
    expect(await overflowPx(page)).toBeLessThanOrEqual(1);
  });
});

test.describe("onboarding flow", () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      !fullStackEnabled,
      "Set E2E_FULL_STACK=1 and E2E_EMAIL/E2E_PASSWORD with the FastAPI backend running."
    );
    test.skip(
      testInfo.project.name !== "phone",
      "Viewport matrix for this spec is driven explicitly inside each test."
    );
  });

  for (const viewport of VIEWPORTS) {
    test(`completes the happy path at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await login(page);
      await page.goto("/onboarding/welcome?replay=1");

      await expect(page.getByRole("heading", { name: /Your money, finally in clear focus/ })).toBeVisible();
      expect(await overflowPx(page), `${viewport.name} welcome overflow`).toBeLessThanOrEqual(1);

      await page.getByRole("button", { name: "Get started" }).click();
      await page.waitForURL(/\/onboarding\/currency/);
      await expect(page.getByRole("heading", { name: /How should money read/ })).toBeVisible();
      await page.getByRole("button", { name: "Continue" }).click();

      await page.waitForURL(/\/onboarding\/budget-cycle/);
      await page.getByRole("button", { name: "Continue" }).click();

      await page.waitForURL(/\/onboarding\/accounts/);
      await page.getByRole("button", { name: "Continue" }).click();

      await page.waitForURL(/\/onboarding\/categories/);
      await page.getByRole("button", { name: "Continue" }).click();

      await page.waitForURL(/\/onboarding\/privacy/);
      await page.getByRole("button", { name: "Continue" }).click();

      await page.waitForURL(/\/onboarding\/quick-add/);
      await expect(page.getByText("Parsed preview")).toBeVisible();
      await page.getByRole("button", { name: "Finish setup" }).click();

      await page.waitForURL(/\/onboarding\/done/);
      expect(await overflowPx(page), `${viewport.name} done overflow`).toBeLessThanOrEqual(1);
      await page.getByRole("button", { name: "Go to dashboard" }).click();
      await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
      expect(await overflowPx(page), `${viewport.name} dashboard overflow`).toBeLessThanOrEqual(1);
    });

    test(`skip-all exits to a working dashboard at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await login(page);
      await page.goto("/onboarding/welcome?replay=1");
      await page.getByRole("button", { name: "Skip setup", exact: true }).click();
      await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
      await expect(page.locator("body")).toBeVisible();
      expect(await overflowPx(page), `${viewport.name} skip-all overflow`).toBeLessThanOrEqual(1);
    });
  }
});
