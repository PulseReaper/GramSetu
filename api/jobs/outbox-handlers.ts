import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import {
  alerts,
  ancReminders,
  complaints,
  facilities,
  householdMembers,
  households,
  householdTimeline,
  householdWaterSources,
  notifications,
  nutritionScreenings,
  outbox,
  pregnancies,
  referrals,
  screenings,
  supportTickets,
  telemedCases,
  users,
  userVillageAssignments,
  vulnerableRegistry,
  waterSources,
  waterTests,
} from "@db/schema";
import type { getDb } from "../queries/connection";
import { haversineDistanceKm } from "../lib/geo";
import { OUTBOX_HANDLERS, type OutboxHandler } from "./outbox-policy";

type Database = ReturnType<typeof getDb>;
export type OutboxTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type OutboxEvent = typeof outbox.$inferSelect;
type Household = typeof households.$inferSelect;
type Scope = Pick<OutboxEvent, "stateCode" | "districtCode" | "blockCode" | "gpCode" | "villageCode">;
type Severity = "info" | "ok" | "attention" | "urgent";

interface Feedback {
  titleKey: string;
  detailKey: string;
  title: string;
  detail: string;
  severity: Severity;
  payload?: Record<string, unknown>;
  userId?: string | null;
  alert?: boolean;
  notifyMembers?: boolean;
}

function scopeOf(row: Scope): Scope {
  return {
    stateCode: row.stateCode,
    districtCode: row.districtCode,
    blockCode: row.blockCode,
    gpCode: row.gpCode,
    villageCode: row.villageCode,
  };
}

