import { describe, it, expect } from "vitest";
import {
  escapeHtml,
  sanitizeHeader,
} from "./templates/html-utils";
import { buildSupportAdminEmail } from "./templates/support-admin";
import { buildSupportConfirmationEmail } from "./templates/support-confirmation";
import {
  checkSupportRateLimit,
  recordSupportHit,
  resetRateLimitsForTesting,
  extractClientIp,
} from "./rate-limiter";

describe("HTML and Header Sanitization Utilities", () => {
  it("escapes dangerous HTML characters to prevent XSS", () => {
    const raw = '<script>alert("pwned")</script> & \'hello\'';
    const escaped = escapeHtml(raw);
    expect(escaped).toBe(
      "&lt;script&gt;alert(&quot;pwned&quot;)&lt;/script&gt; &amp; &#039;hello&#039;"
    );
  });

  it("strips CRLF line breaks to prevent email header injection", () => {
    const malicious = "Subject\r\nBcc: victim@example.com\nAnotherLine";
    const sanitized = sanitizeHeader(malicious);
    expect(sanitized).toBe("Subject Bcc: victim@example.com AnotherLine");
    expect(sanitized).not.toContain("\r");
    expect(sanitized).not.toContain("\n");
  });
});

describe("Email Template Builders", () => {
  const sampleData = {
    referenceId: "FS-9281",
    name: "Aayush Rayamajhi",
    email: "aayush@example.com",
    category: "transactions",
    subject: "Decimal paisa rounding query",
    description: "Line 1\nLine 2 with details.",
    diagnostics: {
      appVersion: "2.1.0",
      screenResolution: "1440x900",
      theme: "dark",
    },
  };

  it("builds admin notification with mailto reply link, diagnostics and safe HTML", () => {
    const { html, text, subject } = buildSupportAdminEmail(sampleData);

    expect(subject).toContain("[FinSpace Support]");
    expect(subject).toContain("FS-9281");
    expect(html).toContain("mailto:aayush%40example.com");
    expect(html).toContain("FS-9281");
    expect(html).toContain("1440x900");
    expect(html).toContain("Line 1<br />Line 2 with details.");
    expect(text).toContain("Reference ID: FS-9281");
    expect(text).toContain("Reply to user: aayush@example.com");
  });

  it("builds user confirmation email with reference ID and response time expectation", () => {
    const { html, text, subject } = buildSupportConfirmationEmail(sampleData);

    expect(subject).toContain("We received your request");
    expect(subject).toContain("FS-9281");
    expect(html).toContain("FS-9281");
    expect(html).toContain("24 hours");
    expect(html).toContain("FinSpace");
    expect(text).toContain("FS-9281");
    expect(text).toContain("Typically within 24 hours");
  });
});

describe("Multi-layer Rate Limiter", () => {
  const testIp = "192.168.1.100";
  const testEmail = "testuser@example.com";

  it("extracts IP correctly from headers", () => {
    const headers = new Headers();
    headers.set("x-forwarded-for", "203.0.113.195, 70.41.3.18");
    expect(extractClientIp(headers)).toBe("203.0.113.195");

    const realIpHeaders = new Headers();
    realIpHeaders.set("x-real-ip", "198.51.100.1");
    expect(extractClientIp(realIpHeaders)).toBe("198.51.100.1");

    const hostileHeaders = new Headers();
    hostileHeaders.set("x-forwarded-for", "1.2.3.4)or(email.neq.x");
    expect(extractClientIp(hostileHeaders)).toBe("127.0.0.1");
  });

  it("allows up to 3 requests in 15 minutes, then blocks with 429 Retry-After info", async () => {
    resetRateLimitsForTesting();

    // 1st request
    let result = await checkSupportRateLimit(testIp, testEmail);
    expect(result.allowed).toBe(true);
    recordSupportHit(testIp, testEmail);

    // 2nd request
    result = await checkSupportRateLimit(testIp, testEmail);
    expect(result.allowed).toBe(true);
    recordSupportHit(testIp, testEmail);

    // 3rd request
    result = await checkSupportRateLimit(testIp, testEmail);
    expect(result.allowed).toBe(true);
    recordSupportHit(testIp, testEmail);

    // 4th request -> blocked!
    result = await checkSupportRateLimit(testIp, testEmail);
    expect(result.allowed).toBe(false);
    expect(result.error).toContain("submission limit");
    expect(result.retryAfterSeconds).toBeGreaterThan(0);
  });
});
