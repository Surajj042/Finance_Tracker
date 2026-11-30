import { describe, expect, it, vi, beforeEach } from "vitest";
import { GET } from "./route";

const mockExchangeCodeForSession = vi.fn();
const mockGetUser = vi.fn();
const mockApiPost = vi.fn();

vi.mock("@/utils/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      exchangeCodeForSession: mockExchangeCodeForSession,
      getUser: mockGetUser,
    },
  }),
}));

vi.mock("@/lib/api/server", () => ({
  apiPost: (...args: unknown[]) => mockApiPost(...args),
}));

describe("GET /auth/callback security & redirects", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExchangeCodeForSession.mockResolvedValue({ error: null });
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
    mockApiPost.mockResolvedValue({ ok: true });
    process.env.NEXT_PUBLIC_SITE_URL = "https://app.finspace.test";
    vi.stubEnv("NODE_ENV", "production");
  });

  it("blocks protocol-relative and backslash open redirects in `next`", async () => {
    const req = new Request("https://app.finspace.test/auth/callback?code=abc&next=//evil.com");
    const res = await GET(req);
    expect(res.headers.get("location")).toBe("https://app.finspace.test/dashboard");

    const req2 = new Request("https://app.finspace.test/auth/callback?code=abc&next=/\\evil.com");
    const res2 = await GET(req2);
    expect(res2.headers.get("location")).toBe("https://app.finspace.test/dashboard");
  });

  it("ignores spoofed X-Forwarded-Host header pointing to attacker domain", async () => {
    const req = new Request("https://app.finspace.test/auth/callback?code=abc&next=/dashboard", {
      headers: { "x-forwarded-host": "evil-phish.com" },
    });
    const res = await GET(req);
    expect(res.headers.get("location")).toBe("https://app.finspace.test/dashboard");
  });

  it("allows matching X-Forwarded-Host and relative next path", async () => {
    const req = new Request("https://internal:3000/auth/callback?code=abc&next=/settings", {
      headers: { "x-forwarded-host": "app.finspace.test" },
    });
    const res = await GET(req);
    expect(res.headers.get("location")).toBe("https://app.finspace.test/settings");
  });
});
