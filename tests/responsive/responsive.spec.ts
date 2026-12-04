import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page, type TestInfo } from "@playwright/test";

const AUTH_STATE_PATH = path.resolve("responsive-audit/.auth.json");
const HAS_AUTH_STATE = fs.existsSync(AUTH_STATE_PATH);
const SNAPSHOT_PROJECTS = new Set(["android-360", "ipad-mini", "laptop-1280"]);

const PUBLIC_ROUTES = [
  { slug: "home", path: "/", snapshot: true },
  { slug: "login", path: "/login", snapshot: true },
  { slug: "signup", path: "/signup", snapshot: false },
  { slug: "help", path: "/help", snapshot: true },
  { slug: "privacy", path: "/privacy", snapshot: false },
  { slug: "terms", path: "/terms", snapshot: false },
  { slug: "design-system", path: "/design-system", snapshot: false },
] as const;

const AUTH_ROUTES = [
  { slug: "dashboard", path: "/dashboard", snapshot: true },
  { slug: "transactions", path: "/dashboard/transactions", snapshot: false },
  { slug: "ious", path: "/dashboard/ious", snapshot: false },
  { slug: "reports", path: "/dashboard/reports", snapshot: false },
  { slug: "investments", path: "/dashboard/investments", snapshot: false },
  { slug: "stock-nabil", path: "/dashboard/investments/stocks/NABIL", snapshot: false },
  { slug: "settings", path: "/settings", snapshot: true },
  { slug: "settings-connected-accounts", path: "/settings/connected-accounts", snapshot: false },
  { slug: "profile", path: "/profile", snapshot: false },
  { slug: "onboarding-currency", path: "/onboarding/currency?replay=1", snapshot: false },
] as const;

async function settlePage(page: Page) {
  await page.waitForLoadState("domcontentloaded");
  await page
    .waitForFunction(
      () => document.title.length > 0 && document.body && document.body.innerText.trim().length > 0,
      { timeout: 10_000 }
    )
    .catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(250);
}

function trackErrors(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const failedAssets: string[] = [];

  page.on("pageerror", (err) => pageErrors.push(String(err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("response", (res) => {
    const url = res.url();
    if (res.status() >= 400 && url.startsWith("http://127.0.0.1")) {
      failedAssets.push(`${res.status()} ${url}`);
    }
  });

  return () => {
    expect(pageErrors, "uncaught pageerror").toEqual([]);
    expect(consoleErrors, "console.error").toEqual([]);
    expect(failedAssets, "failed internal requests").toEqual([]);
  };
}

async function assertResponsiveLayout(page: Page, testInfo: TestInfo, checkTouchTargets: boolean) {
  const metrics = await page.evaluate((touchCheck) => {
    const iw = window.innerWidth;
    const docOverflow = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - iw;
    const viewportMeta = document.querySelector('meta[name="viewport"]')?.getAttribute("content") || "";

    const smallInputs: Array<{ tag: string; size: number }> = [];
    const smallButtons: Array<{ label: string; w: number; h: number }> = [];

    if (touchCheck) {
      for (const el of document.querySelectorAll<HTMLElement>(
        'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([aria-hidden="true"]), textarea, select'
      )) {
        const r = el.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1) continue;
        const fontSize = parseFloat(getComputedStyle(el).fontSize);
        if (fontSize < 15.5) smallInputs.push({ tag: el.tagName.toLowerCase(), size: fontSize });
      }

      for (const el of document.querySelectorAll<HTMLElement>(
        'button[data-size^="icon"], button[data-touch-icon="true"]'
      )) {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (r.width <= 0 || r.height <= 0 || cs.visibility === "hidden" || cs.display === "none") continue;
        if (r.width < 43.5 || r.height < 43.5) {
          smallButtons.push({
            label: el.getAttribute("aria-label") || el.innerText || el.tagName,
            w: Math.round(r.width),
            h: Math.round(r.height),
          });
        }
      }
    }

    return { docOverflow, viewportMeta, smallInputs, smallButtons };
  }, checkTouchTargets);

  expect(metrics.viewportMeta, "viewport-fit=cover meta").toContain("viewport-fit=cover");
  expect(metrics.docOverflow, `horizontal overflow on ${testInfo.project.name}`).toBeLessThanOrEqual(1);
  expect(metrics.smallInputs, "iOS auto-zoom >=16px inputs").toEqual([]);
  expect(metrics.smallButtons, "touch icon buttons >=44px").toEqual([]);
}

test.describe("Public routes responsive & visual regression", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`${route.slug} passes layout, asset, and error checks`, async ({ page }, testInfo) => {
      const assertClean = trackErrors(page);
      const isTouch = Boolean(testInfo.project.use.hasTouch);

      await page.goto(route.path, { waitUntil: "domcontentloaded" });
      await settlePage(page);

      await assertResponsiveLayout(page, testInfo, isTouch && (page.viewportSize()?.width ?? 0) < 1024);
      assertClean();

      if (route.snapshot && SNAPSHOT_PROJECTS.has(testInfo.project.name)) {
        await expect(page).toHaveScreenshot(`${route.slug}.png`, {
          mask: [page.locator("nextjs-portal"), page.locator("[data-nextjs-toast]")],
        });
      }
    });
  }

  test("mobile nav drawer on home fits viewport without overflow", async ({ page }, testInfo) => {
    const width = page.viewportSize()?.width ?? 1280;
    test.skip(width >= 768, "Mobile drawer only rendered below md (768px)");

    await page.goto("/", { waitUntil: "domcontentloaded" });
    await settlePage(page);

    const toggle = page.getByRole("button", { name: /menu|navigation/i }).first();
    await toggle.click();
    await page.waitForTimeout(200);
    await assertResponsiveLayout(page, testInfo, Boolean(testInfo.project.use.hasTouch));
  });
});

