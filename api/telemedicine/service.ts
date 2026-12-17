import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, lt, or, type SQL } from "drizzle-orm";
import type {
  TelemedicineCaseDto,
  TelemedicineCaseListResponse,
  TelemedicineMessageDto,
} from "@contracts/api";
import {
  auditLogs,
  facilities,
  householdMembers,
  households,
  locations,
  outbox,
  telemedCases,
  telemedMessages,
  users,
} from "@db/schema";
import { canAccess, type AuthUser, type LocationScope } from "../../server/authz";
import { auditValues } from "../auth/audit";
import { triggerOutboxAfterWrite } from "../jobs/trigger";
import { getDb } from "../queries/connection";
import { HttpError } from "../routes/http";

type TelemedCaseRow = typeof telemedCases.$inferSelect;
type TelemedMessageRow = typeof telemedMessages.$inferSelect;
type JoinedCase = {
  caseRow: TelemedCaseRow;
  patientName: string;
  householdHeadName: string;
  villageName: string | null;
  facilityName: string;
};
type JoinedMessage = {
  message: TelemedMessageRow;
  senderName: string;
};

export interface ListTelemedicineCasesInput {
  limit: number;
  cursor?: string;
}

export interface CreateTelemedicineCaseInput {
  householdId: string;
  memberId: string;
  chiefComplaint: string;
  vitals: string;
  callbackRequested: boolean;
  idempotencyKey: string;
}

export interface ReplyTelemedicineCaseInput {
  caseId: string;
  body: string;
  idempotencyKey: string;
}

function scopeOf(row: LocationScope & { stateCode: string }): LocationScope & { stateCode: string } {
  return {
    stateCode: row.stateCode,
    districtCode: row.districtCode ?? null,
    blockCode: row.blockCode ?? null,
    gpCode: row.gpCode ?? null,
    villageCode: row.villageCode ?? null,
  };
}

function vitalsText(row: TelemedCaseRow): string {
  if (row.vitalsJson.Vitals) return row.vitalsJson.Vitals;
  return Object.entries(row.vitalsJson).map(([key, value]) => `${key}: ${value}`).join(" · ");
}

function resourceFor(row: TelemedCaseRow) {
  return {
    kind: "telemed" as const,
    scope: scopeOf(row),
    householdId: row.householdId,
    facilityId: row.facilityId,
  };
}

function assertCaseAccess(user: AuthUser, action: "telemed.read" | "telemed.reply", row: TelemedCaseRow): void {
  if (action === "telemed.reply" && user.role !== "doctor") throw new HttpError(403, "NO_ACCESS");
  if (!canAccess(user, action, resourceFor(row))) throw new HttpError(403, "NO_ACCESS");
}

const joinedCaseSelection = {
  caseRow: telemedCases,
  patientName: householdMembers.fullName,
  householdHeadName: households.headName,
  villageName: locations.nameEn,
  facilityName: facilities.nameEn,
};

function joinedCaseFrom() {
  return getDb().select(joinedCaseSelection).from(telemedCases)
    .innerJoin(householdMembers, eq(householdMembers.id, telemedCases.memberId))
    .innerJoin(households, eq(households.id, telemedCases.householdId))
    .innerJoin(facilities, eq(facilities.id, telemedCases.facilityId))
    .leftJoin(locations, and(eq(locations.level, "village"), eq(locations.code, telemedCases.villageCode)));
}

async function findJoinedCase(id: string): Promise<JoinedCase | undefined> {
  const [row] = await joinedCaseFrom().where(eq(telemedCases.id, id)).limit(1);
  return row;
}

async function findJoinedCaseByKey(idempotencyKey: string): Promise<JoinedCase | undefined> {
  const [row] = await joinedCaseFrom().where(eq(telemedCases.idempotencyKey, idempotencyKey)).limit(1);
  return row;
}

async function messagesForCases(caseIds: string[]): Promise<Map<string, TelemedicineMessageDto[]>> {
  const result = new Map<string, TelemedicineMessageDto[]>();
  if (!caseIds.length) return result;
  const rows: JoinedMessage[] = await getDb().select({
    message: telemedMessages,
    senderName: users.fullName,
  }).from(telemedMessages)
    .innerJoin(users, eq(users.id, telemedMessages.senderUserId))
    .where(inArray(telemedMessages.caseId, caseIds))
    .orderBy(asc(telemedMessages.createdAt), asc(telemedMessages.id));
  for (const row of rows) {
    const items = result.get(row.message.caseId) ?? [];
    items.push({
      id: row.message.id,
      body: row.message.body,
      senderName: row.senderName,
      createdAt: row.message.createdAt.toISOString(),
    });
    result.set(row.message.caseId, items);
  }
  return result;
}

