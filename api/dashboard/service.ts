import { and, asc, count, countDistinct, eq, gt, inArray, ne, type SQL } from "drizzle-orm";
import type { DashboardChild, DashboardMetrics, DashboardResponse } from "@contracts/api";
import {
  complaints,
  dashboardRollups,
  facilities,
  householdMembers,
  households,
  locations,
  nutritionScreenings,
  pregnancies,
  referrals,
  schools,
  students,
  telemedCases,
  waterSources,
} from "@db/schema";
import { canAccess, type AuthUser, type LocationScope } from "../../server/authz";
import { getDb } from "../queries/connection";
import { HttpError } from "../routes/http";
import { DEFAULT_ROLLUP_WINDOW_DAYS } from "../jobs/rollup";
import { isLatestNutritionMeasurement, latestNutritionMeasurements } from "../queries/latest-nutrition";

export interface DashboardInput {
  level?: "state" | "district" | "block" | "gp" | "village";
  code?: string;
  limit: number;
  cursor?: string;
}

type LocationRow = typeof locations.$inferSelect;
type LocationLevel = LocationRow["level"];
type RequiredLocation = LocationScope & { stateCode: string };

interface ResolvedScope {
  level: DashboardResponse["scope"]["level"];
  code: string;
  name: string;
  location?: RequiredLocation;
  facilityId?: string;
  schoolId?: string;
  villageCodes?: string[];
}

const emptyMetrics = (): DashboardMetrics => ({
  households: 0,
  members: 0,
  highRiskPregnancies: 0,
  samChildren: 0,
  unsafeWaterSources: 0,
  openComplaints: 0,
  telemedCases: 0,
  openReferrals: 0,
  students: 0,
});

function scopeOf(row: RequiredLocation): RequiredLocation {
  return {
    stateCode: row.stateCode,
    districtCode: row.districtCode ?? null,
    blockCode: row.blockCode ?? null,
    gpCode: row.gpCode ?? null,
    villageCode: row.villageCode ?? null,
  };
}

async function readLocation(level: LocationLevel, code: string): Promise<LocationRow> {
  const [row] = await getDb().select().from(locations).where(and(eq(locations.level, level), eq(locations.code, code))).limit(1);
  if (!row || row.stateCode !== "21") throw new HttpError(404, "LOCATION_NOT_FOUND");
  return row;
}

async function defaultScope(user: AuthUser): Promise<ResolvedScope> {
  if (user.role === "citizen") throw new HttpError(403, "NO_ACCESS");
  if (user.role === "super_admin") {
    return { level: "state", code: "21", name: "Odisha", location: { stateCode: "21" } };
  }
  if (user.role === "asha") {
    const villageCodes = user.assignedVillageCodes ?? [];
    if (!villageCodes.length || !canAccess(user, "dashboard.read", {
      kind: "dashboard",
      scope: { stateCode: "21", villageCode: villageCodes[0] },
    })) throw new HttpError(403, "NO_ACCESS");
    return { level: "assigned", code: "assigned", name: "Assigned villages", villageCodes };
  }
  if (user.role === "doctor") {
    if (!user.facilityId || !canAccess(user, "dashboard.read", { kind: "dashboard", facilityId: user.facilityId })) {
      throw new HttpError(403, "NO_ACCESS");
    }
    const [facility] = await getDb().select().from(facilities).where(eq(facilities.id, user.facilityId)).limit(1);
    if (!facility) throw new HttpError(403, "NO_ACCESS");
    return { level: "facility", code: facility.id, name: facility.nameEn, facilityId: facility.id };
  }
  if (user.role === "teacher") {
    if (!user.schoolId || !canAccess(user, "dashboard.read", { kind: "dashboard", schoolId: user.schoolId })) {
      throw new HttpError(403, "NO_ACCESS");
    }
    const [school] = await getDb().select().from(schools).where(eq(schools.id, user.schoolId)).limit(1);
    if (!school) throw new HttpError(403, "NO_ACCESS");
    return { level: "school", code: school.id, name: school.nameEn, schoolId: school.id };
  }

  const level = user.role === "district_officer" ? "district" : user.role === "block_officer" ? "block" : "gp";
  const code = level === "district" ? user.districtCode : level === "block" ? user.blockCode : user.gpCode;
  if (!code) throw new HttpError(403, "NO_ACCESS");
  const row = await readLocation(level, code);
  if (!canAccess(user, "dashboard.read", { kind: "dashboard", scope: scopeOf(row) })) throw new HttpError(403, "NO_ACCESS");
  return { level, code, name: row.nameEn, location: scopeOf(row) };
}

