import { randomUUID } from "node:crypto";
import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  inArray,
  like,
  lt,
  or,
  type SQL,
} from "drizzle-orm";
import type {
  ApiLocation,
  HouseholdDetailResponse,
  HouseholdListItem,
  HouseholdListResponse,
  HouseholdMemberDto,
  HouseholdSummary,
} from "@contracts/api";
import {
  auditLogs,
  householdMembers,
  households,
  householdTimeline,
  householdWaterSources,
  locations,
  nutritionScreenings,
  outbox,
  pregnancies,
  telemedCases,
  vulnerableRegistry,
  waterSources,
} from "@db/schema";
import { canAccess, type AuthUser, type LocationScope } from "../../server/authz";
import { env } from "../lib/env";
import { getDb } from "../queries/connection";
import { HttpError } from "../routes/http";
import { decryptSensitive, encryptSensitive } from "../security/encryption";
import { auditValues } from "../auth/audit";
import { triggerOutboxAfterWrite } from "../jobs/trigger";
import { isLatestNutritionMeasurement, latestNutritionMeasurements } from "../queries/latest-nutrition";

type HouseholdRow = typeof households.$inferSelect;
type MemberRow = typeof householdMembers.$inferSelect;
type PregnancyRow = typeof pregnancies.$inferSelect;
type NutritionRow = typeof nutritionScreenings.$inferSelect;
type VulnerabilityRow = typeof vulnerableRegistry.$inferSelect;

export interface HouseholdListInput {
  q?: string;
  villageCode?: string;
  risk?: "pregnancy" | "high_risk_pregnancy" | "SAM" | "MAM" | "elderly";
  limit: number;
  cursor?: string;
}

export interface CreateHouseholdInput {
  headName: string;
  phone: string;
  preferredLanguage: "or" | "en" | "hi";
  villageCode: string;
  waterSourceId?: string;
  dateOfBirth: string;
  sex: "female" | "male" | "other";
  skills: string[];
  consentAccepted: true;
}

function scopeOf(row: LocationScope & { stateCode: string }) {
  return {
    stateCode: row.stateCode,
    districtCode: row.districtCode ?? null,
    blockCode: row.blockCode ?? null,
    gpCode: row.gpCode ?? null,
    villageCode: row.villageCode ?? null,
  };
}

function assertListAccess(user: AuthUser): void {
  const scope = user.role === "asha"
    ? { stateCode: "21", villageCode: user.assignedVillageCodes?.[0] }
    : user;
  if (!canAccess(user, "household.read", { kind: "household", scope, householdId: user.householdId })) {
    throw new HttpError(403, "NO_ACCESS");
  }
}

function listScope(user: AuthUser): SQL {
  assertListAccess(user);
  if (user.role === "super_admin") return eq(households.stateCode, user.stateCode ?? "21");
  if (user.role === "asha") {
    const codes = user.assignedVillageCodes ?? [];
    if (!codes.length) throw new HttpError(403, "NO_ACCESS");
    return inArray(households.villageCode, codes);
  }
  if (user.role === "citizen" && user.householdId) return eq(households.id, user.householdId);
  throw new HttpError(403, "NO_ACCESS");
}

async function readLocation(level: "district" | "block" | "gp" | "village", code: string) {
  const [row] = await getDb().select().from(locations).where(and(eq(locations.level, level), eq(locations.code, code))).limit(1);
  if (!row) throw new HttpError(400, "INVALID_LOCATION", { level, code });
  return row;
}

async function apiLocation(row: LocationScope & { stateCode: string }): Promise<ApiLocation> {
  const [district, block, gp, village] = await Promise.all([
    row.districtCode ? readLocation("district", row.districtCode) : null,
    row.blockCode ? readLocation("block", row.blockCode) : null,
    row.gpCode ? readLocation("gp", row.gpCode) : null,
    row.villageCode ? readLocation("village", row.villageCode) : null,
  ]);
  return {
    stateCode: row.stateCode,
    districtCode: row.districtCode ?? "",
    district: district?.nameEn ?? "Not mapped in LGD",
    blockCode: row.blockCode ?? "",
    block: block?.nameEn ?? "Not mapped in LGD",
    gpCode: row.gpCode ?? "",
    gp: gp?.nameEn ?? "Not mapped in LGD",
    villageCode: row.villageCode ?? "",
    village: village?.nameEn ?? "Not mapped in LGD",
  };
}

