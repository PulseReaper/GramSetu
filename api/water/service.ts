import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, inArray, type SQL } from "drizzle-orm";
import type { ApiLocation } from "@contracts/api";
import {
  auditLogs,
  households,
  householdTimeline,
  householdWaterSources,
  locations,
  outbox,
  waterSources,
  waterTests,
} from "@db/schema";
import { assessWater } from "@/lib/health";
import { canAccess, type AuthUser } from "../../server/authz";
import { auditValues } from "../auth/audit";
import { triggerOutboxAfterWrite } from "../jobs/trigger";
import { getDb } from "../queries/connection";
import { HttpError } from "../routes/http";
import { canReadWaterSource, canTestWaterSource, waterListScope, type WaterSourceScope } from "./policy";
import type {
  CreateWaterTestInput,
  RecentWaterTestDto,
  WaterListResponse,
  WaterSourceDto,
  WaterTestDto,
  WaterTestResult,
} from "./types";
import {
  isDuplicateEntryError,
  isSameTestRequest,
  readingsFromStored,
  storedReadingValues,
} from "./validation";

type WaterSourceRow = typeof waterSources.$inferSelect;
type WaterTestRow = typeof waterTests.$inferSelect;
type OutboxRow = typeof outbox.$inferSelect;
type LocationRow = typeof locations.$inferSelect;

const sourceTypeNames = {
  tube_well: "Tube well",
  piped_supply: "Piped supply",
  open_well: "Open well",
  standpost: "Standpost",
} as const;

function scopeOf(row: WaterSourceScope): WaterSourceScope {
  return {
    stateCode: row.stateCode,
    districtCode: row.districtCode ?? null,
    blockCode: row.blockCode ?? null,
    gpCode: row.gpCode ?? null,
    villageCode: row.villageCode ?? null,
  };
}

function listCondition(user: AuthUser): SQL {
  const scope = waterListScope(user);
  switch (scope.kind) {
    case "state": return eq(waterSources.stateCode, scope.stateCode);
    case "district": return and(
      eq(waterSources.stateCode, scope.stateCode),
      eq(waterSources.districtCode, scope.districtCode),
    )!;
    case "block": return and(
      eq(waterSources.stateCode, scope.stateCode),
      eq(waterSources.districtCode, scope.districtCode),
      eq(waterSources.blockCode, scope.blockCode),
    )!;
    case "gp": return and(
      eq(waterSources.stateCode, scope.stateCode),
      eq(waterSources.districtCode, scope.districtCode),
      eq(waterSources.blockCode, scope.blockCode),
      eq(waterSources.gpCode, scope.gpCode),
    )!;
    case "assigned_villages": return and(
      eq(waterSources.stateCode, scope.stateCode),
      inArray(waterSources.villageCode, scope.villageCodes),
    )!;
    case "none": throw new HttpError(403, "NO_ACCESS");
  }
}

async function locationReader(sourceRows: WaterSourceRow[]): Promise<(source: WaterSourceRow) => ApiLocation> {
  const db = getDb();
  async function readLevel(level: LocationRow["level"]): Promise<Map<string, LocationRow>> {
    const column = level === "district"
      ? "districtCode"
      : level === "block"
        ? "blockCode"
        : level === "gp" ? "gpCode" : "villageCode";
    const codes = [...new Set(sourceRows.flatMap((row) => row[column] ? [row[column]] : []))];
    if (!codes.length) return new Map();
    const rows = await db.select().from(locations).where(and(
      eq(locations.level, level),
      inArray(locations.code, codes),
    ));
    return new Map(rows.map((row) => [row.code, row]));
  }

  const [districts, blocks, gps, villages] = await Promise.all([
    readLevel("district"),
    readLevel("block"),
    readLevel("gp"),
    readLevel("village"),
  ]);
  const name = (map: Map<string, LocationRow>, code: string | null) => code ? map.get(code)?.nameEn ?? "Not mapped in LGD" : "Not mapped in LGD";
  return (source) => ({
    stateCode: source.stateCode,
    districtCode: source.districtCode ?? "",
    district: name(districts, source.districtCode),
    blockCode: source.blockCode ?? "",
    block: name(blocks, source.blockCode),
    gpCode: source.gpCode ?? "",
    gp: name(gps, source.gpCode),
    villageCode: source.villageCode ?? "",
    village: name(villages, source.villageCode),
  });
}

function canonicalEvent(events: OutboxRow[], testId: string): OutboxRow | undefined {
  return events.find((event) => event.aggregateId === testId);
}