function caseDto(row: JoinedCase, messages: TelemedicineMessageDto[]): TelemedicineCaseDto {
  return {
    id: row.caseRow.id,
    householdId: row.caseRow.householdId,
    memberId: row.caseRow.memberId,
    patientName: row.patientName,
    householdHeadName: row.householdHeadName,
    village: row.villageName ?? "Not mapped in LGD",
    facilityName: row.facilityName,
    chiefComplaint: row.caseRow.chiefComplaint,
    vitals: vitalsText(row.caseRow),
    callbackRequested: row.caseRow.callbackRequested,
    status: row.caseRow.status,
    createdAt: row.caseRow.createdAt.toISOString(),
    updatedAt: row.caseRow.updatedAt.toISOString(),
    messages,
  };
}

async function hydrateCases(rows: JoinedCase[]): Promise<TelemedicineCaseDto[]> {
  const messages = await messagesForCases(rows.map((row) => row.caseRow.id));
  return rows.map((row) => caseDto(row, messages.get(row.caseRow.id) ?? []));
}

async function getCaseForUser(user: AuthUser, id: string): Promise<TelemedicineCaseDto> {
  const row = await findJoinedCase(id);
  if (!row) throw new HttpError(404, "TELEMEDICINE_CASE_NOT_FOUND");
  assertCaseAccess(user, "telemed.read", row.caseRow);
  return (await hydrateCases([row]))[0]!;
}

function listScope(user: AuthUser): SQL {
  if (user.role === "super_admin") {
    const scope = { stateCode: user.stateCode ?? "21" };
    if (!canAccess(user, "telemed.read", { kind: "telemed", scope })) throw new HttpError(403, "NO_ACCESS");
    return eq(telemedCases.stateCode, scope.stateCode);
  }
  if (user.role === "doctor") {
    if (!user.facilityId || !canAccess(user, "telemed.read", { kind: "telemed", facilityId: user.facilityId })) {
      throw new HttpError(403, "NO_ACCESS");
    }
    return eq(telemedCases.facilityId, user.facilityId);
  }
  if (user.role === "asha") {
    const villageCodes = [...new Set(user.assignedVillageCodes ?? [])];
    const scope = { stateCode: user.stateCode ?? "21", villageCode: villageCodes[0] };
    if (!villageCodes.length || !canAccess(user, "telemed.read", { kind: "telemed", scope })) {
      throw new HttpError(403, "NO_ACCESS");
    }
    return inArray(telemedCases.villageCode, villageCodes);
  }
  throw new HttpError(403, "NO_ACCESS");
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } {
  const separator = cursor.lastIndexOf(".");
  const milliseconds = separator > 0 ? Number(cursor.slice(0, separator)) : Number.NaN;
  const id = separator > 0 ? cursor.slice(separator + 1) : "";
  const createdAt = new Date(milliseconds);
  if (!Number.isSafeInteger(milliseconds) || Number.isNaN(createdAt.getTime())
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new HttpError(400, "INVALID_CURSOR");
  }
  return { createdAt, id };
}

export async function listTelemedicineCases(
  user: AuthUser,
  input: ListTelemedicineCasesInput,
): Promise<TelemedicineCaseListResponse> {
  const conditions: SQL[] = [listScope(user)];
  if (input.cursor) {
    const cursor = decodeCursor(input.cursor);
    const before = or(
      lt(telemedCases.createdAt, cursor.createdAt),
      and(eq(telemedCases.createdAt, cursor.createdAt), lt(telemedCases.id, cursor.id)),
    );
    if (before) conditions.push(before);
  }
  const rows = await joinedCaseFrom().where(and(...conditions))
    .orderBy(desc(telemedCases.createdAt), desc(telemedCases.id))
    .limit(input.limit + 1);
  const page = rows.slice(0, input.limit);
  return {
    items: await hydrateCases(page),
    nextCursor: rows.length > input.limit && page.length
      ? `${page.at(-1)!.caseRow.createdAt.getTime()}.${page.at(-1)!.caseRow.id}`
      : null,
  };
}

