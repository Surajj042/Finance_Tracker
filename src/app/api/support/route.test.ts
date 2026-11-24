import { describe, it, expect, vi } from "vitest";
import { POST } from "./route";
import { NextRequest } from "next/server";

vi.mock("@/utils/supabase/server", () => ({
  getCurrentUser: vi.fn().mockResolvedValue(null),
  createClient: vi.fn().mockResolvedValue({
    from: () => ({
      insert: vi.fn().mockResolvedValue({ error: null }),
    }),
  }),
}));

describe("Support API Route (/api/support)", () => {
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

  it("accepts valid support inquiry and returns generated reference ID", async () => {
    const req = new NextRequest("http://localhost:3000/api/support", {
      method: "POST",
      body: JSON.stringify({
        name: "Saurav Sharma",
        email: "saurav@example.com",
        category: "transactions",
        subject: "Question about minor unit calculation",
        description: "I wanted to check how paisa rounding is handled for fractional dividends.",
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
  });
});
