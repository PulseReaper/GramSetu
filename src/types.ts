export type Role =
  | 'super_admin'
  | 'district_officer'
  | 'block_officer'
  | 'panchayat_officer'
  | 'doctor'
  | 'asha'
  | 'teacher'
  | 'citizen'

export type ModuleKey =
  | 'health'
  | 'maternal'
  | 'telemed'
  | 'sanitation'
  | 'water'
  | 'nutrition'
  | 'education'
  | 'skills'
  | 'safety'
  | 'disaster'

export type Severity = 'info' | 'ok' | 'attention' | 'urgent'

export interface LocationCodes {
  stateCode: '21'
  districtCode: string
  district: string
  blockCode: string
  block: string
  gpCode: string
  gp: string
  villageCode: string
  village: string
}

export interface PregnancyRecord {
  lmp: string
  highRisk: boolean
  reasons: string[]
  familyContact: string
}

export interface NutritionRecord {
  status: 'SAM' | 'MAM' | 'Normal'
  weightKg: number
  heightCm: number
  muacCm: number
}

export interface HouseholdMember {
  id: string
  name: string
  age: number
  sex: 'female' | 'male' | 'other'
  relation: string
  vulnerabilities: string[]
  pregnancy?: PregnancyRecord
  nutrition?: NutritionRecord
  skills: string[]
}

export interface Household {
  id: string
  code: string
  headName: string
  phone: string
  language: string
  location: LocationCodes
  members: HouseholdMember[]
  waterSourceIds: string[]
  coordinates: [number, number]
  updatedAt: string
}

export type DomainEventType =
  | 'PregnancyRegistered'
  | 'ChildClassifiedSAM'
  | 'ChildClassifiedMAM'
  | 'WaterTestFailed'
  | 'WaterTestPassed'
  | 'SOSTriggered'
  | 'ComplaintFiled'
  | 'ReferralCreated'
  | 'DisasterAlertIssued'
  | 'TelemedicinePacketSent'
  | 'SupportTicketCreated'
  | 'HouseholdRegistered'

export interface TimelineEvent {
  id: string
  householdId?: string
  type: DomainEventType
  module: ModuleKey | 'support' | 'admin'
  title: string
  detail: string
  occurredAt: string
  actor: string
  severity: Severity
  linkedRecordIds: string[]
  idempotencyKey: string
}

export interface WaterReadings {
  ph: number
  tds: number
  fluoride: number
  arsenic: number
  iron: number
  ecoli: number
}

export interface WaterSource {
  id: string
  name: string
  type: 'Tube well' | 'Piped supply' | 'Open well' | 'Standpost'
  location: LocationCodes
  linkedHouseholdIds: string[]
  status: 'safe' | 'unsafe' | 'untested'
  lastTested: string
  readings: WaterReadings
}

export interface AlertItem {
  id: string
  householdId?: string
  title: string
  detail: string
  module: ModuleKey | 'support' | 'admin'
  severity: Severity
  createdAt: string
  read: boolean
  channel: 'in-app' | 'SMS demo' | 'IVR demo'
}

export interface OutboxItem {
  id: string
  event: TimelineEvent
  status: 'queued' | 'processing' | 'delivered' | 'failed'
  attempts: number
  createdAt: string
}

export interface TelemedicineCase {
  id: string
  householdId: string
  memberId: string
  chiefComplaint: string
  vitals: string
  status: 'Queued offline' | 'Awaiting doctor' | 'Advice received'
  createdAt: string
  attachmentNames: string[]
  doctorReply?: string
}

export interface Complaint {
  id: string
  householdId?: string
  category: string
  description: string
  village: string
  status: 'Open' | 'In progress' | 'Resolved'
  createdAt: string
  slaHours: number
  photoName?: string
  resolutionPhotoName?: string
}

export interface SupportTicket {
  id: string
  category: string
  description: string
  page: string
  status: 'Open' | 'Assigned' | 'Resolved'
  createdAt: string
  requester: string
}

export interface AuditEntry {
  id: string
  actor: string
  action: string
  target: string
  location: string
  createdAt: string
}

export interface DemoAccount {
  role: Role
  name: string
  email: string
  password: string
  location: string
}

export interface AppData {
  households: Household[]
  waterSources: WaterSource[]
  events: TimelineEvent[]
  alerts: AlertItem[]
  outbox: OutboxItem[]
  telemedicineCases: TelemedicineCase[]
  complaints: Complaint[]
  tickets: SupportTicket[]
  audit: AuditEntry[]
}
