-- touch_row (server_seq, updated_at, updated_by) and coverage_status.
begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@example.com', 'authenticated', 'authenticated');

create schema tests;
grant usage on schema tests to authenticated;
create function tests.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
grant execute on all functions in schema tests to authenticated;

select tests.as_user('00000000-0000-0000-0000-00000000000a');

insert into public.items (id, vault_id, name, updated_at, server_seq)
select '20000000-0000-0000-0000-000000000001', id, 'Fridge', now() + interval '2 days', 1
from public.vaults where kind = 'personal';

select cmp_ok((select server_seq from public.items), '>', 1::bigint, 'server_seq comes from the sequence, not the client');
select ok((select updated_at <= now() from public.items), 'updated_at in the future is clamped to now');
select is((select updated_by from public.items), '00000000-0000-0000-0000-00000000000a'::uuid, 'updated_by is the signed-in user');

create temp table seq_before as select server_seq from public.items;
update public.items set name = 'Samsung fridge', updated_at = '2026-12-05T09:30:00Z';
select cmp_ok((select server_seq from public.items), '>', (select server_seq from seq_before), 'every update gets a new server_seq');
select is((select updated_at from public.items), '2026-12-05T09:30:00Z'::timestamptz, 'a past updated_at (the device edit time) is kept');

select is(public.coverage_status('2028-11-27', '2026-12-05'), 'covered', '723 days left is covered');
select is(public.coverage_status('2026-12-25', '2026-12-05'), 'expiring', '20 days left is expiring');
select is(public.coverage_status('2026-12-04', '2026-12-05'), 'expired', 'yesterday is expired');

select * from finish();
rollback;
