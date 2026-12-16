import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("password hashing", () => {
  it("round-trips a password using a salted scrypt hash", () => {
    const encoded = hashPassword("correct-horse-47");
    expect(encoded.startsWith("scrypt$16384$8$1$")).toBe(true);
    expect(encoded).not.toContain("correct-horse-47");
    expect(verifyPassword("correct-horse-47", encoded)).toBe(true);
    expect(verifyPassword("wrong-password", encoded)).toBe(false);
  });

  it("uses a different salt each time", () => {
    expect(hashPassword("correct-horse-47")).not.toBe(hashPassword("correct-horse-47"));
  });

  it("fails closed for malformed hashes and invalid password lengths", () => {
    expect(verifyPassword("anything", null)).toBe(false);
    expect(verifyPassword("anything", "not-a-hash")).toBe(false);
    expect(() => hashPassword("short")).toThrow("between 10 and 128");
  });
});
