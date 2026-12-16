import { describe, expect, it } from "vitest";
import { decryptSensitive, encryptSensitive } from "./encryption";

const secret = "test-only-secret-with-at-least-32-characters";

describe("sensitive field encryption", () => {
  it("round-trips UTF-8 values without storing plaintext", () => {
    const encrypted = encryptSensitive("9000000001 · ସୁନୀତା", secret);
    expect(encrypted.startsWith("v1.")).toBe(true);
    expect(encrypted).not.toContain("9000000001");
    expect(encrypted).not.toContain("ସୁନୀତା");
    expect(decryptSensitive(encrypted, secret)).toBe("9000000001 · ସୁନୀତା");
  });

  it("uses a fresh nonce for each value", () => {
    expect(encryptSensitive("9000000001", secret)).not.toBe(encryptSensitive("9000000001", secret));
  });

  it("rejects ciphertext tampering", () => {
    const encrypted = encryptSensitive("9000000001", secret);
    const parts = encrypted.split(".");
    parts[3] = `${parts[3].startsWith("A") ? "B" : "A"}${parts[3].slice(1)}`;
    expect(() => decryptSensitive(parts.join("."), secret)).toThrow("Unable to decrypt");
  });

  it("rejects the wrong key and malformed envelopes", () => {
    const encrypted = encryptSensitive("9000000001", secret);
    expect(() => decryptSensitive(encrypted, `${secret}-wrong`)).toThrow("Unable to decrypt");
    expect(() => decryptSensitive("not-an-envelope", secret)).toThrow("Unable to decrypt");
  });

  it("fails closed when the server secret is too short", () => {
    expect(() => encryptSensitive("9000000001", "short")).toThrow("at least 32");
  });
});