async function resolveScope(user: AuthUser, input: DashboardInput): Promise<ResolvedScope> {
  if (!input.level && !input.code) return defaultScope(user);
  if (!input.level || !input.code) throw new HttpError(400, "LOCATION_LEVEL_AND_CODE_REQUIRED");
  if (input.level === "state" && input.code !== "21") throw new HttpError(404, "LOCATION_NOT_FOUND");
  const row = await readLocation(input.level, input.code);
  if (!canAccess(user, "dashboard.read", { kind: "dashboard", scope: scopeOf(row) })) throw new HttpError(403, "NO_ACCESS");
  return { level: row.level, code: row.code, name: row.nameEn, location: scopeOf(row) };
}

type ScopeColumns = {
  stateCode: SQLWrapperColumn;
  districtCode: SQLWrapperColumn;
  blockCode: SQLWrapperColumn;
  gpCode: SQLWrapperColumn;
  villageCode: SQLWrapperColumn;
};
type SQLWrapperColumn = Parameters<typeof eq>[0];

function condition(table: ScopeColumns, level: LocationLevel | "assigned", code: string, villageCodes?: string[]): SQL {
  if (level === "state") return eq(table.stateCode, code);
  if (level === "district") return eq(table.districtCode, code);
  if (level === "block") return eq(table.blockCode, code);
  if (level === "gp") return eq(table.gpCode, code);
  if (level === "village") return eq(table.villageCode, code);
  if (!villageCodes?.length) return eq(table.villageCode, "__no_assigned_villages__");
  return inArray(table.villageCode, villageCodes);
}

async function metrics(scope: ResolvedScope): Promise<DashboardMetrics> {
  const db = getDb();
  if (scope.facilityId) {
    const [caseCount, referralOpen] = await Promise.all([
      db.select({ value: count() }).from(telemedCases).where(eq(telemedCases.facilityId, scope.facilityId)),
      db.select({ value: count() }).from(referrals).where(and(eq(referrals.facilityId, scope.facilityId), ne(referrals.status, "closed"), ne(referrals.status, "cancelled"))),
    ]);
    return {
      ...emptyMetrics(),
      telemedCases: caseCount[0]?.value ?? 0,
      openReferrals: referralOpen[0]?.value ?? 0,
    };
  }
  if (scope.schoolId) {
    const [studentCount] = await db.select({ value: count() }).from(students).where(eq(students.schoolId, scope.schoolId));
    return { ...emptyMetrics(), students: studentCount.value };
  }
  if (!scope.location && scope.level !== "assigned") return emptyMetrics();
  const level = scope.level === "assigned" ? "assigned" : scope.level as LocationLevel;
  const code = scope.code;
  const villages = scope.villageCodes;
  const latestNutrition = latestNutritionMeasurements(db);
  const [householdCount, memberCount, highRisk, sam, unsafe, openComplaints] = await Promise.all([
    db.select({ value: count() }).from(households).where(condition(households, level, code, villages)),
    db.select({ value: count() }).from(householdMembers).where(condition(householdMembers, level, code, villages)),
    db.select({ value: count() }).from(pregnancies).where(and(
      condition(pregnancies, level, code, villages),
      eq(pregnancies.status, "active"),
      eq(pregnancies.highRisk, true),
    )),
    db.select({ value: countDistinct(nutritionScreenings.memberId) }).from(nutritionScreenings)
      .innerJoin(latestNutrition, isLatestNutritionMeasurement(latestNutrition))
      .where(and(
        condition(nutritionScreenings, level, code, villages),
        eq(nutritionScreenings.classification, "SAM"),
      )),
    db.select({ value: count() }).from(waterSources).where(and(
      condition(waterSources, level, code, villages),
      eq(waterSources.status, "unsafe"),
    )),
    db.select({ value: count() }).from(complaints).where(and(
      condition(complaints, level, code, villages),
      ne(complaints.status, "resolved"),
    )),
  ]);
  return {
    ...emptyMetrics(),
    households: householdCount[0]?.value ?? 0,
    members: memberCount[0]?.value ?? 0,
    highRiskPregnancies: highRisk[0]?.value ?? 0,
    samChildren: sam[0]?.value ?? 0,
    unsafeWaterSources: unsafe[0]?.value ?? 0,
    openComplaints: openComplaints[0]?.value ?? 0,
  };
}

