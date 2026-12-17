import { randomUUID } from "node:crypto";
import { and, asc, count, countDistinct, eq, gte, inArray, ne, type SQL } from "drizzle-orm";
import {
  complaints,
  dashboardRollups,
  householdMembers,
  households,
  locations,
  nutritionScreenings,
  pregnancies,
  waterSources,
} from "@db/schema";
import { getDb } from "../queries/connection";
import { isLatestNutritionMeasurement, latestNutritionMeasurements } from "../queries/latest-nutrition";

type ScopedColumns = {
  stateCode: Parameters<typeof eq>[0];
  districtCode: Parameters<typeof eq>[0];
  blockCode: Parameters<typeof eq>[0];
  gpCode: Parameters<typeof eq>[0];
  villageCode: Parameters<typeof eq>[0];
};

function atLocation(table: ScopedColumns, level: string, code: string): SQL {
  if (level === "district") return eq(table.districtCode, code);
  if (level === "block") return eq(table.blockCode, code);
  if (level === "gp") return eq(table.gpCode, code);
  if (level === "village") return eq(table.villageCode, code);
  return eq(table.stateCode, code);
}

export const DEFAULT_ROLLUP_WINDOW_DAYS = 30;

export async function ensureDashboardRollupRows(): Promise<number> {
  const db = getDb();
  const [locationRows, existing] = await Promise.all([
    db.select().from(locations).where(inArray(locations.level, ["state", "district", "block", "gp"])),
    db.select({ locationLevel: dashboardRollups.locationLevel, locationCode: dashboardRollups.locationCode })
      .from(dashboardRollups).where(eq(dashboardRollups.windowDays, DEFAULT_ROLLUP_WINDOW_DAYS)),
  ]);
  const keys = new Set(existing.map((row) => `${row.locationLevel}:${row.locationCode}`));
  const missing = locationRows.filter((row) => !keys.has(`${row.level}:${row.code}`)).map((row) => ({
    id: randomUUID(),
    locationLevel: row.level,
    locationCode: row.code,
    windowDays: DEFAULT_ROLLUP_WINDOW_DAYS,
    metricsJson: {},
    stateCode: row.stateCode,
    districtCode: row.districtCode,
    blockCode: row.blockCode,
    gpCode: row.gpCode,
    villageCode: row.villageCode,
  }));
  for (let offset = 0; offset < missing.length; offset += 250) {
    await db.insert(dashboardRollups).values(missing.slice(offset, offset + 250)).onDuplicateKeyUpdate({
      set: { windowDays: DEFAULT_ROLLUP_WINDOW_DAYS },
    });
  }
  return missing.length;
}

/**
 * Refreshes current-stock and windowed-activity metrics for already-defined
 * rows. Rollup creation remains an administrative/data-model decision; this
 * hook does not invent locations or retention windows.
 */
export async function refreshDashboardRollups(
  limit = 100,
  locationLevel?: "state" | "district" | "block" | "gp" | "village",
): Promise<number> {
  const db = getDb();
  const boundedLimit = Math.min(500, Math.max(1, Math.floor(limit)));
  const rows = await db.select().from(dashboardRollups)
    .where(locationLevel ? eq(dashboardRollups.locationLevel, locationLevel) : undefined)
    .orderBy(asc(dashboardRollups.refreshedAt), asc(dashboardRollups.id)).limit(boundedLimit);
  for (const row of rows) {
    const condition = (table: ScopedColumns) => atLocation(table, row.locationLevel, row.locationCode);
    const windowStart = new Date(Date.now() - row.windowDays * 24 * 60 * 60_000);
    const latestNutrition = latestNutritionMeasurements(db);
    const [householdCount, memberCount, highRisk, sam, unsafe, openComplaints, newHouseholds, newHighRisk, samScreenings, openedComplaints] = await Promise.all([
      db.select({ value: count() }).from(households).where(condition(households)),
      db.select({ value: count() }).from(householdMembers).where(condition(householdMembers)),
      db.select({ value: count() }).from(pregnancies).where(and(
        condition(pregnancies),
        eq(pregnancies.status, "active"),
        eq(pregnancies.highRisk, true),
      )),
      db.select({ value: countDistinct(nutritionScreenings.memberId) }).from(nutritionScreenings)
        .innerJoin(latestNutrition, isLatestNutritionMeasurement(latestNutrition))
        .where(and(condition(nutritionScreenings), eq(nutritionScreenings.classification, "SAM"))),
      db.select({ value: count() }).from(waterSources)
        .where(and(condition(waterSources), eq(waterSources.status, "unsafe"))),
      db.select({ value: count() }).from(complaints)
        .where(and(condition(complaints), ne(complaints.status, "resolved"))),
      db.select({ value: count() }).from(households)
        .where(and(condition(households), gte(households.createdAt, windowStart))),
      db.select({ value: count() }).from(pregnancies).where(and(
        condition(pregnancies),
        eq(pregnancies.highRisk, true),
        gte(pregnancies.createdAt, windowStart),
      )),
      db.select({ value: count() }).from(nutritionScreenings).where(and(
        condition(nutritionScreenings),
        eq(nutritionScreenings.classification, "SAM"),
        gte(nutritionScreenings.measuredAt, windowStart),
      )),
      db.select({ value: count() }).from(complaints)
        .where(and(condition(complaints), gte(complaints.createdAt, windowStart))),
    ]);
    await db.update(dashboardRollups).set({
      metricsJson: {
        households: householdCount[0]?.value ?? 0,
        members: memberCount[0]?.value ?? 0,
        highRiskPregnancies: highRisk[0]?.value ?? 0,
        samChildren: sam[0]?.value ?? 0,
        unsafeWaterSources: unsafe[0]?.value ?? 0,
        openComplaints: openComplaints[0]?.value ?? 0,
        householdsCreatedInWindow: newHouseholds[0]?.value ?? 0,
        highRiskPregnanciesRegisteredInWindow: newHighRisk[0]?.value ?? 0,
        samScreeningsInWindow: samScreenings[0]?.value ?? 0,
        complaintsOpenedInWindow: openedComplaints[0]?.value ?? 0,
      },
      refreshedAt: new Date(),
    }).where(eq(dashboardRollups.id, row.id));
  }
  return rows.length;
}
