export const OUTBOX_MAX_FAILURES = 5;
export const OUTBOX_RETRY_BASE_MS = 30_000;
export const OUTBOX_RETRY_MAX_MS = 15 * 60_000;
export const OUTBOX_LOCK_TIMEOUT_MS = 5 * 60_000;

export const OUTBOX_HANDLERS = {
  householdTimeline: "household.timeline",
  waterSourceStatus: "water.source-status",
  waterHouseholdFeedback: "water.household-feedback",
  pregnancyAnc: "maternal.anc-reminders",
  pregnancyVulnerability: "maternal.vulnerability",
  pregnancyTimeline: "maternal.timeline",
  samReferral: "nutrition.sam-referral",
  samVulnerability: "nutrition.sam-vulnerability",
  samTimeline: "nutrition.timeline",
  urgentReferral: "screening.urgent-referral",
  urgentTimeline: "screening.timeline",
  telemedicineFeedback: "telemedicine.household-feedback",
  complaintFeedback: "complaint.feedback",
  supportFeedback: "support.feedback",
} as const;

export type OutboxHandler = (typeof OUTBOX_HANDLERS)[keyof typeof OUTBOX_HANDLERS];

const ROUTES: Readonly<Record<string, readonly OutboxHandler[]>> = {
  HouseholdRegistered: [OUTBOX_HANDLERS.householdTimeline],
  WaterTestFailed: [OUTBOX_HANDLERS.waterSourceStatus, OUTBOX_HANDLERS.waterHouseholdFeedback],
  WaterTestPassed: [OUTBOX_HANDLERS.waterSourceStatus, OUTBOX_HANDLERS.waterHouseholdFeedback],
  PregnancyRegistered: [
    OUTBOX_HANDLERS.pregnancyAnc,
    OUTBOX_HANDLERS.pregnancyVulnerability,
    OUTBOX_HANDLERS.pregnancyTimeline,
  ],
  ChildClassifiedSAM: [
    OUTBOX_HANDLERS.samReferral,
    OUTBOX_HANDLERS.samVulnerability,
    OUTBOX_HANDLERS.samTimeline,
  ],
  ScreeningUrgent: [OUTBOX_HANDLERS.urgentReferral, OUTBOX_HANDLERS.urgentTimeline],
  TelemedicinePacketSent: [OUTBOX_HANDLERS.telemedicineFeedback],
  TelemedicineAdviceReceived: [OUTBOX_HANDLERS.telemedicineFeedback],
  ComplaintFiled: [OUTBOX_HANDLERS.complaintFeedback],
  SupportTicketCreated: [OUTBOX_HANDLERS.supportFeedback],
};

/** A missing route is an error, not a successful no-op. */
export function handlersForEvent(eventType: string): readonly OutboxHandler[] {
  return ROUTES[eventType] ?? [];
}

/** `failures` is the number of the failure just recorded (one-based). */
export function retryDelayMs(failures: number): number {
  const attempt = Math.max(1, Math.floor(Number.isFinite(failures) ? failures : 1));
  return Math.min(OUTBOX_RETRY_MAX_MS, OUTBOX_RETRY_BASE_MS * 2 ** (attempt - 1));
}

export function isDeadLetter(failures: number): boolean {
  return failures >= OUTBOX_MAX_FAILURES;
}

export function nextRetryAt(failures: number, now = new Date()): Date {
  return new Date(now.getTime() + retryDelayMs(failures));
}

export function isStaleOutboxLock(lockedAt: Date | null, now = new Date()): boolean {
  return lockedAt === null || now.getTime() - lockedAt.getTime() >= OUTBOX_LOCK_TIMEOUT_MS;
}

export function normalizeOutboxLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return 25;
  return Math.min(100, Math.max(1, Math.floor(limit)));
}
