CREATE TABLE `claim_events` (
	`id` text PRIMARY KEY NOT NULL,
	`vault_id` text NOT NULL,
	`claim_id` text NOT NULL,
	`status` text NOT NULL,
	`channel` text,
	`note` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`server_seq` integer DEFAULT 0 NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE TABLE `claims` (
	`id` text PRIMARY KEY NOT NULL,
	`vault_id` text NOT NULL,
	`item_id` text NOT NULL,
	`coverage_id` text,
	`status` text DEFAULT 'open' NOT NULL,
	`fault_text` text,
	`ticket_no` text,
	`kit_file_key` text,
	`opened_on` text NOT NULL,
	`closed_on` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`server_seq` integer DEFAULT 0 NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE TABLE `coverages` (
	`id` text PRIMARY KEY NOT NULL,
	`vault_id` text NOT NULL,
	`item_id` text NOT NULL,
	`kind` text NOT NULL,
	`part_name` text,
	`provider` text,
	`policy_no` text,
	`starts_on` text NOT NULL,
	`ends_on` text NOT NULL,
	`terms_text` text,
	`reminder_offsets` text,
	`remind_user_ids` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`server_seq` integer DEFAULT 0 NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE INDEX `coverages_item` ON `coverages` (`item_id`);--> statement-breakpoint
CREATE INDEX `coverages_ends_on` ON `coverages` (`ends_on`);--> statement-breakpoint
CREATE TABLE `documents` (
	`id` text PRIMARY KEY NOT NULL,
	`vault_id` text NOT NULL,
	`item_id` text,
	`renewal_id` text,
	`kind` text DEFAULT 'invoice' NOT NULL,
	`file_key` text NOT NULL,
	`thumb_key` text,
	`mime_type` text NOT NULL,
	`bytes` integer NOT NULL,
	`pages` integer DEFAULT 1 NOT NULL,
	`sha256` text NOT NULL,
	`upload_state` text DEFAULT 'pending' NOT NULL,
	`ocr_text_key` text,
	`extracted` text,
	`extracted_by` text,
	`source` text NOT NULL,
	`e2e_encrypted` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`server_seq` integer DEFAULT 0 NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE INDEX `documents_item` ON `documents` (`item_id`);--> statement-breakpoint
CREATE TABLE `items` (
	`id` text PRIMARY KEY NOT NULL,
	`vault_id` text NOT NULL,
	`name` text NOT NULL,
	`category` text DEFAULT 'other' NOT NULL,
	`room` text,
	`brand` text,
	`model` text,
	`serial_no` text,
	`purchase_date` text,
	`delivery_date` text,
	`price_paise` integer,
	`currency` text DEFAULT 'INR' NOT NULL,
	`store_name` text,
	`store_gstin` text,
	`order_ref` text,
	`status` text DEFAULT 'active' NOT NULL,
	`status_changed_at` text,
	`cover_document_id` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`server_seq` integer DEFAULT 0 NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE INDEX `items_vault` ON `items` (`vault_id`);--> statement-breakpoint
CREATE TABLE `local_files` (
	`document_id` text PRIMARY KEY NOT NULL,
	`local_path` text NOT NULL,
	`upload_state` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `outbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`table_name` text NOT NULL,
	`row_id` text NOT NULL,
	`op` text NOT NULL,
	`base_seq` integer DEFAULT 0 NOT NULL,
	`rev` integer DEFAULT 1 NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `outbox_row` ON `outbox` (`table_name`,`row_id`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`email` text,
	`language` text DEFAULT 'en' NOT NULL,
	`ui_mode` text DEFAULT 'standard' NOT NULL,
	`theme` text DEFAULT 'system' NOT NULL,
	`time_zone` text DEFAULT 'Asia/Kolkata' NOT NULL,
	`quiet_start` text DEFAULT '21:00:00' NOT NULL,
	`quiet_end` text DEFAULT '08:00:00' NOT NULL,
	`reminder_defaults` text DEFAULT '{}' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`server_seq` integer DEFAULT 0 NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE TABLE `renewals` (
	`id` text PRIMARY KEY NOT NULL,
	`vault_id` text NOT NULL,
	`item_id` text,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`due_on` text NOT NULL,
	`repeat_unit` text,
	`repeat_every` integer,
	`amount_paise` integer,
	`provider` text,
	`reference_no` text,
	`last_done_on` text,
	`reminder_offsets` text,
	`remind_user_ids` text,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`server_seq` integer DEFAULT 0 NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE INDEX `renewals_due_on` ON `renewals` (`due_on`);--> statement-breakpoint
CREATE TABLE `scheduled_notifications` (
	`notification_id` text PRIMARY KEY NOT NULL,
	`source_table` text NOT NULL,
	`source_id` text NOT NULL,
	`offset_days` integer NOT NULL,
	`fire_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `service_events` (
	`id` text PRIMARY KEY NOT NULL,
	`vault_id` text NOT NULL,
	`item_id` text NOT NULL,
	`happened_on` text NOT NULL,
	`summary` text NOT NULL,
	`cost_paise` integer,
	`document_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`server_seq` integer DEFAULT 0 NOT NULL,
	`updated_by` text
);
--> statement-breakpoint
CREATE TABLE `sync_issues` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`table_name` text NOT NULL,
	`row_id` text NOT NULL,
	`kind` text NOT NULL,
	`code` text,
	`message` text,
	`local_row` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_state` (
	`id` integer PRIMARY KEY NOT NULL,
	`last_pull_seq` integer DEFAULT 0 NOT NULL,
	`last_push_at` text,
	`last_pull_at` text,
	`schema_version` integer NOT NULL,
	`pending_vaults` text DEFAULT '[]' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `vault_members` (
	`vault_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`gets_reminders` integer DEFAULT true NOT NULL,
	`managed_by` text,
	`joined_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`server_seq` integer DEFAULT 0 NOT NULL,
	`updated_by` text,
	PRIMARY KEY(`vault_id`, `user_id`)
);
--> statement-breakpoint
CREATE TABLE `vaults` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`owner_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`server_seq` integer DEFAULT 0 NOT NULL,
	`updated_by` text
);
