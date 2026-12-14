ALTER TABLE `renewals` ADD `history` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `scheduled_notifications` ADD `signature` text DEFAULT '' NOT NULL;