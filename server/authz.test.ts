import { describe, expect, it } from "vitest";
import { canAccess, scopeFilter, USER_ROLES, type AuthUser, type Resource, type UserRole } from "./authz";

const khordha = { stateCode: "21", districtCode: "362", blockCode: "3463", gpCode: "119652", villageCode: "408863" };
const ganjam = { stateCode: "21", districtCode: "354", blockCode: "3375", gpCode: "117805", villageCode: "410244" };

function user(role: UserRole, overrides: Partial<AuthUser> = {}): AuthUser {
  return { id: `${role}-1`, role, status: "active", ...khordha, ...overrides };
}

function resource(kind: Resource["kind"], overrides: Partial<Resource> = {}): Resource {
  return { kind, scope: khordha, ...overrides };
}

describe("scopeFilter", () => {
  it("scopes officers to their exact administrative level", () => {
    expect(scopeFilter(user("super_admin"))).toEqual({ kind: "state", stateCode: "21" });
    expect(scopeFilter(user("district_officer"))).toEqual({ kind: "district", stateCode: "21", districtCode: "362" });
    expect(scopeFilter(user("block_officer"))).toEqual({ kind: "block", stateCode: "21", districtCode: "362", blockCode: "3463" });
    expect(scopeFilter(user("panchayat_officer"))).toEqual({ kind: "gp", stateCode: "21", districtCode: "362", blockCode: "3463", gpCode: "119652" });
  });

  it("scopes workers to assignments, facilities, schools, and households", () => {
    expect(scopeFilter(user("asha", { assignedVillageCodes: ["408863", "408863"] }))).toEqual({ kind: "assigned_villages", stateCode: "21", villageCodes: ["408863"] });
    expect(scopeFilter(user("doctor", { facilityId: "phc-1" }))).toEqual({ kind: "facility", facilityId: "phc-1" });
    expect(scopeFilter(user("teacher", { schoolId: "school-1" }))).toEqual({ kind: "school", schoolId: "school-1" });
    expect(scopeFilter(user("citizen", { householdId: "hh-1" }))).toEqual({ kind: "household", householdId: "hh-1" });
  });

  it("fails closed for missing assignments and inactive users", () => {
    expect(scopeFilter(user("asha")).kind).toBe("none");
    expect(scopeFilter(user("doctor")).kind).toBe("none");
    expect(scopeFilter(user("teacher")).kind).toBe("none");
    expect(scopeFilter(user("citizen")).kind).toBe("none");
    expect(scopeFilter(user("district_officer", { status: "pending" })).kind).toBe("none");
  });
});