async function hydrateTests(
  testRows: WaterTestRow[],
  linkedCounts: Map<string, number>,
): Promise<Map<string, WaterTestDto>> {
  const db = getDb();
  const testIds = testRows.map((test) => test.id);
  const events = testIds.length ? await db.select().from(outbox).where(and(
    eq(outbox.aggregateType, "water_test"),
    inArray(outbox.aggregateId, testIds),
    inArray(outbox.eventType, ["WaterTestFailed", "WaterTestPassed"]),
  )).orderBy(desc(outbox.createdAt), desc(outbox.id)) : [];
  const eventIds = events.map((event) => event.id);
  const fanoutRows = eventIds.length ? await db.select({
    eventId: householdTimeline.eventId,
    value: count(),
  }).from(householdTimeline).where(inArray(householdTimeline.eventId, eventIds)).groupBy(householdTimeline.eventId) : [];
  const fanout = new Map(fanoutRows.map((row) => [row.eventId, row.value]));

  return new Map(testRows.map((test) => {
    const event = canonicalEvent(events, test.id);
    return [test.id, {
      id: test.id,
      waterSourceId: test.waterSourceId,
      testedBy: test.testedBy,
      testedAt: test.testedAt.toISOString(),
      readings: readingsFromStored(test),
      passed: test.passed,
      failures: test.failuresJson,
      idempotencyKey: test.idempotencyKey,
      outbox: event ? {
        id: event.id,
        eventType: event.eventType as "WaterTestFailed" | "WaterTestPassed",
        status: event.status,
        linkedHouseholdCount: linkedCounts.get(test.waterSourceId) ?? 0,
        householdTimelineEntries: fanout.get(event.id) ?? 0,
      } : null,
    }] as const;
  }));
}

async function readTestResult(user: AuthUser, testId: string, idempotent: boolean): Promise<WaterTestResult> {
  const db = getDb();
  const [test] = await db.select().from(waterTests).where(eq(waterTests.id, testId)).limit(1);
  if (!test) throw new HttpError(404, "WATER_TEST_NOT_FOUND");
  if (!canReadWaterSource(user, scopeOf(test))) throw new HttpError(403, "NO_ACCESS");
  const links = await db.select({ waterSourceId: householdWaterSources.waterSourceId })
    .from(householdWaterSources).where(eq(householdWaterSources.waterSourceId, test.waterSourceId));
  const hydrated = await hydrateTests([test], new Map([[test.waterSourceId, links.length]]));
  return { test: hydrated.get(test.id)!, idempotent };
}

async function retryExisting(
  user: AuthUser,
  existing: WaterTestRow,
  input: CreateWaterTestInput,
): Promise<WaterTestResult> {
  if (!canTestWaterSource(user, scopeOf(existing))) throw new HttpError(403, "NO_ACCESS");
  if (existing.testedBy !== user.id || !isSameTestRequest(existing, input)) {
    throw new HttpError(409, "IDEMPOTENCY_KEY_CONFLICT");
  }
  return readTestResult(user, existing.id, true);
}

