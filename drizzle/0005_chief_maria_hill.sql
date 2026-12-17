CREATE TABLE `oauth_providers` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'oidc' NOT NULL,
	`issuer_url` text DEFAULT '' NOT NULL,
	`authorization_url` text NOT NULL,
	`token_url` text NOT NULL,
	`user_info_url` text NOT NULL,
	`scopes` text DEFAULT 'openid profile email' NOT NULL,
	`client_id` text DEFAULT '' NOT NULL,
	`client_secret` text DEFAULT '' NOT NULL,
	`logo_data_url` text,
	`use_pkce` integer DEFAULT true NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 100 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `oauth_providers_slug_idx` ON `oauth_providers` (`slug`);