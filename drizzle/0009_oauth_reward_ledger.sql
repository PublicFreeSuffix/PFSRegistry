-- OAuth one-time reward ledger.
-- Records the first-ever integration of every OAuth identity (provider + providerAccountId)
-- with the registry and how much quota bonus it earned. Used to enforce strictly one-time
-- signup/binding rewards: an identity can trigger a bonus once in the system lifetime, and a
-- local user can receive the bonus at most once (unbinding + rebinding never re-triggers it).
CREATE TABLE `oauth_reward_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`provider` text NOT NULL,
	`provider_account_id` text NOT NULL,
	`quota_awarded` integer NOT NULL DEFAULT 0,
	`reason` text NOT NULL DEFAULT 'bind',
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `oauth_reward_ledger_identity_idx` ON `oauth_reward_ledger` (`provider`,`provider_account_id`);
--> statement-breakpoint
CREATE INDEX `oauth_reward_ledger_user_id_idx` ON `oauth_reward_ledger` (`user_id`);