function ageOn(dateOfBirth: Date, now = new Date()): number {
  let age = now.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const birthdayPassed = now.getUTCMonth() > dateOfBirth.getUTCMonth()
    || (now.getUTCMonth() === dateOfBirth.getUTCMonth() && now.getUTCDate() >= dateOfBirth.getUTCDate());
  if (!birthdayPassed) age -= 1;
  return age;
}

function memberVulnerabilities(
  member: MemberRow,
  pregnancyRows: PregnancyRow[],
  nutritionRows: NutritionRow[],
  vulnerabilityRows: VulnerabilityRow[],
): string[] {
  const flags = new Set(vulnerabilityRows.filter((row) => row.active && row.memberId === member.id).map((row) => row.vulnerability));
  const pregnancy = pregnancyRows.find((row) => row.memberId === member.id && row.status === "active");
  if (pregnancy) flags.add(pregnancy.highRisk ? "High-risk pregnancy" : "Pregnancy");
  const nutrition = nutritionRows.find((row) => row.memberId === member.id);
  if (nutrition && nutrition.classification !== "normal") flags.add(nutrition.classification === "at_risk" ? "At risk" : nutrition.classification);
  if (ageOn(member.dateOfBirth) >= 60) flags.add("Elderly");
  return [...flags].sort();
}

function listItem(
  household: HouseholdRow,
  location: ApiLocation,
  members: MemberRow[],
  pregnancyRows: PregnancyRow[],
  nutritionRows: NutritionRow[],
  vulnerabilityRows: VulnerabilityRow[],
  waterSourceCount: number,
): HouseholdListItem {
  return {
    id: household.id,
    code: household.code,
    headName: household.headName,
    phone: household.phoneEncrypted ? decryptSensitive(household.phoneEncrypted, env.appSecret) : "Not recorded",
    language: household.preferredLanguage === "or" ? "Odia" : household.preferredLanguage === "hi" ? "Hindi" : "English",
    location,
    memberCount: members.length,
    vulnerabilities: [...new Set(members.flatMap((member) => memberVulnerabilities(member, pregnancyRows, nutritionRows, vulnerabilityRows)))],
    waterSourceCount,
    updatedAt: household.updatedAt.toISOString(),
  };
}

async function summary(user: AuthUser): Promise<HouseholdSummary> {
  const db = getDb();
  const scope = listScope(user);
  const latestNutrition = latestNutritionMeasurements(db);
  const [householdCount, memberCount, highRisk, sam] = await Promise.all([
    db.select({ value: count() }).from(households).where(scope),
    db.select({ value: count() }).from(householdMembers).innerJoin(households, eq(households.id, householdMembers.householdId)).where(scope),
    db.select({ value: count() }).from(pregnancies).innerJoin(households, eq(households.id, pregnancies.householdId))
      .where(and(scope, eq(pregnancies.status, "active"), eq(pregnancies.highRisk, true))),
    db.select({ value: countDistinct(nutritionScreenings.memberId) }).from(nutritionScreenings)
      .innerJoin(households, eq(households.id, nutritionScreenings.householdId))
      .innerJoin(latestNutrition, isLatestNutritionMeasurement(latestNutrition))
      .where(and(scope, eq(nutritionScreenings.classification, "SAM"))),
  ]);
  return {
    households: householdCount[0]?.value ?? 0,
    members: memberCount[0]?.value ?? 0,
    highRiskPregnancies: highRisk[0]?.value ?? 0,
    samChildren: sam[0]?.value ?? 0,
  };
}

function encodeCursor(household: HouseholdRow): string {
  return Buffer.from(JSON.stringify({ updatedAt: household.updatedAt.toISOString(), id: household.id })).toString("base64url");
}

function decodeCursor(value: string): { updatedAt: Date; id: string } {
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as { updatedAt: string; id: string };
    const updatedAt = new Date(parsed.updatedAt);
    if (!parsed.id || Number.isNaN(updatedAt.getTime())) throw new Error("invalid");
    return { updatedAt, id: parsed.id };
  } catch {
    throw new HttpError(400, "INVALID_CURSOR");
  }
}