export async function listWater(user: AuthUser, villageCode?: string): Promise<WaterListResponse> {
  const db = getDb();
  const conditions: SQL[] = [listCondition(user)];
  if (villageCode) conditions.push(eq(waterSources.villageCode, villageCode));
  const sourceRows = await db.select().from(waterSources).where(and(...conditions))
    .orderBy(asc(waterSources.nameEn), asc(waterSources.id));
  if (!sourceRows.length) {
    return {
      items: [],
      recentTests: [],
      summary: { sources: 0, unsafe: 0, linkedHouseholds: 0, recentHouseholdTimelineEntries: 0 },
    };
  }

  const sourceIds = sourceRows.map((source) => source.id);
  const [testRows, linkRows, readLocation] = await Promise.all([
    db.select().from(waterTests).where(inArray(waterTests.waterSourceId, sourceIds))
      .orderBy(desc(waterTests.testedAt), desc(waterTests.createdAt), desc(waterTests.id)),
    db.select({ waterSourceId: householdWaterSources.waterSourceId, household: households })
      .from(householdWaterSources)
      .innerJoin(households, eq(households.id, householdWaterSources.householdId))
      .where(inArray(householdWaterSources.waterSourceId, sourceIds))
      .orderBy(asc(households.headName), asc(households.id)),
    locationReader(sourceRows),
  ]);

  const linkedCounts = new Map<string, number>();
  for (const link of linkRows) linkedCounts.set(link.waterSourceId, (linkedCounts.get(link.waterSourceId) ?? 0) + 1);
  const latestRows = new Map<string, WaterTestRow>();
  for (const test of testRows) if (!latestRows.has(test.waterSourceId)) latestRows.set(test.waterSourceId, test);
  const recentRows = testRows.slice(0, 8);
  const displayedRows = [...new Map([...latestRows.values(), ...recentRows].map((test) => [test.id, test])).values()];
  const hydrated = await hydrateTests(displayedRows, linkedCounts);
  const byId = new Map(sourceRows.map((source) => [source.id, source]));

  const items: WaterSourceDto[] = sourceRows.map((source) => {
    const latest = latestRows.get(source.id);
    const linkedHouseholds = linkRows.filter((link) => link.waterSourceId === source.id && canAccess(
      user,
      "household.read",
      { kind: "household", scope: scopeOf(link.household), householdId: link.household.id },
    )).map((link) => ({ id: link.household.id, headName: link.household.headName }));
    return {
      id: source.id,
      code: source.code,
      name: source.nameEn,
      kind: source.kind,
      type: sourceTypeNames[source.kind],
      status: latest ? (latest.passed ? "safe" : "unsafe") : source.status,
      location: readLocation(source),
      linkedHouseholdCount: linkedCounts.get(source.id) ?? 0,
      linkedHouseholds,
      canTest: canTestWaterSource(user, scopeOf(source)),
      latestTest: latest ? hydrated.get(latest.id)! : null,
    };
  });
  const recentTests: RecentWaterTestDto[] = recentRows.map((test) => {
    const source = byId.get(test.waterSourceId)!;
    return {
      ...hydrated.get(test.id)!,
      waterSourceName: source.nameEn,
      waterSourceCode: source.code,
    };
  });
  return {
    items,
    recentTests,
    summary: {
      sources: items.length,
      unsafe: items.filter((source) => source.status === "unsafe").length,
      linkedHouseholds: new Set(linkRows.map((link) => link.household.id)).size,
      recentHouseholdTimelineEntries: recentTests.reduce(
        (total, test) => total + (test.outbox?.householdTimelineEntries ?? 0),
        0,
      ),
    },
  };
}

export async function createWaterTest(user: AuthUser, input: CreateWaterTestInput): Promise<WaterTestResult> {
  const db = getDb();
  const [existing] = await db.select().from(waterTests).where(eq(waterTests.idempotencyKey, input.idempotencyKey)).limit(1);
  if (existing) return retryExisting(user, existing, input);

  const [source] = await db.select().from(waterSources).where(eq(waterSources.id, input.waterSourceId)).limit(1);
  if (!source) throw new HttpError(404, "WATER_SOURCE_NOT_FOUND");
  const scope = scopeOf(source);
  if (!canTestWaterSource(user, scope)) throw new HttpError(403, "NO_ACCESS");

  const failures = assessWater(input.readings);
  const passed = failures.length === 0;
  const testId = randomUUID();
  const eventId = randomUUID();
  const now = new Date();
  const readings = storedReadingValues(input.readings);
  try {
    await db.transaction(async (tx) => {
      await tx.insert(waterTests).values({
        id: testId,
        waterSourceId: source.id,
        testedBy: user.id,
        testedAt: now,
        ...readings,
        passed,
        failuresJson: failures,
        idempotencyKey: input.idempotencyKey,
        ...scope,
      });
      await tx.insert(outbox).values({
        id: eventId,
        eventType: passed ? "WaterTestPassed" : "WaterTestFailed",
        aggregateType: "water_test",
        aggregateId: testId,
        householdId: null,
        payloadJson: {
          waterTestId: testId,
          waterSourceId: source.id,
          actorUserId: user.id,
          passed,
          failures,
          readings: input.readings,
        },
        status: "pending",
        attempts: 0,
        availableAt: now,
        idempotencyKey: `water.test:${testId}`,
        ...scope,
      });
      const audit = auditValues({
        actor: user,
        action: "water.test.create",
        resourceType: "water_test",
        resourceId: testId,
        metadata: {
          waterSourceId: source.id,
          passed,
          failures,
          idempotencyKey: input.idempotencyKey,
        },
      });
      await tx.insert(auditLogs).values({ ...audit, ...scope });
    });
  } catch (error) {
    if (!isDuplicateEntryError(error)) throw error;
    const [concurrent] = await db.select().from(waterTests)
      .where(eq(waterTests.idempotencyKey, input.idempotencyKey)).limit(1);
    if (!concurrent) throw error;
    return retryExisting(user, concurrent, input);
  }

  await triggerOutboxAfterWrite(eventId);
  return readTestResult(user, testId, false);
}
