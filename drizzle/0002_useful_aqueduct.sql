CREATE TABLE `suffix_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`suffix_id` text NOT NULL,
	`user_id` text NOT NULL,
	`granted_by_user_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`suffix_id`) REFERENCES `suffixes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`granted_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `suffix_grants_suffix_user_idx` ON `suffix_grants` (`suffix_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `suffix_grants_user_id_idx` ON `suffix_grants` (`user_id`);--> statement-breakpoint
ALTER TABLE `suffixes` ADD `visibility` text DEFAULT 'shared' NOT NULL;