export async function listHouseholds(user: AuthUser, input: HouseholdListInput): Promise<HouseholdListResponse> {
  const db = getDb();
  const latestNutrition = latestNutritionMeasurements(db);
  const conditions: SQL[] = [listScope(user)];
  if (input.q) {
    const term = `%${input.q}%`;
    conditions.push(or(like(households.headName, term), like(households.code, term))!);
  }
  if (input.villageCode) conditions.push(eq(households.villageCode, input.villageCode));
  if (input.risk === "pregnancy" || input.risk === "high_risk_pregnancy") {
    const pregnancyConditions = [eq(pregnancies.status, "active")];
    if (input.risk === "high_risk_pregnancy") pregnancyConditions.push(eq(pregnancies.highRisk, true));
    conditions.push(inArray(households.id, db.select({ id: pregnancies.householdId }).from(pregnancies).where(and(...pregnancyConditions))));
  }
  if (input.risk === "SAM" || input.risk === "MAM") {
    conditions.push(inArray(households.id, db.select({ id: nutritionScreenings.householdId }).from(nutritionScreenings)
      .innerJoin(latestNutrition, isLatestNutritionMeasurement(latestNutrition))
      .where(eq(nutritionScreenings.classification, input.risk))));
  }
  if (input.risk === "elderly") {
    const cutoff = new Date();
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 60);
    conditions.push(inArray(households.id, db.select({ id: householdMembers.householdId }).from(householdMembers)
      .where(lt(householdMembers.dateOfBirth, cutoff))));
  }
  if (input.cursor) {
    const cursor = decodeCursor(input.cursor);
    conditions.push(or(
      lt(households.updatedAt, cursor.updatedAt),
      and(eq(households.updatedAt, cursor.updatedAt), lt(households.id, cursor.id)),
    )!);
  }

  const rows = await db.select().from(households).where(and(...conditions))
    .orderBy(desc(households.updatedAt), desc(households.id)).limit(input.limit + 1);
  const page = rows.slice(0, input.limit);
  const ids = page.map((row) => row.id);
  const [members, pregnancyRows, nutritionRows, vulnerabilityRows, links, totalSummary] = await Promise.all([
    ids.length ? db.select().from(householdMembers).where(inArray(householdMembers.householdId, ids)) : Promise.resolve([]),
    ids.length ? db.select().from(pregnancies).where(and(inArray(pregnancies.householdId, ids), eq(pregnancies.status, "active"))) : Promise.resolve([]),
    ids.length ? db.select().from(nutritionScreenings).where(inArray(nutritionScreenings.householdId, ids)).orderBy(desc(nutritionScreenings.measuredAt)) : Promise.resolve([]),
    ids.length ? db.select().from(vulnerableRegistry).where(inArray(vulnerableRegistry.householdId, ids)) : Promise.resolve([]),
    ids.length ? db.select().from(householdWaterSources).where(inArray(householdWaterSources.householdId, ids)) : Promise.resolve([]),
    summary(user),
  ]);
  const locationsById = new Map(await Promise.all(page.map(async (row) => [row.id, await apiLocation(row)] as const)));
  const items = page.map((row) => listItem(
    row,
    locationsById.get(row.id)!,
    members.filter((member) => member.householdId === row.id),
    pregnancyRows.filter((pregnancy) => pregnancy.householdId === row.id),
    nutritionRows.filter((nutrition) => nutrition.householdId === row.id),
    vulnerabilityRows.filter((vulnerability) => vulnerability.householdId === row.id),
    links.filter((link) => link.householdId === row.id).length,
  ));
  return {
    items,
    nextCursor: rows.length > input.limit && page.length ? encodeCursor(page.at(-1)!) : null,
    summary: totalSummary,
  };
}