function duplicateEntry(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; errno?: unknown; cause?: unknown };
  return candidate.code === "ER_DUP_ENTRY" || candidate.errno === 1062 || duplicateEntry(candidate.cause);
}

function sameCreateRequest(row: TelemedCaseRow, user: AuthUser, input: CreateTelemedicineCaseInput): boolean {
  return row.createdBy === user.id
    && row.householdId === input.householdId
    && row.memberId === input.memberId
    && row.chiefComplaint === input.chiefComplaint
    && vitalsText(row) === input.vitals
    && row.callbackRequested === input.callbackRequested;
}

function assertIdempotentCreate(row: TelemedCaseRow, user: AuthUser, input: CreateTelemedicineCaseInput): void {
  if (!canAccess(user, "telemed.create", resourceFor(row)) || !sameCreateRequest(row, user, input)) {
    throw new HttpError(409, "IDEMPOTENCY_KEY_CONFLICT");
  }
}

async function resolveFacility(household: typeof households.$inferSelect): Promise<string> {
  const db = getDb();
  const candidates = [
    { value: household.villageCode, column: facilities.villageCode },
    { value: household.gpCode, column: facilities.gpCode },
    { value: household.blockCode, column: facilities.blockCode },
    { value: household.districtCode, column: facilities.districtCode },
  ];
  for (const candidate of candidates) {
    if (!candidate.value) continue;
    const [facility] = await db.select().from(facilities).where(and(
      eq(facilities.stateCode, household.stateCode),
      eq(candidate.column, candidate.value),
    )).orderBy(asc(facilities.id)).limit(1);
    if (facility) return facility.id;
  }
  throw new HttpError(503, "NO_TELEMEDICINE_FACILITY");
}

export async function createTelemedicineCase(
  user: AuthUser,
  input: CreateTelemedicineCaseInput,
): Promise<{ item: TelemedicineCaseDto; created: boolean }> {
  const db = getDb();
  const existing = await db.select().from(telemedCases)
    .where(eq(telemedCases.idempotencyKey, input.idempotencyKey)).limit(1);
  if (existing[0]) {
    assertIdempotentCreate(existing[0], user, input);
    return { item: await getCaseForUser(user, existing[0].id), created: false };
  }

  const [household] = await db.select().from(households).where(eq(households.id, input.householdId)).limit(1);
  if (!household) throw new HttpError(404, "HOUSEHOLD_NOT_FOUND");
  const scope = scopeOf(household);
  if (!canAccess(user, "telemed.create", { kind: "telemed", scope, householdId: household.id })) {
    throw new HttpError(403, "NO_ACCESS");
  }
  const [member] = await db.select().from(householdMembers).where(and(
    eq(householdMembers.id, input.memberId),
    eq(householdMembers.householdId, household.id),
  )).limit(1);
  if (!member) throw new HttpError(400, "INVALID_HOUSEHOLD_MEMBER");
  const facilityId = await resolveFacility(household);
  const caseId = randomUUID();
  const eventId = randomUUID();
  const now = new Date();

  try {
    const result = await db.transaction(async (tx) => {
      const [retry] = await tx.select().from(telemedCases)
        .where(eq(telemedCases.idempotencyKey, input.idempotencyKey)).limit(1).for("update");
      if (retry) {
        assertIdempotentCreate(retry, user, input);
        return { caseId: retry.id, eventId: null, created: false };
      }

      await tx.insert(telemedCases).values({
        id: caseId,
        householdId: household.id,
        memberId: member.id,
        facilityId,
        chiefComplaint: input.chiefComplaint,
        vitalsJson: { Vitals: input.vitals },
        callbackRequested: input.callbackRequested,
        status: "awaiting_doctor",
        createdBy: user.id,
        assignedDoctorId: null,
        idempotencyKey: input.idempotencyKey,
        ...scope,
      });
      await tx.insert(outbox).values({
        id: eventId,
        eventType: "TelemedicinePacketSent",
        aggregateType: "telemed_case",
        aggregateId: caseId,
        householdId: household.id,
        payloadJson: {
          caseId,
          householdId: household.id,
          memberId: member.id,
          facilityId,
          actorUserId: user.id,
        },
        status: "pending",
        attempts: 0,
        availableAt: now,
        idempotencyKey: `telemedicine.packet_sent:${caseId}`,
        ...scope,
      });
      await tx.insert(auditLogs).values(auditValues({
        actor: user,
        action: "telemed.create",
        resourceType: "telemed_case",
        resourceId: caseId,
        metadata: {
          householdId: household.id,
          memberId: member.id,
          facilityId,
          callbackRequested: input.callbackRequested,
          idempotencyKey: input.idempotencyKey,
        },
      }));
      return { caseId, eventId, created: true };
    });

    if (result.eventId) await triggerOutboxAfterWrite(result.eventId);
    return { item: await getCaseForUser(user, result.caseId), created: result.created };
  } catch (error) {
    if (!duplicateEntry(error)) throw error;
    const retry = await findJoinedCaseByKey(input.idempotencyKey);
    if (!retry) throw error;
    assertIdempotentCreate(retry.caseRow, user, input);
    return { item: caseDto(retry, (await messagesForCases([retry.caseRow.id])).get(retry.caseRow.id) ?? []), created: false };
  }
}

