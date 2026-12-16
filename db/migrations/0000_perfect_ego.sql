CREATE TABLE `alerts` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36),
	`household_id` varchar(36),
	`title_key` varchar(120) NOT NULL,
	`detail_key` varchar(120) NOT NULL,
	`payload_json` json NOT NULL,
	`severity` enum('info','ok','attention','urgent') NOT NULL,
	`read_at` timestamp(3),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `alerts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `anc_reminders` (
	`id` varchar(36) NOT NULL,
	`pregnancy_id` varchar(36) NOT NULL,
	`due_at` timestamp(3) NOT NULL,
	`recipient` enum('mother','family_contact','asha') NOT NULL,
	`status` enum('scheduled','sent','cancelled') NOT NULL DEFAULT 'scheduled',
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `anc_reminders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `app_settings` (
	`key` varchar(80) NOT NULL,
	`value_json` json NOT NULL,
	`updated_by` varchar(36),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `app_settings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `attendance` (
	`id` varchar(36) NOT NULL,
	`student_id` varchar(36) NOT NULL,
	`school_id` varchar(36) NOT NULL,
	`attendance_date` date NOT NULL,
	`present` boolean NOT NULL,
	`marked_by` varchar(36) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `attendance_id` PRIMARY KEY(`id`),
	CONSTRAINT `attendance_student_date_unique` UNIQUE(`student_id`,`attendance_date`)
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` varchar(36) NOT NULL,
	`actor_user_id` varchar(36),
	`action` varchar(100) NOT NULL,
	`resource_type` varchar(80) NOT NULL,
	`resource_id` varchar(36),
	`metadata_json` json,
	`ip_hash` varchar(64),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `auth_rate_limits` (
	`id` varchar(36) NOT NULL,
	`bucket_key_hash` varchar(64) NOT NULL,
	`action` varchar(40) NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`window_started_at` timestamp(3) NOT NULL,
	`blocked_until` timestamp(3),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `auth_rate_limits_id` PRIMARY KEY(`id`),
	CONSTRAINT `auth_rate_bucket_unique` UNIQUE(`bucket_key_hash`,`action`)
);
--> statement-breakpoint
CREATE TABLE `complaints` (
	`id` varchar(36) NOT NULL,
	`household_id` varchar(36),
	`category` varchar(80) NOT NULL,
	`description` text NOT NULL,
	`landmark` text,
	`status` enum('open','in_progress','resolved') NOT NULL DEFAULT 'open',
	`sla_due_at` timestamp(3) NOT NULL,
	`resolved_at` timestamp(3),
	`before_photo_file_id` varchar(36),
	`after_photo_file_id` varchar(36),
	`created_by` varchar(36) NOT NULL,
	`resolved_by` varchar(36),
	`idempotency_key` varchar(100) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `complaints_id` PRIMARY KEY(`id`),
	CONSTRAINT `complaints_idempotency_key_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `content_entries` (
	`id` varchar(36) NOT NULL,
	`content_key` varchar(120) NOT NULL,
	`language` varchar(12) NOT NULL,
	`body` text NOT NULL,
	`published` boolean NOT NULL DEFAULT false,
	`updated_by` varchar(36) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `content_entries_id` PRIMARY KEY(`id`),
	CONSTRAINT `content_entries_content_key_unique` UNIQUE(`content_key`)
);
--> statement-breakpoint
CREATE TABLE `dashboard_rollups` (
	`id` varchar(36) NOT NULL,
	`location_level` enum('state','district','block','gp','village') NOT NULL,
	`location_code` varchar(20) NOT NULL,
	`window_days` int NOT NULL,
	`metrics_json` json NOT NULL,
	`refreshed_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `dashboard_rollups_id` PRIMARY KEY(`id`),
	CONSTRAINT `dashboard_rollup_unique` UNIQUE(`location_level`,`location_code`,`window_days`)
);
--> statement-breakpoint
CREATE TABLE `data_rights_requests` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`household_id` varchar(36),
	`kind` enum('export','deletion') NOT NULL,
	`status` enum('requested','review','completed','rejected') NOT NULL DEFAULT 'requested',
	`reason` text,
	`completed_at` timestamp(3),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `data_rights_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `event_deliveries` (
	`id` varchar(36) NOT NULL,
	`event_id` varchar(36) NOT NULL,
	`handler` varchar(100) NOT NULL,
	`delivered_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `event_deliveries_id` PRIMARY KEY(`id`),
	CONSTRAINT `event_handler_unique` UNIQUE(`event_id`,`handler`)
);
--> statement-breakpoint
CREATE TABLE `facilities` (
	`id` varchar(36) NOT NULL,
	`code` varchar(32) NOT NULL,
	`name_en` varchar(180) NOT NULL,
	`name_or` varchar(180),
	`kind` enum('PHC','CHC','district_hospital') NOT NULL,
	`latitude` double,
	`longitude` double,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `facilities_id` PRIMARY KEY(`id`),
	CONSTRAINT `facilities_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `household_members` (
	`id` varchar(36) NOT NULL,
	`household_id` varchar(36) NOT NULL,
	`full_name` varchar(120) NOT NULL,
	`sex` enum('female','male','other') NOT NULL,
	`relation` varchar(32) NOT NULL,
	`date_of_birth` date NOT NULL,
	`skills_json` json NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `household_members_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `household_timeline` (
	`id` varchar(36) NOT NULL,
	`household_id` varchar(36) NOT NULL,
	`event_id` varchar(36) NOT NULL,
	`event_type` varchar(80) NOT NULL,
	`title_key` varchar(120) NOT NULL,
	`detail_key` varchar(120) NOT NULL,
	`payload_json` json NOT NULL,
	`severity` enum('info','ok','attention','urgent') NOT NULL,
	`occurred_at` timestamp(3) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `household_timeline_id` PRIMARY KEY(`id`),
	CONSTRAINT `timeline_event_unique` UNIQUE(`event_id`,`household_id`)
);
--> statement-breakpoint
CREATE TABLE `household_water_sources` (
	`id` varchar(36) NOT NULL,
	`household_id` varchar(36) NOT NULL,
	`water_source_id` varchar(36) NOT NULL,
	`is_primary` boolean NOT NULL DEFAULT true,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `household_water_sources_id` PRIMARY KEY(`id`),
	CONSTRAINT `household_source_unique` UNIQUE(`household_id`,`water_source_id`)
);
--> statement-breakpoint
CREATE TABLE `households` (
	`id` varchar(36) NOT NULL,
	`code` varchar(40) NOT NULL,
	`head_name` varchar(120) NOT NULL,
	`phone_encrypted` text,
	`preferred_language` varchar(12) NOT NULL DEFAULT 'or',
	`latitude` double,
	`longitude` double,
	`consent_at` timestamp(3) NOT NULL,
	`consent_purpose` text NOT NULL,
	`created_by` varchar(36) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `households_id` PRIMARY KEY(`id`),
	CONSTRAINT `households_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `job_runs` (
	`id` varchar(36) NOT NULL,
	`job_name` varchar(80) NOT NULL,
	`status` enum('running','completed','failed') NOT NULL,
	`started_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`finished_at` timestamp(3),
	`processed_count` int NOT NULL DEFAULT 0,
	`error` text,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `job_runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `learning_checks` (
	`id` varchar(36) NOT NULL,
	`student_id` varchar(36) NOT NULL,
	`assessed_by` varchar(36) NOT NULL,
	`reading_level` int NOT NULL,
	`numeracy_level` int NOT NULL,
	`notes` text,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `learning_checks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `lesson_packs` (
	`id` varchar(36) NOT NULL,
	`school_id` varchar(36) NOT NULL,
	`file_id` varchar(36) NOT NULL,
	`title` varchar(180) NOT NULL,
	`language` varchar(12) NOT NULL,
	`grade` int NOT NULL,
	`uploaded_by` varchar(36) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `lesson_packs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `locations` (
	`id` varchar(36) NOT NULL,
	`code` varchar(20) NOT NULL,
	`name_en` varchar(180) NOT NULL,
	`name_or` varchar(180),
	`level` enum('state','district','block','gp','village') NOT NULL,
	`parent_code` varchar(20),
	`transliteration_reviewed` boolean NOT NULL DEFAULT false,
	`hierarchy_reviewed` boolean NOT NULL DEFAULT true,
	`source_note` text,
	`source_version` varchar(80) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `locations_id` PRIMARY KEY(`id`),
	CONSTRAINT `location_level_code_unique` UNIQUE(`level`,`code`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` varchar(36) NOT NULL,
	`event_id` varchar(36),
	`recipient_user_id` varchar(36),
	`household_id` varchar(36),
	`channel` enum('in_app','email','sms','ivr') NOT NULL,
	`language` varchar(12) NOT NULL,
	`subject_key` varchar(120) NOT NULL,
	`body_key` varchar(120) NOT NULL,
	`payload_json` json NOT NULL,
	`status` enum('queued','sent','failed','unconfigured') NOT NULL DEFAULT 'queued',
	`provider_message_id` varchar(160),
	`failure_reason` text,
	`sent_at` timestamp(3),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `nutrition_screenings` (
	`id` varchar(36) NOT NULL,
	`member_id` varchar(36) NOT NULL,
	`household_id` varchar(36) NOT NULL,
	`measured_at` timestamp(3) NOT NULL,
	`weight_kg` decimal(5,2) NOT NULL,
	`height_cm` decimal(5,2) NOT NULL,
	`muac_cm` decimal(4,1),
	`weight_for_height_z` decimal(5,2),
	`height_for_age_z` decimal(5,2),
	`classification` enum('SAM','MAM','normal','at_risk') NOT NULL,
	`reasons_json` json NOT NULL,
	`recorded_by` varchar(36) NOT NULL,
	`idempotency_key` varchar(100) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `nutrition_screenings_id` PRIMARY KEY(`id`),
	CONSTRAINT `nutrition_screenings_idempotency_key_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `otp_challenges` (
	`id` varchar(36) NOT NULL,
	`identifier_hash` varchar(64) NOT NULL,
	`channel` enum('email','phone') NOT NULL,
	`code_hash` varchar(128) NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`expires_at` timestamp(3) NOT NULL,
	`resend_after` timestamp(3) NOT NULL,
	`consumed_at` timestamp(3),
	`request_ip_hash` varchar(64),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `otp_challenges_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `outbox` (
	`id` varchar(36) NOT NULL,
	`event_type` varchar(80) NOT NULL,
	`aggregate_type` varchar(50) NOT NULL,
	`aggregate_id` varchar(36) NOT NULL,
	`household_id` varchar(36),
	`payload_json` json NOT NULL,
	`status` enum('pending','processing','processed','dead_letter') NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`available_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`locked_at` timestamp(3),
	`processed_at` timestamp(3),
	`last_error` text,
	`idempotency_key` varchar(120) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `outbox_id` PRIMARY KEY(`id`),
	CONSTRAINT `outbox_idempotency_key_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `pregnancies` (
	`id` varchar(36) NOT NULL,
	`member_id` varchar(36) NOT NULL,
	`household_id` varchar(36) NOT NULL,
	`lmp` date NOT NULL,
	`expected_delivery` date NOT NULL,
	`high_risk` boolean NOT NULL DEFAULT false,
	`risk_reasons_json` json NOT NULL,
	`family_contact_encrypted` text,
	`status` enum('active','delivered','closed') NOT NULL DEFAULT 'active',
	`registered_by` varchar(36) NOT NULL,
	`idempotency_key` varchar(100) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pregnancies_id` PRIMARY KEY(`id`),
	CONSTRAINT `pregnancies_idempotency_key_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `referrals` (
	`id` varchar(36) NOT NULL,
	`household_id` varchar(36) NOT NULL,
	`member_id` varchar(36) NOT NULL,
	`facility_id` varchar(36) NOT NULL,
	`source_type` varchar(40) NOT NULL,
	`source_id` varchar(36) NOT NULL,
	`reason` text NOT NULL,
	`status` enum('open','accepted','closed','cancelled') NOT NULL DEFAULT 'open',
	`assigned_doctor_id` varchar(36),
	`closed_at` timestamp(3),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `referrals_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `safety_incidents` (
	`id` varchar(36) NOT NULL,
	`household_id` varchar(36),
	`kind` enum('sos','anonymous_report') NOT NULL,
	`encrypted_details` text NOT NULL,
	`encryption_key_id` varchar(80) NOT NULL,
	`latitude_encrypted` text,
	`longitude_encrypted` text,
	`status` enum('new','acknowledged','resolved') NOT NULL DEFAULT 'new',
	`restricted_to_role` enum('panchayat_officer','district_officer','super_admin') NOT NULL,
	`idempotency_key` varchar(100) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `safety_incidents_id` PRIMARY KEY(`id`),
	CONSTRAINT `safety_incidents_idempotency_key_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `schools` (
	`id` varchar(36) NOT NULL,
	`code` varchar(32) NOT NULL,
	`name_en` varchar(180) NOT NULL,
	`name_or` varchar(180),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `schools_id` PRIMARY KEY(`id`),
	CONSTRAINT `schools_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `screenings` (
	`id` varchar(36) NOT NULL,
	`member_id` varchar(36) NOT NULL,
	`household_id` varchar(36) NOT NULL,
	`symptoms_json` json NOT NULL,
	`vitals_json` json NOT NULL,
	`triage` enum('routine','priority','urgent') NOT NULL,
	`reasons_json` json NOT NULL,
	`recorded_by` varchar(36) NOT NULL,
	`idempotency_key` varchar(100) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `screenings_id` PRIMARY KEY(`id`),
	CONSTRAINT `screenings_idempotency_key_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` varchar(36) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`expires_at` timestamp(3) NOT NULL,
	`last_seen_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `sessions_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `skill_passports` (
	`id` varchar(36) NOT NULL,
	`member_id` varchar(36) NOT NULL,
	`household_id` varchar(36) NOT NULL,
	`skills_json` json NOT NULL,
	`certifications_json` json NOT NULL,
	`updated_by` varchar(36) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `skill_passports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `staff_requests` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`requested_role` varchar(32) NOT NULL,
	`reason` text,
	`reviewed_by` varchar(36),
	`reviewed_at` timestamp(3),
	`review_note` text,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `staff_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `stored_files` (
	`id` varchar(36) NOT NULL,
	`storage_key` varchar(600) NOT NULL,
	`owner_user_id` varchar(36) NOT NULL,
	`original_name` varchar(255) NOT NULL,
	`content_type` varchar(120) NOT NULL,
	`size_bytes` bigint NOT NULL,
	`purpose` enum('telemed','complaint','lesson_pack','support','prescription') NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `stored_files_id` PRIMARY KEY(`id`),
	CONSTRAINT `stored_files_storage_key_unique` UNIQUE(`storage_key`)
);
--> statement-breakpoint
CREATE TABLE `students` (
	`id` varchar(36) NOT NULL,
	`school_id` varchar(36) NOT NULL,
	`household_id` varchar(36),
	`full_name` varchar(120) NOT NULL,
	`grade` int NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `students_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `support_tickets` (
	`id` varchar(36) NOT NULL,
	`requester_user_id` varchar(36) NOT NULL,
	`assigned_to_user_id` varchar(36),
	`category` varchar(80) NOT NULL,
	`description` text NOT NULL,
	`page` varchar(180),
	`screenshot_file_id` varchar(36),
	`status` enum('open','assigned','resolved') NOT NULL DEFAULT 'open',
	`resolved_at` timestamp(3),
	`idempotency_key` varchar(100) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `support_tickets_id` PRIMARY KEY(`id`),
	CONSTRAINT `support_tickets_idempotency_key_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `telemed_cases` (
	`id` varchar(36) NOT NULL,
	`household_id` varchar(36) NOT NULL,
	`member_id` varchar(36) NOT NULL,
	`facility_id` varchar(36) NOT NULL,
	`chief_complaint` text NOT NULL,
	`vitals_json` json NOT NULL,
	`status` enum('awaiting_doctor','advice_received','closed') NOT NULL DEFAULT 'awaiting_doctor',
	`created_by` varchar(36) NOT NULL,
	`assigned_doctor_id` varchar(36),
	`idempotency_key` varchar(100) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `telemed_cases_id` PRIMARY KEY(`id`),
	CONSTRAINT `telemed_cases_idempotency_key_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
CREATE TABLE `telemed_messages` (
	`id` varchar(36) NOT NULL,
	`case_id` varchar(36) NOT NULL,
	`sender_user_id` varchar(36) NOT NULL,
	`body` text NOT NULL,
	`prescription_file_id` varchar(36),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `telemed_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `translation_entries` (
	`id` varchar(36) NOT NULL,
	`language` varchar(12) NOT NULL,
	`translation_key` varchar(180) NOT NULL,
	`value` text NOT NULL,
	`review_status` enum('reviewed','review_needed','machine_translated') NOT NULL,
	`updated_by` varchar(36),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `translation_entries_id` PRIMARY KEY(`id`),
	CONSTRAINT `translation_language_key_unique` UNIQUE(`language`,`translation_key`)
);
--> statement-breakpoint
CREATE TABLE `user_village_assignments` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`assigned_by` varchar(36) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `user_village_assignments_id` PRIMARY KEY(`id`),
	CONSTRAINT `user_village_unique` UNIQUE(`user_id`,`village_code`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`full_name` varchar(120) NOT NULL,
	`email` varchar(320),
	`phone` varchar(20),
	`password_hash` text,
	`role` enum('super_admin','district_officer','block_officer','panchayat_officer','doctor','asha','teacher','citizen') NOT NULL,
	`status` enum('active','pending','rejected','suspended') NOT NULL DEFAULT 'active',
	`facility_id` varchar(36),
	`school_id` varchar(36),
	`household_id` varchar(36),
	`last_active_at` timestamp(3),
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `user_email_unique` UNIQUE(`email`),
	CONSTRAINT `user_phone_unique` UNIQUE(`phone`)
);
--> statement-breakpoint
CREATE TABLE `vulnerable_registry` (
	`id` varchar(36) NOT NULL,
	`household_id` varchar(36) NOT NULL,
	`member_id` varchar(36),
	`vulnerability` varchar(60) NOT NULL,
	`subject_key` varchar(80) NOT NULL,
	`source_event_id` varchar(36),
	`active` boolean NOT NULL DEFAULT true,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `vulnerable_registry_id` PRIMARY KEY(`id`),
	CONSTRAINT `vulnerability_subject_unique` UNIQUE(`subject_key`,`vulnerability`)
);
--> statement-breakpoint
CREATE TABLE `water_sources` (
	`id` varchar(36) NOT NULL,
	`code` varchar(32) NOT NULL,
	`name_en` varchar(180) NOT NULL,
	`name_or` varchar(180),
	`kind` enum('tube_well','piped_supply','open_well','standpost') NOT NULL,
	`status` enum('safe','unsafe','untested') NOT NULL DEFAULT 'untested',
	`latitude` double,
	`longitude` double,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `water_sources_id` PRIMARY KEY(`id`),
	CONSTRAINT `water_sources_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `water_tests` (
	`id` varchar(36) NOT NULL,
	`water_source_id` varchar(36) NOT NULL,
	`tested_by` varchar(36) NOT NULL,
	`tested_at` timestamp(3) NOT NULL,
	`ph` decimal(4,2) NOT NULL,
	`tds_mg_l` decimal(10,2) NOT NULL,
	`fluoride_mg_l` decimal(8,3) NOT NULL,
	`arsenic_mg_l` decimal(8,4) NOT NULL,
	`iron_mg_l` decimal(8,3) NOT NULL,
	`ecoli_cfu_100ml` int NOT NULL,
	`passed` boolean NOT NULL,
	`failures_json` json NOT NULL,
	`idempotency_key` varchar(100) NOT NULL,
	`state_code` varchar(12) NOT NULL DEFAULT '21',
	`district_code` varchar(12),
	`block_code` varchar(12),
	`gp_code` varchar(12),
	`village_code` varchar(12),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `water_tests_id` PRIMARY KEY(`id`),
	CONSTRAINT `water_tests_idempotency_key_unique` UNIQUE(`idempotency_key`)
);
--> statement-breakpoint
ALTER TABLE `anc_reminders` ADD CONSTRAINT `anc_reminders_pregnancy_id_pregnancies_id_fk` FOREIGN KEY (`pregnancy_id`) REFERENCES `pregnancies`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `attendance` ADD CONSTRAINT `attendance_student_id_students_id_fk` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `attendance` ADD CONSTRAINT `attendance_school_id_schools_id_fk` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `complaints` ADD CONSTRAINT `complaints_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `data_rights_requests` ADD CONSTRAINT `data_rights_requests_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `event_deliveries` ADD CONSTRAINT `event_deliveries_event_id_outbox_id_fk` FOREIGN KEY (`event_id`) REFERENCES `outbox`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `household_members` ADD CONSTRAINT `household_members_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `household_timeline` ADD CONSTRAINT `household_timeline_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `household_timeline` ADD CONSTRAINT `household_timeline_event_id_outbox_id_fk` FOREIGN KEY (`event_id`) REFERENCES `outbox`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `household_water_sources` ADD CONSTRAINT `household_water_sources_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `household_water_sources` ADD CONSTRAINT `household_water_sources_water_source_id_water_sources_id_fk` FOREIGN KEY (`water_source_id`) REFERENCES `water_sources`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `learning_checks` ADD CONSTRAINT `learning_checks_student_id_students_id_fk` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lesson_packs` ADD CONSTRAINT `lesson_packs_school_id_schools_id_fk` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `lesson_packs` ADD CONSTRAINT `lesson_packs_file_id_stored_files_id_fk` FOREIGN KEY (`file_id`) REFERENCES `stored_files`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `nutrition_screenings` ADD CONSTRAINT `nutrition_screenings_member_id_household_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `household_members`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `nutrition_screenings` ADD CONSTRAINT `nutrition_screenings_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pregnancies` ADD CONSTRAINT `pregnancies_member_id_household_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `household_members`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `pregnancies` ADD CONSTRAINT `pregnancies_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `referrals` ADD CONSTRAINT `referrals_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `referrals` ADD CONSTRAINT `referrals_member_id_household_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `household_members`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `referrals` ADD CONSTRAINT `referrals_facility_id_facilities_id_fk` FOREIGN KEY (`facility_id`) REFERENCES `facilities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `screenings` ADD CONSTRAINT `screenings_member_id_household_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `household_members`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `screenings` ADD CONSTRAINT `screenings_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `skill_passports` ADD CONSTRAINT `skill_passports_member_id_household_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `household_members`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `skill_passports` ADD CONSTRAINT `skill_passports_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `staff_requests` ADD CONSTRAINT `staff_requests_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `stored_files` ADD CONSTRAINT `stored_files_owner_user_id_users_id_fk` FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `students` ADD CONSTRAINT `students_school_id_schools_id_fk` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `students` ADD CONSTRAINT `students_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `support_tickets` ADD CONSTRAINT `support_tickets_requester_user_id_users_id_fk` FOREIGN KEY (`requester_user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `telemed_cases` ADD CONSTRAINT `telemed_cases_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `telemed_cases` ADD CONSTRAINT `telemed_cases_member_id_household_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `household_members`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `telemed_cases` ADD CONSTRAINT `telemed_cases_facility_id_facilities_id_fk` FOREIGN KEY (`facility_id`) REFERENCES `facilities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `telemed_messages` ADD CONSTRAINT `telemed_messages_case_id_telemed_cases_id_fk` FOREIGN KEY (`case_id`) REFERENCES `telemed_cases`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `telemed_messages` ADD CONSTRAINT `telemed_messages_sender_user_id_users_id_fk` FOREIGN KEY (`sender_user_id`) REFERENCES `users`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_village_assignments` ADD CONSTRAINT `user_village_assignments_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vulnerable_registry` ADD CONSTRAINT `vulnerable_registry_household_id_households_id_fk` FOREIGN KEY (`household_id`) REFERENCES `households`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vulnerable_registry` ADD CONSTRAINT `vulnerable_registry_member_id_household_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `household_members`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `water_tests` ADD CONSTRAINT `water_tests_water_source_id_water_sources_id_fk` FOREIGN KEY (`water_source_id`) REFERENCES `water_sources`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `audit_actor_date_idx` ON `audit_logs` (`actor_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `complaint_queue_idx` ON `complaints` (`gp_code`,`status`,`sla_due_at`);--> statement-breakpoint
CREATE INDEX `member_household_idx` ON `household_members` (`household_id`);--> statement-breakpoint
CREATE INDEX `member_birth_idx` ON `household_members` (`date_of_birth`);--> statement-breakpoint
CREATE INDEX `location_idx` ON `household_members` (`district_code`,`block_code`,`gp_code`,`village_code`);--> statement-breakpoint
CREATE INDEX `timeline_household_date_idx` ON `household_timeline` (`household_id`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `water_link_source_idx` ON `household_water_sources` (`water_source_id`);--> statement-breakpoint
CREATE INDEX `location_idx` ON `household_water_sources` (`district_code`,`block_code`,`gp_code`,`village_code`);--> statement-breakpoint
CREATE INDEX `household_village_name_idx` ON `households` (`village_code`,`head_name`);--> statement-breakpoint
CREATE INDEX `location_idx` ON `households` (`district_code`,`block_code`,`gp_code`,`village_code`);--> statement-breakpoint
CREATE INDEX `location_children_idx` ON `locations` (`level`,`parent_code`);--> statement-breakpoint
CREATE INDEX `location_search_idx` ON `locations` (`name_en`);--> statement-breakpoint
CREATE INDEX `notification_queue_idx` ON `notifications` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `otp_identifier_idx` ON `otp_challenges` (`identifier_hash`,`channel`,`created_at`);--> statement-breakpoint
CREATE INDEX `outbox_processing_idx` ON `outbox` (`status`,`available_at`);--> statement-breakpoint
CREATE INDEX `pregnancy_household_status_idx` ON `pregnancies` (`household_id`,`status`);--> statement-breakpoint
CREATE INDEX `safety_status_idx` ON `safety_incidents` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `session_user_idx` ON `sessions` (`user_id`,`expires_at`);--> statement-breakpoint
CREATE INDEX `file_owner_idx` ON `stored_files` (`owner_user_id`,`purpose`);--> statement-breakpoint
CREATE INDEX `student_school_grade_idx` ON `students` (`school_id`,`grade`);--> statement-breakpoint
CREATE INDEX `telemed_queue_idx` ON `telemed_cases` (`facility_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `location_idx` ON `user_village_assignments` (`district_code`,`block_code`,`gp_code`,`village_code`);--> statement-breakpoint
CREATE INDEX `user_role_status_idx` ON `users` (`role`,`status`);--> statement-breakpoint
CREATE INDEX `location_idx` ON `users` (`district_code`,`block_code`,`gp_code`,`village_code`);--> statement-breakpoint
CREATE INDEX `vulnerability_member_idx` ON `vulnerable_registry` (`member_id`);--> statement-breakpoint
CREATE INDEX `vulnerability_active_idx` ON `vulnerable_registry` (`village_code`,`active`);--> statement-breakpoint
CREATE INDEX `location_idx` ON `water_sources` (`district_code`,`block_code`,`gp_code`,`village_code`);--> statement-breakpoint
CREATE INDEX `water_test_source_date_idx` ON `water_tests` (`water_source_id`,`tested_at`);