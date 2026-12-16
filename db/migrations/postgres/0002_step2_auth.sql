-- Step 2 authentication additions; the deployed runtime adapter remains MySQL/TiDB.
CREATE TYPE otp_purpose AS ENUM ('login', 'sign_up');

ALTER TABLE users
    ADD COLUMN contact_verified_at TIMESTAMP(3) WITH TIME ZONE,
    ADD COLUMN consent_at TIMESTAMP(3) WITH TIME ZONE,
    ADD COLUMN consent_purpose TEXT;

ALTER TABLE otp_challenges
    ADD COLUMN user_id VARCHAR(36),
    ADD COLUMN purpose otp_purpose NOT NULL DEFAULT 'login',
    ADD CONSTRAINT otp_challenges_user_id_users_id_fk
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE ON UPDATE NO ACTION;
