-- PostgreSQL 15+ compatibility target derived from db/schema.ts (Drizzle MySQL/TiDB schema)
-- Validation status: executed by migration.test.ts using an isolated PostgreSQL engine.
-- The deployed runtime adapter remains MySQL/TiDB; moving the application requires adapter changes.

-- Enum types
CREATE TYPE location_level AS ENUM ('state', 'district', 'block', 'gp', 'village');
CREATE TYPE facility_kind AS ENUM ('PHC', 'CHC', 'district_hospital');
CREATE TYPE user_role AS ENUM ('super_admin', 'district_officer', 'block_officer', 'panchayat_officer', 'doctor', 'asha', 'teacher', 'citizen');
CREATE TYPE user_status AS ENUM ('active', 'pending', 'rejected', 'suspended');
CREATE TYPE otp_channel AS ENUM ('email', 'phone');
CREATE TYPE water_source_kind AS ENUM ('tube_well', 'piped_supply', 'open_well', 'standpost');
CREATE TYPE water_source_status AS ENUM ('safe', 'unsafe', 'untested');
CREATE TYPE sex_type AS ENUM ('female', 'male', 'other');
CREATE TYPE data_rights_kind AS ENUM ('export', 'deletion');
CREATE TYPE data_rights_status AS ENUM ('requested', 'review', 'completed', 'rejected');
CREATE TYPE anc_recipient AS ENUM ('mother', 'family_contact', 'asha');
CREATE TYPE anc_status AS ENUM ('scheduled', 'sent', 'cancelled');
CREATE TYPE nutrition_classification AS ENUM ('SAM', 'MAM', 'normal', 'at_risk');
CREATE TYPE triage_level AS ENUM ('routine', 'priority', 'urgent');
CREATE TYPE referral_status AS ENUM ('open', 'accepted', 'closed', 'cancelled');
CREATE TYPE file_purpose AS ENUM ('telemed', 'complaint', 'lesson_pack', 'support', 'prescription');
CREATE TYPE telemed_status AS ENUM ('awaiting_doctor', 'advice_received', 'closed');
CREATE TYPE complaint_status AS ENUM ('open', 'in_progress', 'resolved');
CREATE TYPE incident_kind AS ENUM ('sos', 'anonymous_report');
CREATE TYPE incident_status AS ENUM ('new', 'acknowledged', 'resolved');
CREATE TYPE restricted_role AS ENUM ('panchayat_officer', 'district_officer', 'super_admin');
CREATE TYPE outbox_status AS ENUM ('pending', 'processing', 'processed', 'dead_letter');
CREATE TYPE severity AS ENUM ('info', 'ok', 'attention', 'urgent');
CREATE TYPE notification_channel AS ENUM ('in_app', 'email', 'sms', 'ivr');
CREATE TYPE notification_status AS ENUM ('queued', 'sent', 'failed', 'unconfigured');
CREATE TYPE ticket_status AS ENUM ('open', 'assigned', 'resolved');
CREATE TYPE review_status AS ENUM ('reviewed', 'review_needed', 'machine_translated');
CREATE TYPE job_status AS ENUM ('running', 'completed', 'failed');
CREATE TYPE pregnancy_status AS ENUM ('active', 'delivered', 'closed');

