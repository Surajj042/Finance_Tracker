import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { isIP } from "node:net";

export interface RateLimitResult {
  allowed: boolean;
  error?: string;
  retryAfterSeconds?: number;
}

// In-memory sliding window stores (fallback and fast local protection)
interface RateLimitRecord {
  timestamps: number[];
}

const inMemoryStore = new Map<string, RateLimitRecord>();

// Cleanup stale entries every 10 minutes to prevent memory leak
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;
let lastCleanup = Date.now();

function cleanupStaleEntries(now: number) {
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now;
  const maxRetention = 24 * 60 * 60 * 1000; // 24 hours

  for (const [key, record] of inMemoryStore.entries()) {
    record.timestamps = record.timestamps.filter((ts) => now - ts < maxRetention);
    if (record.timestamps.length === 0) {
      inMemoryStore.delete(key);
    }
  }
}

/**
 * Extracts the real client IP address from request headers.
 */
export function extractClientIp(headers: Headers): string {
  const candidates = [
    headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    headers.get("x-real-ip")?.trim(),
    headers.get("cf-connecting-ip")?.trim(),
  ];

  for (const candidate of candidates) {
    if (candidate && isIP(candidate) !== 0) {
      return candidate;
    }
  }

  return "127.0.0.1";
}

/**
 * Checks in-memory sliding window for a given key, limit, and window duration.
 */
function checkMemoryWindow(
  key: string,
  limit: number,
  windowMs: number,
  now: number
): { allowed: boolean; retryAfterSeconds: number } {
  cleanupStaleEntries(now);

  let record = inMemoryStore.get(key);
  if (!record) {
    record = { timestamps: [] };
    inMemoryStore.set(key, record);
  }

  // Filter timestamps within window
  record.timestamps = record.timestamps.filter((ts) => now - ts < windowMs);

  if (record.timestamps.length >= limit) {
    // Oldest timestamp determines when the next slot frees up
    const oldest = record.timestamps[0];
    const retryAfterMs = Math.max(0, oldest + windowMs - now);
    const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

function recordMemoryHit(key: string, now: number) {
  let record = inMemoryStore.get(key);
  if (!record) {
    record = { timestamps: [] };
    inMemoryStore.set(key, record);
  }
  record.timestamps.push(now);
}

/**
 * Multi-layer rate limiter for support inquiries:
 * 1. IP: Max 3 requests / 15 minutes
 * 2. IP: Max 10 requests / 24 hours
 * 3. Email: Max 3 requests / 15 minutes
 */
export async function checkSupportRateLimit(
  ip: string,
  email: string
): Promise<RateLimitResult> {
  const now = Date.now();
  const normalizedEmail = email.trim().toLowerCase();

  const FIFTEEN_MIN_MS = 15 * 60 * 1000;
  const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

  const ip15Key = `ip:15m:${ip}`;
  const ip24Key = `ip:24h:${ip}`;
  const email15Key = `email:15m:${normalizedEmail}`;

  // 1. In-memory sliding window checks
  const ip15Check = checkMemoryWindow(ip15Key, 3, FIFTEEN_MIN_MS, now);
  if (!ip15Check.allowed) {
    const minutes = Math.ceil(ip15Check.retryAfterSeconds / 60);
    return {
      allowed: false,
      retryAfterSeconds: ip15Check.retryAfterSeconds,
      error: `You've reached the submission limit (max 3 requests per 15 minutes). Please wait ${minutes} minute${
        minutes === 1 ? "" : "s"
      } before sending another request.`,
    };
  }

  const email15Check = checkMemoryWindow(email15Key, 3, FIFTEEN_MIN_MS, now);
  if (!email15Check.allowed) {
    const minutes = Math.ceil(email15Check.retryAfterSeconds / 60);
    return {
      allowed: false,
      retryAfterSeconds: email15Check.retryAfterSeconds,
      error: `You've reached the submission limit for this email address. Please wait ${minutes} minute${
        minutes === 1 ? "" : "s"
      } before sending another request.`,
    };
  }

  const ip24Check = checkMemoryWindow(ip24Key, 10, TWENTY_FOUR_HOURS_MS, now);
  if (!ip24Check.allowed) {
    const hours = Math.ceil(ip24Check.retryAfterSeconds / 3600);
    return {
      allowed: false,
      retryAfterSeconds: ip24Check.retryAfterSeconds,
      error: `Daily submission limit reached (max 10 requests per 24 hours). Please wait ${hours} hour${
        hours === 1 ? "" : "s"
      } before sending another request.`,
    };
  }

  // 2. Durable check against Supabase if reachable (service role bypasses user-only SELECT RLS)
  try {
    const supabase = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createAdminClient()
      : await createClient();
    const twentyFourHoursAgo = new Date(now - TWENTY_FOUR_HOURS_MS).toISOString();
    const safeEmail = normalizedEmail.replace(/[,()]/g, "");
    const safeIp = isIP(ip) !== 0 ? ip : "127.0.0.1";

    // Query recent tickets for this IP or email
    const { data: recentTickets, error } = await supabase
      .from("support_tickets")
      .select("created_at, client_ip, email")
      .or(`email.eq.${safeEmail},client_ip.eq.${safeIp}`)
      .gte("created_at", twentyFourHoursAgo);

    if (!error && recentTickets && recentTickets.length > 0) {
      const email15Count = recentTickets.filter(
        (t) =>
          t.email?.toLowerCase() === normalizedEmail &&
          new Date(t.created_at).getTime() >= now - FIFTEEN_MIN_MS
      ).length;

      if (email15Count >= 3) {
        return {
          allowed: false,
          retryAfterSeconds: 900,
          error: "You've reached the submission limit for this email address. Please wait 15 minutes before sending another request.",
        };
      }

      const ip15Count = recentTickets.filter(
        (t) =>
          t.client_ip === ip &&
          new Date(t.created_at).getTime() >= now - FIFTEEN_MIN_MS
      ).length;

      if (ip15Count >= 3) {
        return {
          allowed: false,
          retryAfterSeconds: 900,
          error: "You've reached the submission limit. Please wait 15 minutes before sending another request.",
        };
      }

      const ip24Count = recentTickets.filter((t) => t.client_ip === ip).length;
      if (ip24Count >= 10) {
        return {
          allowed: false,
          retryAfterSeconds: 3600,
          error: "Daily submission limit reached. Please wait before sending another request.",
        };
      }
    }
  } catch {
    // If Supabase is unreachable or in offline dev, memory sliding window above already protected
  }

  return { allowed: true };
}

/**
 * Records a successful rate limit hit in memory.
 */
export function recordSupportHit(ip: string, email: string) {
  const now = Date.now();
  const normalizedEmail = email.trim().toLowerCase();

  recordMemoryHit(`ip:15m:${ip}`, now);
  recordMemoryHit(`ip:24h:${ip}`, now);
  recordMemoryHit(`email:15m:${normalizedEmail}`, now);
}

/**
 * Clears in-memory records (useful for test resets).
 */
export function resetRateLimitsForTesting() {
  inMemoryStore.clear();
}
