CREATE TABLE `intake_asset` (
	`content_type` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`filename` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`intake_item_id` text NOT NULL,
	`object_key` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`uploader_user_id` text NOT NULL,
	FOREIGN KEY (`intake_item_id`) REFERENCES `intake_item`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`uploader_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `intake_asset_intakeItemId_idx` ON `intake_asset` (`intake_item_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `intake_asset_objectKey_uidx` ON `intake_asset` (`object_key`);--> statement-breakpoint
CREATE TABLE `intake_item` (
	`admin_comment` text,
	`client_note` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`helper_text` text,
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`label` text NOT NULL,
	`link_url` text,
	`project_id` text NOT NULL,
	`required` integer DEFAULT true NOT NULL,
	`shared_via_password_manager` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'missing' NOT NULL,
	`text_value` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `project`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `intake_item_projectId_idx` ON `intake_item` (`project_id`);