import { describe, it, expect } from "vitest";
import { codeAt, currentStep, nowCode, prettySecret, verify } from "./totp";

describe("vault totp", () => {
  it("matches RFC 6238 SHA-1 for a known secret", async () => {
    // Base32 of "12345678901234567890" is GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(await codeAt(secret, 1)).toBe("287082");
    expect(await nowCode(secret, 59)).toBe("287082");
    expect(await verify(secret, "287082", null, 59)).toBe(1);
    expect(prettySecret(secret)).toContain("GEZD");
    expect(currentStep(59)).toBe(1);
  });
});
