import { describe, expect, it } from "vitest";
import {
  handlersForEvent,
  isDeadLetter,
  isStaleOutboxLock,
  nextRetryAt,
  normalizeOutboxLimit,
  OUTBOX_HANDLERS,
  OUTBOX_LOCK_TIMEOUT_MS,
  OUTBOX_MAX_FAILURES,
  retryDelayMs,
} from "./outbox-policy";

describe("outbox routing", () => {
  it("routes every required domain event to explicit handlers", () => {
    expect(handlersForEvent("HouseholdRegistered")).toEqual([OUTBOX_HANDLERS.householdTimeline]);
    expect(handlersForEvent("WaterTestFailed")).toEqual([
      OUTBOX_HANDLERS.waterSourceStatus,
      OUTBOX_HANDLERS.waterHouseholdFeedback,
    ]);
    expect(handlersForEvent("WaterTestPassed")).toEqual([
      OUTBOX_HANDLERS.waterSourceStatus,
      OUTBOX_HANDLERS.waterHouseholdFeedback,
    ]);
    expect(handlersForEvent("PregnancyRegistered")).toEqual([
      OUTBOX_HANDLERS.pregnancyAnc,
      OUTBOX_HANDLERS.pregnancyVulnerability,
      OUTBOX_HANDLERS.pregnancyTimeline,
    ]);
    expect(handlersForEvent("ChildClassifiedSAM")).toContain(OUTBOX_HANDLERS.samReferral);
    expect(handlersForEvent("ChildClassifiedSAM")).toContain(OUTBOX_HANDLERS.samVulnerability);
    expect(handlersForEvent("ScreeningUrgent")).toEqual([
      OUTBOX_HANDLERS.urgentReferral,
      OUTBOX_HANDLERS.urgentTimeline,
    ]);
    expect(handlersForEvent("TelemedicinePacketSent")).toEqual([OUTBOX_HANDLERS.telemedicineFeedback]);
    expect(handlersForEvent("ComplaintFiled")).toEqual([OUTBOX_HANDLERS.complaintFeedback]);
    expect(handlersForEvent("SupportTicketCreated")).toEqual([OUTBOX_HANDLERS.supportFeedback]);
  });

  it("does not silently acknowledge unsupported event types", () => {
    expect(handlersForEvent("UnknownEvent")).toEqual([]);
    expect(handlersForEvent("ChildClassifiedMAM")).toEqual([]);
  });

  it("has no duplicate handlers within a route", () => {
    for (const eventType of [
      "HouseholdRegistered",
      "WaterTestFailed",
      "WaterTestPassed",
      "PregnancyRegistered",
      "ChildClassifiedSAM",
      "ScreeningUrgent",
      "TelemedicinePacketSent",
      "ComplaintFiled",
      "SupportTicketCreated",
    ]) {
      const handlers = handlersForEvent(eventType);
      expect(new Set(handlers).size).toBe(handlers.length);
    }
  });
});

describe("outbox retry policy", () => {
  it("uses bounded exponential backoff", () => {
    expect(retryDelayMs(1)).toBe(30_000);
    expect(retryDelayMs(2)).toBe(60_000);
    expect(retryDelayMs(3)).toBe(120_000);
    expect(retryDelayMs(4)).toBe(240_000);
    expect(retryDelayMs(100)).toBe(15 * 60_000);
    expect(retryDelayMs(0)).toBe(30_000);
    expect(retryDelayMs(Number.NaN)).toBe(30_000);
  });

  it("calculates retry time from the supplied clock", () => {
    const now = new Date("2027-01-01T00:00:00.000Z");
    expect(nextRetryAt(2, now).toISOString()).toBe("2027-01-01T00:01:00.000Z");
  });

  it("dead-letters exactly at five failures", () => {
    expect(isDeadLetter(OUTBOX_MAX_FAILURES - 1)).toBe(false);
    expect(isDeadLetter(OUTBOX_MAX_FAILURES)).toBe(true);
    expect(isDeadLetter(OUTBOX_MAX_FAILURES + 1)).toBe(true);
  });

  it("recovers only expired processing locks", () => {
    const now = new Date("2027-01-01T00:10:00.000Z");
    expect(isStaleOutboxLock(null, now)).toBe(true);
    expect(isStaleOutboxLock(new Date(now.getTime() - OUTBOX_LOCK_TIMEOUT_MS + 1), now)).toBe(false);
    expect(isStaleOutboxLock(new Date(now.getTime() - OUTBOX_LOCK_TIMEOUT_MS), now)).toBe(true);
  });

  it("bounds batch sizes and rejects invalid values", () => {
    expect(normalizeOutboxLimit(undefined)).toBe(25);
    expect(normalizeOutboxLimit(10.9)).toBe(10);
    expect(normalizeOutboxLimit(0)).toBe(1);
    expect(normalizeOutboxLimit(1000)).toBe(100);
    expect(normalizeOutboxLimit(Number.NaN)).toBe(25);
  });
});
