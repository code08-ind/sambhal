-- Seed data: reference tables only, safe to run on every environment.

-- Warranty suggestions by category (FR-ITEM-4). Starting values only: one year, the most common
-- manufacturer warranty in India. Brand and part rows (for example a 10-year compressor) are added
-- as they are checked against real warranty cards. The app always lets the user change the period.
insert into public.warranty_defaults (category, brand, part_name, months, source_note) values
  ('appliance',   null, null, 12, 'Starting value: common 1-year manufacturer warranty'),
  ('electronics', null, null, 12, 'Starting value: common 1-year manufacturer warranty'),
  ('gadget',      null, null, 12, 'Starting value: common 1-year manufacturer warranty'),
  ('furniture',   null, null, 12, 'Starting value: common 1-year manufacturer warranty')
on conflict do nothing;