describe("canAccess", () => {
  it("allows a super administrator to manage the system", () => {
    expect(canAccess(user("super_admin"), "admin.users", resource("admin"))).toBe(true);
    expect(canAccess(user("super_admin"), "admin.reset", resource("admin"))).toBe(true);
  });

  it("denies every action for pending, rejected, and suspended users", () => {
    for (const status of ["pending", "rejected", "suspended"] as const) {
      expect(canAccess(user("super_admin", { status }), "admin.users", resource("admin"))).toBe(false);
      expect(canAccess(user("citizen", { status, householdId: "hh-1" }), "household.read", resource("household", { householdId: "hh-1" }))).toBe(false);
    }
  });

  it("allows district officers to approve staff only inside their district", () => {
    expect(canAccess(user("district_officer"), "staff_request.approve", resource("staff_request"))).toBe(true);
    expect(canAccess(user("district_officer"), "staff_request.approve", resource("staff_request", { scope: ganjam }))).toBe(false);
  });

  it("allows block officers to broadcast only inside their block", () => {
    expect(canAccess(user("block_officer"), "disaster.broadcast", resource("disaster"))).toBe(true);
    expect(canAccess(user("block_officer"), "disaster.broadcast", resource("disaster", { scope: { ...khordha, blockCode: "9999" } }))).toBe(false);
  });

  it("gives panchayat officers operational access without staff administration", () => {
    expect(canAccess(user("panchayat_officer"), "complaint.update", resource("complaint"))).toBe(true);
    expect(canAccess(user("panchayat_officer"), "water.update", resource("water_source"))).toBe(true);
    expect(canAccess(user("panchayat_officer"), "staff_request.approve", resource("staff_request"))).toBe(false);
    expect(canAccess(user("panchayat_officer"), "complaint.update", resource("complaint", { scope: { ...khordha, gpCode: "999999" } }))).toBe(false);
  });

  it("limits ASHA work to assigned villages", () => {
    const asha = user("asha", { assignedVillageCodes: ["408863"] });
    expect(canAccess(asha, "household.create", resource("household"))).toBe(true);
    expect(canAccess(asha, "maternal.create", resource("maternal"))).toBe(true);
    expect(canAccess(asha, "nutrition.create", resource("nutrition"))).toBe(true);
    expect(canAccess(asha, "water.test", resource("water_source"))).toBe(true);
    expect(canAccess(asha, "household.read", resource("household", { scope: ganjam }))).toBe(false);
  });

  it("denies ASHA access with an empty assignment list", () => {
    expect(canAccess(user("asha"), "household.read", resource("household"))).toBe(false);
  });

  it("limits doctors to their own facility for referrals and telemedicine", () => {
    const doctor = user("doctor", { facilityId: "phc-1" });
    expect(canAccess(doctor, "referral.review", resource("referral", { facilityId: "phc-1" }))).toBe(true);
    expect(canAccess(doctor, "telemed.prescribe", resource("telemed", { facilityId: "phc-1" }))).toBe(true);
    expect(canAccess(doctor, "referral.read", resource("referral", { facilityId: "phc-2" }))).toBe(false);
    expect(canAccess(doctor, "household.read", resource("household", { facilityId: "phc-1" }))).toBe(false);
  });

  it("limits teachers to their own school", () => {
    const teacher = user("teacher", { schoolId: "school-1" });
    expect(canAccess(teacher, "education.write", resource("education", { schoolId: "school-1" }))).toBe(true);
    expect(canAccess(teacher, "lesson_pack.write", resource("lesson_pack", { schoolId: "school-1" }))).toBe(true);
    expect(canAccess(teacher, "education.read", resource("education", { schoolId: "school-2" }))).toBe(false);
  });

  it("limits citizens to their own household and owned tickets", () => {
    const citizen = user("citizen", { householdId: "hh-1" });
    expect(canAccess(citizen, "household.read", resource("household", { householdId: "hh-1" }))).toBe(true);
    expect(canAccess(citizen, "household.read", resource("household", { householdId: "hh-2" }))).toBe(false);
    expect(canAccess(citizen, "support_ticket.read", resource("support_ticket", { ownerUserId: citizen.id }))).toBe(true);
    expect(canAccess(citizen, "support_ticket.read", resource("support_ticket", { ownerUserId: "other" }))).toBe(false);
    expect(canAccess(citizen, "integration.read", resource("integration"))).toBe(false);
  });

  it("allows every role to create and read only its own support tickets", () => {
    for (const role of USER_ROLES) {
      const actor = user(role);
      expect(canAccess(actor, "support_ticket.create", resource("support_ticket", { ownerUserId: actor.id }))).toBe(true);
      expect(canAccess(actor, "support_ticket.read", resource("support_ticket", { ownerUserId: actor.id }))).toBe(true);
      expect(canAccess(actor, "support_ticket.create", resource("support_ticket", { ownerUserId: "someone-else" }))).toBe(false);
      if (role !== "super_admin" && role !== "district_officer") {
        expect(canAccess(actor, "support_ticket.read", resource("support_ticket", { ownerUserId: "someone-else" }))).toBe(false);
      }
    }
  });

  it("limits support resolution and staff queues to authorized officers in scope", () => {
    const officer = user("district_officer");
    const otherOwner = resource("support_ticket", { ownerUserId: "citizen-1" });
    expect(canAccess(officer, "support_ticket.read", otherOwner)).toBe(true);
    expect(canAccess(officer, "support_ticket.resolve", otherOwner)).toBe(true);
    expect(canAccess(officer, "support_ticket.resolve", resource("support_ticket", { ownerUserId: "citizen-1", scope: ganjam }))).toBe(false);
    expect(canAccess(user("district_officer", { districtCode: null }), "support_ticket.resolve", otherOwner)).toBe(false);
    expect(canAccess(user("block_officer"), "support_ticket.resolve", otherOwner)).toBe(false);
    expect(canAccess(user("citizen", { householdId: "hh-1" }), "support_ticket.resolve", resource("support_ticket", { ownerUserId: "citizen-1" }))).toBe(false);
    expect(canAccess(user("super_admin"), "support_ticket.resolve", otherOwner)).toBe(true);
    expect(canAccess(user("super_admin"), "support_ticket.resolve", resource("support_ticket", { scope: { ...ganjam, stateCode: "22" } }))).toBe(false);
  });

  it("allows public alerts but not unrelated private records", () => {
    expect(canAccess(user("citizen"), "alert.read", resource("alert", { isPublic: true, scope: ganjam }))).toBe(true);
    expect(canAccess(user("citizen", { householdId: "hh-1" }), "household.read", resource("household", { isPublic: true, householdId: "hh-2" }))).toBe(false);
  });

  it("does not allow an action against a mismatched resource kind", () => {
    expect(canAccess(user("doctor", { facilityId: "phc-1" }), "telemed.read", resource("household", { facilityId: "phc-1" }))).toBe(false);
  });
});
