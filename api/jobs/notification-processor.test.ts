import { describe, expect, it } from "vitest";
import { normalizeNotificationLimit, notificationDisposition } from "./notification-processor";

describe("notification delivery policy", () => {
  it("marks in-app notifications sent only when their alert exists", () => {
    expect(notificationDisposition("in_app", true)).toEqual({ status: "sent" });
    expect(notificationDisposition("in_app", false)).toEqual({
      status: "failed",
      reason: "IN_APP_ALERT_NOT_FOUND",
    });
  });

  it("fails closed for channels without a configured generic provider", () => {
    for (const channel of ["email", "sms", "ivr"] as const) {
      expect(notificationDisposition(channel, true)).toEqual({
        status: "unconfigured",
        reason: `${channel.toUpperCase()}_PROVIDER_NOT_CONFIGURED`,
      });
      expect(notificationDisposition(channel, false).status).toBe("unconfigured");
    }
  });
});

describe("notification batch policy", () => {
  it("uses a bounded positive integer limit", () => {
    expect(normalizeNotificationLimit(undefined)).toBe(25);
    expect(normalizeNotificationLimit(10.9)).toBe(10);
    expect(normalizeNotificationLimit(0)).toBe(1);
    expect(normalizeNotificationLimit(1000)).toBe(100);
    expect(normalizeNotificationLimit(Number.NaN)).toBe(25);
    expect(normalizeNotificationLimit(Number.POSITIVE_INFINITY)).toBe(25);
  });
});
