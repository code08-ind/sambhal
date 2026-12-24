-- "Something changed" messages (20261224180000_live_changes.sql): who is told, once, and who may listen.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'live-a@example.com', '{"name":"Amit"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'live-b@example.com', '{"name":"Priya"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'live-c@example.com', '{"name":"Ravi"}', 'authenticated', 'authenticated');
insert into public.vaults (id, kind, name, owner_id) values
  ('10000000-0000-0000-0000-000000000001', 'family', 'Sharma family', '00000000-0000-0000-0000-00000000000a');
insert into public.vault_members (vault_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'owner');

create schema tests;
-- As if a new transaction began
create function tests.fresh() returns void language plpgsql as $$
begin
  delete from realtime.messages where topic like 'user:00000000-0000-0000-0000-00000000000%';
  perform set_config('sambhal.told', '', true);
end $$;
create function tests.told() returns text language sql as $$
  select coalesce(string_agg(right(topic, 1), '' order by topic), '') from realtime.messages
  where topic like 'user:00000000-0000-0000-0000-00000000000%' and event = 'changed' and private
$$;

select tests.fresh();
insert into public.vault_members (vault_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'member');
select is(tests.told(), 'ab', 'someone joining is told to the family and to them');

select tests.fresh();
insert into public.items (id, vault_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Fridge'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Fan');
select is(tests.told(), 'ab', 'new shared things: one message for each member, not one for each row');
select is((select payload - 'id' from realtime.messages where topic like '%00000000000a' limit 1), '{}'::jsonb,
          'the message carries nothing');

select tests.fresh();
insert into public.coverages (item_id, vault_id, kind, starts_on, ends_on)
  values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'warranty', '2026-01-01', '2026-12-31');
select is(tests.told(), 'ab', 'a warranty is told');

select tests.fresh();
insert into public.items (vault_id, name)
  select id, 'Laptop' from public.vaults where kind = 'personal' and owner_id = '00000000-0000-0000-0000-00000000000b';
select is(tests.told(), 'b', 'a personal thing is told to its owner only');

select tests.fresh();
update public.profiles set display_name = 'Amit Garg' where id = '00000000-0000-0000-0000-00000000000a';
select is(tests.told(), 'ab', 'a new name is told to their devices and the family');

select tests.fresh();
update public.profiles set theme = 'dark' where id = '00000000-0000-0000-0000-00000000000c';
select is(tests.told(), 'c', 'without a family, only to their own devices');

select tests.fresh();
update public.vaults set name = 'Garg family' where id = '10000000-0000-0000-0000-000000000001';
select is(tests.told(), 'ab', 'a renamed vault is told');

select tests.fresh();
update public.vault_members set deleted_at = now()
  where vault_id = '10000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000b';
select is(tests.told(), 'ab', 'someone removed is told too');

select tests.fresh();
update public.items set name = 'Big fridge' where id = '20000000-0000-0000-0000-000000000001';
select is(tests.told(), 'a', 'and hears nothing afterwards');

-- Listening
update public.profiles set theme = 'light' where id = '00000000-0000-0000-0000-00000000000b';
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select set_config('role', 'authenticated', true);
select set_config('realtime.topic', 'user:00000000-0000-0000-0000-00000000000b', true);
select isnt_empty($$ select 1 from realtime.messages where topic = 'user:00000000-0000-0000-0000-00000000000b' $$, 'one can listen to their own channel');
select set_config('realtime.topic', 'user:00000000-0000-0000-0000-00000000000a', true);
select is_empty($$ select 1 from realtime.messages $$, 'not to another person''s');
select throws_ok($$ select public.tell_changed(array['00000000-0000-0000-0000-00000000000a'::uuid]) $$, '42501', null,
                 'and can''t send one');

select * from finish();
rollback;
