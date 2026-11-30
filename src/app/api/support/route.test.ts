import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";
import { NextRequest } from "next/server";
import { resetRateLimitsForTesting } from "@/lib/email/rate-limiter";

const mockSendSupportEmails = vi.fn().mockResolvedValue({
  success: true,
  adminSent: true,
  userSent: true,
});

vi.mock("@/lib/email/send-support-email", () => ({
  sendSupportEmails: (args: any) => mockSendSupportEmails(args),
}));

const mockInsert = vi.fn().mockResolvedValue({ error: null });

vi.mock("@/utils/supabase/server", () => ({
  getCurrentUser: vi.fn().mockResolvedValue(null),
  createClient: vi.fn().mockResolvedValue({
    from: () => ({
      insert: mockInsert,
      select: () => ({
        or: () => ({
          gte: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      }),
    }),
  }),
}));

describe("Support API Route (/api/support)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimitsForTesting();
  });

  it("rejects payload missing required fields", async () => {
    const req = new NextRequest("http://localhost:3000/api/support", {
      method: "POST",
      body: JSON.stringify({
        name: "",
        email: "not-an-email",
        category: "invalid_category",
        subject: "hi",
        description: "short",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const data = await res.json();
    expect(data.error).toBe("Validation failed");
    expect(data.details).toHaveProperty("name");
    expect(data.details).toHaveProperty("email");
    expect(data.details).toHaveProperty("category");
    expect(data.details).toHaveProperty("subject");
    expect(data.details).toHaveProperty("description");
  });

  it("silently traps honeypot bots without sending emails or storing in DB", async () => {
    const req = new NextRequest("http://localhost:3000/api/support", {
      method: "POST",
      body: JSON.stringify({
        name: "Bot Spammer",
        email: "spammer@bot.com",
        category: "bug",
        subject: "Spam Link",
        description: "Buy cheap crypto here now!",
        website: "https://spam-bot.xyz", // Honeypot filled by bot
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.referenceId).toMatch(/^FS-\d{4}$/);

    // Ensure email dispatcher was NOT called
    expect(mockSendSupportEmails).not.toHaveBeenCalled();
  });

  it("rejects impossibly fast automated submissions (< 2000ms)", async () => {
    const req = new NextRequest("http://localhost:3000/api/support", {
      method: "POST",
      body: JSON.stringify({
        name: "Fast Bot",
        email: "fast@bot.com",
        category: "bug",
        subject: "Instant submission",
        description: "I submitted in 20 milliseconds.",
        _mountedAt: Date.now() - 50, // Only 50ms elapsed
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);

    const data = await res.json();
    expect(data.error).toContain("Submission too fast");
    expect(mockSendSupportEmails).not.toHaveBeenCalled();
  });

  it("accepts valid support inquiry, triggers email dispatch, and returns reference ID", async () => {
    const req = new NextRequest("http://localhost:3000/api/support", {
      method: "POST",
      headers: {
        "x-forwarded-for": "198.51.100.5",
      },
      body: JSON.stringify({
        name: "Saurav Sharma",
        email: "saurav@example.com",
        category: "transactions",
        subject: "Question about minor unit calculation",
        description: "I wanted to check how paisa rounding is handled for fractional dividends.",
        _mountedAt: Date.now() - 3000, // 3 seconds elapsed
        diagnostics: {
          appVersion: "2.1.0",
          theme: "dark",
        },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);

    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.referenceId).toMatch(/^FS-\d{4}$/);
    expect(data.message).toContain("Support request received");

    // Email dispatcher was called
    expect(mockSendSupportEmails).toHaveBeenCalledTimes(1);
    const emailArgs = mockSendSupportEmails.mock.calls[0][0];
    expect(emailArgs.name).toBe("Saurav Sharma");
    expect(emailArgs.email).toBe("saurav@example.com");
    expect(emailArgs.subject).toBe("Question about minor unit calculation");
  });

  it("returns 429 when rate limit is exceeded", async () => {
    const ip = "192.0.2.45";
    const email = "frequent@example.com";

    const makeRequest = () =>
      new NextRequest("http://localhost:3000/api/support", {
        method: "POST",
        headers: { "x-forwarded-for": ip },
        body: JSON.stringify({
          name: "Frequent User",
          email,
          category: "account",
          subject: "Repeated request",
          description: "This is a detailed description of repeated inquiries.",
          _mountedAt: Date.now() - 5000,
        }),
      });

    // 1st, 2nd, 3rd requests succeed
    const res1 = await POST(makeRequest());
    expect(res1.status).toBe(200);
    const res2 = await POST(makeRequest());
    expect(res2.status).toBe(200);
    const res3 = await POST(makeRequest());
    expect(res3.status).toBe(200);

    // 4th request must be rate-limited (429)
    const res4 = await POST(makeRequest());
    expect(res4.status).toBe(429);
    expect(res4.headers.get("Retry-After")).toBeTruthy();

    const data = await res4.json();
    expect(data.error).toContain("submission limit");
    expect(data.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("logs a warning when Supabase insert returns { error } instead of throwing", async () => {
    mockInsert.mockResolvedValueOnce({ error: { message: "RLS insert denied" } });
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const req = new NextRequest("http://localhost:3000/api/support", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.77" },
      body: JSON.stringify({
        name: "Saurav Sharma",
        email: "db-warn@example.com",
        category: "bug",
        subject: "Checking DB insert error logging",
        description: "Verify returned Supabase insert error is not silently ignored.",
        _mountedAt: Date.now() - 3000,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
