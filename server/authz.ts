export const USER_ROLES = [
  "super_admin",
  "district_officer",
  "block_officer",
  "panchayat_officer",
  "doctor",
  "asha",
  "teacher",
  "citizen",
] as const;

export type UserRole = (typeof USER_ROLES)[number];
export type UserStatus = "active" | "pending" | "rejected" | "suspended";

export interface LocationScope {
  stateCode?: string | null;
  districtCode?: string | null;
  blockCode?: string | null;
  gpCode?: string | null;
  villageCode?: string | null;
}

export interface AuthUser extends LocationScope {
  id: string;
  fullName?: string | null;
  email?: string | null;
  role: UserRole;
  status: UserStatus;
  householdId?: string | null;
  facilityId?: string | null;
  schoolId?: string | null;
  assignedVillageCodes?: string[];
}

export type ResourceKind =
  | "dashboard"
  | "report"
  | "household"
  | "screening"
  | "maternal"
  | "nutrition"
  | "water_source"
  | "telemed"
  | "referral"
  | "complaint"
  | "education"
  | "lesson_pack"
  | "skill_passport"
  | "safety"
  | "disaster"
  | "alert"
  | "staff_request"
  | "support_ticket"
  | "integration"
  | "architecture"
  | "scale"
  | "impact"
  | "admin";

export type AuthAction =
  | "dashboard.read"
  | "report.read"
  | "household.read"
  | "household.create"
  | "household.update"
  | "screening.read"
  | "screening.create"
  | "maternal.read"
  | "maternal.create"
  | "nutrition.read"
  | "nutrition.create"
  | "water.read"
  | "water.test"
  | "water.update"
  | "telemed.read"
  | "telemed.create"
  | "telemed.review"
  | "telemed.reply"
  | "telemed.prescribe"
  | "telemed.close"
  | "referral.read"
  | "referral.review"
  | "referral.close"
  | "complaint.read"
  | "complaint.create"
  | "complaint.update"
  | "education.read"
  | "education.write"
  | "lesson_pack.read"
  | "lesson_pack.write"
  | "skill_passport.read"
  | "skill_passport.update"
  | "safety.create"
  | "safety.read_restricted"
  | "disaster.read"
  | "disaster.plan"
  | "disaster.broadcast"
  | "alert.read"
  | "staff_request.read"
  | "staff_request.approve"
  | "support_ticket.read"
  | "support_ticket.create"
  | "support_ticket.resolve"
  | "integration.read"
  | "architecture.read"
  | "scale.read"
  | "impact.read"
  | "admin.users"
  | "admin.content"
  | "admin.audit"
  | "admin.reset"
  | "admin.view_as";

export interface Resource {
  kind: ResourceKind;
  scope?: LocationScope;
  householdId?: string | null;
  facilityId?: string | null;
  schoolId?: string | null;
  ownerUserId?: string | null;
  isPublic?: boolean;
}

export type ScopeFilter =
  | { kind: "state"; stateCode: string }
  | { kind: "district"; stateCode: string; districtCode: string }
  | { kind: "block"; stateCode: string; districtCode: string; blockCode: string }
  | { kind: "gp"; stateCode: string; districtCode: string; blockCode: string; gpCode: string }
  | { kind: "assigned_villages"; stateCode: string; villageCodes: string[] }
  | { kind: "household"; householdId: string }
  | { kind: "facility"; facilityId: string }
  | { kind: "school"; schoolId: string }
  | { kind: "none" };

const ACTIONS: Record<UserRole, ReadonlySet<AuthAction>> = {
  super_admin: new Set(),
  district_officer: new Set([
    "dashboard.read", "report.read", "impact.read", "integration.read", "architecture.read", "scale.read",
    "staff_request.read", "staff_request.approve", "disaster.read", "disaster.broadcast", "alert.read",
    "water.read", "complaint.read", "complaint.update", "safety.read_restricted",
    "support_ticket.read", "support_ticket.create", "support_ticket.resolve",
  ]),
  block_officer: new Set([
    "dashboard.read", "report.read", "impact.read", "integration.read", "architecture.read", "scale.read",
    "staff_request.read", "staff_request.approve", "disaster.read", "disaster.broadcast", "alert.read",
    "water.read", "complaint.read", "complaint.update", "support_ticket.read", "support_ticket.create",
  ]),
  panchayat_officer: new Set([
    "dashboard.read", "report.read", "impact.read", "integration.read", "architecture.read", "scale.read",
    "complaint.read", "complaint.update", "water.read", "water.update", "disaster.read", "disaster.plan",
    "alert.read", "safety.read_restricted", "support_ticket.read", "support_ticket.create",
  ]),
  doctor: new Set([
    "dashboard.read", "telemed.read", "telemed.review", "telemed.reply", "telemed.prescribe", "telemed.close",
    "referral.read", "referral.review", "referral.close", "alert.read", "support_ticket.read", "support_ticket.create",
  ]),
  asha: new Set([
    "dashboard.read", "household.read", "household.create", "household.update", "screening.read",
    "screening.create", "maternal.read", "maternal.create", "nutrition.read", "nutrition.create",
    "water.read", "water.test", "telemed.read", "telemed.create", "alert.read", "support_ticket.read", "support_ticket.create",
  ]),
  teacher: new Set([
    "dashboard.read", "education.read", "education.write", "lesson_pack.read", "lesson_pack.write", "alert.read",
    "support_ticket.read", "support_ticket.create",
  ]),
  citizen: new Set([
    "household.read", "complaint.read", "complaint.create", "safety.create", "skill_passport.read",
    "skill_passport.update", "support_ticket.read", "support_ticket.create", "alert.read",
  ]),
};

