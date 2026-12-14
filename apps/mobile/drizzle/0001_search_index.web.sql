-- Web preview only: the browser's SQLite has no FTS5, so the search index is a plain table with the
-- same columns and the same triggers. Search itself (MVP step 5) runs on phones.
CREATE TABLE `search_index` (
  item_id TEXT, name TEXT, brand TEXT, model TEXT, serial_no TEXT, store_name TEXT, ocr_text TEXT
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
