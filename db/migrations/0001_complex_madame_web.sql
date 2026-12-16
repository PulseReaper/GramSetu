ALTER TABLE `otp_challenges` ADD `user_id` varchar(36);--> statement-breakpoint
ALTER TABLE `otp_challenges` ADD `purpose` enum('login','sign_up') DEFAULT 'login' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `contact_verified_at` timestamp(3);--> statement-breakpoint
ALTER TABLE `users` ADD `consent_at` timestamp(3);--> statement-breakpoint
ALTER TABLE `users` ADD `consent_purpose` text;--> statement-breakpoint
ALTER TABLE `otp_challenges` ADD CONSTRAINT `otp_challenges_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;