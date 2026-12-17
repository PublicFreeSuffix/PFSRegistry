CREATE TABLE `pending_email_verifications` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`provider_account_id` text NOT NULL,
	`provider_name` text,
	`name` text NOT NULL,
	`username` text,
	`avatar_url` text,
	`oauth_email` text,
	`email` text,
	`code_hash` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`inviter_id` text,
	`locale` text,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pending_email_provider_account_idx` ON `pending_email_verifications` (`provider`,`provider_account_id`);--> statement-breakpoint
CREATE INDEX `pending_email_email_idx` ON `pending_email_verifications` (`email`);