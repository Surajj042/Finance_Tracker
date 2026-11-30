import { expect, test, type Page } from "@playwright/test";

/**
 * Authenticated shell checks. These need a real Supabase user AND the FastAPI
 * backend (the dashboard layout fetches it server-side), so they only run when
 * explicitly enabled:
 *
 *   E2E_FULL_STACK=1 E2E_EMAIL=you@example.com E2E_PASSWORD=secret npm run test:e2e
 */
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const fullStackEnabled = process.env.E2E_FULL_STACK === "1" && Boolean(email && password);

async function expectNoOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return Math.max(doc.scrollWidth, document.body.scrollWidth) - doc.clientWidth;
  });
  expect(overflow, `${label} overflows horizontally by ${overflow}px`).toBeLessThanOrEqual(1);
}

test.describe("authenticated responsive shell", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(
      !fullStackEnabled,
      "Set E2E_FULL_STACK=1 and E2E_EMAIL/E2E_PASSWORD with the FastAPI backend running."
    );

    await page.goto("/login");
    await page.getByLabel("Email address").fill(email!);
    await page.getByLabel("Password", { exact: true }).fill(password!);
    await page.getByRole("button", { name: "Log in" }).click();
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  });

  test("dashboard uses bottom navigation and no desktop sidebar", async ({ page }) => {
    await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
    await expect(page.locator("aside")).toBeHidden();
    await expectNoOverflow(page, "dashboard");

    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Activity" }).click();
    await page.waitForURL(/\/dashboard\/transactions/);
    await expectNoOverflow(page, "transactions");
  });

  test("settings keeps its section tabs and content reachable", async ({ page }) => {
    await page.goto("/settings/appearance");
    const sections = page.getByRole("navigation", { name: "Settings sections" });
    await expect(sections).toBeVisible();
    await expectNoOverflow(page, "settings");

    await sections.getByRole("link", { name: "Security" }).click();
    await page.waitForURL(/\/settings\/privacy-security/);
    await expectNoOverflow(page, "settings/privacy-security");
  });

  test("more sheet exposes settings and privacy controls", async ({ page }) => {
    await page.getByRole("button", { name: "More" }).click();
    await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
    await expect(page.getByText("Privacy mode")).toBeVisible();
  });
});