function memberDto(
  member: MemberRow,
  pregnancyRows: PregnancyRow[],
  nutritionRows: NutritionRow[],
  vulnerabilityRows: VulnerabilityRow[],
): HouseholdMemberDto {
  const pregnancy = pregnancyRows.find((row) => row.memberId === member.id && row.status === "active");
  const nutrition = nutritionRows.find((row) => row.memberId === member.id);
  return {
    id: member.id,
    name: member.fullName,
    dateOfBirth: member.dateOfBirth.toISOString().slice(0, 10),
    age: ageOn(member.dateOfBirth),
    sex: member.sex,
    relation: member.relation,
    vulnerabilities: memberVulnerabilities(member, pregnancyRows, nutritionRows, vulnerabilityRows),
    skills: member.skillsJson,
    ...(pregnancy ? {
      pregnancy: {
        lmp: pregnancy.lmp.toISOString().slice(0, 10),
        expectedDelivery: pregnancy.expectedDelivery.toISOString().slice(0, 10),
        highRisk: pregnancy.highRisk,
        reasons: pregnancy.riskReasonsJson,
        familyContact: pregnancy.familyContactEncrypted ? decryptSensitive(pregnancy.familyContactEncrypted, env.appSecret) : "Not recorded",
      },
    } : {}),
    ...(nutrition ? {
      nutrition: {
        status: nutrition.classification === "normal" ? "Normal" : nutrition.classification === "at_risk" ? "At risk" : nutrition.classification,
        weightKg: Number(nutrition.weightKg),
        heightCm: Number(nutrition.heightCm),
        muacCm: Number(nutrition.muacCm ?? 0),
        measuredAt: nutrition.measuredAt.toISOString(),
      },
    } : {}),
  };
}

export async function getHouseholdDetail(user: AuthUser, householdId: string): Promise<HouseholdDetailResponse> {
  assertListAccess(user);
  const db = getDb();
  const [household] = await db.select().from(households).where(eq(households.id, householdId)).limit(1);
  if (!household) throw new HttpError(404, "HOUSEHOLD_NOT_FOUND");
  if (!canAccess(user, "household.read", { kind: "household", scope: scopeOf(household), householdId })) {
    throw new HttpError(403, "NO_ACCESS");
  }

  const [members, pregnancyRows, nutritionRows, vulnerabilityRows, sourceRows, cases, timelineRows, pending] = await Promise.all([
    db.select().from(householdMembers).where(eq(householdMembers.householdId, householdId)),
    db.select().from(pregnancies).where(and(eq(pregnancies.householdId, householdId), eq(pregnancies.status, "active"))).orderBy(desc(pregnancies.createdAt)),
    db.select().from(nutritionScreenings).where(eq(nutritionScreenings.householdId, householdId)).orderBy(desc(nutritionScreenings.measuredAt)),
    db.select().from(vulnerableRegistry).where(eq(vulnerableRegistry.householdId, householdId)),
    db.select({ source: waterSources }).from(householdWaterSources)
      .innerJoin(waterSources, eq(waterSources.id, householdWaterSources.waterSourceId))
      .where(eq(householdWaterSources.householdId, householdId)),
    db.select().from(telemedCases).where(eq(telemedCases.householdId, householdId)).orderBy(desc(telemedCases.createdAt)),
    db.select({ timeline: householdTimeline, event: outbox }).from(householdTimeline)
      .innerJoin(outbox, eq(outbox.id, householdTimeline.eventId))
      .where(eq(householdTimeline.householdId, householdId)).orderBy(desc(householdTimeline.occurredAt)),
    db.select({ value: count() }).from(outbox).where(and(
      eq(outbox.householdId, householdId),
      inArray(outbox.status, ["pending", "processing"]),
    )),
  ]);
  const location = await apiLocation(household);
  const sourceLocations = new Map(await Promise.all(sourceRows.map(async ({ source }) => [source.id, await apiLocation(source)] as const)));
  const base = listItem(household, location, members, pregnancyRows, nutritionRows, vulnerabilityRows, sourceRows.length);
  const typeNames = {
    tube_well: "Tube well",
    piped_supply: "Piped supply",
    open_well: "Open well",
    standpost: "Standpost",
  } as const;
  return {
    household: {
      ...base,
      coordinates: household.latitude !== null && household.longitude !== null
        ? [household.longitude, household.latitude]
        : null,
    },
    members: members.map((member) => memberDto(member, pregnancyRows, nutritionRows, vulnerabilityRows)),
    waterSources: sourceRows.map(({ source }) => ({
      id: source.id,
      name: source.nameEn,
      type: typeNames[source.kind],
      status: source.status,
      location: sourceLocations.get(source.id)!,
    })),
    telemedicineCases: cases.map((item) => ({
      id: item.id,
      chiefComplaint: item.chiefComplaint,
      vitals: Object.entries(item.vitalsJson).map(([key, value]) => `${key}: ${value}`).join(" · "),
      status: item.status === "awaiting_doctor" ? "Awaiting doctor" : item.status === "advice_received" ? "Advice received" : "Closed",
      createdAt: item.createdAt.toISOString(),
    })),
    events: timelineRows.map(({ timeline, event }) => ({
      id: timeline.id,
      type: timeline.eventType,
      title: typeof timeline.payloadJson.title === "string" ? timeline.payloadJson.title : timeline.titleKey,
      detail: typeof timeline.payloadJson.detail === "string" ? timeline.payloadJson.detail : timeline.detailKey,
      occurredAt: timeline.occurredAt.toISOString(),
      severity: timeline.severity,
      idempotencyKey: event.idempotencyKey,
      outboxStatus: event.status,
    })),
    pendingEvents: pending[0]?.value ?? 0,
  };
}