function payloadString(event: OutboxEvent, key: string): string | undefined {
  const value = event.payloadJson[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function recordId(event: OutboxEvent, payloadKey: string): string {
  return payloadString(event, payloadKey) ?? event.aggregateId;
}

async function requireHousehold(tx: OutboxTransaction, householdId: string): Promise<Household> {
  const [household] = await tx.select().from(households).where(eq(households.id, householdId)).limit(1);
  if (!household) throw new Error("OUTBOX_HOUSEHOLD_NOT_FOUND");
  return household;
}

async function queueInAppNotification(
  tx: OutboxTransaction,
  event: OutboxEvent,
  scope: Scope,
  feedback: Feedback,
  options: {
    alertId: string;
    language: string;
    recipientUserId?: string | null;
    householdId?: string | null;
    payload: Record<string, unknown>;
  },
): Promise<void> {
  await tx.insert(notifications).values({
    id: randomUUID(),
    eventId: event.id,
    recipientUserId: options.recipientUserId ?? null,
    householdId: options.householdId ?? null,
    channel: "in_app",
    language: options.language,
    subjectKey: feedback.titleKey,
    bodyKey: feedback.detailKey,
    payloadJson: { ...options.payload, alertId: options.alertId },
    status: "queued",
    providerMessageId: null,
    failureReason: null,
    sentAt: null,
    ...scopeOf(scope),
  });
}

async function addFeedback(
  tx: OutboxTransaction,
  event: OutboxEvent,
  household: Household,
  feedback: Feedback,
): Promise<void> {
  const payload = {
    title: feedback.title,
    detail: feedback.detail,
    ...feedback.payload,
  };
  const [existing] = await tx.select({ id: householdTimeline.id }).from(householdTimeline).where(and(
    eq(householdTimeline.eventId, event.id),
    eq(householdTimeline.householdId, household.id),
  )).limit(1);
  if (!existing) {
    await tx.insert(householdTimeline).values({
      id: randomUUID(),
      householdId: household.id,
      eventId: event.id,
      eventType: event.eventType,
      titleKey: feedback.titleKey,
      detailKey: feedback.detailKey,
      payloadJson: payload,
      severity: feedback.severity,
      occurredAt: event.createdAt,
      ...scopeOf(household),
    });
  }
  if (feedback.alert === false) return;
  const alertId = randomUUID();
  await tx.insert(alerts).values({
    id: alertId,
    userId: feedback.userId ?? null,
    householdId: household.id,
    titleKey: feedback.titleKey,
    detailKey: feedback.detailKey,
    payloadJson: payload,
    severity: feedback.severity,
    readAt: null,
    ...scopeOf(household),
  });

  if (feedback.notifyMembers) {
    const members = await tx.select({ id: householdMembers.id }).from(householdMembers)
      .where(eq(householdMembers.householdId, household.id)).orderBy(asc(householdMembers.id));
    for (const member of members) {
      await queueInAppNotification(tx, event, household, feedback, {
        alertId,
        language: household.preferredLanguage,
        householdId: household.id,
        payload: { ...payload, memberId: member.id },
      });
    }
    return;
  }

  await queueInAppNotification(tx, event, household, feedback, {
    alertId,
    language: household.preferredLanguage,
    recipientUserId: feedback.userId,
    householdId: household.id,
    payload,
  });
}

async function addUserAlert(
  tx: OutboxTransaction,
  event: OutboxEvent,
  scope: Scope,
  feedback: Feedback,
): Promise<void> {
  if (!feedback.userId) return;
  const alertId = randomUUID();
  const payload = {
    title: feedback.title,
    detail: feedback.detail,
    ...feedback.payload,
  };
  await tx.insert(alerts).values({
    id: alertId,
    userId: feedback.userId,
    householdId: null,
    titleKey: feedback.titleKey,
    detailKey: feedback.detailKey,
    payloadJson: payload,
    severity: feedback.severity,
    readAt: null,
    ...scopeOf(scope),
  });
  await queueInAppNotification(tx, event, scope, feedback, {
    alertId,
    language: "or",
    recipientUserId: feedback.userId,
    payload,
  });
}

async function handleHouseholdTimeline(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const householdId = event.householdId ?? payloadString(event, "householdId") ?? event.aggregateId;
  const household = await requireHousehold(tx, householdId);
  await addFeedback(tx, event, household, {
    titleKey: "timeline.household_registered.title",
    detailKey: "timeline.household_registered.detail",
    title: "Household registered",
    detail: "The household record and shared service timeline were created.",
    severity: "info",
    payload: { householdId: household.id, householdCode: household.code },
    alert: false,
  });
}

function hasEventScope(event: OutboxEvent, row: Scope): boolean {
  return event.stateCode === row.stateCode
    && event.districtCode === row.districtCode
    && event.blockCode === row.blockCode
    && event.gpCode === row.gpCode
    && event.villageCode === row.villageCode;
}

async function waterContext(tx: OutboxTransaction, event: OutboxEvent) {
  const payloadTestId = payloadString(event, "waterTestId");
  const payloadSourceId = payloadString(event, "waterSourceId");
  if (payloadTestId && payloadTestId !== event.aggregateId) {
    throw new Error("OUTBOX_WATER_TEST_MISMATCH");
  }

  const [test] = await tx.select().from(waterTests).where(eq(waterTests.id, event.aggregateId)).limit(1);
  if (test && !hasEventScope(event, test)) throw new Error("OUTBOX_WATER_TEST_SCOPE_MISMATCH");
  if (test && payloadSourceId && payloadSourceId !== test.waterSourceId) {
    throw new Error("OUTBOX_WATER_SOURCE_MISMATCH");
  }

  const sourceId = test?.waterSourceId ?? payloadSourceId ?? event.aggregateId;
  const [source] = await tx.select().from(waterSources).where(eq(waterSources.id, sourceId)).limit(1);
  if (!source) throw new Error("OUTBOX_WATER_SOURCE_NOT_FOUND");
  if (!hasEventScope(event, source)) throw new Error("OUTBOX_WATER_SOURCE_SCOPE_MISMATCH");
  return { source, testId: test?.id ?? payloadTestId ?? null };
}

async function handleWaterSourceStatus(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const { source } = await waterContext(tx, event);
  const [latestTest] = await tx.select().from(waterTests)
    .where(eq(waterTests.waterSourceId, source.id))
    .orderBy(desc(waterTests.testedAt), desc(waterTests.createdAt), desc(waterTests.id))
    .limit(1);
  const passed = latestTest?.passed ?? event.eventType === "WaterTestPassed";
  await tx.update(waterSources).set({ status: passed ? "safe" : "unsafe" })
    .where(eq(waterSources.id, source.id));
}

async function waterStaffIds(tx: OutboxTransaction, source: Scope): Promise<string[]> {
  const recipients = new Set<string>();
  const scope = scopeOf(source);
  if (scope.villageCode) {
    const ashas = await tx.select({ id: users.id }).from(userVillageAssignments)
      .innerJoin(users, eq(users.id, userVillageAssignments.userId))
      .where(and(
        eq(userVillageAssignments.stateCode, scope.stateCode),
        eq(userVillageAssignments.villageCode, scope.villageCode),
        eq(users.role, "asha"),
        eq(users.status, "active"),
      )).orderBy(asc(users.id));
    for (const asha of ashas) recipients.add(asha.id);
  }
  if (scope.gpCode) {
    const officers = await tx.select({ id: users.id }).from(users).where(and(
      eq(users.stateCode, scope.stateCode),
      eq(users.gpCode, scope.gpCode),
      eq(users.role, "panchayat_officer"),
      eq(users.status, "active"),
    )).orderBy(asc(users.id));
    for (const officer of officers) recipients.add(officer.id);
  }
  return [...recipients].sort();
}

async function handleWaterHouseholds(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const { source, testId } = await waterContext(tx, event);
  const linked = await tx.select({ household: households }).from(householdWaterSources)
    .innerJoin(households, eq(households.id, householdWaterSources.householdId))
    .where(eq(householdWaterSources.waterSourceId, source.id))
    .orderBy(asc(households.id));
  const targets = event.householdId
    ? linked.filter(({ household }) => household.id === event.householdId)
    : linked;
  if (event.householdId && targets.length !== 1) throw new Error("OUTBOX_WATER_HOUSEHOLD_NOT_LINKED");

  const failed = event.eventType === "WaterTestFailed";
  const failures = Array.isArray(event.payloadJson.failures)
    ? event.payloadJson.failures.filter((value): value is string => typeof value === "string").slice(0, 20)
    : [];
  const feedback: Feedback = {
    titleKey: failed ? "water.test_failed.title" : "water.test_passed.title",
    detailKey: failed ? "water.test_failed.detail" : "water.test_passed.detail",
    title: failed ? "Unsafe water screening" : "Water screening passed",
    detail: failed
      ? "A linked water source failed screening. Follow field verification and safety guidance."
      : "A linked water source passed the configured screening checks.",
    severity: failed ? "urgent" : "ok",
    payload: { waterSourceId: source.id, waterSourceCode: source.code, waterTestId: testId, failures },
    alert: failed,
    notifyMembers: true,
  };
  for (const { household } of targets) {
    await addFeedback(tx, event, household, feedback);
  }
  if (!failed) return;

  for (const userId of await waterStaffIds(tx, source)) {
    await addUserAlert(tx, event, source, { ...feedback, userId });
  }
}

async function requirePregnancy(tx: OutboxTransaction, event: OutboxEvent) {
  const [pregnancy] = await tx.select().from(pregnancies)
    .where(eq(pregnancies.id, recordId(event, "pregnancyId"))).limit(1);
  if (!pregnancy) throw new Error("OUTBOX_PREGNANCY_NOT_FOUND");
  if (event.householdId && pregnancy.householdId !== event.householdId) {
    throw new Error("OUTBOX_PREGNANCY_HOUSEHOLD_MISMATCH");
  }
  return pregnancy;
}

function addWeeks(date: Date, weeks: number): Date {
  return new Date(date.getTime() + weeks * 7 * 24 * 60 * 60_000);
}

async function handlePregnancyAnc(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const pregnancy = await requirePregnancy(tx, event);
  const weeks = pregnancy.highRisk
    ? [12, 16, 20, 24, 28, 30, 32, 34, 36, 38, 40]
    : [12, 20, 28, 36];
  const now = Date.now();
  const lastUsefulDate = pregnancy.expectedDelivery.getTime() + 7 * 24 * 60 * 60_000;
  const existing = await tx.select().from(ancReminders).where(eq(ancReminders.pregnancyId, pregnancy.id));
  const keys = new Set(existing.map((row) => `${row.dueAt.getTime()}:${row.recipient}`));
  const values: (typeof ancReminders.$inferInsert)[] = [];
  for (const week of weeks) {
    const dueAt = addWeeks(pregnancy.lmp, week);
    if (dueAt.getTime() <= now || dueAt.getTime() > lastUsefulDate) continue;
    const recipients: Array<"mother" | "asha" | "family_contact"> = pregnancy.highRisk
      ? ["mother", "family_contact", "asha"]
      : ["mother", "family_contact"];
    for (const recipient of recipients) {
      if (keys.has(`${dueAt.getTime()}:${recipient}`)) continue;
      values.push({
        id: randomUUID(),
        pregnancyId: pregnancy.id,
        dueAt,
        recipient,
        status: "scheduled",
        ...scopeOf(pregnancy),
      });
    }
  }
  if (values.length) {
    await tx.insert(ancReminders).values(values).onDuplicateKeyUpdate({
      set: { pregnancyId: pregnancy.id },
    });
  }
}

async function upsertVulnerability(
  tx: OutboxTransaction,
  event: OutboxEvent,
  household: Household,
  memberId: string,
  vulnerability: string,
): Promise<void> {
  const [member] = await tx.select().from(householdMembers).where(eq(householdMembers.id, memberId)).limit(1);
  if (!member || member.householdId !== household.id) throw new Error("OUTBOX_MEMBER_HOUSEHOLD_MISMATCH");
  const subjectKey = `member:${memberId}`;
  await tx.insert(vulnerableRegistry).values({
    id: randomUUID(),
    householdId: household.id,
    memberId,
    vulnerability,
    subjectKey,
    sourceEventId: event.id,
    active: true,
    ...scopeOf(household),
  }).onDuplicateKeyUpdate({
    set: { active: true, sourceEventId: event.id, ...scopeOf(household) },
  });
}

async function handlePregnancyVulnerability(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const pregnancy = await requirePregnancy(tx, event);
  const household = await requireHousehold(tx, pregnancy.householdId);
  await upsertVulnerability(
    tx,
    event,
    household,
    pregnancy.memberId,
    pregnancy.highRisk ? "High-risk pregnancy" : "Pregnancy",
  );
}

async function handlePregnancyTimeline(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const pregnancy = await requirePregnancy(tx, event);
  const household = await requireHousehold(tx, pregnancy.householdId);
  await addFeedback(tx, event, household, {
    titleKey: pregnancy.highRisk ? "maternal.high_risk_registered.title" : "maternal.pregnancy_registered.title",
    detailKey: "maternal.pregnancy_registered.detail",
    title: pregnancy.highRisk ? "High-risk pregnancy registered" : "Pregnancy registered",
    detail: "ANC reminders and vulnerability follow-up were scheduled.",
    severity: pregnancy.highRisk ? "urgent" : "attention",
    payload: { pregnancyId: pregnancy.id, memberId: pregnancy.memberId, highRisk: pregnancy.highRisk },
  });
}

async function resolveFacility(tx: OutboxTransaction, event: OutboxEvent, scope: Household): Promise<string> {
  const requestedId = payloadString(event, "facilityId");
  if (requestedId) {
    const [facility] = await tx.select().from(facilities).where(eq(facilities.id, requestedId)).limit(1);
    if (!facility || facility.stateCode !== scope.stateCode) throw new Error("OUTBOX_REFERRAL_FACILITY_INVALID");
    return facility.id;
  }

  if (scope.latitude !== null && scope.longitude !== null) {
    const candidates = await tx.select().from(facilities).where(and(
      eq(facilities.stateCode, scope.stateCode),
      eq(facilities.kind, "PHC"),
    ));
    const nearest = candidates
      .filter((facility) => facility.latitude !== null && facility.longitude !== null)
      .sort((a, b) => haversineDistanceKm(
        { latitude: scope.latitude!, longitude: scope.longitude! },
        { latitude: a.latitude!, longitude: a.longitude! },
      ) - haversineDistanceKm(
        { latitude: scope.latitude!, longitude: scope.longitude! },
        { latitude: b.latitude!, longitude: b.longitude! },
      ))[0];
    if (nearest) return nearest.id;
  }

  const locationColumns = [
    { value: scope.villageCode, column: facilities.villageCode },
    { value: scope.gpCode, column: facilities.gpCode },
    { value: scope.blockCode, column: facilities.blockCode },
    { value: scope.districtCode, column: facilities.districtCode },
  ];
  for (const location of locationColumns) {
    if (!location.value) continue;
    const [facility] = await tx.select().from(facilities).where(and(
      eq(facilities.stateCode, scope.stateCode),
      eq(location.column, location.value),
    )).orderBy(asc(facilities.id)).limit(1);
    if (facility) return facility.id;
  }
  const [facility] = await tx.select().from(facilities)
    .where(eq(facilities.stateCode, scope.stateCode)).orderBy(asc(facilities.id)).limit(1);
  if (!facility) throw new Error("OUTBOX_REFERRAL_FACILITY_NOT_FOUND");
  return facility.id;
}

async function ensureReferral(
  tx: OutboxTransaction,
  event: OutboxEvent,
  household: Household,
  memberId: string,
  sourceType: string,
  sourceId: string,
  reason: string,
): Promise<void> {
  const [member] = await tx.select().from(householdMembers).where(eq(householdMembers.id, memberId)).limit(1);
  if (!member || member.householdId !== household.id) throw new Error("OUTBOX_MEMBER_HOUSEHOLD_MISMATCH");
  const facilityId = await resolveFacility(tx, event, household);
  await tx.insert(referrals).values({
    id: randomUUID(),
    householdId: household.id,
    memberId,
    facilityId,
    sourceType,
    sourceId,
    reason,
    status: "open",
    assignedDoctorId: null,
    closedAt: null,
    ...scopeOf(household),
  }).onDuplicateKeyUpdate({
    set: { sourceId },
  });
}

async function samContext(tx: OutboxTransaction, event: OutboxEvent) {
  const sourceId = recordId(event, "screeningId");
  const [screening] = await tx.select().from(nutritionScreenings)
    .where(eq(nutritionScreenings.id, sourceId)).limit(1);
  const householdId = screening?.householdId ?? event.householdId ?? payloadString(event, "householdId");
  const memberId = screening?.memberId ?? payloadString(event, "memberId");
  if (!householdId || !memberId) throw new Error("OUTBOX_SAM_SUBJECT_MISSING");
  const household = await requireHousehold(tx, householdId);
  if (screening && screening.classification !== "SAM") throw new Error("OUTBOX_SAM_CLASSIFICATION_MISMATCH");
  return { screening, sourceId, household, memberId };
}

async function handleSamReferral(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const { sourceId, household, memberId } = await samContext(tx, event);
  await ensureReferral(
    tx,
    event,
    household,
    memberId,
    "nutrition_screening",
    sourceId,
    "SAM screening requires facility assessment and nutrition follow-up.",
  );
}

async function handleSamVulnerability(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const { household, memberId } = await samContext(tx, event);
  await upsertVulnerability(tx, event, household, memberId, "SAM");
}

async function handleSamTimeline(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const { sourceId, household, memberId } = await samContext(tx, event);
  await addFeedback(tx, event, household, {
    titleKey: "nutrition.sam_classified.title",
    detailKey: "nutrition.sam_classified.detail",
    title: "SAM referral created",
    detail: "Facility referral and vulnerability follow-up were created from the screening.",
    severity: "urgent",
    payload: { screeningId: sourceId, memberId },
  });
}

async function urgentContext(tx: OutboxTransaction, event: OutboxEvent) {
  const sourceId = recordId(event, "screeningId");
  const [screening] = await tx.select().from(screenings).where(eq(screenings.id, sourceId)).limit(1);
  const householdId = screening?.householdId ?? event.householdId ?? payloadString(event, "householdId");
  const memberId = screening?.memberId ?? payloadString(event, "memberId");
  if (!householdId || !memberId) throw new Error("OUTBOX_URGENT_SUBJECT_MISSING");
  if (screening && screening.triage !== "urgent") throw new Error("OUTBOX_URGENT_TRIAGE_MISMATCH");
  return { sourceId, household: await requireHousehold(tx, householdId), memberId };
}

async function handleUrgentReferral(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const { sourceId, household, memberId } = await urgentContext(tx, event);
  await ensureReferral(
    tx,
    event,
    household,
    memberId,
    "urgent_screening",
    sourceId,
    "Urgent triage screening requires prompt facility assessment.",
  );
}

async function handleUrgentTimeline(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const { sourceId, household, memberId } = await urgentContext(tx, event);
  await addFeedback(tx, event, household, {
    titleKey: "screening.urgent.title",
    detailKey: "screening.urgent.detail",
    title: "Urgent screening referral created",
    detail: "An urgent facility referral was created from the triage screening.",
    severity: "urgent",
    payload: { screeningId: sourceId, memberId },
  });
}

async function handleTelemedicine(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const caseId = recordId(event, "caseId");
  const [telemedCase] = await tx.select().from(telemedCases).where(eq(telemedCases.id, caseId)).limit(1);
  if (!telemedCase) throw new Error("OUTBOX_TELEMEDICINE_CASE_NOT_FOUND");
  if (event.householdId && event.householdId !== telemedCase.householdId) {
    throw new Error("OUTBOX_TELEMEDICINE_HOUSEHOLD_MISMATCH");
  }
  if (!hasEventScope(event, telemedCase)) throw new Error("OUTBOX_TELEMEDICINE_SCOPE_MISMATCH");
  const household = await requireHousehold(tx, telemedCase.householdId);
  const adviceReceived = event.eventType === "TelemedicineAdviceReceived";
  await addFeedback(tx, event, household, {
    titleKey: adviceReceived ? "telemedicine.advice_received.title" : "telemedicine.packet_sent.title",
    detailKey: adviceReceived ? "telemedicine.advice_received.detail" : "telemedicine.packet_sent.detail",
    title: adviceReceived ? "Telemedicine advice received" : "Telemedicine packet queued",
    detail: adviceReceived
      ? "A doctor's advice is available on the case packet and household timeline."
      : "The store-and-forward case packet is awaiting clinical review.",
    severity: adviceReceived ? "ok" : "attention",
    payload: {
      caseId,
      memberId: telemedCase.memberId,
      messageId: payloadString(event, "messageId") ?? null,
    },
  });
}

async function handleComplaint(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const complaintId = recordId(event, "complaintId");
  const [complaint] = await tx.select().from(complaints).where(eq(complaints.id, complaintId)).limit(1);
  const householdId = complaint?.householdId ?? event.householdId ?? payloadString(event, "householdId");
  const feedback: Feedback = {
    titleKey: "complaint.filed.title",
    detailKey: "complaint.filed.detail",
    title: "Complaint filed",
    detail: "The complaint was queued for review and its service-level deadline applies.",
    severity: "attention",
    payload: { complaintId, category: complaint?.category ?? payloadString(event, "category") ?? null },
    userId: complaint?.createdBy ?? payloadString(event, "actorUserId") ?? null,
  };
  if (householdId) {
    await addFeedback(tx, event, await requireHousehold(tx, householdId), feedback);
  } else {
    await addUserAlert(tx, event, complaint ?? event, feedback);
  }
}

async function handleSupport(tx: OutboxTransaction, event: OutboxEvent): Promise<void> {
  const ticketId = recordId(event, "ticketId");
  const [ticket] = await tx.select().from(supportTickets).where(eq(supportTickets.id, ticketId)).limit(1);
  const householdId = event.householdId ?? payloadString(event, "householdId");
  const feedback: Feedback = {
    titleKey: "support.ticket_created.title",
    detailKey: "support.ticket_created.detail",
    title: "Support ticket created",
    detail: "The support request was queued for review.",
    severity: "info",
    payload: { ticketId, category: ticket?.category ?? payloadString(event, "category") ?? null },
    userId: ticket?.requesterUserId ?? payloadString(event, "requesterUserId") ?? null,
  };
  if (householdId) {
    await addFeedback(tx, event, await requireHousehold(tx, householdId), feedback);
  } else {
    await addUserAlert(tx, event, ticket ?? event, feedback);
  }
}

export async function runOutboxHandler(
  tx: OutboxTransaction,
  event: OutboxEvent,
  handler: OutboxHandler,
): Promise<void> {
  switch (handler) {
    case OUTBOX_HANDLERS.householdTimeline: return handleHouseholdTimeline(tx, event);
    case OUTBOX_HANDLERS.waterSourceStatus: return handleWaterSourceStatus(tx, event);
    case OUTBOX_HANDLERS.waterHouseholdFeedback: return handleWaterHouseholds(tx, event);
    case OUTBOX_HANDLERS.pregnancyAnc: return handlePregnancyAnc(tx, event);
    case OUTBOX_HANDLERS.pregnancyVulnerability: return handlePregnancyVulnerability(tx, event);
    case OUTBOX_HANDLERS.pregnancyTimeline: return handlePregnancyTimeline(tx, event);
    case OUTBOX_HANDLERS.samReferral: return handleSamReferral(tx, event);
    case OUTBOX_HANDLERS.samVulnerability: return handleSamVulnerability(tx, event);
    case OUTBOX_HANDLERS.samTimeline: return handleSamTimeline(tx, event);
    case OUTBOX_HANDLERS.urgentReferral: return handleUrgentReferral(tx, event);
    case OUTBOX_HANDLERS.urgentTimeline: return handleUrgentTimeline(tx, event);
    case OUTBOX_HANDLERS.telemedicineFeedback: return handleTelemedicine(tx, event);
    case OUTBOX_HANDLERS.complaintFeedback: return handleComplaint(tx, event);
    case OUTBOX_HANDLERS.supportFeedback: return handleSupport(tx, event);
  }
}