-- Reusable trigger function for updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP(3);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Table: locations
CREATE TABLE locations (
    id VARCHAR(36) PRIMARY KEY,
    code VARCHAR(20) NOT NULL,
    name_en VARCHAR(180) NOT NULL,
    name_or VARCHAR(180),
    level location_level NOT NULL,
    parent_code VARCHAR(20),
    transliteration_reviewed BOOLEAN NOT NULL DEFAULT false,
    hierarchy_reviewed BOOLEAN NOT NULL DEFAULT true,
    source_note TEXT,
    source_version VARCHAR(80) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: facilities
CREATE TABLE facilities (
    id VARCHAR(36) PRIMARY KEY,
    code VARCHAR(32) NOT NULL,
    name_en VARCHAR(180) NOT NULL,
    name_or VARCHAR(180),
    kind facility_kind NOT NULL,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: schools
CREATE TABLE schools (
    id VARCHAR(36) PRIMARY KEY,
    code VARCHAR(32) NOT NULL,
    name_en VARCHAR(180) NOT NULL,
    name_or VARCHAR(180),
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: users
CREATE TABLE users (
    id VARCHAR(36) PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(320),
    phone VARCHAR(20),
    password_hash TEXT,
    role user_role NOT NULL,
    status user_status NOT NULL DEFAULT 'active',
    facility_id VARCHAR(36),
    school_id VARCHAR(36),
    household_id VARCHAR(36),
    last_active_at TIMESTAMP(3) WITH TIME ZONE,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: sessions
CREATE TABLE sessions (
    id VARCHAR(36) PRIMARY KEY,
    token_hash VARCHAR(64) NOT NULL,
    user_id VARCHAR(36) NOT NULL,
    expires_at TIMESTAMP(3) WITH TIME ZONE NOT NULL,
    last_seen_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: otp_challenges
CREATE TABLE otp_challenges (
    id VARCHAR(36) PRIMARY KEY,
    identifier_hash VARCHAR(64) NOT NULL,
    channel otp_channel NOT NULL,
    code_hash VARCHAR(128) NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMP(3) WITH TIME ZONE NOT NULL,
    resend_after TIMESTAMP(3) WITH TIME ZONE NOT NULL,
    consumed_at TIMESTAMP(3) WITH TIME ZONE,
    request_ip_hash VARCHAR(64),
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: auth_rate_limits
CREATE TABLE auth_rate_limits (
    id VARCHAR(36) PRIMARY KEY,
    bucket_key_hash VARCHAR(64) NOT NULL,
    action VARCHAR(40) NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    window_started_at TIMESTAMP(3) WITH TIME ZONE NOT NULL,
    blocked_until TIMESTAMP(3) WITH TIME ZONE,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: staff_requests
CREATE TABLE staff_requests (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    requested_role VARCHAR(32) NOT NULL,
    reason TEXT,
    reviewed_by VARCHAR(36),
    reviewed_at TIMESTAMP(3) WITH TIME ZONE,
    review_note TEXT,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: households
CREATE TABLE households (
    id VARCHAR(36) PRIMARY KEY,
    code VARCHAR(40) NOT NULL,
    head_name VARCHAR(120) NOT NULL,
    phone_encrypted TEXT,
    preferred_language VARCHAR(12) NOT NULL DEFAULT 'or',
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    consent_at TIMESTAMP(3) WITH TIME ZONE NOT NULL,
    consent_purpose TEXT NOT NULL,
    created_by VARCHAR(36) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: household_members
CREATE TABLE household_members (
    id VARCHAR(36) PRIMARY KEY,
    household_id VARCHAR(36) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    sex sex_type NOT NULL,
    relation VARCHAR(32) NOT NULL,
    date_of_birth DATE NOT NULL,
    skills_json JSONB NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: user_village_assignments
CREATE TABLE user_village_assignments (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    assigned_by VARCHAR(36) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: data_rights_requests
CREATE TABLE data_rights_requests (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    household_id VARCHAR(36),
    kind data_rights_kind NOT NULL,
    status data_rights_status NOT NULL DEFAULT 'requested',
    reason TEXT,
    completed_at TIMESTAMP(3) WITH TIME ZONE,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: water_sources
CREATE TABLE water_sources (
    id VARCHAR(36) PRIMARY KEY,
    code VARCHAR(32) NOT NULL,
    name_en VARCHAR(180) NOT NULL,
    name_or VARCHAR(180),
    kind water_source_kind NOT NULL,
    status water_source_status NOT NULL DEFAULT 'untested',
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: household_water_sources
CREATE TABLE household_water_sources (
    id VARCHAR(36) PRIMARY KEY,
    household_id VARCHAR(36) NOT NULL,
    water_source_id VARCHAR(36) NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT true,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: water_tests
CREATE TABLE water_tests (
    id VARCHAR(36) PRIMARY KEY,
    water_source_id VARCHAR(36) NOT NULL,
    tested_by VARCHAR(36) NOT NULL,
    tested_at TIMESTAMP(3) WITH TIME ZONE NOT NULL,
    ph NUMERIC(4, 2) NOT NULL,
    tds_mg_l NUMERIC(10, 2) NOT NULL,
    fluoride_mg_l NUMERIC(8, 3) NOT NULL,
    arsenic_mg_l NUMERIC(8, 4) NOT NULL,
    iron_mg_l NUMERIC(8, 3) NOT NULL,
    ecoli_cfu_100ml INTEGER NOT NULL,
    passed BOOLEAN NOT NULL,
    failures_json JSONB NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: pregnancies
CREATE TABLE pregnancies (
    id VARCHAR(36) PRIMARY KEY,
    member_id VARCHAR(36) NOT NULL,
    household_id VARCHAR(36) NOT NULL,
    lmp DATE NOT NULL,
    expected_delivery DATE NOT NULL,
    high_risk BOOLEAN NOT NULL DEFAULT false,
    risk_reasons_json JSONB NOT NULL,
    family_contact_encrypted TEXT,
    status pregnancy_status NOT NULL DEFAULT 'active',
    registered_by VARCHAR(36) NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: anc_reminders
CREATE TABLE anc_reminders (
    id VARCHAR(36) PRIMARY KEY,
    pregnancy_id VARCHAR(36) NOT NULL,
    due_at TIMESTAMP(3) WITH TIME ZONE NOT NULL,
    recipient anc_recipient NOT NULL,
    status anc_status NOT NULL DEFAULT 'scheduled',
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: nutrition_screenings
CREATE TABLE nutrition_screenings (
    id VARCHAR(36) PRIMARY KEY,
    member_id VARCHAR(36) NOT NULL,
    household_id VARCHAR(36) NOT NULL,
    measured_at TIMESTAMP(3) WITH TIME ZONE NOT NULL,
    weight_kg NUMERIC(5, 2) NOT NULL,
    height_cm NUMERIC(5, 2) NOT NULL,
    muac_cm NUMERIC(4, 1),
    weight_for_height_z NUMERIC(5, 2),
    height_for_age_z NUMERIC(5, 2),
    classification nutrition_classification NOT NULL,
    reasons_json JSONB NOT NULL,
    recorded_by VARCHAR(36) NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: screenings
CREATE TABLE screenings (
    id VARCHAR(36) PRIMARY KEY,
    member_id VARCHAR(36) NOT NULL,
    household_id VARCHAR(36) NOT NULL,
    symptoms_json JSONB NOT NULL,
    vitals_json JSONB NOT NULL,
    triage triage_level NOT NULL,
    reasons_json JSONB NOT NULL,
    recorded_by VARCHAR(36) NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: referrals
CREATE TABLE referrals (
    id VARCHAR(36) PRIMARY KEY,
    household_id VARCHAR(36) NOT NULL,
    member_id VARCHAR(36) NOT NULL,
    facility_id VARCHAR(36) NOT NULL,
    source_type VARCHAR(40) NOT NULL,
    source_id VARCHAR(36) NOT NULL,
    reason TEXT NOT NULL,
    status referral_status NOT NULL DEFAULT 'open',
    assigned_doctor_id VARCHAR(36),
    closed_at TIMESTAMP(3) WITH TIME ZONE,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: stored_files
CREATE TABLE stored_files (
    id VARCHAR(36) PRIMARY KEY,
    storage_key VARCHAR(600) NOT NULL,
    owner_user_id VARCHAR(36) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(120) NOT NULL,
    size_bytes BIGINT NOT NULL,
    purpose file_purpose NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: telemed_cases
CREATE TABLE telemed_cases (
    id VARCHAR(36) PRIMARY KEY,
    household_id VARCHAR(36) NOT NULL,
    member_id VARCHAR(36) NOT NULL,
    facility_id VARCHAR(36) NOT NULL,
    chief_complaint TEXT NOT NULL,
    vitals_json JSONB NOT NULL,
    status telemed_status NOT NULL DEFAULT 'awaiting_doctor',
    created_by VARCHAR(36) NOT NULL,
    assigned_doctor_id VARCHAR(36),
    idempotency_key VARCHAR(100) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: telemed_messages
CREATE TABLE telemed_messages (
    id VARCHAR(36) PRIMARY KEY,
    case_id VARCHAR(36) NOT NULL,
    sender_user_id VARCHAR(36) NOT NULL,
    body TEXT NOT NULL,
    prescription_file_id VARCHAR(36),
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: complaints
CREATE TABLE complaints (
    id VARCHAR(36) PRIMARY KEY,
    household_id VARCHAR(36),
    category VARCHAR(80) NOT NULL,
    description TEXT NOT NULL,
    landmark TEXT,
    status complaint_status NOT NULL DEFAULT 'open',
    sla_due_at TIMESTAMP(3) WITH TIME ZONE NOT NULL,
    resolved_at TIMESTAMP(3) WITH TIME ZONE,
    before_photo_file_id VARCHAR(36),
    after_photo_file_id VARCHAR(36),
    created_by VARCHAR(36) NOT NULL,
    resolved_by VARCHAR(36),
    idempotency_key VARCHAR(100) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: students
CREATE TABLE students (
    id VARCHAR(36) PRIMARY KEY,
    school_id VARCHAR(36) NOT NULL,
    household_id VARCHAR(36),
    full_name VARCHAR(120) NOT NULL,
    grade INTEGER NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: attendance
CREATE TABLE attendance (
    id VARCHAR(36) PRIMARY KEY,
    student_id VARCHAR(36) NOT NULL,
    school_id VARCHAR(36) NOT NULL,
    attendance_date DATE NOT NULL,
    present BOOLEAN NOT NULL,
    marked_by VARCHAR(36) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: learning_checks
CREATE TABLE learning_checks (
    id VARCHAR(36) PRIMARY KEY,
    student_id VARCHAR(36) NOT NULL,
    assessed_by VARCHAR(36) NOT NULL,
    reading_level INTEGER NOT NULL,
    numeracy_level INTEGER NOT NULL,
    notes TEXT,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: lesson_packs
CREATE TABLE lesson_packs (
    id VARCHAR(36) PRIMARY KEY,
    school_id VARCHAR(36) NOT NULL,
    file_id VARCHAR(36) NOT NULL,
    title VARCHAR(180) NOT NULL,
    language VARCHAR(12) NOT NULL,
    grade INTEGER NOT NULL,
    uploaded_by VARCHAR(36) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: skill_passports
CREATE TABLE skill_passports (
    id VARCHAR(36) PRIMARY KEY,
    member_id VARCHAR(36) NOT NULL,
    household_id VARCHAR(36) NOT NULL,
    skills_json JSONB NOT NULL,
    certifications_json JSONB NOT NULL,
    updated_by VARCHAR(36) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: safety_incidents
CREATE TABLE safety_incidents (
    id VARCHAR(36) PRIMARY KEY,
    household_id VARCHAR(36),
    kind incident_kind NOT NULL,
    encrypted_details TEXT NOT NULL,
    encryption_key_id VARCHAR(80) NOT NULL,
    latitude_encrypted TEXT,
    longitude_encrypted TEXT,
    status incident_status NOT NULL DEFAULT 'new',
    restricted_to_role restricted_role NOT NULL,
    idempotency_key VARCHAR(100) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: vulnerable_registry
CREATE TABLE vulnerable_registry (
    id VARCHAR(36) PRIMARY KEY,
    household_id VARCHAR(36) NOT NULL,
    member_id VARCHAR(36),
    vulnerability VARCHAR(60) NOT NULL,
    subject_key VARCHAR(80) NOT NULL,
    source_event_id VARCHAR(36),
    active BOOLEAN NOT NULL DEFAULT true,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: outbox
CREATE TABLE outbox (
    id VARCHAR(36) PRIMARY KEY,
    event_type VARCHAR(80) NOT NULL,
    aggregate_type VARCHAR(50) NOT NULL,
    aggregate_id VARCHAR(36) NOT NULL,
    household_id VARCHAR(36),
    payload_json JSONB NOT NULL,
    status outbox_status NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    available_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    locked_at TIMESTAMP(3) WITH TIME ZONE,
    processed_at TIMESTAMP(3) WITH TIME ZONE,
    last_error TEXT,
    idempotency_key VARCHAR(120) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: event_deliveries
CREATE TABLE event_deliveries (
    id VARCHAR(36) PRIMARY KEY,
    event_id VARCHAR(36) NOT NULL,
    handler VARCHAR(100) NOT NULL,
    delivered_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: household_timeline
CREATE TABLE household_timeline (
    id VARCHAR(36) PRIMARY KEY,
    household_id VARCHAR(36) NOT NULL,
    event_id VARCHAR(36) NOT NULL,
    event_type VARCHAR(80) NOT NULL,
    title_key VARCHAR(120) NOT NULL,
    detail_key VARCHAR(120) NOT NULL,
    payload_json JSONB NOT NULL,
    severity severity NOT NULL,
    occurred_at TIMESTAMP(3) WITH TIME ZONE NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: alerts
CREATE TABLE alerts (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36),
    household_id VARCHAR(36),
    title_key VARCHAR(120) NOT NULL,
    detail_key VARCHAR(120) NOT NULL,
    payload_json JSONB NOT NULL,
    severity severity NOT NULL,
    read_at TIMESTAMP(3) WITH TIME ZONE,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: notifications
CREATE TABLE notifications (
    id VARCHAR(36) PRIMARY KEY,
    event_id VARCHAR(36),
    recipient_user_id VARCHAR(36),
    household_id VARCHAR(36),
    channel notification_channel NOT NULL,
    language VARCHAR(12) NOT NULL,
    subject_key VARCHAR(120) NOT NULL,
    body_key VARCHAR(120) NOT NULL,
    payload_json JSONB NOT NULL,
    status notification_status NOT NULL DEFAULT 'queued',
    provider_message_id VARCHAR(160),
    failure_reason TEXT,
    sent_at TIMESTAMP(3) WITH TIME ZONE,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: dashboard_rollups
CREATE TABLE dashboard_rollups (
    id VARCHAR(36) PRIMARY KEY,
    location_level location_level NOT NULL,
    location_code VARCHAR(20) NOT NULL,
    window_days INTEGER NOT NULL,
    metrics_json JSONB NOT NULL,
    refreshed_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: support_tickets
CREATE TABLE support_tickets (
    id VARCHAR(36) PRIMARY KEY,
    requester_user_id VARCHAR(36) NOT NULL,
    assigned_to_user_id VARCHAR(36),
    category VARCHAR(80) NOT NULL,
    description TEXT NOT NULL,
    page VARCHAR(180),
    screenshot_file_id VARCHAR(36),
    status ticket_status NOT NULL DEFAULT 'open',
    resolved_at TIMESTAMP(3) WITH TIME ZONE,
    idempotency_key VARCHAR(100) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: audit_logs
CREATE TABLE audit_logs (
    id VARCHAR(36) PRIMARY KEY,
    actor_user_id VARCHAR(36),
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(80) NOT NULL,
    resource_id VARCHAR(36),
    metadata_json JSONB,
    ip_hash VARCHAR(64),
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: translation_entries
CREATE TABLE translation_entries (
    id VARCHAR(36) PRIMARY KEY,
    language VARCHAR(12) NOT NULL,
    translation_key VARCHAR(180) NOT NULL,
    value TEXT NOT NULL,
    review_status review_status NOT NULL,
    updated_by VARCHAR(36),
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: content_entries
CREATE TABLE content_entries (
    id VARCHAR(36) PRIMARY KEY,
    content_key VARCHAR(120) NOT NULL,
    language VARCHAR(12) NOT NULL,
    body TEXT NOT NULL,
    published BOOLEAN NOT NULL DEFAULT false,
    updated_by VARCHAR(36) NOT NULL,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: job_runs
CREATE TABLE job_runs (
    id VARCHAR(36) PRIMARY KEY,
    job_name VARCHAR(80) NOT NULL,
    status job_status NOT NULL,
    started_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    finished_at TIMESTAMP(3) WITH TIME ZONE,
    processed_count INTEGER NOT NULL DEFAULT 0,
    error TEXT,
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Table: app_settings
CREATE TABLE app_settings (
    key VARCHAR(80) PRIMARY KEY,
    value_json JSONB NOT NULL,
    updated_by VARCHAR(36),
    state_code VARCHAR(12) NOT NULL DEFAULT '21',
    district_code VARCHAR(12),
    block_code VARCHAR(12),
    gp_code VARCHAR(12),
    village_code VARCHAR(12),
    created_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at TIMESTAMP(3) WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
);

-- Unique constraints
ALTER TABLE facilities ADD CONSTRAINT facilities_code_unique UNIQUE (code);
ALTER TABLE schools ADD CONSTRAINT schools_code_unique UNIQUE (code);
ALTER TABLE users ADD CONSTRAINT user_email_unique UNIQUE (email);
ALTER TABLE users ADD CONSTRAINT user_phone_unique UNIQUE (phone);
ALTER TABLE sessions ADD CONSTRAINT sessions_token_hash_unique UNIQUE (token_hash);
ALTER TABLE auth_rate_limits ADD CONSTRAINT auth_rate_bucket_unique UNIQUE (bucket_key_hash, action);
ALTER TABLE households ADD CONSTRAINT households_code_unique UNIQUE (code);
ALTER TABLE user_village_assignments ADD CONSTRAINT user_village_unique UNIQUE (user_id, village_code);
ALTER TABLE water_sources ADD CONSTRAINT water_sources_code_unique UNIQUE (code);
ALTER TABLE household_water_sources ADD CONSTRAINT household_source_unique UNIQUE (household_id, water_source_id);
ALTER TABLE water_tests ADD CONSTRAINT water_tests_idempotency_key_unique UNIQUE (idempotency_key);
ALTER TABLE pregnancies ADD CONSTRAINT pregnancies_idempotency_key_unique UNIQUE (idempotency_key);
ALTER TABLE nutrition_screenings ADD CONSTRAINT nutrition_screenings_idempotency_key_unique UNIQUE (idempotency_key);
ALTER TABLE screenings ADD CONSTRAINT screenings_idempotency_key_unique UNIQUE (idempotency_key);
ALTER TABLE stored_files ADD CONSTRAINT stored_files_storage_key_unique UNIQUE (storage_key);
ALTER TABLE telemed_cases ADD CONSTRAINT telemed_cases_idempotency_key_unique UNIQUE (idempotency_key);
ALTER TABLE complaints ADD CONSTRAINT complaints_idempotency_key_unique UNIQUE (idempotency_key);
ALTER TABLE attendance ADD CONSTRAINT attendance_student_date_unique UNIQUE (student_id, attendance_date);
ALTER TABLE safety_incidents ADD CONSTRAINT safety_incidents_idempotency_key_unique UNIQUE (idempotency_key);
ALTER TABLE vulnerable_registry ADD CONSTRAINT vulnerability_subject_unique UNIQUE (subject_key, vulnerability);
ALTER TABLE outbox ADD CONSTRAINT outbox_idempotency_key_unique UNIQUE (idempotency_key);
ALTER TABLE event_deliveries ADD CONSTRAINT event_handler_unique UNIQUE (event_id, handler);
ALTER TABLE household_timeline ADD CONSTRAINT timeline_event_unique UNIQUE (event_id, household_id);
ALTER TABLE support_tickets ADD CONSTRAINT support_tickets_idempotency_key_unique UNIQUE (idempotency_key);
ALTER TABLE translation_entries ADD CONSTRAINT translation_language_key_unique UNIQUE (language, translation_key);
ALTER TABLE content_entries ADD CONSTRAINT content_entries_content_key_unique UNIQUE (content_key);
ALTER TABLE locations ADD CONSTRAINT location_level_code_unique UNIQUE (level, code);
ALTER TABLE dashboard_rollups ADD CONSTRAINT dashboard_rollup_unique UNIQUE (location_level, location_code, window_days);

-- Foreign keys
ALTER TABLE sessions ADD CONSTRAINT sessions_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE staff_requests ADD CONSTRAINT staff_requests_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE household_members ADD CONSTRAINT household_members_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE;
ALTER TABLE user_village_assignments ADD CONSTRAINT user_village_assignments_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE data_rights_requests ADD CONSTRAINT data_rights_requests_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES users(id);
ALTER TABLE household_water_sources ADD CONSTRAINT household_water_sources_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE;
ALTER TABLE household_water_sources ADD CONSTRAINT household_water_sources_water_source_id_water_sources_id_fk FOREIGN KEY (water_source_id) REFERENCES water_sources(id) ON DELETE CASCADE;
ALTER TABLE water_tests ADD CONSTRAINT water_tests_water_source_id_water_sources_id_fk FOREIGN KEY (water_source_id) REFERENCES water_sources(id);
ALTER TABLE pregnancies ADD CONSTRAINT pregnancies_member_id_household_members_id_fk FOREIGN KEY (member_id) REFERENCES household_members(id);
ALTER TABLE pregnancies ADD CONSTRAINT pregnancies_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id);
ALTER TABLE anc_reminders ADD CONSTRAINT anc_reminders_pregnancy_id_pregnancies_id_fk FOREIGN KEY (pregnancy_id) REFERENCES pregnancies(id) ON DELETE CASCADE;
ALTER TABLE nutrition_screenings ADD CONSTRAINT nutrition_screenings_member_id_household_members_id_fk FOREIGN KEY (member_id) REFERENCES household_members(id);
ALTER TABLE nutrition_screenings ADD CONSTRAINT nutrition_screenings_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id);
ALTER TABLE screenings ADD CONSTRAINT screenings_member_id_household_members_id_fk FOREIGN KEY (member_id) REFERENCES household_members(id);
ALTER TABLE screenings ADD CONSTRAINT screenings_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id);
ALTER TABLE referrals ADD CONSTRAINT referrals_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id);
ALTER TABLE referrals ADD CONSTRAINT referrals_member_id_household_members_id_fk FOREIGN KEY (member_id) REFERENCES household_members(id);
ALTER TABLE referrals ADD CONSTRAINT referrals_facility_id_facilities_id_fk FOREIGN KEY (facility_id) REFERENCES facilities(id);
ALTER TABLE stored_files ADD CONSTRAINT stored_files_owner_user_id_users_id_fk FOREIGN KEY (owner_user_id) REFERENCES users(id);
ALTER TABLE telemed_cases ADD CONSTRAINT telemed_cases_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id);
ALTER TABLE telemed_cases ADD CONSTRAINT telemed_cases_member_id_household_members_id_fk FOREIGN KEY (member_id) REFERENCES household_members(id);
ALTER TABLE telemed_cases ADD CONSTRAINT telemed_cases_facility_id_facilities_id_fk FOREIGN KEY (facility_id) REFERENCES facilities(id);
ALTER TABLE telemed_messages ADD CONSTRAINT telemed_messages_case_id_telemed_cases_id_fk FOREIGN KEY (case_id) REFERENCES telemed_cases(id) ON DELETE CASCADE;
ALTER TABLE telemed_messages ADD CONSTRAINT telemed_messages_sender_user_id_users_id_fk FOREIGN KEY (sender_user_id) REFERENCES users(id);
ALTER TABLE complaints ADD CONSTRAINT complaints_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id);
ALTER TABLE students ADD CONSTRAINT students_school_id_schools_id_fk FOREIGN KEY (school_id) REFERENCES schools(id);
ALTER TABLE students ADD CONSTRAINT students_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id);
ALTER TABLE attendance ADD CONSTRAINT attendance_student_id_students_id_fk FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE;
ALTER TABLE attendance ADD CONSTRAINT attendance_school_id_schools_id_fk FOREIGN KEY (school_id) REFERENCES schools(id);
ALTER TABLE learning_checks ADD CONSTRAINT learning_checks_student_id_students_id_fk FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE;
ALTER TABLE lesson_packs ADD CONSTRAINT lesson_packs_school_id_schools_id_fk FOREIGN KEY (school_id) REFERENCES schools(id);
ALTER TABLE lesson_packs ADD CONSTRAINT lesson_packs_file_id_stored_files_id_fk FOREIGN KEY (file_id) REFERENCES stored_files(id);
ALTER TABLE skill_passports ADD CONSTRAINT skill_passports_member_id_household_members_id_fk FOREIGN KEY (member_id) REFERENCES household_members(id);
ALTER TABLE skill_passports ADD CONSTRAINT skill_passports_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id);
ALTER TABLE event_deliveries ADD CONSTRAINT event_deliveries_event_id_outbox_id_fk FOREIGN KEY (event_id) REFERENCES outbox(id) ON DELETE CASCADE;
ALTER TABLE household_timeline ADD CONSTRAINT household_timeline_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id) ON DELETE CASCADE;
ALTER TABLE household_timeline ADD CONSTRAINT household_timeline_event_id_outbox_id_fk FOREIGN KEY (event_id) REFERENCES outbox(id);
ALTER TABLE support_tickets ADD CONSTRAINT support_tickets_requester_user_id_users_id_fk FOREIGN KEY (requester_user_id) REFERENCES users(id);
ALTER TABLE vulnerable_registry ADD CONSTRAINT vulnerable_registry_household_id_households_id_fk FOREIGN KEY (household_id) REFERENCES households(id);
ALTER TABLE vulnerable_registry ADD CONSTRAINT vulnerable_registry_member_id_household_members_id_fk FOREIGN KEY (member_id) REFERENCES household_members(id);

-- Indexes
CREATE INDEX location_search_idx ON locations (name_en);
CREATE INDEX location_children_idx ON locations (level, parent_code);
CREATE INDEX complaint_queue_idx ON complaints (gp_code, status, sla_due_at);
CREATE INDEX member_household_idx ON household_members (household_id);
CREATE INDEX member_birth_idx ON household_members (date_of_birth);
CREATE INDEX location_idx_household_members ON household_members (district_code, block_code, gp_code, village_code);
CREATE INDEX timeline_household_date_idx ON household_timeline (household_id, occurred_at);
CREATE INDEX water_link_source_idx ON household_water_sources (water_source_id);
CREATE INDEX location_idx_household_water_sources ON household_water_sources (district_code, block_code, gp_code, village_code);
CREATE INDEX household_village_name_idx ON households (village_code, head_name);
CREATE INDEX location_idx_households ON households (district_code, block_code, gp_code, village_code);
CREATE INDEX notification_queue_idx ON notifications (status, created_at);
CREATE INDEX otp_identifier_idx ON otp_challenges (identifier_hash, channel, created_at);
CREATE INDEX outbox_processing_idx ON outbox (status, available_at);
CREATE INDEX pregnancy_household_status_idx ON pregnancies (household_id, status);
CREATE INDEX safety_status_idx ON safety_incidents (status, created_at);
CREATE INDEX session_user_idx ON sessions (user_id, expires_at);
CREATE INDEX file_owner_idx ON stored_files (owner_user_id, purpose);
CREATE INDEX student_school_grade_idx ON students (school_id, grade);
CREATE INDEX telemed_queue_idx ON telemed_cases (facility_id, status, created_at);
CREATE INDEX location_idx_user_village_assignments ON user_village_assignments (district_code, block_code, gp_code, village_code);
CREATE INDEX user_role_status_idx ON users (role, status);
CREATE INDEX location_idx_users ON users (district_code, block_code, gp_code, village_code);
CREATE INDEX vulnerability_active_idx ON vulnerable_registry (village_code, active);
CREATE INDEX vulnerability_member_idx ON vulnerable_registry (member_id);
CREATE INDEX location_idx_water_sources ON water_sources (district_code, block_code, gp_code, village_code);
CREATE INDEX water_test_source_date_idx ON water_tests (water_source_id, tested_at);
CREATE INDEX audit_actor_date_idx ON audit_logs (actor_user_id, created_at);

-- Updated-at triggers (matching MySQL $onUpdate behaviour)
CREATE TRIGGER trg_locations_set_updated_at BEFORE UPDATE ON locations FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_facilities_set_updated_at BEFORE UPDATE ON facilities FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_schools_set_updated_at BEFORE UPDATE ON schools FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_users_set_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_auth_rate_limits_set_updated_at BEFORE UPDATE ON auth_rate_limits FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_staff_requests_set_updated_at BEFORE UPDATE ON staff_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_households_set_updated_at BEFORE UPDATE ON households FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_household_members_set_updated_at BEFORE UPDATE ON household_members FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_data_rights_requests_set_updated_at BEFORE UPDATE ON data_rights_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_water_sources_set_updated_at BEFORE UPDATE ON water_sources FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_pregnancies_set_updated_at BEFORE UPDATE ON pregnancies FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_anc_reminders_set_updated_at BEFORE UPDATE ON anc_reminders FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_referrals_set_updated_at BEFORE UPDATE ON referrals FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_telemed_cases_set_updated_at BEFORE UPDATE ON telemed_cases FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_complaints_set_updated_at BEFORE UPDATE ON complaints FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_students_set_updated_at BEFORE UPDATE ON students FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_attendance_set_updated_at BEFORE UPDATE ON attendance FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_skill_passports_set_updated_at BEFORE UPDATE ON skill_passports FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_safety_incidents_set_updated_at BEFORE UPDATE ON safety_incidents FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_vulnerable_registry_set_updated_at BEFORE UPDATE ON vulnerable_registry FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_notifications_set_updated_at BEFORE UPDATE ON notifications FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_support_tickets_set_updated_at BEFORE UPDATE ON support_tickets FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_translation_entries_set_updated_at BEFORE UPDATE ON translation_entries FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_content_entries_set_updated_at BEFORE UPDATE ON content_entries FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_app_settings_set_updated_at BEFORE UPDATE ON app_settings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
