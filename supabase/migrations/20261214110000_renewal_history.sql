-- Renewal history (FR-REN-3, Renewal Detail "History"): each time a renewal is marked done, the day,
-- the due date it was for and what was paid are kept here, newest first. `last_done_on` stays the
-- latest entry's day. Sync picks the column up on its own.
alter table public.renewals
  add column history jsonb not null default '[]'::jsonb
  check (jsonb_typeof(history) = 'array' and jsonb_array_length(history) <= 200);
