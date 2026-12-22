-- Server reminders: who gets a push, when, and only once.
begin;
select plan(43);
insert into auth.users (id, email)
  select ('e1000000-0000-4000-8000-00000000000' || n)::uuid, 'push' || n || '@example.com' from generate_series(1, 3) n;
create function pg_temp.u(n int) returns uuid language sql immutable as $$ select ('e1000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.as_user(n int) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true);
  set local role authenticated; end $$;
create function pg_temp.tok(n int) returns text language sql immutable as $$ select 'ExponentPushToken[abcdefghij' || n || ']' $$;
create function pg_temp.due(at timestamptz) returns text language sql as
  $$ select string_agg(token || ' ' || offset_days, ',' order by token) from public.claim_due_reminders(at) $$;

-- The phone's rules (packages/shared/src/reminders.test.ts has the same cases)
select is(public.reminder_time('09:00', '21:00', '08:00'), '09:00'::time, 'a daytime reminder stays');
select is(public.reminder_time('06:30', '21:00', '08:00'), '08:00'::time, 'early morning waits for quiet hours to end');
select is(public.reminder_time('22:15', '21:00', '08:00'), '20:00'::time, 'late evening comes before they start');
select is(public.reminder_time('13:30', '13:00', '15:00'), '15:00'::time, 'quiet hours in the day');
select is(public.reminder_time('nonsense', '21:00', '21:00'), '09:00'::time, 'a bad time is nine');
select is(public.reminder_offsets(null, '{}', 'insurance'), array[15, 3, 0], 'our days');
select is(public.reminder_offsets(null, '{"offsets":{"insurance":[10,"x",999]}}', 'insurance'), array[10], 'the person''s days');
select is(public.reminder_offsets(array[5], '{"offsets":{"insurance":[10]}}', 'insurance'), array[5], 'the thing''s own days');
select is(public.reminder_offsets(array[7, 7, null, -1, 2147483647], '{}', 'insurance'), array[7], 'repeats and nonsense are dropped');
select is(public.reminder_offsets('{}', '{}', 'insurance'), '{}'::int[], 'no days means no reminders');
select is(public.reminder_group('amc') || ' ' || public.reminder_group('renewal_amc'), 'warranty other_renewal', 'an AMC cover and an AMC renewal differ');

-- Phones
select pg_temp.as_user(1);
select lives_ok($$select public.register_device('d1000000-0000-4000-8000-000000000001', 'android', pg_temp.tok(1), '1.0', 0)$$, 'a phone registers');
select throws_ok($$select public.register_device('d1000000-0000-4000-8000-000000000001', 'android', 'https://evil', '1.0', 0)$$, 'P0001', 'bad_token', 'only with a real token');
select throws_ok($$select * from public.devices$$, '42501', null, 'the list is closed');
insert into public.items (id, vault_id, name, category)
  select 'f1000000-0000-4000-8000-000000000001', id, 'Fridge', 'appliance' from public.vaults where owner_id = auth.uid();
insert into public.coverages (id, vault_id, item_id, kind, starts_on, ends_on)
  select 'f1000000-0000-4000-8000-000000000002', vault_id, id, 'warranty', '2026-01-01', '2027-01-31' from public.items where name = 'Fridge';
reset role;

-- 30 days before 31 Jan is 1 Jan, 09:00 in India = 03:30 UTC
select is(pg_temp.due('2027-01-01 03:29+00'), null, 'not a minute early');
select is(pg_temp.due('2027-01-01 03:35+00'), pg_temp.tok(1) || ' 30', 'on time, to a phone that has not synced since');
select is(pg_temp.due('2027-01-01 03:36+00'), null, 'and once');
select is(pg_temp.due('2027-01-01 03:50+00'), pg_temp.tok(1) || ' 30', 'again if the run that took it died');
select public.reminders_sent(array(select id from public.reminders where user_id = pg_temp.u(1)), '{}');
select is(pg_temp.due('2027-01-01 04:10+00'), null, 'never once it was sent');
select is(pg_temp.due('2027-01-24 06:00+00'), null, 'nor hours late');

update public.devices set last_pull_seq = (select max(server_seq) from public.coverages), last_seen_at = '2027-01-20' where push_token = pg_temp.tok(1);
select is(pg_temp.due('2027-01-24 03:35+00'), null, 'a phone that knows makes its own reminder');
update public.devices set last_seen_at = '2026-12-20' where push_token = pg_temp.tok(1);
select is(pg_temp.due('2027-01-24 03:40+00'), pg_temp.tok(1) || ' 7', 'unless it has not been opened for a month');
update public.items set status = 'sold' where name = 'Fridge';
select is(pg_temp.due('2027-01-30 03:35+00'), null, 'a sold thing is quiet');
update public.items set status = 'active' where name = 'Fridge';

-- One person's bad data must not stop the others' reminders
update public.devices set last_pull_seq = 0 where push_token = pg_temp.tok(1);
select pg_temp.as_user(3);
select public.sync_push(jsonb_build_array(jsonb_build_object('table', 'profiles', 'op', 'upsert', 'base_seq', 999999999,
  'row', jsonb_build_object('id', auth.uid(), 'time_zone', 'Nowhere/Land', 'updated_at', now()))));
select is((select time_zone from public.profiles where id = auth.uid()), 'Asia/Kolkata', 'an unknown time zone is put right');
select public.register_device('d1000000-0000-4000-8000-000000000009', 'android', 'ExponentPushToken[zzzzzzzzzzz]', '1.0', 0);
insert into public.renewals (vault_id, kind, title, due_on, reminder_offsets)
  select id, 'puc', 'Odd', '2027-01-30', array[0, 0, 32767] from public.vaults where owner_id = auth.uid();
reset role;
select is(pg_temp.due('2027-01-30 03:36+00'), pg_temp.tok(1) || ' 1,ExponentPushToken[zzzzzzzzzzz] 0', 'and odd lists of days stop nobody');
set local role anon;
select lives_ok($$select public.forget_device('d1000000-0000-4000-8000-000000000009')$$, 'a signed-out phone can still be forgotten');
reset role;

-- The family
insert into public.vaults (id, kind, name, owner_id) values ('f1000000-0000-4000-8000-00000000000f', 'family', 'F', pg_temp.u(1));
insert into public.vault_members (vault_id, user_id, role, gets_reminders) values
  ('f1000000-0000-4000-8000-00000000000f', pg_temp.u(1), 'owner', false),
  ('f1000000-0000-4000-8000-00000000000f', pg_temp.u(2), 'member', true);
insert into public.renewals (id, vault_id, kind, title, due_on, reminder_offsets) values
  ('f1000000-0000-4000-8000-000000000003', 'f1000000-0000-4000-8000-00000000000f', 'puc', 'PUC', '2027-03-10', array[0]);
insert into public.devices (id, user_id, platform, push_token) values ('d1000000-0000-4000-8000-000000000002', pg_temp.u(2), 'ios', pg_temp.tok(2));
select is(pg_temp.due('2027-03-10 03:35+00'), pg_temp.tok(2) || ' 0', 'family reminders go to members who want them');
update public.renewals set due_on = '2027-03-11', remind_user_ids = array[pg_temp.u(1)] where title = 'PUC';
select is(pg_temp.due('2027-03-11 03:35+00'), pg_temp.tok(1) || ' 0', 'or to the people picked');
update public.renewals set due_on = '2027-03-12', last_done_on = '2027-03-11' where title = 'PUC';
select is(pg_temp.due('2027-03-12 03:35+00'), null, 'a finished renewal is quiet');

-- New bills
insert into public.forwarded_bills (user_id, channel, title, body, received_at) values
  (pg_temp.u(2), 'email', 'Older', 'x', '2027-03-10 02:00+00'), (pg_temp.u(2), 'whatsapp', 'Newest', 'x', '2027-03-10 02:05+00'),
  (pg_temp.u(3), 'email', 'No phone', 'x', '2027-03-10 02:00+00');
select is((select count(*)::int from public.claim_new_bills('2027-03-10 02:10+00')), 0, 'not at 07:40, in quiet hours');
select is((select title || ' ' || bills from public.claim_new_bills('2027-03-10 03:00+00')), 'Newest 2', 'one push for both, after them');
select is((select count(*)::int from public.claim_new_bills('2027-03-10 03:15+00')), 0, 'and once');

-- Moving a phone to someone else, and tokens that died
select pg_temp.as_user(3);
select public.register_device('d1000000-0000-4000-8000-000000000003', 'android', pg_temp.tok(1), '1.0', 5);
reset role;
select is((select count(*)::int from public.devices where push_token = pg_temp.tok(1)), 1, 'a token has one owner');
select pg_temp.as_user(2);
select public.forget_device('d1000000-0000-4000-8000-000000000002');
reset role;
select is((select string_agg(push_token, ',') from public.devices where user_id in (pg_temp.u(2), pg_temp.u(3))), pg_temp.tok(1), 'signing out forgets the phone');
select public.reminders_sent('{}', array[pg_temp.tok(1)]);
select is((select count(*)::int from public.devices where push_token = pg_temp.tok(1)), 0, 'a dead token goes');

-- A busy morning: more than the API's 1,000 rows, in parts, everything once
insert into public.devices (id, user_id, platform, push_token) values ('d1000000-0000-4000-8000-000000000005', pg_temp.u(2), 'ios', pg_temp.tok(5));
insert into public.renewals (vault_id, kind, title, due_on, reminder_offsets)
  select v.id, 'puc', 'Many ' || n, '2027-05-10', array[0]
  from public.vaults v, generate_series(1, 1100) n where v.owner_id = pg_temp.u(2) and v.kind = 'personal';
create temp table got (part int, reminder uuid);
do $$ begin for i in 1..5 loop
  insert into got select i, reminder from public.claim_due_reminders('2027-05-10 03:35+00');
end loop; end $$;
select cmp_ok((select max(n) from (select count(*) n from got group by part) x), '<=', 1000::bigint, 'no part is cut by the API');
select is((select count(distinct reminder)::int from got), 1100, 'and together they are everything');
select is((select count(*)::int from got), 1100, 'once each');
select is((select count(*)::int from got where part = 5), 0, 'then there is nothing left');
insert into public.devices (id, user_id, platform, push_token)
  select gen_random_uuid(), pg_temp.u(3), 'ios', 'ExponentPushToken[many' || n || ']' from generate_series(1, 450) n;
insert into public.forwarded_bills (user_id, channel, title, body, received_at)
  select pg_temp.u(n), 'email', 'Bill', 'x', '2027-05-10 03:30+00' from generate_series(2, 3) n;
create temp table told (part int, token text);
do $$ begin for i in 1..3 loop
  insert into told select i, token from public.claim_new_bills('2027-05-10 03:35+00');
end loop; end $$;
select is((select count(distinct token)::int from told), (select count(*)::int from public.devices
  where user_id in (pg_temp.u(2), pg_temp.u(3)) and push_token is not null), 'new bills reach every phone');
select is((select count(*)::int from told where part = 3), 0, 'and end too');

select lives_ok($$select public.call_cron('cron-reminders')$$, 'without its secrets the schedule does nothing');
select pg_temp.as_user(1);
select throws_ok($$select * from public.claim_due_reminders()$$, '42501', null, 'the app cannot see what is due');
select * from finish();
rollback;
