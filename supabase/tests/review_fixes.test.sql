-- Direct table access can't do what sync_push refuses.
begin;
select plan(9);

insert into auth.users (id, email) values ('a0000000-0000-4000-8000-000000000001', 'lim@example.com');
create temp table v as select id from public.vaults where owner_id = 'a0000000-0000-4000-8000-000000000001';
grant select on v to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}';

select lives_ok($$update public.profiles set language = 'hi' where id = auth.uid()$$, 'a user changes their settings');
select throws_ok($$update public.profiles set email = 'x@example.com' where id = auth.uid()$$, '42501', null, 'but not the email');
select throws_ok($$update public.profiles set deleted_at = now() where id = auth.uid()$$, '42501', null, 'nor the deletion mark');
select is(public.sync_push(jsonb_build_array(jsonb_build_object('table', 'profiles', 'op', 'upsert', 'base_seq', 999999999,
  'row', jsonb_build_object('id', auth.uid(), 'theme', 'dark', 'updated_at', now()))))->'applied'->0->>'table',
  'profiles', 'sync still saves the profile');

select lives_ok($$insert into public.items (vault_id, name, category)
  select v.id, 'Thing ' || n, 'other' from v, generate_series(1, 100) n$$, '100 items fit');
select throws_ok($$insert into public.items (vault_id, name, category) select id, 'One more', 'other' from v$$,
  '54000', null, 'item 101 does not');
select is(public.sync_push(jsonb_build_array(jsonb_build_object('table', 'items', 'op', 'upsert', 'base_seq', 0,
  'row', jsonb_build_object('id', gen_random_uuid(), 'vault_id', (select id from v), 'name', 'One more', 'category', 'other'))))
  ->'rejected'->0->>'code', 'plan_required', 'and sync says why');
update public.items set deleted_at = now() where name = 'Thing 1';
insert into public.items (vault_id, name, category) select id, 'Replacement', 'other' from v;
select throws_ok($$update public.items set deleted_at = null where name = 'Thing 1'$$, '54000', null,
  'an undelete cannot go past it');

reset role;
update public.entitlements set plan = 'plus' where user_id = 'a0000000-0000-4000-8000-000000000001';
set local role authenticated;
select lives_ok($$insert into public.items (vault_id, name, category) select id, 'Paid', 'other' from v$$, 'paid plans have no limit');

select * from finish();
rollback;
