ALTER TABLE `service_events` ADD `provider` text;--> statement-breakpoint
ALTER TABLE `service_events` ADD `note` text;--> statement-breakpoint
ALTER TABLE `service_events` ADD `under_warranty` integer DEFAULT false NOT NULL;