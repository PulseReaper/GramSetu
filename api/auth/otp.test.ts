import { describe, expect, it } from "vitest";
import { generateOtpCode, hashOtp, isDemoPhone, isDemoPhoneOtp, normalizeEmail, normalizePhone, verifyOtp } from "./otp";

const secret = "otp-test-secret-with-at-least-32-characters";

describe("OTP primitives", () => {
  it("generates six-digit codes and verifies only the matching code", () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);
    const hash = hashOtp("person@example.org", code, secret);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyOtp("person@example.org", code, secret, hash)).toBe(true);
    expect(verifyOtp("person@example.org", "000000", secret, hash)).toBe(false);
    expect(verifyOtp("other@example.org", code, secret, hash)).toBe(false);
  });

  it("normalizes email and Indian phone identifiers", () => {
    expect(normalizeEmail(" Person@Example.ORG ")).toBe("person@example.org");
    expect(normalizePhone("+91 90000 00001")).toBe("9000000001");
    expect(normalizePhone("9000000001")).toBe("9000000001");
  });

  it("restricts the demo OTP to the documented range and demo mode", () => {
    expect(isDemoPhone("9000000001")).toBe(true);
    expect(isDemoPhone("9000000099")).toBe(true);
    expect(isDemoPhone("9000000100")).toBe(false);
    expect(isDemoPhoneOtp("9000000001", "246810", true)).toBe(true);
    expect(isDemoPhoneOtp("9000000001", "246810", false)).toBe(false);
    expect(isDemoPhoneOtp("9000000001", "123456", true)).toBe(false);
  });
});
