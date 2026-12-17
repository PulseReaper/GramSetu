import { canAccess, type AuthUser, type LocationScope } from "../../server/authz";

export type WaterSourceScope = LocationScope & { stateCode: string };

export function canReadWaterSource(user: AuthUser, scope: WaterSourceScope): boolean {
  return canAccess(user, "water.read", { kind: "water_source", scope });
}

export function canTestWaterSource(user: AuthUser, scope: WaterSourceScope): boolean {
  return canAccess(user, "water.test", { kind: "water_source", scope });
}

/**
 * Returns the only source locations a list query may read. A missing root scope
 * is denied rather than silently widening to the whole state.
 */
export function waterListScope(user: AuthUser):
  | { kind: "state"; stateCode: string }
  | { kind: "district"; stateCode: string; districtCode: string }
  | { kind: "block"; stateCode: string; districtCode: string; blockCode: string }
  | { kind: "gp"; stateCode: string; districtCode: string; blockCode: string; gpCode: string }
  | { kind: "assigned_villages"; stateCode: string; villageCodes: string[] }
  | { kind: "none" } {
  const stateCode = user.stateCode ?? "21";
  if (user.status !== "active") return { kind: "none" };
  switch (user.role) {
    case "super_admin":
      return { kind: "state", stateCode };
    case "district_officer":
      return user.districtCode && canReadWaterSource(user, { stateCode, districtCode: user.districtCode })
        ? { kind: "district", stateCode, districtCode: user.districtCode }
        : { kind: "none" };
    case "block_officer":
      return user.districtCode && user.blockCode && canReadWaterSource(user, {
        stateCode,
        districtCode: user.districtCode,
        blockCode: user.blockCode,
      })
        ? { kind: "block", stateCode, districtCode: user.districtCode, blockCode: user.blockCode }
        : { kind: "none" };
    case "panchayat_officer":
      return user.districtCode && user.blockCode && user.gpCode && canReadWaterSource(user, {
        stateCode,
        districtCode: user.districtCode,
        blockCode: user.blockCode,
        gpCode: user.gpCode,
      })
        ? {
          kind: "gp",
          stateCode,
          districtCode: user.districtCode,
          blockCode: user.blockCode,
          gpCode: user.gpCode,
        }
        : { kind: "none" };
    case "asha": {
      const villageCodes = [...new Set(user.assignedVillageCodes ?? [])].sort();
      return villageCodes.length > 0 && canReadWaterSource(user, { stateCode, villageCode: villageCodes[0] })
        ? { kind: "assigned_villages", stateCode, villageCodes }
        : { kind: "none" };
    }
    default:
      return { kind: "none" };
  }
}
