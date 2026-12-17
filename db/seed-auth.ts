import { createHash } from "node:crypto";
import { inArray, sql } from "drizzle-orm";
import { demoModeEnabled } from "../api/auth/config";
import { hashPassword } from "../api/auth/password";
import { getDb } from "../api/queries/connection";
import type { UserRole } from "../server/authz";
import type { SeedHousehold, SeedVillage } from "./seed-generator";
import { facilities, schools, staffRequests, userVillageAssignments, users } from "./schema";

export const DEMO_PASSWORD = "GramSetu2027!";
export const DEMO_ACCOUNT_EMAILS = [
  "super.admin@gramsetu.example",
  "district@gramsetu.example",
  "block@gramsetu.example",
  "panchayat@gramsetu.example",
  "doctor@gramsetu.example",
  "asha@gramsetu.example",
  "teacher@gramsetu.example",
  "citizen@gramsetu.example",
] as const;

export function demoAuthId(kind: string, code: string): string {
  const hex = createHash("sha256").update(`gramsetu:auth-seed:${kind}:${code}`).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function scopeFor(village: SeedVillage) {
  return {
    stateCode: "21",
    districtCode: village.districtCode,
    blockCode: village.blockCode,
    gpCode: village.gpCode,
    villageCode: village.villageCode,
  };
}

export async function seedDemoAccounts(household: SeedHousehold, actorId: string, overwriteSeed = false): Promise<number> {
  if (!demoModeEnabled()) return 0;
  const db = getDb();
  const village = household.village;
  const scope = scopeFor(village);
  const facilityId = demoAuthId("facility", village.villageCode);
  const schoolId = demoAuthId("school", village.villageCode);
  const accounts: Array<{
    email: string;
    role: UserRole;
    name: string;
    phone: string;
    scope?: { blockCode?: string | null; gpCode?: string | null; villageCode?: string | null };
  }> = [
    { email: "super.admin@gramsetu.example", role: "super_admin", name: "Demo Super Admin", phone: "9000000001" },
    { email: "district@gramsetu.example", role: "district_officer", name: "Demo District Officer", phone: "9000000002", scope: { blockCode: null, gpCode: null, villageCode: null } },
    { email: "block@gramsetu.example", role: "block_officer", name: "Demo Block Officer", phone: "9000000003", scope: { gpCode: null, villageCode: null } },
    { email: "panchayat@gramsetu.example", role: "panchayat_officer", name: "Demo Panchayat Officer", phone: "9000000004", scope: { villageCode: null } },
    { email: "doctor@gramsetu.example", role: "doctor", name: "Demo PHC Doctor", phone: "9000000005" },
    { email: "asha@gramsetu.example", role: "asha", name: "Demo ASHA Worker", phone: "9000000006" },
    { email: "teacher@gramsetu.example", role: "teacher", name: "Demo Teacher", phone: "9000000007" },
    { email: "citizen@gramsetu.example", role: "citizen", name: household.headName, phone: "9000000008" },
  ];
  const userIds = new Map(accounts.map((account) => [account.email, demoAuthId("user", account.email)]));
  const ashaId = userIds.get("asha@gramsetu.example")!;
  const pendingId = demoAuthId("user", "pending.asha@gramsetu.example");

  await db.transaction(async (tx) => {
    await tx.insert(facilities).values({
      id: facilityId,
      code: `PHC-${village.villageCode}-SYN`,
      nameEn: `${village.villageNameEn} Primary Health Centre (synthetic demo)`,
      nameOr: null,
      kind: "PHC",
      latitude: null,
      longitude: null,
      ...scope,
    }).onDuplicateKeyUpdate({
      set: overwriteSeed ? {
        nameEn: sql`values(name_en)`,
        nameOr: null,
        kind: "PHC",
        latitude: null,
        longitude: null,
        districtCode: sql`values(district_code)`,
        blockCode: sql`values(block_code)`,
        gpCode: sql`values(gp_code)`,
        villageCode: sql`values(village_code)`,
      } : { id: sql`id` },
    });

    await tx.insert(schools).values({
      id: schoolId,
      code: `SCH-${village.villageCode}-SYN`,
      nameEn: `${village.villageNameEn} Upper Primary School (synthetic demo)`,
      nameOr: null,
      ...scope,
    }).onDuplicateKeyUpdate({
      set: overwriteSeed ? {
        nameEn: sql`values(name_en)`,
        nameOr: null,
        districtCode: sql`values(district_code)`,
        blockCode: sql`values(block_code)`,
        gpCode: sql`values(gp_code)`,
        villageCode: sql`values(village_code)`,
      } : { id: sql`id` },
    });

    await tx.insert(users).values([
      ...accounts.map((account) => ({
        id: userIds.get(account.email)!,
        fullName: account.name,
        email: account.email,
        phone: account.phone,
        passwordHash: hashPassword(DEMO_PASSWORD),
        role: account.role,
        status: "active" as const,
        facilityId: account.role === "doctor" ? facilityId : null,
        schoolId: account.role === "teacher" ? schoolId : null,
        householdId: account.role === "citizen" ? household.id : null,
        contactVerifiedAt: new Date("2026-12-01T00:00:00.000Z"),
        consentAt: new Date("2026-12-01T00:00:00.000Z"),
        consentPurpose: "Synthetic judge account for demonstrating role-scoped GramSetu services.",
        ...scope,
        ...account.scope,
      })),
      {
        id: pendingId,
        fullName: "Demo Pending ASHA Applicant",
        email: "pending.asha@gramsetu.example",
        phone: "9000000009",
        passwordHash: hashPassword(DEMO_PASSWORD),
        role: "asha",
        status: "pending" as const,
        facilityId: null,
        schoolId: null,
        householdId: null,
        contactVerifiedAt: new Date("2026-12-01T00:00:00.000Z"),
        consentAt: new Date("2026-12-01T00:00:00.000Z"),
        consentPurpose: "Synthetic staff applicant for demonstrating the approval workflow.",
        ...scope,
      },
    ]).onDuplicateKeyUpdate({
      set: overwriteSeed ? {
        fullName: sql`values(full_name)`,
        email: sql`values(email)`,
        phone: sql`values(phone)`,
        passwordHash: sql`values(password_hash)`,
        role: sql`values(role)`,
        status: sql`values(status)`,
        facilityId: sql`values(facility_id)`,
        schoolId: sql`values(school_id)`,
        householdId: sql`values(household_id)`,
        contactVerifiedAt: sql`values(contact_verified_at)`,
        consentAt: sql`values(consent_at)`,
        consentPurpose: sql`values(consent_purpose)`,
        districtCode: sql`values(district_code)`,
        blockCode: sql`values(block_code)`,
        gpCode: sql`values(gp_code)`,
        villageCode: sql`values(village_code)`,
      } : { id: sql`id` },
    });

    await tx.insert(userVillageAssignments).values({
      id: demoAuthId("assignment", ashaId),
      userId: ashaId,
      assignedBy: actorId,
      ...scope,
    }).onDuplicateKeyUpdate({
      set: overwriteSeed ? {
        assignedBy: actorId,
        districtCode: sql`values(district_code)`,
        blockCode: sql`values(block_code)`,
        gpCode: sql`values(gp_code)`,
        villageCode: sql`values(village_code)`,
      } : { id: sql`id` },
    });

    await tx.insert(staffRequests).values({
      id: demoAuthId("staff-request", pendingId),
      userId: pendingId,
      requestedRole: "asha",
      reason: "Synthetic pending ASHA request for the staff approval workflow.",
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
      ...scope,
    }).onDuplicateKeyUpdate({
      set: overwriteSeed ? {
        requestedRole: "asha",
        reason: "Synthetic pending ASHA request for the staff approval workflow.",
        reviewedBy: null,
        reviewedAt: null,
        reviewNote: null,
        districtCode: sql`values(district_code)`,
        blockCode: sql`values(block_code)`,
        gpCode: sql`values(gp_code)`,
        villageCode: sql`values(village_code)`,
      } : { id: sql`id` },
    });
  });

  const accountRows = await db.select({ id: users.id }).from(users).where(inArray(users.email, accounts.map((account) => account.email)));
  if (accountRows.length !== 8) throw new Error(`Expected 8 demo accounts, found ${accountRows.length}`);
  return accountRows.length;
}
