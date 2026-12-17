import type { ApiLocation } from "@contracts/api";
import type { AuthUser } from "../../server/authz";

export interface WaterReadingsInput {
  ph: number;
  tds: number;
  fluoride: number;
  arsenic: number;
  iron: number;
  ecoli: number;
}

export interface CreateWaterTestInput {
  waterSourceId: string;
  readings: WaterReadingsInput;
  idempotencyKey: string;
}

export type OutboxStatus = "pending" | "processing" | "processed" | "dead_letter";

export interface WaterTestDto {
  id: string;
  waterSourceId: string;
  testedBy: string;
  testedAt: string;
  readings: WaterReadingsInput;
  passed: boolean;
  failures: string[];
  idempotencyKey: string;
  outbox: {
    id: string;
    eventType: "WaterTestFailed" | "WaterTestPassed";
    status: OutboxStatus;
    linkedHouseholdCount: number;
    householdTimelineEntries: number;
  } | null;
}

export interface LinkedHouseholdDto {
  id: string;
  headName: string;
}

export interface WaterSourceDto {
  id: string;
  code: string;
  name: string;
  kind: "tube_well" | "piped_supply" | "open_well" | "standpost";
  type: "Tube well" | "Piped supply" | "Open well" | "Standpost";
  status: "safe" | "unsafe" | "untested";
  location: ApiLocation;
  linkedHouseholdCount: number;
  linkedHouseholds: LinkedHouseholdDto[];
  canTest: boolean;
  latestTest: WaterTestDto | null;
}

export interface RecentWaterTestDto extends WaterTestDto {
  waterSourceName: string;
  waterSourceCode: string;
}

export interface WaterListResponse {
  items: WaterSourceDto[];
  recentTests: RecentWaterTestDto[];
  summary: {
    sources: number;
    unsafe: number;
    linkedHouseholds: number;
    recentHouseholdTimelineEntries: number;
  };
}

export interface WaterTestResult {
  test: WaterTestDto;
  idempotent: boolean;
}

export type WaterActor = Pick<
  AuthUser,
  "id" | "role" | "status" | "stateCode" | "districtCode" | "blockCode" | "gpCode" | "villageCode" | "assignedVillageCodes"
>;
