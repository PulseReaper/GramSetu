import { describe, expect, it } from "vitest";
import { clearSessionCookie, hashSessionToken, isSessionExpired, readSessionToken, sessionCookie, sessionExpiry, STAFF_IDLE_MS } from "./session";

const secret = "session-test-secret-with-at-least-32-characters";

describe("session primitives", () => {
  it("hashes tokens and emits secure production cookies", () => {
    const token = "a".repeat(43);
    expect(hashSessionToken(token, secret)).toMatch(/^[0-9a-f]{64}$/);
    const expires = new Date("2026-12-02T00:00:00Z");
    const cookie = sessionCookie(token, expires, true);
    expect(cookie).toContain("__Host-gramsetu_session=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(readSessionToken(`other=value; ${cookie.split(";")[0]}`, true)).toBe(token);
    expect(clearSessionCookie(true)).toContain("Max-Age=0");
  });

  it("uses non-__Host cookies in local development", () => {
    const cookie = sessionCookie("token", new Date(), false);
    expect(cookie.startsWith("gramsetu_session=token")).toBe(true);
    expect(cookie).not.toContain("Secure");
  });

  it("expires staff sessions after inactivity and all sessions at absolute expiry", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    expect(isSessionExpired("asha", sessionExpiry("asha", now), now, now)).toBe(false);
    expect(isSessionExpired("asha", sessionExpiry("asha", now), new Date(now.getTime() - STAFF_IDLE_MS - 1), now)).toBe(true);
    expect(isSessionExpired("citizen", new Date(now.getTime() - 1), now, now)).toBe(true);
  });
});
