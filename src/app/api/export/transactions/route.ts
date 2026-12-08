/** Streams the FastAPI CSV ledger export to the browser with session auth.
 * (Rebuilt post-migration: the browser can't send the Bearer token itself,
 * so this proxy attaches the Supabase session and forwards the download.) */

import { NextRequest, NextResponse } from "next/server";
import { apiUrl } from "@/lib/api/client";
import { getApiToken } from "@/lib/api/server";

export const dynamic = "force-dynamic";

async function proxy(req: NextRequest) {
  const token = await getApiToken();
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (process.env.API_INTERNAL_KEY) headers["X-Internal-Key"] = process.env.API_INTERNAL_KEY;

  const qs = req.nextUrl.searchParams.toString();
  const target = `${apiUrl}/api/v1/export/transactions${qs ? `?${qs}` : ""}`;
  const res = await fetch(target, {
    headers,
    cache: "no-store",
  });

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    return new NextResponse(detail || "Export failed", { status: res.status || 502 });
  }

  return new NextResponse(res.body, {
    status: res.status,
    headers: {
      "Content-Type": res.headers.get("Content-Type") ?? "text/csv",
      "Content-Disposition":
        res.headers.get("Content-Disposition") ?? 'attachment; filename="transactions_export.csv"',
    },
  });
}

export async function GET(req: NextRequest) {
  return proxy(req);
}

export async function POST(req: NextRequest) {
  return proxy(req);
}
