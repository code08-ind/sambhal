-- Offline search over items (docs/02_DB_DESIGN.md section 6), kept up to date by triggers.
-- ocr_text is filled once OCR is on the device (MVP step 3).
CREATE VIRTUAL TABLE `search_index` USING fts5(
  item_id UNINDEXED, name, brand, model, serial_no, store_name, ocr_text,
  tokenize = 'unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE TRIGGER `items_search_insert` AFTER INSERT ON `items` WHEN new.deleted_at IS NULL BEGIN
  INSERT INTO search_index (item_id, name, brand, model, serial_no, store_name, ocr_text)
  VALUES (new.id, new.name, new.brand, new.model, new.serial_no, new.store_name, '');
END;
--> statement-breakpoint
CREATE TRIGGER `items_search_update` AFTER UPDATE ON `items` BEGIN
  DELETE FROM search_index WHERE item_id = old.id;
  INSERT INTO search_index (item_id, name, brand, model, serial_no, store_name, ocr_text)
  SELECT new.id, new.name, new.brand, new.model, new.serial_no, new.store_name, ''
  WHERE new.deleted_at IS NULL;
END;
--> statement-breakpoint
CREATE TRIGGER `items_search_delete` AFTER DELETE ON `items` BEGIN
  DELETE FROM search_index WHERE item_id = old.id;
END;
