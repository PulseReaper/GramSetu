export const API_ROLES = [
  "super_admin",
  "district_officer",
  "block_officer",
  "panchayat_officer",
  "doctor",
  "asha",
  "teacher",
  "citizen",
] as const;

export type ApiRole = (typeof API_ROLES)[number];
export type ApiUserStatus = "active" | "pending" | "rejected" | "suspended";

export interface ApiLocation {
  stateCode: string;
  districtCode: string;
  district: string;
  blockCode: string;
  block: string;
  gpCode: string;
  gp: string;
  villageCode: string;
  village: string;
}

export interface SessionUser {
  id: string;
  fullName?: string | null;
  email?: string | null;
  role: ApiRole;
  status: ApiUserStatus;
  householdId?: string | null;
  facilityId?: string | null;
  schoolId?: string | null;
  stateCode?: string | null;
  districtCode?: string | null;
  blockCode?: string | null;
  gpCode?: string | null;
  villageCode?: string | null;
  assignedVillageCodes?: string[];
}

export interface SessionResponse {
  user: SessionUser;
  scope: { kind: string; [key: string]: unknown };
  sessionId: string;
}

export interface DemoAccount {
  id: string;
  fullName: string;
  email: string;
  role: ApiRole;
  status: ApiUserStatus;
  stateCode: string;
  districtCode: string | null;
  blockCode: string | null;
  gpCode: string | null;
  villageCode: string | null;
}

export interface LocationOption {
  code: string;
  nameEn: string;
  nameOr: string | null;
  level: "district" | "block" | "gp" | "village";
  parentCode: string | null;
  transliterationReviewed: boolean;
  hierarchyReviewed: boolean;
  stateCode: string;
  districtCode: string | null;
  blockCode: string | null;
  gpCode: string | null;
  villageCode: string | null;
}

export interface HouseholdListItem {
  id: string;
  code: string;
  headName: string;
  phone: string;
  language: string;
  location: ApiLocation;
  memberCount: number;
  vulnerabilities: string[];
  waterSourceCount: number;
  updatedAt: string;
}

export interface HouseholdSummary {
  households: number;
  members: number;
  highRiskPregnancies: number;
  samChildren: number;
}

export interface HouseholdListResponse {
  items: HouseholdListItem[];
  nextCursor: string | null;
  summary: HouseholdSummary;
}

export interface HouseholdMemberDto {
  id: string;
  name: string;
  dateOfBirth: string;
  age: number;
  sex: "female" | "male" | "other";
  relation: string;
  vulnerabilities: string[];
  skills: string[];
  pregnancy?: {
    lmp: string;
    expectedDelivery: string;
    highRisk: boolean;
    reasons: string[];
    familyContact: string;
  };
  nutrition?: {
    status: "SAM" | "MAM" | "At risk" | "Normal";
    weightKg: number;
    heightCm: number;
    muacCm: number;
    measuredAt: string;
  };
}

export interface HouseholdWaterDto {
  id: string;
  name: string;
  type: "Tube well" | "Piped supply" | "Open well" | "Standpost";
  status: "safe" | "unsafe" | "untested";
  location: ApiLocation;
}

export interface HouseholdTimelineDto {
  id: string;
  type: string;
  title: string;
  detail: string;
  occurredAt: string;
  severity: "info" | "ok" | "attention" | "urgent";
  idempotencyKey: string;
  outboxStatus: "pending" | "processing" | "processed" | "dead_letter";
}

export interface HouseholdDetailResponse {
  household: HouseholdListItem & { coordinates: [number, number] | null };
  members: HouseholdMemberDto[];
  waterSources: HouseholdWaterDto[];
  telemedicineCases: Array<{
    id: string;
    chiefComplaint: string;
    vitals: string;
    status: "Queued offline" | "Awaiting doctor" | "Advice received" | "Closed";
    createdAt: string;
  }>;
  events: HouseholdTimelineDto[];
  pendingEvents: number;
}

export type TelemedicineCaseStatus = "awaiting_doctor" | "advice_received" | "closed";

export interface TelemedicineMessageDto {
  id: string;
  body: string;
  senderName: string;
  createdAt: string;
}

export interface TelemedicineCaseDto {
  id: string;
  householdId: string;
  memberId: string;
  patientName: string;
  householdHeadName: string;
  village: string;
  facilityName: string;
  chiefComplaint: string;
  vitals: string;
  callbackRequested: boolean;
  status: TelemedicineCaseStatus;
  createdAt: string;
  updatedAt: string;
  messages: TelemedicineMessageDto[];
}

export interface TelemedicineCaseListResponse {
  items: TelemedicineCaseDto[];
  nextCursor: string | null;
}

export interface DashboardMetrics {
  households: number;
  members: number;
  highRiskPregnancies: number;
  samChildren: number;
  unsafeWaterSources: number;
  openComplaints: number;
  telemedCases: number;
  openReferrals: number;
  students: number;
}

export interface DashboardChild {
  level: "district" | "block" | "gp" | "village";
  code: string;
  nameEn: string;
  nameOr: string | null;
  metrics: DashboardMetrics;
}

export interface DashboardResponse {
  scope: {
    level: "state" | "district" | "block" | "gp" | "village" | "assigned" | "facility" | "school";
    code: string;
    name: string;
  };
  metrics: DashboardMetrics;
  children: DashboardChild[];
  nextCursor: string | null;
  refreshedAt: string;
  source: "live_database_query" | "mixed_rollup_and_live";
}
