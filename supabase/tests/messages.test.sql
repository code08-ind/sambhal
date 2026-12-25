-- The monthly summary and WhatsApp reminders (20261220200000_messages.sql)
begin;
create extension if not exists pgtap with schema extensions;
select plan(46);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'amit@example.com',  '{"name":"Amit"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'priya@example.com', '{"name":"Priya"}', 'authenticated', 'authenticated');
-- (without a plan: paid_rules.test.sql)
insert into public.entitlements (user_id, plan, source) select id, 'plus', 'manual' from auth.users on conflict (user_id) do update set plan = excluded.plan, source = excluded.source;
create temp table v as select (select id from public.vaults where owner_id = '00000000-0000-0000-0000-00000000000a') id;
grant select on v to authenticated, service_role;
insert into public.items (id, vault_id, name, created_at) select x.id::uuid, v.id, x.name, x.at::timestamptz from v, (values
  ('20000000-0000-0000-0000-000000000001', 'Samsung Fridge', '2024-12-26'),
  ('20000000-0000-0000-0000-000000000002', 'LG Washing Machine', '2026-11-28'),
  ('20000000-0000-0000-0000-000000000003', 'Old TV', '2020-01-01')) x(id, name, at);
insert into public.coverages (id, vault_id, item_id, kind, starts_on, ends_on) select x.id::uuid, v.id, x.item::uuid, x.kind::public.coverage_kind, x.s::date, x.e::date from v, (values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'warranty', '2024-12-26', '2026-12-25'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'warranty', '2026-11-28', '2028-11-27'),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', 'warranty', '2020-01-01', '2021-01-01')) x(id, item, kind, s, e);
insert into public.renewals (id, vault_id, kind, title, due_on) select '40000000-0000-0000-0000-000000000001', v.id, 'vehicle_insurance', 'Car insurance', '2026-12-16' from v;

