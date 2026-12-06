import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const SRC_DIR = path.join(process.cwd(), "src");
const APP_DIR = path.join(SRC_DIR, "app");

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function walkDirs(dir: string): string[] {
  return [dir, ...fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walkDirs(path.join(dir, entry.name)) : []
  )];
}

const pageFiles = walk(APP_DIR).filter((file) => path.basename(file) === "page.tsx");
const routes = pageFiles
  .map((file) => {
    const rel = path
      .relative(APP_DIR, path.dirname(file))
      .split(path.sep)
      .filter((seg) => !(seg.startsWith("(") && seg.endsWith(")")))
      .join("/");
    return rel ? `/${rel}` : "/";
  })
  .sort();

function routeToRegex(route: string) {
  const pattern = route
    .split("/")
    .map((segment) =>
      segment.startsWith("[") ? "[^/]+" : segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    )
    .join("/");
  return new RegExp(`^${pattern}/?$`);
}

const routeMatchers = routes.map(routeToRegex);

// Literal internal links: href="/x", href: "/x" and router.push("/x").
const linkPattern = /(?:href\s*[=:]\s*|router\.(?:push|replace)\(\s*)["'`](\/[^"'`\s]*)/g;

function isLinkToPage(href: string) {
  const clean = href.split(/[?#]/)[0];
  if (!clean || clean === "/") return clean === "/";
  if (clean.startsWith("/api/")) return false;
  if (clean.startsWith("/_next/")) return false;
  const lastSegment = clean.split("/").pop() ?? "";
  if (lastSegment.includes(".")) return false; // static asset
  return routeMatchers.some((matcher) => matcher.test(clean));
}

describe("application routes", () => {
  it("discovers the application's pages", () => {
    expect(routes.length).toBeGreaterThan(20);
  });

  it("every route directory has a page component", () => {
    // Next 16's generated route validator fails on empty app directories.
    const emptyDirs = walkDirs(APP_DIR).filter(
      (dir) => fs.readdirSync(dir).length === 0 && !path.relative(APP_DIR, dir).startsWith("..")
    );
    expect(emptyDirs.map((dir) => path.relative(process.cwd(), dir))).toEqual([]);
  });

  it("every page exports a default component", () => {
    const missing = pageFiles
      .filter((file) => !/export\s+default\s+/.test(fs.readFileSync(file, "utf8")))
      .map((file) => path.relative(process.cwd(), file));
    expect(missing).toEqual([]);
  });

  it("every internal link resolves to a real page", () => {
    const broken: string[] = [];
    for (const file of walk(SRC_DIR)) {
      if (!/\.(tsx?|mts)$/.test(file) || file.endsWith(".test.ts") || file.endsWith(".test.tsx")) continue;
      const source = fs.readFileSync(file, "utf8");
      for (const match of source.matchAll(linkPattern)) {
        const href = match[1];
        if (href.includes("${") && !isLinkToPage(href)) {
          // Dynamic link: only require that a dynamic route exists with the same prefix depth.
          const prefix = href.split("${")[0].replace(/\/$/, "");
          const hasDynamicRoute = routes.some((route) => route.startsWith(prefix) && route.includes("["));
          if (!hasDynamicRoute) broken.push(`${path.relative(process.cwd(), file)} -> ${href}`);
          continue;
        }
        if (!isLinkToPage(href)) {
          broken.push(`${path.relative(process.cwd(), file)} -> ${href}`);
        }
      }
    }
    expect(broken).toEqual([]);
  });
});
