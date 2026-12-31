CREATE TABLE `auth_admin_bootstrap` (
	`id` text PRIMARY KEY NOT NULL,
	`consumed_at` integer
);
--> statement-breakpoint
CREATE TABLE `auth_admin_bootstrap_attempt` (
	`id` text PRIMARY KEY NOT NULL,
	`window_start` integer NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `auth_rate_limit` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`count` integer NOT NULL,
	`last_request` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `auth_rate_limit_key_unique` ON `auth_rate_limit` (`key`);