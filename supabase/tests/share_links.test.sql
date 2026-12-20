-- Share links: who makes and stops them, and what a stranger sees (20261220140000_share_links.sql)
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@example.com',  '{"name":"Amit"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'member@example.com', '{"name":"Priya"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000c', 'viewer@example.com', '{"name":"Dadi"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000d', 'other@example.com',  '{"name":"X"}', 'authenticated', 'authenticated');
insert into public.vaults (id, kind, name, owner_id) values
  ('10000000-0000-0000-0000-000000000001', 'family', 'Sharma family', '00000000-0000-0000-0000-00000000000a');
insert into public.vault_members (vault_id, user_id, role) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'owner'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'member'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'viewer');
insert into public.items (id, vault_id, name, category, model, serial_no, price_paise, store_name, order_ref, notes, purchase_date) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Sony TV', 'electronics', 'KD-55X74K',
   'SERIAL1', 5499000, 'Reliance Digital', 'ORDER1', 'SECRETNOTE', '2025-08-09');
insert into public.coverages (vault_id, item_id, kind, provider, policy_no, starts_on, ends_on) values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'warranty', 'Sony', 'POLICY1', '2025-08-09', '2027-08-08'),
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'insurance', 'ACKO', 'POLICY2', '2025-08-09', '2027-08-08');
insert into public.service_events (vault_id, item_id, happened_on, summary, cost_paise, provider, note, under_warranty) values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '2026-03-12', 'Panel checked', 77700, 'Sony Service Centre', 'SERVICENOTE', true);

