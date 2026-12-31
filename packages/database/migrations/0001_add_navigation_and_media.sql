CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`storage_key` text NOT NULL,
	`file_name` text NOT NULL,
	`content_type` text NOT NULL,
	`byte_size` integer NOT NULL,
	`alt_text` text,
	`created_at` integer NOT NULL,
	CONSTRAINT "media_byte_size_check" CHECK("media"."byte_size" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_storage_key_unique` ON `media` (`storage_key`);--> statement-breakpoint
CREATE TABLE `navigation_items` (
	`id` text PRIMARY KEY NOT NULL,
	`navigation_id` text NOT NULL,
	`label` text NOT NULL,
	`href` text NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`navigation_id`) REFERENCES `navigations`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "navigation_items_position_check" CHECK("navigation_items"."position" >= 0)
);
--> statement-breakpoint
CREATE INDEX `navigation_items_navigation_position_index` ON `navigation_items` (`navigation_id`,`position`);--> statement-breakpoint
CREATE TABLE `navigations` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`locale` text NOT NULL,
	`title` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`published_at` integer,
	CONSTRAINT "navigations_status_check" CHECK("navigations"."status" in ('draft', 'published'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `navigations_key_locale_unique` ON `navigations` (`key`,`locale`);