create function pg_temp.as_user(uid text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_server() returns void language plpgsql as $$ begin
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function pg_temp.digests(at timestamptz) returns text language sql as
  $$ select coalesce(string_agg(email || ' ' || today, ','), '') from public.claim_digests(at) $$;
create function pg_temp.wa(at timestamptz) returns text language sql as
  $$ select coalesce(string_agg(name || ' ' || offset_days, ',' order by name), '') from public.claim_due_whatsapp(at) $$;

-- Choices
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select is(public.message_prefs_get()->>'digest_on', 'false', 'off until turned on');
select is(public.message_prefs_get()->>'wa_on', 'false', 'both');
select throws_ok('select * from public.message_prefs', '42501', null, 'the stop token is not readable');
select is(public.message_prefs_set('{"digest_on":true}')->>'digest_on', 'true', 'turned on');
select throws_ok($$select public.message_prefs_set('{"wa_on":true}')$$, 'P0001', 'not_linked', 'WhatsApp needs a linked number');
select throws_ok($$select public.message_prefs_set('{"digest_language":"fr"}')$$, '23514', null, 'a language we have');
select throws_ok($$select public.message_prefs_set('{"wa_kinds":[]}')$$, '23514', null, 'some kind of reminder');
select throws_ok('select * from public.claim_digests()', '42501', null, 'only the server sends');

-- The summary: when
select pg_temp.as_server();
select is(pg_temp.digests('2026-11-30 12:00+05:30'), '', 'not on the last of the month');
select is(pg_temp.digests('2026-12-01 08:30+05:30'), '', 'not before 9');
select is(pg_temp.digests('2026-12-01 09:00+05:30'), 'amit@example.com 2026-12-01', 'on the 1st at 9, to who wants it');
select is(pg_temp.digests('2026-12-01 09:10+05:30'), '', 'not twice');
select is(pg_temp.digests('2026-12-01 10:00+05:30'), 'amit@example.com 2026-12-01', 'again when the first try died');
select public.digests_done(array['00000000-0000-0000-0000-00000000000a']::uuid[]);
select is(pg_temp.digests('2026-12-01 11:00+05:30'), '', 'done for the month');
select is(pg_temp.digests('2027-01-02 09:00+05:30'), 'amit@example.com 2027-01-02', 'and due the next, also a day late');
select is(pg_temp.digests('2027-01-02 10:00+05:30'), 'amit@example.com 2027-01-02', 'second try');
select is(pg_temp.digests('2027-01-02 11:00+05:30'), 'amit@example.com 2027-01-02', 'third');
select is(pg_temp.digests('2027-01-02 12:00+05:30'), '', 'no fourth');
select is(pg_temp.digests('2027-01-03 09:00+05:30'), '', 'too late after the 2nd');

-- The summary: what
create temp table d as select public.digest_of('00000000-0000-0000-0000-00000000000a', '2026-12-05') c;
select is((select c - '{ending_list,due_list,added_list}'::text[] from d), '{"things":3,"covered":2,"ending":1,"due":1,"added":1}'::jsonb, 'the numbers');
select is((select c->'ending_list' from d), '[{"name":"Samsung Fridge","kind":"warranty","part":null,"ends_on":"2026-12-25"}]'::jsonb, 'what ends in 60 days');
select is((select c->'due_list' from d), '[{"title":"Car insurance","due_on":"2026-12-16","kind":"vehicle_insurance"}]'::jsonb, 'what is due');
select is((select c->'added_list' from d), '[{"name":"LG Washing Machine","covered_until":"2028-11-27"}]'::jsonb, 'what was added last month');
select is((public.digest_of('00000000-0000-0000-0000-00000000000b', '2026-12-05')->>'things')::int, 0, 'nobody else''s things');

-- Stopping, and the sample
select is((select count(*)::int from public.digest_sample('00000000-0000-0000-0000-00000000000b')), 1, 'a sample before turning it on');
select is((select count(*)::int from public.digest_sample('00000000-0000-0000-0000-00000000000b')), 0, 'not one after the other');
create temp table t as select stop_token from public.message_prefs where user_id = '00000000-0000-0000-0000-00000000000a';
grant select on t to anon;
set local role anon;
select is(public.digest_stop(repeat('0', 48)), false, 'a guess stops nobody''s');
select is(public.digest_stop((select stop_token from t)), true, 'the link in the email stops it, logged out');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select is(public.message_prefs_get()->>'digest_on', 'false', 'and the app shows it');

-- WhatsApp: the same days and times as on the phone
reset role;
insert into public.whatsapp_links (user_id, wa_user_id, phone) values ('00000000-0000-0000-0000-00000000000a', 'WA1', '919800000000');
select pg_temp.as_server();
select is(pg_temp.wa('2026-12-13 09:05+05:30'), '', 'not unless turned on');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select is(public.message_prefs_set('{"wa_on":true}')->>'wa_on', 'true', 'turned on once linked');
select pg_temp.as_server();
select is(pg_temp.wa('2026-12-13 09:05+05:30'), 'Car insurance 3', 'three days before the insurance, without any phone of theirs');
select is(pg_temp.wa('2026-12-13 09:07+05:30'), '', 'once');
select is(pg_temp.wa('2026-12-13 09:20+05:30'), 'Car insurance 3', 'again if it did not go out');
select public.reminders_sent(array(select id from public.reminders), '{}');
select is(pg_temp.wa('2026-12-13 09:40+05:30'), '', 'and never after it did');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.message_prefs_set('{"wa_kinds":["renewal"]}');
select pg_temp.as_server();
select is(pg_temp.wa('2026-12-18 09:05+05:30'), '', 'warranties left out when not ticked');
select is(public.whatsapp_receive('{"wamid":"m1","wa_user_id":"WA1","kind":"stop"}')->>'outcome', 'reminders_off', 'the Stop button');
select is((select wa_on from public.message_prefs where user_id = '00000000-0000-0000-0000-00000000000a'), false, 'turns them off');
select is((select count(*)::int from public.whatsapp_links where user_id = '00000000-0000-0000-0000-00000000000a'), 1, 'and leaves bill forwarding alone');
select is(public.whatsapp_receive('{"wamid":"m2","wa_user_id":"WA2","kind":"stop"}')->>'outcome', 'not_linked', 'a stranger changes nothing');

-- Many people at once: in parts of 50, still ten a day for each
reset role;
insert into auth.users (id, email, aud, role)
  select ('00000000-0000-0000-0001-00000000000' || n)::uuid, 'wa' || n || '@example.com', 'authenticated', 'authenticated' from generate_series(1, 8) n;
insert into public.entitlements (user_id, plan, source) select id, 'plus', 'manual' from public.profiles where email like 'wa_@example.com' on conflict (user_id) do update set plan = excluded.plan, source = excluded.source;
insert into public.whatsapp_links (user_id, wa_user_id) select id, 'WA-' || id from public.profiles where email like 'wa_@example.com';
insert into public.message_prefs (user_id, wa_on) select id, true from public.profiles where email like 'wa_@example.com'
  on conflict (user_id) do update set wa_on = true;
insert into public.renewals (vault_id, kind, title, due_on, reminder_offsets)
  select w.id, 'puc', 'Many', '2027-05-10', array[0] from public.vaults w join public.profiles p on p.id = w.owner_id, generate_series(1, 12)
  where p.email like 'wa_@example.com';
select pg_temp.as_server();
create temp table parts (n int, person text);
do $$ begin for i in 1..4 loop
  insert into parts select i, wa_user_id from public.claim_due_whatsapp('2027-05-10 09:05+05:30');
end loop; end $$;
select is((select array_agg(c order by n) from (select n, count(*)::int c from parts group by n) x), array[50, 30], 'a part at a time, until none is left');
select is((select array_agg(distinct c) from (select count(*)::int c from parts group by person) x), array[10], 'ten for each person');

-- The free plan: five, once (20261226100000_free_plan_tries.sql)
reset role;
insert into auth.users (id, email, aud, role) values ('00000000-0000-0000-0002-000000000001', 'free-wa@example.com', 'authenticated', 'authenticated');
insert into public.whatsapp_links (user_id, wa_user_id) values ('00000000-0000-0000-0002-000000000001', 'WA-FREE');
insert into public.message_prefs (user_id, wa_on) values ('00000000-0000-0000-0002-000000000001', true)
  on conflict (user_id) do update set wa_on = true;
insert into public.renewals (vault_id, kind, title, due_on, reminder_offsets)
  select w.id, 'puc', 'Try', d::date, array[0] from public.vaults w, generate_series(1, 4), unnest(array['2027-06-10', '2027-06-20']) d
  where w.owner_id = '00000000-0000-0000-0002-000000000001';
select pg_temp.as_server();
select is((select count(*)::int from public.claim_due_whatsapp('2027-06-10 09:05+05:30')), 4, 'four due: four of the five tries');
select is(public.whatsapp_tries_left('00000000-0000-0000-0002-000000000001'), 1, 'one left');
select is((select count(*)::int from public.claim_due_whatsapp('2027-06-20 09:05+05:30')), 1, 'then only that one');
select is(public.whatsapp_allowed('00000000-0000-0000-0002-000000000001'), false, 'and no more');
select * from finish();
rollback;
