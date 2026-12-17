import { describe, expect, it } from "vitest";
import type { AuthUser, UserRole } from "../../server/authz";
import { canReadWaterSource, canTestWaterSource, waterListScope } from "./policy";

function user(role: UserRole, overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: `${role}-user`,
    role,
    status: "active",
    stateCode: "21",
    districtCode: "362",
    blockCode: "3463",
    gpCode: "119652",
    villageCode: null,
    assignedVillageCodes: role === "asha" ? ["408863"] : undefined,
    ...overrides,
  };
}

const assignedVillage = { stateCode: "21", districtCode: "362", blockCode: "3463", gpCode: "119652", villageCode: "408863" };
const otherVillage = { ...assignedVillage, gpCode: "999999", villageCode: "410244" };

describe("water source policy", () => {
  it("limits ASHA reads and tests to assigned villages", () => {
    const asha = user("asha");
    expect(canReadWaterSource(asha, assignedVillage)).toBe(true);
    expect(canTestWaterSource(asha, assignedVillage)).toBe(true);
    expect(canReadWaterSource(asha, otherVillage)).toBe(false);
    expect(canTestWaterSource(asha, otherVillage)).toBe(false);
    expect(waterListScope(asha)).toEqual({ kind: "assigned_villages", stateCode: "21", villageCodes: ["408863"] });
    expect(waterListScope(user("asha", { assignedVillageCodes: [] }))).toEqual({ kind: "none" });
  });

  it("allows panchayat and officers to read only within their location, without test permission", () => {
    const panchayat = user("panchayat_officer");
    expect(canReadWaterSource(panchayat, assignedVillage)).toBe(true);
    expect(canReadWaterSource(panchayat, otherVillage)).toBe(false);
    expect(canTestWaterSource(panchayat, assignedVillage)).toBe(false);
    expect(waterListScope(panchayat)).toEqual({
      kind: "gp",
      stateCode: "21",
      districtCode: "362",
      blockCode: "3463",
      gpCode: "119652",
    });

    expect(waterListScope(user("district_officer"))).toEqual({ kind: "district", stateCode: "21", districtCode: "362" });
    expect(canTestWaterSource(user("district_officer"), assignedVillage)).toBe(false);
    expect(waterListScope(user("block_officer"))).toEqual({
      kind: "block",
      stateCode: "21",
      districtCode: "362",
      blockCode: "3463",
    });
    expect(canTestWaterSource(user("block_officer"), assignedVillage)).toBe(false);
  });

  it("allows an active super admin to read and test, but denies inactive users", () => {
    const admin = user("super_admin", { districtCode: null, blockCode: null, gpCode: null });
    expect(canReadWaterSource(admin, otherVillage)).toBe(true);
    expect(canTestWaterSource(admin, otherVillage)).toBe(true);
    expect(waterListScope(admin)).toEqual({ kind: "state", stateCode: "21" });
    expect(waterListScope(user("super_admin", { status: "suspended" }))).toEqual({ kind: "none" });
  });

  it("denies roles without water access and incomplete location roots", () => {
    expect(waterListScope(user("doctor"))).toEqual({ kind: "none" });
    expect(waterListScope(user("citizen"))).toEqual({ kind: "none" });
    expect(waterListScope(user("district_officer", { districtCode: null }))).toEqual({ kind: "none" });
    expect(waterListScope(user("block_officer", { blockCode: null }))).toEqual({ kind: "none" });
    expect(waterListScope(user("panchayat_officer", { gpCode: null }))).toEqual({ kind: "none" });
  });
});
