import {
  bigint,
  boolean,
  date,
  decimal,
  double,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

const id = () => varchar("id", { length: 36 });
const createdAt = () => timestamp("created_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`);
const updatedAt = () => timestamp("updated_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`).$onUpdate(() => new Date());

const scope = () => ({
  stateCode: varchar("state_code", { length: 12 }).notNull().default("21"),
  districtCode: varchar("district_code", { length: 12 }),
  blockCode: varchar("block_code", { length: 12 }),
  gpCode: varchar("gp_code", { length: 12 }),
  villageCode: varchar("village_code", { length: 12 }),
});

const scopeIndexes = (table: Record<string, unknown>) => ({
  locationIdx: index("location_idx").on(
    table.districtCode as never,
    table.blockCode as never,
    table.gpCode as never,
    table.villageCode as never,
  ),
});

export const locations = mysqlTable(
  "locations",
  {
    id: id().primaryKey(),
    code: varchar("code", { length: 20 }).notNull(),
    nameEn: varchar("name_en", { length: 180 }).notNull(),
    nameOr: varchar("name_or", { length: 180 }),
    level: mysqlEnum("level", ["state", "district", "block", "gp", "village"]).notNull(),
    parentCode: varchar("parent_code", { length: 20 }),
    transliterationReviewed: boolean("transliteration_reviewed").notNull().default(false),
    hierarchyReviewed: boolean("hierarchy_reviewed").notNull().default(true),
    sourceNote: text("source_note"),
    sourceVersion: varchar("source_version", { length: 80 }).notNull(),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({
    levelCodeUnique: uniqueIndex("location_level_code_unique").on(table.level, table.code),
    childrenIdx: index("location_children_idx").on(table.level, table.parentCode),
    searchIdx: index("location_search_idx").on(table.nameEn),
  }),
);

export const facilities = mysqlTable("facilities", {
  id: id().primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  nameEn: varchar("name_en", { length: 180 }).notNull(),
  nameOr: varchar("name_or", { length: 180 }),
  kind: mysqlEnum("kind", ["PHC", "CHC", "district_hospital"]).notNull(),
  latitude: double("latitude"),
  longitude: double("longitude"),
  ...scope(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const schools = mysqlTable("schools", {
  id: id().primaryKey(),
  code: varchar("code", { length: 32 }).notNull().unique(),
  nameEn: varchar("name_en", { length: 180 }).notNull(),
  nameOr: varchar("name_or", { length: 180 }),
  ...scope(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const users = mysqlTable(
  "users",
  {
    id: id().primaryKey(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 20 }),
    passwordHash: text("password_hash"),
    role: mysqlEnum("role", [
      "super_admin",
      "district_officer",
      "block_officer",
      "panchayat_officer",
      "doctor",
      "asha",
      "teacher",
      "citizen",
    ]).notNull(),
    status: mysqlEnum("status", ["active", "pending", "rejected", "suspended"]).notNull().default("active"),
    facilityId: varchar("facility_id", { length: 36 }),
    schoolId: varchar("school_id", { length: 36 }),
    householdId: varchar("household_id", { length: 36 }),
    contactVerifiedAt: timestamp("contact_verified_at", { fsp: 3 }),
    consentAt: timestamp("consent_at", { fsp: 3 }),
    consentPurpose: text("consent_purpose"),
    lastActiveAt: timestamp("last_active_at", { fsp: 3 }),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({
    emailUnique: uniqueIndex("user_email_unique").on(table.email),
    phoneUnique: uniqueIndex("user_phone_unique").on(table.phone),
    roleStatusIdx: index("user_role_status_idx").on(table.role, table.status),
    ...scopeIndexes(table),
  }),
);

export const sessions = mysqlTable(
  "sessions",
  {
    id: id().primaryKey(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    userId: varchar("user_id", { length: 36 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { fsp: 3 }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    ...scope(),
    createdAt: createdAt(),
  },
  (table) => ({ userIdx: index("session_user_idx").on(table.userId, table.expiresAt) }),
);

export const otpChallenges = mysqlTable(
  "otp_challenges",
  {
    id: id().primaryKey(),
    userId: varchar("user_id", { length: 36 }).references(() => users.id, { onDelete: "cascade" }),
    identifierHash: varchar("identifier_hash", { length: 64 }).notNull(),
    channel: mysqlEnum("channel", ["email", "phone"]).notNull(),
    purpose: mysqlEnum("purpose", ["login", "sign_up"]).notNull().default("login"),
    codeHash: varchar("code_hash", { length: 128 }).notNull(),
    attempts: int("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { fsp: 3 }).notNull(),
    resendAfter: timestamp("resend_after", { fsp: 3 }).notNull(),
    consumedAt: timestamp("consumed_at", { fsp: 3 }),
    requestIpHash: varchar("request_ip_hash", { length: 64 }),
    ...scope(),
    createdAt: createdAt(),
  },
  (table) => ({ identifierIdx: index("otp_identifier_idx").on(table.identifierHash, table.channel, table.createdAt) }),
);

export const authRateLimits = mysqlTable(
  "auth_rate_limits",
  {
    id: id().primaryKey(),
    bucketKeyHash: varchar("bucket_key_hash", { length: 64 }).notNull(),
    action: varchar("action", { length: 40 }).notNull(),
    attempts: int("attempts").notNull().default(0),
    windowStartedAt: timestamp("window_started_at", { fsp: 3 }).notNull(),
    blockedUntil: timestamp("blocked_until", { fsp: 3 }),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({ bucketUnique: uniqueIndex("auth_rate_bucket_unique").on(table.bucketKeyHash, table.action) }),
);

export const staffRequests = mysqlTable("staff_requests", {
  id: id().primaryKey(),
  userId: varchar("user_id", { length: 36 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  requestedRole: varchar("requested_role", { length: 32 }).notNull(),
  reason: text("reason"),
  reviewedBy: varchar("reviewed_by", { length: 36 }),
  reviewedAt: timestamp("reviewed_at", { fsp: 3 }),
  reviewNote: text("review_note"),
  ...scope(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const households = mysqlTable(
  "households",
  {
    id: id().primaryKey(),
    code: varchar("code", { length: 40 }).notNull().unique(),
    headName: varchar("head_name", { length: 120 }).notNull(),
    phoneEncrypted: text("phone_encrypted"),
    preferredLanguage: varchar("preferred_language", { length: 12 }).notNull().default("or"),
    latitude: double("latitude"),
    longitude: double("longitude"),
    consentAt: timestamp("consent_at", { fsp: 3 }).notNull(),
    consentPurpose: text("consent_purpose").notNull(),
    createdBy: varchar("created_by", { length: 36 }).notNull(),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({
    villageNameIdx: index("household_village_name_idx").on(table.villageCode, table.headName),
    ...scopeIndexes(table),
  }),
);

export const householdMembers = mysqlTable(
  "household_members",
  {
    id: id().primaryKey(),
    householdId: varchar("household_id", { length: 36 }).notNull().references(() => households.id, { onDelete: "cascade" }),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    sex: mysqlEnum("sex", ["female", "male", "other"]).notNull(),
    relation: varchar("relation", { length: 32 }).notNull(),
    dateOfBirth: date("date_of_birth").notNull(),
    skillsJson: json("skills_json").$type<string[]>().notNull(),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({
    householdIdx: index("member_household_idx").on(table.householdId),
    birthIdx: index("member_birth_idx").on(table.dateOfBirth),
    ...scopeIndexes(table),
  }),
);

export const userVillageAssignments = mysqlTable(
  "user_village_assignments",
  {
    id: id().primaryKey(),
    userId: varchar("user_id", { length: 36 }).notNull().references(() => users.id, { onDelete: "cascade" }),
    assignedBy: varchar("assigned_by", { length: 36 }).notNull(),
    ...scope(),
    createdAt: createdAt(),
  },
  (table) => ({
    userVillageUnique: uniqueIndex("user_village_unique").on(table.userId, table.villageCode),
    ...scopeIndexes(table),
  }),
);

export const dataRightsRequests = mysqlTable("data_rights_requests", {
  id: id().primaryKey(),
  userId: varchar("user_id", { length: 36 }).notNull().references(() => users.id),
  householdId: varchar("household_id", { length: 36 }),
  kind: mysqlEnum("kind", ["export", "deletion"]).notNull(),
  status: mysqlEnum("status", ["requested", "review", "completed", "rejected"]).notNull().default("requested"),
  reason: text("reason"),
  completedAt: timestamp("completed_at", { fsp: 3 }),
  ...scope(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const waterSources = mysqlTable(
  "water_sources",
  {
    id: id().primaryKey(),
    code: varchar("code", { length: 32 }).notNull().unique(),
    nameEn: varchar("name_en", { length: 180 }).notNull(),
    nameOr: varchar("name_or", { length: 180 }),
    kind: mysqlEnum("kind", ["tube_well", "piped_supply", "open_well", "standpost"]).notNull(),
    status: mysqlEnum("status", ["safe", "unsafe", "untested"]).notNull().default("untested"),
    latitude: double("latitude"),
    longitude: double("longitude"),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => scopeIndexes(table),
);

export const householdWaterSources = mysqlTable(
  "household_water_sources",
  {
    id: id().primaryKey(),
    householdId: varchar("household_id", { length: 36 }).notNull().references(() => households.id, { onDelete: "cascade" }),
    waterSourceId: varchar("water_source_id", { length: 36 }).notNull().references(() => waterSources.id, { onDelete: "cascade" }),
    isPrimary: boolean("is_primary").notNull().default(true),
    ...scope(),
    createdAt: createdAt(),
  },
  (table) => ({
    householdSourceUnique: uniqueIndex("household_source_unique").on(table.householdId, table.waterSourceId),
    sourceIdx: index("water_link_source_idx").on(table.waterSourceId),
    ...scopeIndexes(table),
  }),
);

export const waterTests = mysqlTable(
  "water_tests",
  {
    id: id().primaryKey(),
    waterSourceId: varchar("water_source_id", { length: 36 }).notNull().references(() => waterSources.id),
    testedBy: varchar("tested_by", { length: 36 }).notNull(),
    testedAt: timestamp("tested_at", { fsp: 3 }).notNull(),
    ph: decimal("ph", { precision: 4, scale: 2 }).notNull(),
    tdsMgL: decimal("tds_mg_l", { precision: 10, scale: 2 }).notNull(),
    fluorideMgL: decimal("fluoride_mg_l", { precision: 8, scale: 3 }).notNull(),
    arsenicMgL: decimal("arsenic_mg_l", { precision: 8, scale: 4 }).notNull(),
    ironMgL: decimal("iron_mg_l", { precision: 8, scale: 3 }).notNull(),
    ecoliCfu100ml: int("ecoli_cfu_100ml").notNull(),
    passed: boolean("passed").notNull(),
    failuresJson: json("failures_json").$type<string[]>().notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull().unique(),
    ...scope(),
    createdAt: createdAt(),
  },
  (table) => ({ sourceDateIdx: index("water_test_source_date_idx").on(table.waterSourceId, table.testedAt) }),
);

export const pregnancies = mysqlTable(
  "pregnancies",
  {
    id: id().primaryKey(),
    memberId: varchar("member_id", { length: 36 }).notNull().references(() => householdMembers.id),
    householdId: varchar("household_id", { length: 36 }).notNull().references(() => households.id),
    lmp: date("lmp").notNull(),
    expectedDelivery: date("expected_delivery").notNull(),
    highRisk: boolean("high_risk").notNull().default(false),
    riskReasonsJson: json("risk_reasons_json").$type<string[]>().notNull(),
    familyContactEncrypted: text("family_contact_encrypted"),
    status: mysqlEnum("status", ["active", "delivered", "closed"]).notNull().default("active"),
    registeredBy: varchar("registered_by", { length: 36 }).notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull().unique(),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({ householdStatusIdx: index("pregnancy_household_status_idx").on(table.householdId, table.status) }),
);

export const ancReminders = mysqlTable("anc_reminders", {
  id: id().primaryKey(),
  pregnancyId: varchar("pregnancy_id", { length: 36 }).notNull().references(() => pregnancies.id, { onDelete: "cascade" }),
  dueAt: timestamp("due_at", { fsp: 3 }).notNull(),
  recipient: mysqlEnum("recipient", ["mother", "family_contact", "asha"]).notNull(),
  status: mysqlEnum("status", ["scheduled", "sent", "cancelled"]).notNull().default("scheduled"),
  ...scope(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => ({
  reminderUnique: uniqueIndex("anc_reminder_unique").on(table.pregnancyId, table.dueAt, table.recipient),
}));

export const nutritionScreenings = mysqlTable("nutrition_screenings", {
  id: id().primaryKey(),
  memberId: varchar("member_id", { length: 36 }).notNull().references(() => householdMembers.id),
  householdId: varchar("household_id", { length: 36 }).notNull().references(() => households.id),
  measuredAt: timestamp("measured_at", { fsp: 3 }).notNull(),
  weightKg: decimal("weight_kg", { precision: 5, scale: 2 }).notNull(),
  heightCm: decimal("height_cm", { precision: 5, scale: 2 }).notNull(),
  muacCm: decimal("muac_cm", { precision: 4, scale: 1 }),
  weightForHeightZ: decimal("weight_for_height_z", { precision: 5, scale: 2 }),
  heightForAgeZ: decimal("height_for_age_z", { precision: 5, scale: 2 }),
  classification: mysqlEnum("classification", ["SAM", "MAM", "normal", "at_risk"]).notNull(),
  reasonsJson: json("reasons_json").$type<string[]>().notNull(),
  recordedBy: varchar("recorded_by", { length: 36 }).notNull(),
  idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull().unique(),
  ...scope(),
  createdAt: createdAt(),
});

export const screenings = mysqlTable("screenings", {
  id: id().primaryKey(),
  memberId: varchar("member_id", { length: 36 }).notNull().references(() => householdMembers.id),
  householdId: varchar("household_id", { length: 36 }).notNull().references(() => households.id),
  symptomsJson: json("symptoms_json").$type<string[]>().notNull(),
  vitalsJson: json("vitals_json").$type<Record<string, number>>().notNull(),
  triage: mysqlEnum("triage", ["routine", "priority", "urgent"]).notNull(),
  reasonsJson: json("reasons_json").$type<string[]>().notNull(),
  recordedBy: varchar("recorded_by", { length: 36 }).notNull(),
  idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull().unique(),
  ...scope(),
  createdAt: createdAt(),
});

export const referrals = mysqlTable("referrals", {
  id: id().primaryKey(),
  householdId: varchar("household_id", { length: 36 }).notNull().references(() => households.id),
  memberId: varchar("member_id", { length: 36 }).notNull().references(() => householdMembers.id),
  facilityId: varchar("facility_id", { length: 36 }).notNull().references(() => facilities.id),
  sourceType: varchar("source_type", { length: 40 }).notNull(),
  sourceId: varchar("source_id", { length: 36 }).notNull(),
  reason: text("reason").notNull(),
  status: mysqlEnum("status", ["open", "accepted", "closed", "cancelled"]).notNull().default("open"),
  assignedDoctorId: varchar("assigned_doctor_id", { length: 36 }),
  closedAt: timestamp("closed_at", { fsp: 3 }),
  ...scope(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => ({
  sourceUnique: uniqueIndex("referral_source_unique").on(table.sourceType, table.sourceId),
}));

export const storedFiles = mysqlTable(
  "stored_files",
  {
    id: id().primaryKey(),
    storageKey: varchar("storage_key", { length: 600 }).notNull().unique(),
    ownerUserId: varchar("owner_user_id", { length: 36 }).notNull().references(() => users.id),
    originalName: varchar("original_name", { length: 255 }).notNull(),
    contentType: varchar("content_type", { length: 120 }).notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    purpose: mysqlEnum("purpose", ["telemed", "complaint", "lesson_pack", "support", "prescription"]).notNull(),
    ...scope(),
    createdAt: createdAt(),
  },
  (table) => ({ ownerIdx: index("file_owner_idx").on(table.ownerUserId, table.purpose) }),
);

export const telemedCases = mysqlTable(
  "telemed_cases",
  {
    id: id().primaryKey(),
    householdId: varchar("household_id", { length: 36 }).notNull().references(() => households.id),
    memberId: varchar("member_id", { length: 36 }).notNull().references(() => householdMembers.id),
    facilityId: varchar("facility_id", { length: 36 }).notNull().references(() => facilities.id),
    chiefComplaint: text("chief_complaint").notNull(),
    vitalsJson: json("vitals_json").$type<Record<string, string>>().notNull(),
    callbackRequested: boolean("callback_requested").notNull().default(false),
    status: mysqlEnum("status", ["awaiting_doctor", "advice_received", "closed"]).notNull().default("awaiting_doctor"),
    createdBy: varchar("created_by", { length: 36 }).notNull(),
    assignedDoctorId: varchar("assigned_doctor_id", { length: 36 }),
    idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull().unique(),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({ queueIdx: index("telemed_queue_idx").on(table.facilityId, table.status, table.createdAt) }),
);

export const telemedMessages = mysqlTable("telemed_messages", {
  id: id().primaryKey(),
  caseId: varchar("case_id", { length: 36 }).notNull().references(() => telemedCases.id, { onDelete: "cascade" }),
  senderUserId: varchar("sender_user_id", { length: 36 }).notNull().references(() => users.id),
  body: text("body").notNull(),
  prescriptionFileId: varchar("prescription_file_id", { length: 36 }),
  idempotencyKey: varchar("idempotency_key", { length: 100 }).unique(),
  ...scope(),
  createdAt: createdAt(),
});

export const complaints = mysqlTable(
  "complaints",
  {
    id: id().primaryKey(),
    householdId: varchar("household_id", { length: 36 }).references(() => households.id),
    category: varchar("category", { length: 80 }).notNull(),
    description: text("description").notNull(),
    landmark: text("landmark"),
    status: mysqlEnum("status", ["open", "in_progress", "resolved"]).notNull().default("open"),
    slaDueAt: timestamp("sla_due_at", { fsp: 3 }).notNull(),
    resolvedAt: timestamp("resolved_at", { fsp: 3 }),
    beforePhotoFileId: varchar("before_photo_file_id", { length: 36 }),
    afterPhotoFileId: varchar("after_photo_file_id", { length: 36 }),
    createdBy: varchar("created_by", { length: 36 }).notNull(),
    resolvedBy: varchar("resolved_by", { length: 36 }),
    idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull().unique(),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({ queueIdx: index("complaint_queue_idx").on(table.gpCode, table.status, table.slaDueAt) }),
);

export const students = mysqlTable(
  "students",
  {
    id: id().primaryKey(),
    schoolId: varchar("school_id", { length: 36 }).notNull().references(() => schools.id),
    householdId: varchar("household_id", { length: 36 }).references(() => households.id),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    grade: int("grade").notNull(),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({ schoolGradeIdx: index("student_school_grade_idx").on(table.schoolId, table.grade) }),
);

export const attendance = mysqlTable(
  "attendance",
  {
    id: id().primaryKey(),
    studentId: varchar("student_id", { length: 36 }).notNull().references(() => students.id, { onDelete: "cascade" }),
    schoolId: varchar("school_id", { length: 36 }).notNull().references(() => schools.id),
    attendanceDate: date("attendance_date").notNull(),
    present: boolean("present").notNull(),
    markedBy: varchar("marked_by", { length: 36 }).notNull(),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({ studentDateUnique: uniqueIndex("attendance_student_date_unique").on(table.studentId, table.attendanceDate) }),
);

export const learningChecks = mysqlTable("learning_checks", {
  id: id().primaryKey(),
  studentId: varchar("student_id", { length: 36 }).notNull().references(() => students.id, { onDelete: "cascade" }),
  assessedBy: varchar("assessed_by", { length: 36 }).notNull(),
  readingLevel: int("reading_level").notNull(),
  numeracyLevel: int("numeracy_level").notNull(),
  notes: text("notes"),
  ...scope(),
  createdAt: createdAt(),
});

export const lessonPacks = mysqlTable("lesson_packs", {
  id: id().primaryKey(),
  schoolId: varchar("school_id", { length: 36 }).notNull().references(() => schools.id),
  fileId: varchar("file_id", { length: 36 }).notNull().references(() => storedFiles.id),
  title: varchar("title", { length: 180 }).notNull(),
  language: varchar("language", { length: 12 }).notNull(),
  grade: int("grade").notNull(),
  uploadedBy: varchar("uploaded_by", { length: 36 }).notNull(),
  ...scope(),
  createdAt: createdAt(),
});

export const skillPassports = mysqlTable("skill_passports", {
  id: id().primaryKey(),
  memberId: varchar("member_id", { length: 36 }).notNull().references(() => householdMembers.id),
  householdId: varchar("household_id", { length: 36 }).notNull().references(() => households.id),
  skillsJson: json("skills_json").$type<string[]>().notNull(),
  certificationsJson: json("certifications_json").$type<string[]>().notNull(),
  updatedBy: varchar("updated_by", { length: 36 }).notNull(),
  ...scope(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const safetyIncidents = mysqlTable(
  "safety_incidents",
  {
    id: id().primaryKey(),
    householdId: varchar("household_id", { length: 36 }),
    kind: mysqlEnum("kind", ["sos", "anonymous_report"]).notNull(),
    encryptedDetails: text("encrypted_details").notNull(),
    encryptionKeyId: varchar("encryption_key_id", { length: 80 }).notNull(),
    latitudeEncrypted: text("latitude_encrypted"),
    longitudeEncrypted: text("longitude_encrypted"),
    status: mysqlEnum("status", ["new", "acknowledged", "resolved"]).notNull().default("new"),
    restrictedToRole: mysqlEnum("restricted_to_role", ["panchayat_officer", "district_officer", "super_admin"]).notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull().unique(),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({ statusIdx: index("safety_status_idx").on(table.status, table.createdAt) }),
);

export const vulnerableRegistry = mysqlTable(
  "vulnerable_registry",
  {
    id: id().primaryKey(),
    householdId: varchar("household_id", { length: 36 }).notNull().references(() => households.id),
    memberId: varchar("member_id", { length: 36 }).references(() => householdMembers.id),
    vulnerability: varchar("vulnerability", { length: 60 }).notNull(),
    subjectKey: varchar("subject_key", { length: 80 }).notNull(),
    sourceEventId: varchar("source_event_id", { length: 36 }),
    active: boolean("active").notNull().default(true),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({
    subjectVulnerabilityUnique: uniqueIndex("vulnerability_subject_unique").on(table.subjectKey, table.vulnerability),
    memberIdx: index("vulnerability_member_idx").on(table.memberId),
    activeIdx: index("vulnerability_active_idx").on(table.villageCode, table.active),
  }),
);

export const outbox = mysqlTable(
  "outbox",
  {
    id: id().primaryKey(),
    eventType: varchar("event_type", { length: 80 }).notNull(),
    aggregateType: varchar("aggregate_type", { length: 50 }).notNull(),
    aggregateId: varchar("aggregate_id", { length: 36 }).notNull(),
    householdId: varchar("household_id", { length: 36 }),
    payloadJson: json("payload_json").$type<Record<string, unknown>>().notNull(),
    status: mysqlEnum("status", ["pending", "processing", "processed", "dead_letter"]).notNull().default("pending"),
    attempts: int("attempts").notNull().default(0),
    availableAt: timestamp("available_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    lockedAt: timestamp("locked_at", { fsp: 3 }),
    processedAt: timestamp("processed_at", { fsp: 3 }),
    lastError: text("last_error"),
    idempotencyKey: varchar("idempotency_key", { length: 120 }).notNull().unique(),
    ...scope(),
    createdAt: createdAt(),
  },
  (table) => ({ processingIdx: index("outbox_processing_idx").on(table.status, table.availableAt) }),
);

export const eventDeliveries = mysqlTable(
  "event_deliveries",
  {
    id: id().primaryKey(),
    eventId: varchar("event_id", { length: 36 }).notNull().references(() => outbox.id, { onDelete: "cascade" }),
    handler: varchar("handler", { length: 100 }).notNull(),
    deliveredAt: timestamp("delivered_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    ...scope(),
    createdAt: createdAt(),
  },
  (table) => ({ eventHandlerUnique: uniqueIndex("event_handler_unique").on(table.eventId, table.handler) }),
);

export const householdTimeline = mysqlTable(
  "household_timeline",
  {
    id: id().primaryKey(),
    householdId: varchar("household_id", { length: 36 }).notNull().references(() => households.id, { onDelete: "cascade" }),
    eventId: varchar("event_id", { length: 36 }).notNull().references(() => outbox.id),
    eventType: varchar("event_type", { length: 80 }).notNull(),
    titleKey: varchar("title_key", { length: 120 }).notNull(),
    detailKey: varchar("detail_key", { length: 120 }).notNull(),
    payloadJson: json("payload_json").$type<Record<string, unknown>>().notNull(),
    severity: mysqlEnum("severity", ["info", "ok", "attention", "urgent"]).notNull(),
    occurredAt: timestamp("occurred_at", { fsp: 3 }).notNull(),
    ...scope(),
    createdAt: createdAt(),
  },
  (table) => ({
    eventUnique: uniqueIndex("timeline_event_unique").on(table.eventId, table.householdId),
    householdDateIdx: index("timeline_household_date_idx").on(table.householdId, table.occurredAt),
  }),
);

export const alerts = mysqlTable("alerts", {
  id: id().primaryKey(),
  userId: varchar("user_id", { length: 36 }),
  householdId: varchar("household_id", { length: 36 }),
  titleKey: varchar("title_key", { length: 120 }).notNull(),
  detailKey: varchar("detail_key", { length: 120 }).notNull(),
  payloadJson: json("payload_json").$type<Record<string, unknown>>().notNull(),
  severity: mysqlEnum("severity", ["info", "ok", "attention", "urgent"]).notNull(),
  readAt: timestamp("read_at", { fsp: 3 }),
  ...scope(),
  createdAt: createdAt(),
});

export const notifications = mysqlTable(
  "notifications",
  {
    id: id().primaryKey(),
    eventId: varchar("event_id", { length: 36 }),
    recipientUserId: varchar("recipient_user_id", { length: 36 }),
    householdId: varchar("household_id", { length: 36 }),
    channel: mysqlEnum("channel", ["in_app", "email", "sms", "ivr"]).notNull(),
    language: varchar("language", { length: 12 }).notNull(),
    subjectKey: varchar("subject_key", { length: 120 }).notNull(),
    bodyKey: varchar("body_key", { length: 120 }).notNull(),
    payloadJson: json("payload_json").$type<Record<string, unknown>>().notNull(),
    status: mysqlEnum("status", ["queued", "sent", "failed", "unconfigured"]).notNull().default("queued"),
    providerMessageId: varchar("provider_message_id", { length: 160 }),
    failureReason: text("failure_reason"),
    sentAt: timestamp("sent_at", { fsp: 3 }),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({ queueIdx: index("notification_queue_idx").on(table.status, table.createdAt) }),
);

export const dashboardRollups = mysqlTable(
  "dashboard_rollups",
  {
    id: id().primaryKey(),
    locationLevel: mysqlEnum("location_level", ["state", "district", "block", "gp", "village"]).notNull(),
    locationCode: varchar("location_code", { length: 20 }).notNull(),
    windowDays: int("window_days").notNull(),
    metricsJson: json("metrics_json").$type<Record<string, number>>().notNull(),
    refreshedAt: timestamp("refreshed_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
    ...scope(),
    createdAt: createdAt(),
  },
  (table) => ({
    rollupUnique: uniqueIndex("dashboard_rollup_unique").on(
      table.locationLevel,
      table.locationCode,
      table.windowDays,
    ),
  }),
);

export const supportTickets = mysqlTable("support_tickets", {
  id: id().primaryKey(),
  requesterUserId: varchar("requester_user_id", { length: 36 }).notNull().references(() => users.id),
  assignedToUserId: varchar("assigned_to_user_id", { length: 36 }),
  category: varchar("category", { length: 80 }).notNull(),
  description: text("description").notNull(),
  page: varchar("page", { length: 180 }),
  screenshotFileId: varchar("screenshot_file_id", { length: 36 }),
  status: mysqlEnum("status", ["open", "assigned", "resolved"]).notNull().default("open"),
  resolvedAt: timestamp("resolved_at", { fsp: 3 }),
  idempotencyKey: varchar("idempotency_key", { length: 100 }).notNull().unique(),
  ...scope(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: id().primaryKey(),
    actorUserId: varchar("actor_user_id", { length: 36 }),
    action: varchar("action", { length: 100 }).notNull(),
    resourceType: varchar("resource_type", { length: 80 }).notNull(),
    resourceId: varchar("resource_id", { length: 36 }),
    metadataJson: json("metadata_json").$type<Record<string, unknown>>(),
    ipHash: varchar("ip_hash", { length: 64 }),
    ...scope(),
    createdAt: createdAt(),
  },
  (table) => ({ actorDateIdx: index("audit_actor_date_idx").on(table.actorUserId, table.createdAt) }),
);

export const translationEntries = mysqlTable(
  "translation_entries",
  {
    id: id().primaryKey(),
    language: varchar("language", { length: 12 }).notNull(),
    translationKey: varchar("translation_key", { length: 180 }).notNull(),
    value: text("value").notNull(),
    reviewStatus: mysqlEnum("review_status", ["reviewed", "review_needed", "machine_translated"]).notNull(),
    updatedBy: varchar("updated_by", { length: 36 }),
    ...scope(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => ({ languageKeyUnique: uniqueIndex("translation_language_key_unique").on(table.language, table.translationKey) }),
);

export const contentEntries = mysqlTable("content_entries", {
  id: id().primaryKey(),
  contentKey: varchar("content_key", { length: 120 }).notNull().unique(),
  language: varchar("language", { length: 12 }).notNull(),
  body: text("body").notNull(),
  published: boolean("published").notNull().default(false),
  updatedBy: varchar("updated_by", { length: 36 }).notNull(),
  ...scope(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const jobRuns = mysqlTable("job_runs", {
  id: id().primaryKey(),
  jobName: varchar("job_name", { length: 80 }).notNull(),
  status: mysqlEnum("status", ["running", "completed", "failed"]).notNull(),
  startedAt: timestamp("started_at", { fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  finishedAt: timestamp("finished_at", { fsp: 3 }),
  processedCount: int("processed_count").notNull().default(0),
  error: text("error"),
  ...scope(),
  createdAt: createdAt(),
});

export const appSettings = mysqlTable("app_settings", {
  key: varchar("key", { length: 80 }).primaryKey(),
  valueJson: json("value_json").$type<unknown>().notNull(),
  updatedBy: varchar("updated_by", { length: 36 }),
  ...scope(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
