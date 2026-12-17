ALTER TABLE anc_reminders
  ADD CONSTRAINT anc_reminder_unique UNIQUE (pregnancy_id, due_at, recipient);

ALTER TABLE referrals
  ADD CONSTRAINT referral_source_unique UNIQUE (source_type, source_id);
