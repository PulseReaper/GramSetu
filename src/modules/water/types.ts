import type { ApiLocation } from '@contracts/api'
import type { WaterReadings } from '../../types'

export interface CreateWaterTestForm {
  waterSourceId: string
  readings: WaterReadings
  idempotencyKey: string
}

export interface WaterTest {
  id: string
  waterSourceId: string
  testedBy: string
  testedAt: string
  readings: WaterReadings
  passed: boolean
  failures: string[]
  idempotencyKey: string
  outbox: {
    id: string
    eventType: 'WaterTestFailed' | 'WaterTestPassed'
    status: 'pending' | 'processing' | 'processed' | 'dead_letter'
    linkedHouseholdCount: number
    householdTimelineEntries: number
  } | null
}

export interface WaterSourceItem {
  id: string
  code: string
  name: string
  kind: 'tube_well' | 'piped_supply' | 'open_well' | 'standpost'
  type: 'Tube well' | 'Piped supply' | 'Open well' | 'Standpost'
  status: 'safe' | 'unsafe' | 'untested'
  location: ApiLocation
  linkedHouseholdCount: number
  linkedHouseholds: Array<{ id: string; headName: string }>
  canTest: boolean
  latestTest: WaterTest | null
}

export interface RecentWaterTest extends WaterTest {
  waterSourceName: string
  waterSourceCode: string
}

export interface WaterListResponse {
  items: WaterSourceItem[]
  recentTests: RecentWaterTest[]
  summary: {
    sources: number
    unsafe: number
    linkedHouseholds: number
    recentHouseholdTimelineEntries: number
  }
}

export interface WaterTestResult {
  test: WaterTest
  idempotent: boolean
}