function sameReplyRequest(row: TelemedMessageRow, user: AuthUser, input: ReplyTelemedicineCaseInput): boolean {
  return row.caseId === input.caseId && row.senderUserId === user.id && row.body === input.body;
}

function assertIdempotentReply(row: TelemedMessageRow | undefined, user: AuthUser, input: ReplyTelemedicineCaseInput): void {
  if (!row || !sameReplyRequest(row, user, input)) throw new HttpError(409, "IDEMPOTENCY_KEY_CONFLICT");
}

export async function replyToTelemedicineCase(
  user: AuthUser,
  input: ReplyTelemedicineCaseInput,
): Promise<{ item: TelemedicineCaseDto; created: boolean }> {
  const db = getDb();
  const messageId = randomUUID();
  const eventId = randomUUID();
  const now = new Date();

  try {
    const result = await db.transaction(async (tx) => {
      const [caseRow] = await tx.select().from(telemedCases).where(eq(telemedCases.id, input.caseId)).limit(1).for("update");
      if (!caseRow) throw new HttpError(404, "TELEMEDICINE_CASE_NOT_FOUND");
      assertCaseAccess(user, "telemed.reply", caseRow);

      const [existing] = await tx.select().from(telemedMessages)
        .where(eq(telemedMessages.idempotencyKey, input.idempotencyKey)).limit(1).for("update");
      if (existing) {
        assertIdempotentReply(existing, user, input);
        return { caseId: caseRow.id, eventId: null, created: false };
      }
      if (caseRow.status !== "awaiting_doctor") throw new HttpError(409, "CASE_ALREADY_REVIEWED");

      await tx.insert(telemedMessages).values({
        id: messageId,
        caseId: caseRow.id,
        senderUserId: user.id,
        body: input.body,
        prescriptionFileId: null,
        idempotencyKey: input.idempotencyKey,
        ...scopeOf(caseRow),
      });
      await tx.update(telemedCases).set({
        status: "advice_received",
        assignedDoctorId: user.id,
        updatedAt: now,
      }).where(eq(telemedCases.id, caseRow.id));
      await tx.insert(outbox).values({
        id: eventId,
        eventType: "TelemedicineAdviceReceived",
        aggregateType: "telemed_case",
        aggregateId: caseRow.id,
        householdId: caseRow.householdId,
        payloadJson: {
          caseId: caseRow.id,
          messageId,
          householdId: caseRow.householdId,
          memberId: caseRow.memberId,
          actorUserId: user.id,
        },
        status: "pending",
        attempts: 0,
        availableAt: now,
        idempotencyKey: `telemedicine.advice_received:${messageId}`,
        ...scopeOf(caseRow),
      });
      await tx.insert(auditLogs).values(auditValues({
        actor: user,
        action: "telemed.reply",
        resourceType: "telemed_case",
        resourceId: caseRow.id,
        metadata: { messageId, idempotencyKey: input.idempotencyKey },
      }));
      return { caseId: caseRow.id, eventId, created: true };
    });

    if (result.eventId) await triggerOutboxAfterWrite(result.eventId);
    return { item: await getCaseForUser(user, result.caseId), created: result.created };
  } catch (error) {
    if (!duplicateEntry(error)) throw error;
    const [existing] = await db.select().from(telemedMessages)
      .where(eq(telemedMessages.idempotencyKey, input.idempotencyKey)).limit(1);
    assertIdempotentReply(existing, user, input);
    return { item: await getCaseForUser(user, input.caseId), created: false };
  }
}
