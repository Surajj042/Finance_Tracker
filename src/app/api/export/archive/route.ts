/** Streams the FastAPI full-state JSON archive to the browser with session auth.
 * (Rebuilt post-migration: the browser can't send the Bearer token itself,
 * so this proxy attaches the Supabase session and forwards the download.) */

import { NextResponse } from "next/server";
import { apiUrl } from "@/lib/api/client";
import { getApiToken } from "@/lib/api/server";

export const dynamic = "force-dynamic";

async function proxy() {
  const token = await getApiToken();
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (process.env.API_INTERNAL_KEY) headers["X-Internal-Key"] = process.env.API_INTERNAL_KEY;

  const res = await fetch(`${apiUrl}/api/v1/export/archive`, {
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
      "Content-Type": res.headers.get("Content-Type") ?? "application/json",
      "Content-Disposition":
        res.headers.get("Content-Disposition") ??
        'attachment; filename="finance_tracker_archive.json"',
    },
  });
}

export async function GET() {
  return proxy();
}

export async function POST() {
  return proxy();
}
