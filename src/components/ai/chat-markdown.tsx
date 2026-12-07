"use client";

import React from "react";
import Link from "next/link";

const ALLOWED_APP_ROUTES = new Set<string>([
  "/dashboard",
  "/dashboard/transactions",
  "/dashboard/budgets",
  "/dashboard/goals",
  "/dashboard/ious",
  "/dashboard/investments",
  "/dashboard/investments/portfolios",
  "/dashboard/investments/watchlists",
  "/dashboard/investments/ipo",
  "/dashboard/reports",
  "/dashboard/accounts",
  "/dashboard/presets",
  "/dashboard/assistant",
  "/dashboard/help",
  "/settings",
  "/settings/ai",
  "/settings/appearance",
  "/settings/dashboard-preferences",
  "/settings/financial-preferences",
  "/settings/categories",
  "/settings/connected-accounts",
  "/settings/notifications",
  "/settings/privacy-security",
  "/settings/data-export",
  "/help",
  "/profile",
]);

function renderRouteOrCode(rawCode: string, key: string | number, onNavigate?: () => void) {
  const trimmed = rawCode.trim();
  const normalized = trimmed.length > 1 ? trimmed.replace(/\/+$/, "") : trimmed;
  if (ALLOWED_APP_ROUTES.has(normalized)) {
    return (
      <Link
        key={key}
        href={normalized}
        onClick={onNavigate}
        className="inline-flex items-center font-mono text-[0.88em] px-1.5 py-0.5 rounded-md bg-primary/10 text-primary hover:bg-primary/20 hover:underline transition-colors"
      >
        {trimmed}
      </Link>
    );
  }
  return (
    <code
      key={key}
      className="font-mono text-[0.88em] px-1.5 py-0.5 rounded-md bg-muted/70 text-foreground border border-border/50"
    >
      {rawCode}
    </code>
  );
}

/** Parse inline **bold**, `code`/routes, and *italic* without dangerouslySetInnerHTML. */
function renderInline(text: string, onNavigate?: () => void): React.ReactNode[] {
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let k = 0;

  for (const match of text.matchAll(tokenRe)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      nodes.push(text.slice(lastIndex, idx));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={`b-${k++}`} className="font-semibold text-foreground">
          {renderInline(token.slice(2, -2), onNavigate)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(renderRouteOrCode(token.slice(1, -1), `c-${k++}`, onNavigate));
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={`i-${k++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = idx + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

/** Zero-dependency safe Markdown renderer for assistant chat bubbles. */
export function ChatMarkdown({
  content,
  className = "",
  onNavigate,
}: {
  content: string;
  className?: string;
  onNavigate?: () => void;
}) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let listType: "ul" | "ol" | null = null;
  let listItems: React.ReactNode[] = [];
  let paraLines: string[] = [];
  let k = 0;

  const flushParagraph = () => {
    if (paraLines.length === 0) return;
    const text = paraLines.join(" ").trim();
    if (text) {
      blocks.push(
        <p key={`p-${k++}`} className="leading-relaxed">
          {renderInline(text, onNavigate)}
        </p>
      );
    }
    paraLines = [];
  };

  const flushList = () => {
    if (!listType || listItems.length === 0) return;
    if (listType === "ul") {
      blocks.push(
        <ul key={`ul-${k++}`} className="list-disc pl-4 space-y-1">
          {listItems}
        </ul>
      );
    } else {
      blocks.push(
        <ol key={`ol-${k++}`} className="list-decimal pl-4 space-y-1">
          {listItems}
        </ol>
      );
    }
    listType = null;
    listItems = [];
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      blocks.push(
        <h4 key={`h-${k++}`} className="font-semibold text-foreground pt-1">
          {renderInline(headingMatch[2], onNavigate)}
        </h4>
      );
      continue;
    }

    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      flushParagraph();
      if (listType && listType !== "ul") flushList();
      listType = "ul";
      listItems.push(
        <li key={`li-${k++}`} className="leading-relaxed">
          {renderInline(ulMatch[1], onNavigate)}
        </li>
      );
      continue;
    }

    const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      flushParagraph();
      if (listType && listType !== "ol") flushList();
      listType = "ol";
      listItems.push(
        <li key={`li-${k++}`} className="leading-relaxed">
          {renderInline(olMatch[1], onNavigate)}
        </li>
      );
      continue;
    }

    flushList();
    paraLines.push(line);
  }

  flushParagraph();
  flushList();

  return <div className={`space-y-2 break-words ${className}`}>{blocks}</div>;
}
