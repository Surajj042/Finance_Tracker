import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";

function chromiumDevice(name: string) {
  const { defaultBrowserType, ...preset } = devices[name];
  void defaultBrowserType;
  return preset;
}

export default defineConfig({
  testDir: "./tests/responsive",
  snapshotPathTemplate: "{testDir}/__snapshots__/{projectName}/{arg}{ext}",
  timeout: 45_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      animations: "disabled",
      maxDiffPixelRatio: 0.03,
    },
  },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL,
    browserName: "chromium",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "galaxy-fold",
      use: { viewport: { width: 280, height: 653 }, isMobile: true, hasTouch: true },
    },
    {
      name: "iphone-se",
      use: chromiumDevice("iPhone SE"),
    },
    {
      name: "galaxy-s9-plus",
      use: chromiumDevice("Galaxy S9+"),
    },
    {
      name: "android-360",
      use: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
    },
    {
      name: "pixel-7",
      use: chromiumDevice("Pixel 7"),
    },
    {
      name: "iphone-15-pro-max",
      use: chromiumDevice("iPhone 15 Pro Max"),
    },
    {
      name: "phone-landscape",
      use: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true },
    },
    {
      name: "ipad-mini",
      use: chromiumDevice("iPad Mini"),
    },
    {
      name: "ipad-pro-11",
      use: chromiumDevice("iPad Pro 11"),
    },
    {
      name: "laptop-1280",
      use: { ...chromiumDevice("Desktop Chrome"), viewport: { width: 1280, height: 720 } },
    },
    {
      name: "desktop-1920",
      use: { ...chromiumDevice("Desktop Chrome"), viewport: { width: 1920, height: 1080 } },
    },
    {
      name: "ultrawide-2560",
      use: { ...chromiumDevice("Desktop Chrome"), viewport: { width: 2560, height: 1440 } },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: `${baseURL}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