test.describe("Authenticated routes responsive & visual regression", () => {
  test.skip(!HAS_AUTH_STATE, "Requires responsive-audit/.auth.json session state for full-stack routes");
  test.use({ storageState: HAS_AUTH_STATE ? AUTH_STATE_PATH : undefined });

  for (const route of AUTH_ROUTES) {
    test(`${route.slug} passes layout, touch, and error checks`, async ({ page }, testInfo) => {
      const assertClean = trackErrors(page);
      const isTouch = Boolean(testInfo.project.use.hasTouch);

      await page.goto(route.path, { waitUntil: "domcontentloaded" });
      await settlePage(page);

      await assertResponsiveLayout(page, testInfo, isTouch && (page.viewportSize()?.width ?? 0) < 1024);
      assertClean();

      if (route.snapshot && SNAPSHOT_PROJECTS.has(testInfo.project.name)) {
        await expect(page).toHaveScreenshot(`${route.slug}.png`, {
          mask: [
            page.locator("nextjs-portal"),
            page.locator("[data-nextjs-toast]"),
            page.locator("button:has-text('unread'), button[aria-label*='notification']"),
          ],
        });
      }
    });
  }

  test("edit transaction sheet renders Save footer without clipping or orphan wrap", async ({ page }, testInfo) => {
    const assertClean = trackErrors(page);
    const viewportWidth = page.viewportSize()?.width ?? 1280;
    const isTouch = Boolean(testInfo.project.use.hasTouch);

    await page.goto("/dashboard/transactions", { waitUntil: "domcontentloaded" });
    await settlePage(page);

    await page.locator('button[aria-label^="Actions for "]').locator("visible=true").first().click();
    await page.getByRole("menuitem", { name: "Edit transaction" }).click();

    const sheet = page.locator('[data-slot="sheet-content"]');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Save", exact: true })).toBeVisible();

    await assertResponsiveLayout(page, testInfo, isTouch && viewportWidth < 1024);

    const footerMetrics = await sheet.evaluate(() => {
      const sheetRect = document.querySelector('[data-slot="sheet-content"]')!.getBoundingClientRect();
      const footer = document.querySelector('[data-slot="sheet-content"] form > div:last-child')!;
      const rects = [...footer.querySelectorAll("button")].map((btn) => btn.getBoundingClientRect());
      const clipped = rects.some((r) => r.right > sheetRect.right + 1 || r.left < sheetRect.left - 1);
      // Group tops within 12px vertically so aligned icon/pill heights belong to the same row.
      const rows: number[] = [];
      for (const r of rects) {
        if (!rows.some((top) => Math.abs(top - r.top) < 12)) rows.push(r.top);
      }
      return { clipped, rowCount: rows.length };
    });

    expect(footerMetrics.clipped, "footer buttons clipped outside sheet bounds").toBe(false);
    expect(footerMetrics.rowCount, "footer button rows").toBeLessThanOrEqual(viewportWidth >= 640 ? 1 : 2);
    assertClean();
  });
});
