import { afterEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decryptToken, encryptToken } from "./plaid-crypto";

const originalKey = process.env.PLAID_TOKEN_ENCRYPTION_KEY;

afterEach(() => {
  if (originalKey === undefined) delete process.env.PLAID_TOKEN_ENCRYPTION_KEY;
  else process.env.PLAID_TOKEN_ENCRYPTION_KEY = originalKey;
});

describe("Plaid token encryption", () => {
  it("round-trips a token with AES-256-GCM", () => {
    process.env.PLAID_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    const encrypted = encryptToken("access-sandbox-token");
    expect(encrypted).not.toContain("access-sandbox-token");
    expect(decryptToken(encrypted)).toBe("access-sandbox-token");
  });

  it("rejects tampered ciphertext", () => {
    process.env.PLAID_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    const [version, iv, tag, payload] = encryptToken("token").split(":");
    const tampered = Buffer.from(payload, "base64");
    tampered[0] ^= 0xff;
    expect(() => decryptToken([version, iv, tag, tampered.toString("base64")].join(":"))).toThrow();
  });

  it("requires a configured 32-byte key", () => {
    delete process.env.PLAID_TOKEN_ENCRYPTION_KEY;
    expect(() => encryptToken("token")).toThrow(/PLAID_TOKEN_ENCRYPTION_KEY/);

    process.env.PLAID_TOKEN_ENCRYPTION_KEY = Buffer.from("short").toString("base64");
    expect(() => encryptToken("token")).toThrow(/32 bytes/);
  });
});
