ALTER TABLE `claim_events` ADD `sealed` text;--> statement-breakpoint
ALTER TABLE `claim_events` ADD `locked` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `claims` ADD `sealed` text;--> statement-breakpoint
ALTER TABLE `claims` ADD `locked` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `coverages` ADD `sealed` text;--> statement-breakpoint
ALTER TABLE `coverages` ADD `locked` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `documents` ADD `sealed` text;--> statement-breakpoint
ALTER TABLE `documents` ADD `locked` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `documents` ADD `cipher_sha256` text;--> statement-breakpoint
ALTER TABLE `documents` ADD `cipher_bytes` integer;--> statement-breakpoint
ALTER TABLE `items` ADD `sealed` text;--> statement-breakpoint
ALTER TABLE `items` ADD `locked` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `renewals` ADD `sealed` text;--> statement-breakpoint
ALTER TABLE `renewals` ADD `locked` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `service_events` ADD `sealed` text;--> statement-breakpoint
ALTER TABLE `service_events` ADD `locked` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Extra-private things are not in search (Stitch "Item Detail - Extra private": "Not in search")
DROP TRIGGER `items_search_insert`;--> statement-breakpoint
DROP TRIGGER `items_search_update`;--> statement-breakpoint
CREATE TRIGGER `items_search_insert` AFTER INSERT ON `items`
  WHEN new.deleted_at IS NULL AND new.sealed IS NULL BEGIN
  INSERT INTO search_index (item_id, name, brand, model, serial_no, store_name, ocr_text)
  VALUES (new.id, new.name, new.brand, new.model, new.serial_no, new.store_name, '');
END;--> statement-breakpoint
CREATE TRIGGER `items_search_update` AFTER UPDATE ON `items` BEGIN
  DELETE FROM search_index WHERE item_id = old.id;
  INSERT INTO search_index (item_id, name, brand, model, serial_no, store_name, ocr_text)
  SELECT new.id, new.name, new.brand, new.model, new.serial_no, new.store_name, ''
  WHERE new.deleted_at IS NULL AND new.sealed IS NULL;
END;
