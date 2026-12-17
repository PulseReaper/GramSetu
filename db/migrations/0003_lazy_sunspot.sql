ALTER TABLE `telemed_cases` ADD `callback_requested` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `telemed_messages` ADD `idempotency_key` varchar(100);--> statement-breakpoint
ALTER TABLE `telemed_messages` ADD CONSTRAINT `telemed_messages_idempotency_key_unique` UNIQUE(`idempotency_key`);