const ACTION_KINDS: Record<AuthAction, readonly ResourceKind[]> = {
  "dashboard.read": ["dashboard"], "report.read": ["report"],
  "household.read": ["household"], "household.create": ["household"], "household.update": ["household"],
  "screening.read": ["screening"], "screening.create": ["screening"],
  "maternal.read": ["maternal"], "maternal.create": ["maternal"],
  "nutrition.read": ["nutrition"], "nutrition.create": ["nutrition"],
  "water.read": ["water_source"], "water.test": ["water_source"], "water.update": ["water_source"],
  "telemed.read": ["telemed"], "telemed.create": ["telemed"], "telemed.review": ["telemed"],
  "telemed.reply": ["telemed"], "telemed.prescribe": ["telemed"], "telemed.close": ["telemed"],
  "referral.read": ["referral"], "referral.review": ["referral"], "referral.close": ["referral"],
  "complaint.read": ["complaint"], "complaint.create": ["complaint"], "complaint.update": ["complaint"],
  "education.read": ["education"], "education.write": ["education"],
  "lesson_pack.read": ["lesson_pack"], "lesson_pack.write": ["lesson_pack"],
  "skill_passport.read": ["skill_passport"], "skill_passport.update": ["skill_passport"],
  "safety.create": ["safety"], "safety.read_restricted": ["safety"],
  "disaster.read": ["disaster"], "disaster.plan": ["disaster"], "disaster.broadcast": ["disaster"],
  "alert.read": ["alert"], "staff_request.read": ["staff_request"], "staff_request.approve": ["staff_request"],
  "support_ticket.read": ["support_ticket"], "support_ticket.create": ["support_ticket"],
  "support_ticket.resolve": ["support_ticket"],
  "integration.read": ["integration"], "architecture.read": ["architecture"], "scale.read": ["scale"],
  "impact.read": ["impact"], "admin.users": ["admin"], "admin.content": ["admin"], "admin.audit": ["admin"],
  "admin.reset": ["admin"], "admin.view_as": ["admin"],
};

export function scopeFilter(user: AuthUser): ScopeFilter {
  const stateCode = user.stateCode ?? "21";
  if (user.status !== "active") return { kind: "none" };
  switch (user.role) {
    case "super_admin": return { kind: "state", stateCode };
    case "district_officer":
      return user.districtCode ? { kind: "district", stateCode, districtCode: user.districtCode } : { kind: "none" };
    case "block_officer":
      return user.districtCode && user.blockCode
        ? { kind: "block", stateCode, districtCode: user.districtCode, blockCode: user.blockCode }
        : { kind: "none" };
    case "panchayat_officer":
      return user.districtCode && user.blockCode && user.gpCode
        ? { kind: "gp", stateCode, districtCode: user.districtCode, blockCode: user.blockCode, gpCode: user.gpCode }
        : { kind: "none" };
    case "asha": {
      const villageCodes = [...new Set(user.assignedVillageCodes ?? [])];
      return villageCodes.length > 0 ? { kind: "assigned_villages", stateCode, villageCodes } : { kind: "none" };
    }
    case "doctor": return user.facilityId ? { kind: "facility", facilityId: user.facilityId } : { kind: "none" };
    case "teacher": return user.schoolId ? { kind: "school", schoolId: user.schoolId } : { kind: "none" };
    case "citizen": return user.householdId ? { kind: "household", householdId: user.householdId } : { kind: "none" };
  }
}

function withinLocation(user: AuthUser, scope?: LocationScope): boolean {
  if (!scope || (scope.stateCode && scope.stateCode !== (user.stateCode ?? "21"))) return false;
  switch (user.role) {
    case "district_officer": return Boolean(user.districtCode && scope.districtCode === user.districtCode);
    case "block_officer":
      return Boolean(user.districtCode && user.blockCode && scope.districtCode === user.districtCode && scope.blockCode === user.blockCode);
    case "panchayat_officer":
      return Boolean(user.districtCode && user.blockCode && user.gpCode && scope.districtCode === user.districtCode && scope.blockCode === user.blockCode && scope.gpCode === user.gpCode);
    case "asha": return Boolean(scope.villageCode && user.assignedVillageCodes?.includes(scope.villageCode));
    default: return false;
  }
}

export function canAccess(user: AuthUser, action: AuthAction, resource: Resource): boolean {
  if (user.status !== "active") return false;
  if (resource.kind === "support_ticket" && action === "support_ticket.create" && resource.ownerUserId !== user.id) return false;
  if (user.role === "super_admin") {
    if (resource.kind === "support_ticket" && resource.scope?.stateCode && resource.scope.stateCode !== (user.stateCode ?? "21")) return false;
    return true;
  }
  if (!ACTIONS[user.role].has(action) || !ACTION_KINDS[action].includes(resource.kind)) return false;
  if (action === "alert.read" && resource.isPublic) return true;

  if (resource.kind === "support_ticket") {
    if (action === "support_ticket.create") return resource.ownerUserId === user.id;
    if (action === "support_ticket.read") {
      if (resource.ownerUserId === user.id) return true;
      return user.role === "district_officer" && withinLocation(user, resource.scope);
    }
  }

  if (user.role === "citizen") {
    if (resource.ownerUserId) return resource.ownerUserId === user.id;
    return Boolean(user.householdId && resource.householdId === user.householdId);
  }
  if (user.role === "doctor") return Boolean(user.facilityId && resource.facilityId === user.facilityId);
  if (user.role === "teacher") return Boolean(user.schoolId && resource.schoolId === user.schoolId);
  return withinLocation(user, resource.scope);
}
