-- The security check of 19 December 2026: 20261219200000_security.sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email, encrypted_password, aud, role) values
  ('5ec00000-0000-4000-8000-000000000001', 'a@example.com', 'hash', 'authenticated', 'authenticated'),
  ('5ec00000-0000-4000-8000-000000000002', 'b@example.com', '', 'authenticated', 'authenticated');
select is((select encrypted_password from auth.users where email = 'a@example.com'), '', 'a password is not kept at sign-up');
update auth.users set encrypted_password = 'later' where email = 'b@example.com';
select is((select encrypted_password from auth.users where email = 'b@example.com'), '', 'nor set later');

create temp table v as select id from public.vaults where owner_id = '5ec00000-0000-4000-8000-000000000001';
grant select on v to authenticated;
select set_config('request.jwt.claims', '{"sub":"5ec00000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;

insert into public.items (id, vault_id, name) select '5ec00000-0000-4000-8000-0000000000a1', id, 'Fridge' from v;
insert into public.documents (id, vault_id, item_id, file_key, thumb_key, mime_type, bytes, sha256, source, upload_state)
  select '5ec00000-0000-4000-8000-0000000000d1', id, '5ec00000-0000-4000-8000-0000000000a1', 'v/other/d/theirs.pdf', 'v/other/t.jpg',
    'application/pdf', 10, repeat('a', 64), 'upload', 'uploaded' from v;
select is((select file_key from public.documents where id = '5ec00000-0000-4000-8000-0000000000d1'),
  (select 'v/' || id || '/d/5ec00000-0000-4000-8000-0000000000d1.pdf' from v), 'a file key is the server''s');
select is((select upload_state || coalesce(thumb_key, '') from public.documents where id = '5ec00000-0000-4000-8000-0000000000d1'),
  'pending', 'and so is its state');
update public.documents set file_key = 'v/other/d/theirs.pdf', upload_state = 'uploaded', bytes = 1, kind = 'photo'
  where id = '5ec00000-0000-4000-8000-0000000000d1';
select ok((select file_key not like 'v/other%' and upload_state = 'pending' and bytes = 10 and kind = 'photo'
  from public.documents where id = '5ec00000-0000-4000-8000-0000000000d1'), 'an edit changes only what is the user''s');
insert into public.claims (id, vault_id, item_id, opened_on, kit_file_key)
  select '5ec00000-0000-4000-8000-0000000000c1', id, '5ec00000-0000-4000-8000-0000000000a1', '2026-12-01', 'v/other/kit.pdf' from v;
select is((select kit_file_key from public.claims where id = '5ec00000-0000-4000-8000-0000000000c1'), null, 'the same for a claim kit');

select throws_ok($$insert into public.items (vault_id, name, brand) select id, 'x', repeat('b', 201) from v$$, '23514', null, 'a brand has an end');
select throws_ok($$update public.documents set extracted = jsonb_build_object('text', repeat('b', 30001))$$, '23514', null, 'and what was read on a bill');
select throws_ok($$update public.profiles set reminder_defaults = jsonb_build_object('x', repeat('b', 10001)) where id = auth.uid()$$,
  '23514', null, 'and settings');
select lives_ok($$insert into public.items (vault_id, name, brand, store_name) select id, 'x', repeat('ब', 200), null from v$$, '200 Hindi letters fit');

insert into public.coverages (vault_id, item_id, kind, starts_on, ends_on)
  select v.id, '5ec00000-0000-4000-8000-0000000000a1', 'amc', '2026-01-01', '2026-02-01' from v, generate_series(1, 10);
select is((select count(*)::int from public.coverages), 10, 'ordinary numbers of rows are fine');
reset role;
alter table public.coverages disable trigger user;
insert into public.coverages (vault_id, item_id, kind, starts_on, ends_on)
  select v.id, '5ec00000-0000-4000-8000-0000000000a1', 'amc', '2026-01-01', '2026-02-01' from v, generate_series(1, 9990);
alter table public.coverages enable trigger user;
set local role authenticated;
select throws_ok($$insert into public.coverages (vault_id, item_id, kind, starts_on, ends_on)
  select id, '5ec00000-0000-4000-8000-0000000000a1', 'amc', '2026-01-01', '2026-02-01' from v$$, '54000', null, 'endless ones are not');
select lives_ok($$update public.coverages set provider = 'LG'$$, 'what is there can still be changed');
reset role;
alter table public.documents disable trigger user;
insert into public.documents (vault_id, item_id, file_key, mime_type, bytes, sha256, source)
  select v.id, '5ec00000-0000-4000-8000-0000000000a1', 'k' || n, 'application/pdf', 10, encode(sha256(n::text::bytea), 'hex'), 'upload'
  from v, generate_series(1, 2998) n;
alter table public.documents enable trigger user;
set local role authenticated;
create function pg_temp.bill(n int) returns void language sql as $$
  insert into public.documents (vault_id, item_id, file_key, mime_type, bytes, sha256, source)
    select id, '5ec00000-0000-4000-8000-0000000000a1', 'x', 'application/pdf', 10, encode(sha256(('b' || n)::bytea), 'hex'), 'upload' from v $$;
select lives_ok('select pg_temp.bill(1)', 'three thousand bills fit');
select throws_ok('select pg_temp.bill(2)', '54000', null, 'their read text can''t fill the database');
select * from finish();
rollback;