async function rollupMetrics(
  level: DashboardChild["level"],
  codes: string[],
): Promise<Map<string, DashboardMetrics>> {
  if (!codes.length) return new Map();
  const rows = await getDb().select({
    locationCode: dashboardRollups.locationCode,
    metricsJson: dashboardRollups.metricsJson,
    refreshedAt: dashboardRollups.refreshedAt,
  }).from(dashboardRollups).where(and(
    eq(dashboardRollups.locationLevel, level),
    eq(dashboardRollups.windowDays, DEFAULT_ROLLUP_WINDOW_DAYS),
    inArray(dashboardRollups.locationCode, codes),
  ));
  const usable = rows.filter((row) => Object.keys(row.metricsJson).length > 0
    && Date.now() - row.refreshedAt.getTime() <= 2 * 60 * 60_000);
  return new Map(usable.map((row) => [row.locationCode, {
    ...emptyMetrics(),
    households: row.metricsJson.households ?? 0,
    members: row.metricsJson.members ?? 0,
    highRiskPregnancies: row.metricsJson.highRiskPregnancies ?? 0,
    samChildren: row.metricsJson.samChildren ?? 0,
    unsafeWaterSources: row.metricsJson.unsafeWaterSources ?? 0,
    openComplaints: row.metricsJson.openComplaints ?? 0,
  }]));
}

function childLevel(level: ResolvedScope["level"]): DashboardChild["level"] | null {
  if (level === "state") return "district";
  if (level === "district") return "block";
  if (level === "block") return "gp";
  if (level === "gp") return "village";
  return null;
}

async function children(
  scope: ResolvedScope,
  input: DashboardInput,
): Promise<{ items: DashboardChild[]; nextCursor: string | null; usedRollups: boolean }> {
  const db = getDb();
  const level = scope.level === "assigned" ? "village" : childLevel(scope.level);
  if (!level) return { items: [], nextCursor: null, usedRollups: false };
  const conditions: SQL[] = [eq(locations.level, level), eq(locations.stateCode, "21")];
  if (scope.level === "assigned") {
    if (!scope.villageCodes?.length) return { items: [], nextCursor: null, usedRollups: false };
    conditions.push(inArray(locations.code, scope.villageCodes));
  } else {
    conditions.push(eq(locations.parentCode, scope.code));
  }
  if (input.cursor) conditions.push(gt(locations.code, input.cursor));
  const rows = await db.select().from(locations).where(and(...conditions)).orderBy(asc(locations.code)).limit(input.limit + 1);
  const page = rows.slice(0, input.limit);
  const precomputed = await rollupMetrics(level, page.map((row) => row.code));
  const items = await Promise.all(page.map(async (row): Promise<DashboardChild> => ({
    level,
    code: row.code,
    nameEn: row.nameEn,
    nameOr: row.nameOr,
    metrics: precomputed.get(row.code)
      ?? await metrics({ level, code: row.code, name: row.nameEn, location: scopeOf(row) }),
  })));
  return {
    items,
    nextCursor: rows.length > input.limit ? page.at(-1)?.code ?? null : null,
    usedRollups: precomputed.size > 0,
  };
}

export async function getDashboard(user: AuthUser, input: DashboardInput): Promise<DashboardResponse & { nextCursor: string | null }> {
  const scope = await resolveScope(user, input);
  const [currentMetrics, childRows] = await Promise.all([metrics(scope), children(scope, input)]);
  return {
    scope: { level: scope.level, code: scope.code, name: scope.name },
    metrics: currentMetrics,
    children: childRows.items,
    nextCursor: childRows.nextCursor,
    refreshedAt: new Date().toISOString(),
    source: childRows.usedRollups ? "mixed_rollup_and_live" : "live_database_query",
  };
}