create schema tests;
grant usage on schema tests to authenticated, anon;
create function tests.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.as_role(r text) returns void language plpgsql as $$
begin
  perform set_config('role', r, true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant execute on all functions in schema tests to authenticated, anon;
create temp table out (label text primary key, res jsonb);
grant all on out to authenticated, anon;
create function pg_temp.token(l text) returns text language sql as $$ select res->>'token' from out where label = l $$;

-- Making
select tests.as_user('00000000-0000-0000-0000-00000000000c');
select throws_ok($$select public.share_link_create('20000000-0000-0000-0000-000000000001')$$, 'P0001', 'forbidden', 'a viewer can''t share');
select tests.as_user('00000000-0000-0000-0000-00000000000d');
select throws_ok($$select public.share_link_create('20000000-0000-0000-0000-000000000001')$$, 'P0001', 'not_found', 'a stranger learns nothing');
select tests.as_user('00000000-0000-0000-0000-00000000000b');
select throws_ok($$select public.share_link_create('20000000-0000-0000-0000-000000000001', 365)$$, 'P0001', 'invalid', 'a year is too long');
insert into out values ('plain', public.share_link_create('20000000-0000-0000-0000-000000000001'));
insert into out values ('all', public.share_link_create('20000000-0000-0000-0000-000000000001', 30, true, false, true));
select matches(pg_temp.token('plain'), '^[2-9A-HJ-NP-Za-km-z]{12}$', 'a short token without look-alike letters');
select is((select (res->>'expires_at')::timestamptz from out where label = 'plain'), now() + interval '7 days', 'seven days unless asked');
select throws_ok('select * from public.share_links', '42501', null, 'the table is the server''s');
select tests.as_role('postgres');
select is((select count(*)::int from public.share_links s where s::text like '%' || pg_temp.token('plain') || '%'), 0, 'the link itself is not stored');

-- Opening, as anyone
select tests.as_role('anon');
insert into out values ('seen', public.shared_item(pg_temp.token('plain')));
select is((select res->>'name' from out where label = 'seen'), 'Sony TV', 'anyone with the link sees the thing');
select is((select res->'coverages' from out where label = 'seen'),
  '[{"kind":"warranty","part_name":null,"starts_on":"2025-08-09","ends_on":"2027-08-08"}]'::jsonb, 'its warranty, not the owner''s insurance');
select is((select res->'services' from out where label = 'seen'),
  '[{"happened_on":"2026-03-12","summary":"Panel checked","provider":"Sony Service Centre","under_warranty":true}]'::jsonb, 'what was repaired, not what it cost');
select is((select jsonb_build_array(res->'price_paise', res->'serial_no') from out where label = 'seen'), '[null,null]'::jsonb, 'no price or serial unless chosen');
select ok((select res::text !~ 'SERIAL1|5499000|ORDER1|SECRETNOTE|POLICY|SERVICENOTE|77700|ACKO|Amit|Priya|Sharma|example.com|00000000' from out where label = 'seen'),
  'nothing about the people, and no ids');
insert into out values ('seen all', public.shared_item(pg_temp.token('all')));
select is((select jsonb_build_array(res->'price_paise', res->'serial_no', res->'services') from out where label = 'seen all'),
  '[5499000,"SERIAL1",[]]'::jsonb, 'what was chosen is what is shown');
select is(public.shared_item('222222222222'), null, 'a guess shows nothing');
select is(public.shared_item('''; drop'), null, 'nor does nonsense');
select is(public.shared_item(null), null, 'nor nothing');
select throws_ok('select public.share_links_list()', '42501', null, 'strangers can''t list links');
select throws_ok('select public.share_link_stop(gen_random_uuid())', '42501', null, 'or stop them');

-- The list
select public.shared_item(pg_temp.token('plain'));
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select is((select sum((l->>'opened')::int) from jsonb_array_elements(public.share_links_list()) l), 3::bigint, 'the family sees the links and how often they were opened');
select ok((select bool_and((l->>'works')::boolean and not (l->>'mine')::boolean) from jsonb_array_elements(public.share_links_list()) l), 'both work; someone else made them');
select ok(public.share_links_list()::text !~ 'token|hash', 'without the links themselves');
select tests.as_user('00000000-0000-0000-0000-00000000000c');
select is(public.share_links_list(), '[]'::jsonb, 'a viewer has none');

-- Ending
select tests.as_user('00000000-0000-0000-0000-00000000000d');
select public.share_link_stop((select (res->>'id')::uuid from out where label = 'plain'));
select isnt(public.shared_item(pg_temp.token('plain')), null, 'a stranger can''t stop it');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select public.share_link_stop((select (res->>'id')::uuid from out where label = 'plain'));
select is(public.shared_item(pg_temp.token('plain')), null, 'the owner can, at once');
select is((select count(*)::int from jsonb_array_elements(public.share_links_list()) l where not (l->>'works')::boolean), 1, 'it stays in the list as ended');

select tests.as_role('postgres');
create temp table mine as select id from public.vaults where owner_id = '00000000-0000-0000-0000-00000000000b' and kind = 'personal';
update public.vault_members set role = 'viewer' where user_id = '00000000-0000-0000-0000-00000000000b' and vault_id = '10000000-0000-0000-0000-000000000001';
select is(public.shared_item(pg_temp.token('all')), null, 'it ends when its maker may no longer change the thing');
update public.vault_members set role = 'member' where user_id = '00000000-0000-0000-0000-00000000000b' and vault_id = '10000000-0000-0000-0000-000000000001';
select isnt(public.shared_item(pg_temp.token('all')), null, '(and only then)');
grant select on mine to authenticated;
select tests.as_user('00000000-0000-0000-0000-00000000000b');
select public.item_move('20000000-0000-0000-0000-000000000001', (select id from mine));
select isnt(public.shared_item(pg_temp.token('all')), null, 'it follows the thing to another vault');
select tests.as_user('00000000-0000-0000-0000-00000000000a');
select is(public.share_links_list(), '[]'::jsonb, 'where the family no longer sees it');
select tests.as_role('postgres');
update public.items set deleted_at = now() where id = '20000000-0000-0000-0000-000000000001';
select is(public.shared_item(pg_temp.token('all')), null, 'it ends with the thing');
update public.items set deleted_at = null where id = '20000000-0000-0000-0000-000000000001';
update public.profiles set deleted_at = now() where id = '00000000-0000-0000-0000-00000000000b';
select is(public.shared_item(pg_temp.token('all')), null, 'and with its maker''s account');
update public.profiles set deleted_at = null where id = '00000000-0000-0000-0000-00000000000b';
update public.share_links set created_at = now() - interval '8 days', expires_at = now() - interval '1 second';
select is(public.shared_item(pg_temp.token('all')), null, 'and when its time is up');

-- Not without end, and the account's erasure still works
select tests.as_user('00000000-0000-0000-0000-00000000000b');
select lives_ok($$select public.share_link_create('20000000-0000-0000-0000-000000000001') from generate_series(1, 20)$$, 'twenty a day');
select throws_ok($$select public.share_link_create('20000000-0000-0000-0000-000000000001')$$, 'P0001', 'too_many', 'and no more');
select tests.as_role('postgres');
select lives_ok($$select public.erase_account('00000000-0000-0000-0000-00000000000b')$$, 'an account with links can be erased');

select * from finish();
rollback;
