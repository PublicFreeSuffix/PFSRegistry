ALTER TABLE `users` ADD `github_account_id` text;--> statement-breakpoint
ALTER TABLE `users` ADD `github_username` text;--> statement-breakpoint
ALTER TABLE `users` ADD `github_created_at` integer;--> statement-breakpoint
ALTER TABLE `users` ADD `github_verified_at` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `users_github_account_id_idx` ON `users` (`github_account_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `oauth_user_provider_idx` ON `oauth_accounts` (`user_id`,`provider`);