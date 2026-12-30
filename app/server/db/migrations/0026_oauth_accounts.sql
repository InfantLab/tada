CREATE TABLE IF NOT EXISTS `oauth_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`provider` text NOT NULL,
	`provider_user_id` text NOT NULL,
	`email` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `oauth_accounts_provider_user_unique` ON `oauth_accounts` (`provider`, `provider_user_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `oauth_accounts_user_provider_unique` ON `oauth_accounts` (`user_id`, `provider`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `oauth_pending` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`provider_user_id` text NOT NULL,
	`email` text,
	`email_trusted` integer DEFAULT false NOT NULL,
	`name` text,
	`expires_at` integer NOT NULL
);
