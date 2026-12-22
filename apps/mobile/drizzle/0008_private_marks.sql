ALTER TABLE `claim_events` ADD `seal_n` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `claims` ADD `seal_n` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `coverages` ADD `seal_n` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `documents` ADD `seal_n` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `documents` ADD `kept_private` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `items` ADD `seal_n` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `items` ADD `kept_private` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `items` ADD `off_seq` integer;--> statement-breakpoint
ALTER TABLE `renewals` ADD `seal_n` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `service_events` ADD `seal_n` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `items` SET `kept_private` = 1 WHERE `sealed` IS NOT NULL;--> statement-breakpoint
UPDATE `documents` SET `kept_private` = 1 WHERE `sealed` IS NOT NULL;
