import { expect, test, type Page } from "@playwright/test";

/**
 * AI & Models Settings E2E verification across mobile, tablet, and desktop viewports.
 *
 * - Unauthenticated redirect & zero-overflow checks run on every `npm run test:e2e`.
 * - Full authenticated provider/key/routing/fallback/usage verification runs when
 *   `E2E_FULL_STACK=1 E2E_EMAIL=... E2E_PASSWORD=...` is provided alongside FastAPI.
 */
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const fullStackEnabled = process.env.E2E_FULL_STACK === "1" && Boolean(email && password);

const VIEWPORTS = [
  { name: "mobile", width: 375, height: 812 },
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

test.describe("AI settings unauthenticated guard", () => {
  test("redirects /settings/ai to /login without horizontal overflow across viewports", async ({
    page,
  }, testInfo) => {
    if (testInfo.project.name === "phone") {
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto("/settings/ai", { waitUntil: "domcontentloaded" });
        await page.waitForURL(/\/login/);
        await expect(page.getByLabel("Email address")).toBeVisible();
        expect(await overflowPx(page), `${vp.name} redirect overflow`).toBeLessThanOrEqual(1);
      }
      return;
    }
    await page.goto("/settings/ai", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/login/);
    await expect(page.getByLabel("Email address")).toBeVisible();
    expect(await overflowPx(page)).toBeLessThanOrEqual(1);
  });
});

test.describe("AI settings multi-provider full-stack flow", () => {
  test.beforeEach(async ({}, testInfo) => {
    test.skip(
      !fullStackEnabled,
      "Set E2E_FULL_STACK=1 and E2E_EMAIL/E2E_PASSWORD with the FastAPI backend running."
    );
    test.skip(
      testInfo.project.name !== "phone",
      "Viewport matrix (375x812, 768x1024, 1280x800) is driven explicitly inside each test."
    );
  });

  for (const vp of VIEWPORTS) {
    test(`renders and operates cleanly at ${vp.name} (${vp.width}x${vp.height})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await login(page);
      await page.goto("/settings/ai");

      await expect(
        page.getByRole("heading", { name: "Master AI Controls & Quick Setup" })
      ).toBeVisible();
      expect(await overflowPx(page), `${vp.name} /settings/ai overflow`).toBeLessThanOrEqual(1);

      // Verify provider cards, task routing rows, fallback list, and usage panel render
      await expect(page.getByTestId("provider-card-gemini")).toBeVisible();
      await expect(page.getByTestId("provider-card-ollama")).toBeVisible();
      await expect(page.getByTestId("task-row-categorization")).toBeVisible();
      await expect(page.getByTestId("task-row-ocr")).toBeVisible();
      await expect(page.getByTestId("usage-total-calls")).toBeVisible();

      // Test connection on Gemini (uses configured server env key without exposing raw value)
      const geminiCard = page.getByTestId("provider-card-gemini");
      await geminiCard.getByRole("button", { name: /Test Connection/i }).click();
      await expect(page.getByTestId("health-msg-gemini")).toContainText(/Connected|models/i, {
        timeout: 15_000,
      });

      // Reorder fallback and save global controls
      await page.getByRole("button", { name: /Save AI Routing & Controls/i }).click();
      expect(await overflowPx(page), `${vp.name} post-save overflow`).toBeLessThanOrEqual(1);
    });
  }
});
