-- Archive an item (FR-ITEM-1, Item actions): hidden from lists and reminders, kept with its bills,
-- and can be brought back. Separate from `status`, which records what happened to the thing itself.
-- Sync picks the column up on its own (sync_columns reads the table's columns).
alter table public.items add column archived_at timestamptz;
