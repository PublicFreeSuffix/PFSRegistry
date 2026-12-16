CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_user_id` text,
	`action` text NOT NULL,
	`target_type` text,
	`target_id` text,
	`ip_address` text,
	`metadata_json` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_logs_created_at_idx` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_action_idx` ON `audit_logs` (`action`);--> statement-breakpoint
CREATE TABLE `domains` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`suffix_id` text NOT NULL,
	`contact_id` text,
	`upstream_domain_id` text NOT NULL,
	`label` text NOT NULL,
	`fqdn` text NOT NULL,
	`fqdn_unicode` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`nameservers_json` text DEFAULT '[]' NOT NULL,
	`suspended_nameservers_json` text,
	`suspend_reason` text,
	`suspended_by_ban` integer DEFAULT false NOT NULL,
	`sync_status` text DEFAULT 'synced' NOT NULL,
	`registered_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`suffix_id`) REFERENCES `suffixes`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`contact_id`) REFERENCES `whois_contacts`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `domains_upstream_id_idx` ON `domains` (`upstream_domain_id`);--> statement-breakpoint
CREATE INDEX `domains_user_id_idx` ON `domains` (`user_id`);--> statement-breakpoint
CREATE INDEX `domains_fqdn_idx` ON `domains` (`fqdn`);--> statement-breakpoint
CREATE INDEX `domains_status_idx` ON `domains` (`status`);--> statement-breakpoint
CREATE TABLE `email_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`recipient` text NOT NULL,
	`template` text NOT NULL,
	`subject` text NOT NULL,
	`status` text NOT NULL,
	`error` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `email_logs_created_at_idx` ON `email_logs` (`created_at`);--> statement-breakpoint
CREATE TABLE `oauth_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`provider` text NOT NULL,
	`provider_account_id` text NOT NULL,
	`provider_email` text,
	`provider_username` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `oauth_provider_account_idx` ON `oauth_accounts` (`provider`,`provider_account_id`);--> statement-breakpoint
CREATE INDEX `oauth_user_id_idx` ON `oauth_accounts` (`user_id`);--> statement-breakpoint
CREATE TABLE `referrals` (
	`id` text PRIMARY KEY NOT NULL,
	`inviter_id` text NOT NULL,
	`invitee_id` text NOT NULL,
	`inviter_reward` integer DEFAULT 1 NOT NULL,
	`invitee_reward` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`inviter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`invitee_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `referrals_invitee_unique_idx` ON `referrals` (`invitee_id`);--> statement-breakpoint
CREATE INDEX `referrals_inviter_id_idx` ON `referrals` (`inviter_id`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_hash_idx` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sessions_user_id_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`encrypted` integer DEFAULT false NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `suffixes` (
	`id` text PRIMARY KEY NOT NULL,
	`upstream_suffix_id` text NOT NULL,
	`suffix` text NOT NULL,
	`suffix_unicode` text NOT NULL,
	`source` text DEFAULT 'byos' NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`max_per_user` integer,
	`min_label_length` integer DEFAULT 1 NOT NULL,
	`max_label_length` integer DEFAULT 63 NOT NULL,
	`external_ns_forbidden` integer DEFAULT false NOT NULL,
	`dnssec_available` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 100 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `suffixes_upstream_id_idx` ON `suffixes` (`upstream_suffix_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `suffixes_suffix_idx` ON `suffixes` (`suffix`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`avatar_url` text,
	`role` text DEFAULT 'user' NOT NULL,
	`password_hash` text,
	`domain_quota` integer DEFAULT 2 NOT NULL,
	`invite_code` text NOT NULL,
	`invited_by_id` text,
	`locale` text DEFAULT 'en',
	`banned_at` integer,
	`ban_reason` text,
	`last_login_ip` text,
	`last_login_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_idx` ON `users` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_invite_code_idx` ON `users` (`invite_code`);--> statement-breakpoint
CREATE TABLE `whois_contacts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`upstream_contact_id` text NOT NULL,
	`handle` text NOT NULL,
	`label` text,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`email` text NOT NULL,
	`country` text NOT NULL,
	`province` text NOT NULL,
	`city` text NOT NULL,
	`address1` text,
	`address2` text,
	`phone` text,
	`fax` text,
	`verified_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `whois_contacts_upstream_id_idx` ON `whois_contacts` (`upstream_contact_id`);--> statement-breakpoint
CREATE INDEX `whois_contacts_user_id_idx` ON `whois_contacts` (`user_id`);