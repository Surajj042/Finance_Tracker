import { expect, test, type Page } from "@playwright/test";

const PUBLIC_PAGES = ["/login", "/signup", "/forgot-password", "/help", "/privacy", "/terms"];

async function overflowPx(page: Page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    return Math.max(doc.scrollWidth, document.body.scrollWidth) - doc.clientWidth;
  });
}

test.describe("public pages", () => {
  for (const pathname of PUBLIC_PAGES) {
    test(`${pathname} has no horizontal overflow`, async ({ page }) => {
      const response = await page.goto(pathname, { waitUntil: "domcontentloaded" });
      expect(response?.status(), `${pathname} status`).toBeLessThan(400);
      await expect(page.locator("body")).toBeVisible();

      const overflow = await overflowPx(page);
      expect(overflow, `${pathname} overflows horizontally by ${overflow}px`).toBeLessThanOrEqual(1);
    });
  }

  test("protected dashboard route redirects to login without overflow", async ({ page }) => {
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/login/);

    await expect(page.getByLabel("Email address")).toBeVisible();
    const overflow = await overflowPx(page);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