export async function createHousehold(user: AuthUser, input: CreateHouseholdInput): Promise<HouseholdDetailResponse> {
  const db = getDb();
  const village = await readLocation("village", input.villageCode);
  const scope = scopeOf(village);
  if (!canAccess(user, "household.create", { kind: "household", scope })) throw new HttpError(403, "NO_ACCESS");
  const dateOfBirth = new Date(`${input.dateOfBirth}T00:00:00.000Z`);
  const age = ageOn(dateOfBirth);
  if (Number.isNaN(dateOfBirth.getTime()) || age < 18 || age > 120) {
    throw new HttpError(400, "HOUSEHOLD_HEAD_MUST_BE_ADULT");
  }
  if (input.waterSourceId) {
    const [source] = await db.select().from(waterSources).where(eq(waterSources.id, input.waterSourceId)).limit(1);
    if (!source || source.villageCode !== village.code) throw new HttpError(400, "INVALID_WATER_SOURCE_LINK");
  }

  const householdId = randomUUID();
  const memberId = randomUUID();
  const eventId = randomUUID();
  const now = new Date();
  const code = `HH-${village.code}-${householdId.replaceAll("-", "").slice(0, 8).toUpperCase()}`;
  await db.transaction(async (tx) => {
    await tx.insert(households).values({
      id: householdId,
      code,
      headName: input.headName,
      phoneEncrypted: encryptSensitive(input.phone, env.appSecret),
      preferredLanguage: input.preferredLanguage,
      latitude: null,
      longitude: null,
      consentAt: now,
      consentPurpose: "Maintain a linked household record for requested health, nutrition, water, safety and disaster services under DPDP Act 2023 purpose limitation.",
      createdBy: user.id,
      ...scope,
    });
    await tx.insert(householdMembers).values({
      id: memberId,
      householdId,
      fullName: input.headName,
      sex: input.sex,
      relation: "Self",
      dateOfBirth,
      skillsJson: input.skills,
      ...scope,
    });
    if (input.waterSourceId) {
      await tx.insert(householdWaterSources).values({
        id: randomUUID(),
        householdId,
        waterSourceId: input.waterSourceId,
        isPrimary: true,
        ...scope,
      });
    }
    await tx.insert(outbox).values({
      id: eventId,
      eventType: "HouseholdRegistered",
      aggregateType: "household",
      aggregateId: householdId,
      householdId,
      payloadJson: { householdId, code, headName: input.headName, villageCode: village.code, actorUserId: user.id },
      status: "pending",
      attempts: 0,
      availableAt: now,
      idempotencyKey: `household.registered:${householdId}`,
      ...scope,
    });
    await tx.insert(auditLogs).values(auditValues({
      actor: user,
      action: "household.create",
      resourceType: "household",
      resourceId: householdId,
      metadata: { code, villageCode: village.code, waterSourceLinked: Boolean(input.waterSourceId) },
    }));
  });
  await triggerOutboxAfterWrite(eventId);
  return getHouseholdDetail(user, householdId);
}

export async function listWaterSourceOptions(user: AuthUser, villageCode: string, limit: number, cursor?: string) {
  const db = getDb();
  const village = await readLocation("village", villageCode);
  if (!canAccess(user, "household.create", { kind: "household", scope: scopeOf(village) })) {
    throw new HttpError(403, "NO_ACCESS");
  }
  const conditions: SQL[] = [eq(waterSources.villageCode, villageCode)];
  if (cursor) conditions.push(lt(waterSources.id, cursor));
  const rows = await db.select({
    id: waterSources.id,
    name: waterSources.nameEn,
    kind: waterSources.kind,
    status: waterSources.status,
  }).from(waterSources).where(and(...conditions)).orderBy(desc(waterSources.id)).limit(limit + 1);
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? items.at(-1)?.id ?? null : null };
}
