import { createHash } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../api/queries/connection";
import { env } from "../api/lib/env";
import { decryptSensitive, encryptSensitive } from "../api/security/encryption";
import { createWaterTest } from "../api/water/service";
import type { AuthUser } from "../server/authz";
import { seedDemoAccounts } from "./seed-auth";
import {
  defaultVillages,
  generateHouseholds,
  MAX_SEED_HOUSEHOLDS,
  SEED_PHONE_MAX,
  SEED_PHONE_MIN,
  validateSeedHouseholds,
  type SeedHousehold,
  type SeedVillage,
} from "./seed-generator";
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
  users,
  waterSources,
  waterTests,
} from "./schema";

const HOUSEHOLDS_PER_VILLAGE = 20;
const SEED = 2027;
const REFERENCE_DATE = new Date("2026-12-01T00:00:00.000Z");
export const SEED_ACTOR_ID = "6a7b7ef0-61ee-4b4f-b7e2-8d863a00a6e3";

type LocationRow = typeof locations.$inferSelect;
type LocationLevel = LocationRow["level"];

function seedUuid(...parts: string[]): string {
  const hex = createHash("sha256").update(`gramsetu:seed:${parts.join(":")}`).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function scopeFor(village: SeedVillage) {
  return {
    stateCode: village.stateCode,
    districtCode: village.districtCode,
    blockCode: village.blockCode,
    gpCode: village.gpCode,
    villageCode: village.villageCode,
  };
}

function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function waterSourceId(villageCode: string, slot: number): string {
  return seedUuid("water-source", villageCode, String(slot));
}

function waterLinkId(householdId: string, sourceId: string): string {
  return seedUuid("household-water", householdId, sourceId);
}

function seedWaterTestKey(sourceId: string): string {
  return `seed:water-test:${sourceId}`;
}

const safeWaterReadings = {
  ph: 7.2,
  tds: 320,
  fluoride: 0.45,
  arsenic: 0.004,
  iron: 0.2,
  ecoli: 0,
};

const unsafeWaterReadings = {
  ph: 7.4,
  tds: 430,
  fluoride: 0.8,
  arsenic: 0.02,
  iron: 0.6,
  ecoli: 6,
};

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function loadSeedVillages(): Promise<SeedVillage[]> {
  const db = getDb();

  async function readLocation(level: LocationLevel, code: string): Promise<LocationRow> {
    const [row] = await db
      .select()
      .from(locations)
      .where(and(eq(locations.level, level), eq(locations.code, code)))
      .limit(1);
    assert(row, `Missing LGD ${level} ${code}; run npm run import:lgd first`);
    return row;
  }

  const result: SeedVillage[] = [];
  for (const anchor of defaultVillages) {
    const [state, district, block, gp, village] = await Promise.all([
      readLocation("state", anchor.stateCode),
      readLocation("district", anchor.districtCode),
      readLocation("block", anchor.blockCode),
      readLocation("gp", anchor.gpCode),
      readLocation("village", anchor.villageCode),
    ]);

    assert(district.parentCode === state.code, `LGD hierarchy mismatch for district ${district.code}`);
    assert(block.parentCode === district.code, `LGD hierarchy mismatch for block ${block.code}`);
    assert(gp.parentCode === block.code, `LGD hierarchy mismatch for GP ${gp.code}`);
    assert(village.parentCode === gp.code, `LGD hierarchy mismatch for village ${village.code}`);
    assert(
      village.districtCode === district.code && village.blockCode === block.code && village.gpCode === gp.code,
      `LGD scope mismatch for village ${village.code}`,
    );
    assert(state.nameOr, "The imported Odisha state record is missing its Odia name");

    result.push({
      stateCode: state.code,
      stateNameEn: state.nameEn,
      stateNameOr: state.nameOr,
      districtCode: district.code,
      districtNameEn: district.nameEn,
      districtNameOr: district.nameOr ?? undefined,
      blockCode: block.code,
      blockNameEn: block.nameEn,
      blockNameOr: block.nameOr ?? undefined,
      gpCode: gp.code,
      gpNameEn: gp.nameEn,
      gpNameOr: gp.nameOr ?? undefined,
      villageCode: village.code,
      villageNameEn: village.nameEn,
      villageNameOr: village.nameOr ?? undefined,
    });
  }
  return result;
}

async function insertSeed(generated: SeedHousehold[], overwriteSeed: boolean): Promise<void> {
  const db = getDb();
  const waterKinds = ["tube_well", "piped_supply", "standpost", "open_well"] as const;

  const sourceRows = generated
    .filter((_, index) => index % HOUSEHOLDS_PER_VILLAGE === 0)
    .flatMap((household) =>
      waterKinds.map((kind, slot) => ({
        id: waterSourceId(household.village.villageCode, slot),
        code: `WS-${household.village.villageCode}-${slot + 1}`,
        nameEn: `${household.village.villageNameEn} ${kind.replaceAll("_", " ")} ${slot + 1} (synthetic demo)`,
        nameOr: null,
        kind,
        status: "untested" as const,
        latitude: null,
        longitude: null,
        ...scopeFor(household.village),
      })),
    );

  await db.transaction(async (tx) => {
    await tx
      .insert(users)
      .values({
        id: SEED_ACTOR_ID,
        fullName: "GramSetu Synthetic Seed",
        email: null,
        phone: null,
        passwordHash: null,
        role: "super_admin",
        status: "active",
        stateCode: "21",
      })
      .onDuplicateKeyUpdate({ set: { id: sql`id` } });

    await tx
      .insert(households)
      .values(
        generated.map((household) => ({
          id: household.id,
          code: household.code,
          headName: household.headName,
          phoneEncrypted: encryptSensitive(household.phone, env.appSecret),
          preferredLanguage: household.preferredLanguage === "Odia" ? "or" : "en",
          latitude: null,
          longitude: null,
          consentAt: REFERENCE_DATE,
          consentPurpose:
            "Synthetic demonstration data for linked health, nutrition, water and disaster services; no real person is represented.",
          createdBy: SEED_ACTOR_ID,
          ...scopeFor(household.village),
        })),
      )
      .onDuplicateKeyUpdate({
        set: overwriteSeed ? {
          headName: sql`values(head_name)`,
          phoneEncrypted: sql`values(phone_encrypted)`,
          preferredLanguage: sql`values(preferred_language)`,
          consentAt: sql`values(consent_at)`,
          consentPurpose: sql`values(consent_purpose)`,
          districtCode: sql`values(district_code)`,
          blockCode: sql`values(block_code)`,
          gpCode: sql`values(gp_code)`,
          villageCode: sql`values(village_code)`,
        } : { id: sql`id` },
      });

    await tx
      .insert(householdMembers)
      .values(
        generated.flatMap((household) =>
          household.members.map((member) => ({
            id: member.id,
            householdId: household.id,
            fullName: member.name,
            sex: member.sex,
            relation: member.relation,
            dateOfBirth: new Date(`${member.dateOfBirth!}T00:00:00.000Z`),
            skillsJson: member.skills,
            ...scopeFor(household.village),
          })),
        ),
      )
      .onDuplicateKeyUpdate({
        set: overwriteSeed ? {
          householdId: sql`values(household_id)`,
          fullName: sql`values(full_name)`,
          sex: sql`values(sex)`,
          relation: sql`values(relation)`,
          dateOfBirth: sql`values(date_of_birth)`,
          skillsJson: sql`values(skills_json)`,
          districtCode: sql`values(district_code)`,
          blockCode: sql`values(block_code)`,
          gpCode: sql`values(gp_code)`,
          villageCode: sql`values(village_code)`,
        } : { id: sql`id` },
      });

    await tx.insert(waterSources).values(sourceRows).onDuplicateKeyUpdate({
      set: overwriteSeed ? {
        nameEn: sql`values(name_en)`,
        nameOr: sql`values(name_or)`,
        kind: sql`values(kind)`,
        status: "untested",
        latitude: null,
        longitude: null,
      } : { id: sql`id` },
    });

    const sourceIdByVillageAndSlot = new Map(
      sourceRows.map((source) => [`${source.villageCode}:${source.code.split("-").at(-1)}`, source.id]),
    );
    await tx
      .insert(householdWaterSources)
      .values(
        generated.map((household) => {
          const sourceId = sourceIdByVillageAndSlot.get(
            `${household.village.villageCode}:${household.waterLinkSlotIndex + 1}`,
          );
          assert(sourceId, `Missing generated water source for household ${household.code}`);
          return {
            id: waterLinkId(household.id, sourceId),
            householdId: household.id,
            waterSourceId: sourceId,
            isPrimary: true,
            ...scopeFor(household.village),
          };
        }),
      )
      .onDuplicateKeyUpdate({
        set: overwriteSeed ? {
          householdId: sql`values(household_id)`,
          waterSourceId: sql`values(water_source_id)`,
          isPrimary: true,
        } : { id: sql`id` },
      });

    const pregnancyRows = generated.flatMap((household) =>
      household.members
        .filter((member) => member.pregnancy)
        .map((member) => ({
          id: seedUuid("pregnancy", member.id),
          memberId: member.id,
          householdId: household.id,
          lmp: new Date(`${member.pregnancy!.lmp}T00:00:00.000Z`),
          expectedDelivery: new Date(`${addDays(member.pregnancy!.lmp, 280)}T00:00:00.000Z`),
          highRisk: member.pregnancy!.highRisk,
          riskReasonsJson: member.pregnancy!.reasons,
          familyContactEncrypted: encryptSensitive(household.phone, env.appSecret),
          status: "active" as const,
          registeredBy: SEED_ACTOR_ID,
          idempotencyKey: `seed:pregnancy:${member.id}`,
          ...scopeFor(household.village),
        })),
    );
    if (pregnancyRows.length > 0) await tx.insert(pregnancies).values(pregnancyRows).onDuplicateKeyUpdate({
      set: overwriteSeed ? {
        lmp: sql`values(lmp)`,
        expectedDelivery: sql`values(expected_delivery)`,
        highRisk: sql`values(high_risk)`,
        riskReasonsJson: sql`values(risk_reasons_json)`,
        familyContactEncrypted: sql`values(family_contact_encrypted)`,
        status: "active",
      } : { id: sql`id` },
    });

    const nutritionRows = generated.flatMap((household) =>
      household.members
        .filter((member) => member.nutrition)
        .map((member) => ({
          id: seedUuid("nutrition", member.id),
          memberId: member.id,
          householdId: household.id,
          measuredAt: REFERENCE_DATE,
          weightKg: member.nutrition!.weightKg.toFixed(2),
          heightCm: member.nutrition!.heightCm.toFixed(2),
          muacCm: member.nutrition!.muacCm.toFixed(1),
          weightForHeightZ: null,
          heightForAgeZ: null,
          classification:
            member.nutrition!.status === "Normal"
              ? ("normal" as const)
              : member.nutrition!.status,
          reasonsJson: [`nutrition.muac.${member.nutrition!.status.toLowerCase()}`],
          recordedBy: SEED_ACTOR_ID,
          idempotencyKey: `seed:nutrition:${member.id}`,
          ...scopeFor(household.village),
        })),
    );
    if (nutritionRows.length > 0) await tx.insert(nutritionScreenings).values(nutritionRows).onDuplicateKeyUpdate({
      set: overwriteSeed ? {
        measuredAt: sql`values(measured_at)`,
        weightKg: sql`values(weight_kg)`,
        heightCm: sql`values(height_cm)`,
        muacCm: sql`values(muac_cm)`,
        weightForHeightZ: null,
        heightForAgeZ: null,
        classification: sql`values(classification)`,
        reasonsJson: sql`values(reasons_json)`,
      } : { id: sql`id` },
    });
  });
}

async function seedWaterHistory(generated: SeedHousehold[]): Promise<void> {
  const db = getDb();
  const actor: AuthUser = {
    id: SEED_ACTOR_ID,
    fullName: "GramSetu Synthetic Seed",
    role: "super_admin",
    status: "active",
    stateCode: "21",
  };
  const villages = [...new Map(generated.map((household) => [
    household.village.villageCode,
    household.village,
  ])).values()];
  const sourceIds = villages.flatMap((village) => [0, 1, 2, 3].map((slot) => waterSourceId(village.villageCode, slot)));

  for (const village of villages) {
    for (const slot of [0, 1]) {
      const waterSourceIdValue = waterSourceId(village.villageCode, slot);
      await createWaterTest(actor, {
        waterSourceId: waterSourceIdValue,
        readings: slot === 0 ? safeWaterReadings : unsafeWaterReadings,
        idempotencyKey: seedWaterTestKey(waterSourceIdValue),
      });
    }
  }

  // Demo reset restores source rows before replaying idempotent tests. Reconcile every
  // source from its actual latest screening so dashboard rollups and the water register agree.
  const tests = await db.select().from(waterTests)
    .where(inArray(waterTests.waterSourceId, sourceIds))
    .orderBy(desc(waterTests.testedAt), desc(waterTests.createdAt), desc(waterTests.id));
  const latestBySource = new Map<string, (typeof tests)[number]>();
  for (const test of tests) {
    if (!latestBySource.has(test.waterSourceId)) latestBySource.set(test.waterSourceId, test);
  }

  await db.transaction(async (tx) => {
    for (const sourceId of sourceIds) {
      const latest = latestBySource.get(sourceId);
      await tx.update(waterSources).set({
        status: latest ? (latest.passed ? "safe" : "unsafe") : "untested",
      }).where(eq(waterSources.id, sourceId));
    }
  });
}

async function verifyReadback(generated: SeedHousehold[]): Promise<Record<string, number>> {
  const db = getDb();
  const householdIds = generated.map((household) => household.id);
  const expectedMemberIds = generated.flatMap((household) => household.members.map((member) => member.id));
  const expectedPregnancyIds = generated.flatMap((household) =>
    household.members.filter((member) => member.pregnancy).map((member) => seedUuid("pregnancy", member.id)),
  );
  const expectedNutritionIds = generated.flatMap((household) =>
    household.members.filter((member) => member.nutrition).map((member) => seedUuid("nutrition", member.id)),
  );
  const expectedWaterSourceIds = defaultVillages.flatMap((village) =>
    [0, 1, 2, 3].map((slot) => waterSourceId(village.villageCode, slot)),
  );
  const expectedWaterLinkIds = generated.map((household) => {
    const sourceId = waterSourceId(household.village.villageCode, household.waterLinkSlotIndex);
    return waterLinkId(household.id, sourceId);
  });
  const expectedWaterTestKeys = defaultVillages.flatMap((village) =>
    [0, 1].map((slot) => seedWaterTestKey(waterSourceId(village.villageCode, slot))),
  );

  const [householdRows, memberRows, waterRows, linkRows, pregnancyRows, nutritionRows, actorRows, seedTestRows, allSourceLinkRows] =
    await Promise.all([
      db.select().from(households).where(inArray(households.id, householdIds)),
      db.select().from(householdMembers).where(inArray(householdMembers.id, expectedMemberIds)),
      db.select().from(waterSources).where(inArray(waterSources.id, expectedWaterSourceIds)),
      db.select().from(householdWaterSources).where(inArray(householdWaterSources.id, expectedWaterLinkIds)),
      db.select().from(pregnancies).where(inArray(pregnancies.id, expectedPregnancyIds)),
      db.select().from(nutritionScreenings).where(inArray(nutritionScreenings.id, expectedNutritionIds)),
      db.select().from(users).where(eq(users.id, SEED_ACTOR_ID)),
      db.select().from(waterTests).where(inArray(waterTests.idempotencyKey, expectedWaterTestKeys)),
      db.select().from(householdWaterSources).where(inArray(householdWaterSources.waterSourceId, expectedWaterSourceIds)),
    ]);

  assert(
    seedTestRows.length === expectedWaterTestKeys.length,
    `Expected ${expectedWaterTestKeys.length} seeded water screenings, found ${seedTestRows.length}`,
  );
  const seedTestIds = seedTestRows.map((test) => test.id);
  const [seedEventRows, seedAuditRows] = await Promise.all([
    db.select().from(outbox).where(and(
      eq(outbox.aggregateType, "water_test"),
      inArray(outbox.aggregateId, seedTestIds),
    )),
    db.select().from(auditLogs).where(and(
      eq(auditLogs.action, "water.test.create"),
      eq(auditLogs.resourceType, "water_test"),
      inArray(auditLogs.resourceId, seedTestIds),
    )),
  ]);
  const seedEventIds = seedEventRows.map((event) => event.id);
  const seedTimelineRows = seedEventIds.length
    ? await db.select().from(householdTimeline).where(inArray(householdTimeline.eventId, seedEventIds))
    : [];

  assert(actorRows.length === 1, "Seed actor read-back failed");
  assert(householdRows.length === generated.length, `Expected ${generated.length} households, found ${householdRows.length}`);
  assert(memberRows.length === expectedMemberIds.length, `Expected ${expectedMemberIds.length} members, found ${memberRows.length}`);
  assert(new Set(memberRows.map((member) => member.id)).size === expectedMemberIds.length, "Member IDs were not preserved");
  assert(waterRows.length === expectedWaterSourceIds.length, `Expected ${expectedWaterSourceIds.length} water sources, found ${waterRows.length}`);
  assert(linkRows.length === generated.length, `Expected ${generated.length} household-water links, found ${linkRows.length}`);
  assert(pregnancyRows.length === expectedPregnancyIds.length, `Expected ${expectedPregnancyIds.length} pregnancies, found ${pregnancyRows.length}`);
  assert(nutritionRows.length === expectedNutritionIds.length, `Expected ${expectedNutritionIds.length} nutrition records, found ${nutritionRows.length}`);
  assert(seedEventRows.length === seedTestRows.length, `Expected one outbox event per seeded screening, found ${seedEventRows.length}`);
  assert(seedEventRows.every((event) => event.status === "processed"), "A seeded water outbox event was not processed");
  assert(seedAuditRows.length === seedTestRows.length, `Expected one audit row per seeded screening, found ${seedAuditRows.length}`);
  assert(seedTestRows.filter((test) => test.passed).length === defaultVillages.length, "Expected one safe seeded screening per village");
  assert(seedTestRows.filter((test) => !test.passed).length === defaultVillages.length, "Expected one unsafe seeded screening per village");

  const testById = new Map(seedTestRows.map((test) => [test.id, test]));
  const expectedTimelineCount = seedTestRows.reduce(
    (total, test) => total + allSourceLinkRows.filter((link) => link.waterSourceId === test.waterSourceId).length,
    0,
  );
  assert(
    seedTimelineRows.length === expectedTimelineCount,
    `Expected ${expectedTimelineCount} seeded household timeline entries, found ${seedTimelineRows.length}`,
  );
  for (const event of seedEventRows) {
    const test = testById.get(event.aggregateId);
    assert(test, `Outbox event ${event.id} has no matching seeded screening`);
    const expectedForEvent = allSourceLinkRows.filter((link) => link.waterSourceId === test.waterSourceId).length;
    const actualForEvent = seedTimelineRows.filter((row) => row.eventId === event.id).length;
    assert(actualForEvent === expectedForEvent, `Timeline fan-out mismatch for water test ${test.id}`);
  }

  for (const village of defaultVillages) {
    for (const slot of [0, 1]) {
      const sourceId = waterSourceId(village.villageCode, slot);
      const source = waterRows.find((row) => row.id === sourceId);
      assert(source, `Missing seeded source ${sourceId}`);
      const expectedStatus = slot === 0 ? "safe" : "unsafe";
      assert(source.status === expectedStatus, `Expected ${source.code} to be ${expectedStatus}, found ${source.status}`);
    }
  }

  const expectedPhones = new Map(generated.map((household) => [household.id, household.phone]));
  for (const row of householdRows) {
    assert(row.phoneEncrypted, `Household ${row.code} has no encrypted phone`);
    assert(!row.phoneEncrypted.includes(expectedPhones.get(row.id)!), `Household ${row.code} stores plaintext phone data`);
    assert(
      decryptSensitive(row.phoneEncrypted, env.appSecret) === expectedPhones.get(row.id),
      `Household ${row.code} phone encryption read-back failed`,
    );
  }

  for (const village of defaultVillages) {
    assert(
      householdRows.filter((household) => household.villageCode === village.villageCode).length ===
        HOUSEHOLDS_PER_VILLAGE,
      `Unexpected household count for LGD village ${village.villageCode}`,
    );
  }

  return {
    households: householdRows.length,
    members: memberRows.length,
    waterSources: waterRows.length,
    householdWaterLinks: linkRows.length,
    pregnancies: pregnancyRows.length,
    highRiskPregnancies: pregnancyRows.filter((pregnancy) => pregnancy.highRisk).length,
    nutritionScreenings: nutritionRows.length,
    samChildren: nutritionRows.filter((screening) => screening.classification === "SAM").length,
    seededWaterTests: seedTestRows.length,
    safeSeedWaterTests: seedTestRows.filter((test) => test.passed).length,
    unsafeSeedWaterTests: seedTestRows.filter((test) => !test.passed).length,
    waterOutboxEvents: seedEventRows.length,
    waterAuditRows: seedAuditRows.length,
    waterHouseholdTimelineEntries: seedTimelineRows.length,
  };
}

export async function seedDatabase(options: { overwriteSeed?: boolean; log?: boolean } = {}) {
  const log = options.log ?? true;
  if (log) console.log("Loading verified LGD seed anchors...");
  const villages = await loadSeedVillages();
  const generated = generateHouseholds(villages, HOUSEHOLDS_PER_VILLAGE, SEED);
  const errors = validateSeedHouseholds(generated);
  assert(errors.length === 0, `Seed consistency validation failed:\n${errors.slice(0, 30).join("\n")}`);
  assert(
    generated.length <= MAX_SEED_HOUSEHOLDS,
    `Synthetic demo phones are limited to ${SEED_PHONE_MIN}–${SEED_PHONE_MAX}`,
  );

  await insertSeed(generated, options.overwriteSeed ?? false);
  await seedWaterHistory(generated);
  const counts = await verifyReadback(generated);
  const demoAccounts = await seedDemoAccounts(generated[0], SEED_ACTOR_ID, options.overwriteSeed ?? false);
  const result = { seed: "synthetic", lgdVillages: villages.length, ...counts, demoAccounts };
  if (log) {
    console.log(JSON.stringify(result, null, 2));
    console.log("Idempotent seed and encrypted read-back verification complete.");
  }
  return result;
}
