-- Service centres (Designs/Service centres). A wrong number is worse than none, so only numbers
-- somebody has checked leave the server. They are filled from supabase/service_numbers.csv
-- (scripts/service-numbers.mjs).
alter table public.service_centres
  add column name    text check (char_length(name) <= 120),     -- a centre in a city; null: all India
  add column address text check (char_length(address) <= 300),
  add constraint service_centres_place check ((city is null) = (name is null)),
  add constraint service_centres_reach check (phone is not null or whatsapp is not null),
  add constraint service_centres_phone check (phone ~ '^\+?[0-9][0-9 -]{3,18}$'),
  add constraint service_centres_whatsapp check (whatsapp ~ '^91[0-9]{10}$'),
  add constraint service_centres_url check (url ~ '^https://');
-- One line for all India per brand, and one per centre
create unique index service_centres_one on public.service_centres (lower(brand), coalesce(city, ''), coalesce(name, ''));

drop policy sc_read on public.service_centres;
create policy sc_read on public.service_centres for select to authenticated using (verified_at is not null);
