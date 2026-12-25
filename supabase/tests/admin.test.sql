-- The admin panel's functions: only for the team, only with a fresh code, and all of it written down.
begin;
select plan(52);

insert into auth.users (id, email) values
  ('ad000000-0000-4000-8000-000000000001', 'boss@example.com'), ('ad000000-0000-4000-8000-000000000002', 'person@example.com');
insert into public.admins (user_id) values ('ad000000-0000-4000-8000-000000000001');
delete from public.waitlist;
insert into public.waitlist (email, language) values ('w1@example.com', 'en'), ('w2@example.com', 'hi');
insert into public.feedback (id, user_id, kind, message) values
  ('ad000000-0000-4000-8000-0000000000f1', 'ad000000-0000-4000-8000-000000000002', 'bug', 'My secret words');

create function pg_temp.be(n int, aal text, typed interval default '1 minute') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'ad000000-0000-4000-8000-00000000000' || n,
    'role', 'authenticated', 'aal', aal, 'amr', jsonb_build_array(
      jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint),
      jsonb_build_object('method', case when aal = 'aal2' then 'totp' else 'otp' end,
        'timestamp', extract(epoch from now() - typed)::bigint)))::text, true) $$;
-- Every function people signed in may call, with nothing in it, as SQL
create function pg_temp.let_in() returns setof text language plpgsql as $$
declare f record;
begin
  for f in select p.oid::regprocedure::text name, p.proname,
      (select coalesce(string_agg(format('null::%s', format_type(t, null)), ', '), '') from unnest(p.proargtypes) t) args
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%'
      and p.proname <> 'admin_is_member' and has_function_privilege('authenticated', p.oid, 'execute') loop
    begin
      execute format('select public.%I(%s)', f.proname, f.args);
      return next f.name;
    exception when insufficient_privilege then null; when others then return next f.name || ' ' || sqlstate;
    end;
  end loop;
end $$;

select ok((select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%'
  and has_function_privilege('authenticated', p.oid, 'execute')) >= 19, 'the functions are there');
select is((select count(*)::int from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%'
  and has_function_privilege('anon', p.oid, 'execute')), 0, 'none for people not signed in');
select ok(not has_function_privilege('authenticated', 'public.admin_wrote(text,text)', 'execute'), 'nobody writes the log by hand');

set local role authenticated;
select pg_temp.be(2, 'aal2');
select is_empty('select * from pg_temp.let_in()', 'a person who is not an admin gets into nothing, even with a code');
select is(public.admin_is_member(), false, 'and is told so');
select throws_ok('select * from public.admins', '42501', null, 'the list of admins is closed');
select throws_ok('select * from public.admin_activity', '42501', null, 'and the log');
select throws_ok('select * from public.feedback_handling', '42501', null, 'and the notes on feedback');
select pg_temp.be(1, 'aal1');
select is(public.admin_is_member(), true, 'an admin is known before the code');
select is_empty('select * from pg_temp.let_in()', 'but gets into nothing without it');
select pg_temp.be(1, 'aal2', '13 hours');
select is_empty('select * from pg_temp.let_in()', 'nor with one from yesterday');

select pg_temp.be(1, 'aal2');
select lives_ok('select public.admin_enter()', 'with a fresh code they are in');
select ok(public.admin_overview() ?& array['problems', 'feedback_new', 'metrics'], 'the overview');

select ok(exists (select 1 from public.admin_feedback() where message = 'My secret words'), 'new feedback is shown');
select public.admin_feedback_save('ad000000-0000-4000-8000-0000000000f1', true, 'Same as last week');
select ok(not exists (select 1 from public.admin_feedback() where message = 'My secret words'), 'and not once it is done');
select is((select note from public.admin_feedback('done') where message = 'My secret words'), 'Same as last week', 'its note is kept');

select is((select count(*)::int from public.admin_waitlist()), 2, 'the waitlist');
select is(jsonb_array_length(public.admin_waitlist_download()), 2, 'to download');
select public.admin_waitlist_remove('w1@example.com');
select is((select max(total) from public.admin_waitlist()), 1::bigint, 'and to take somebody off');

select throws_ok($$select public.admin_release_save('android', '1.0.0', '1.0.1', '', '', '')$$, '22023', 'bad_version', 'the oldest that works is never newer than the newest');
select throws_ok($$select public.admin_release_save('android', '1.10', '1.0.0', '', '', '')$$, '22023', 'bad_version', 'a version has three numbers');
select throws_ok($$select public.admin_release_save('android', '1.1.0', '1.0.0', '', '', 'javascript:x')$$, '22023', 'bad_link', 'the store page is a web address');
select lives_ok($$select public.admin_release_save('android', '1.10.0', '1.9.0', 'New', 'नया', '')$$, '1.10 is newer than 1.9');
select is((select latest_version from public.app_releases where platform = 'android'), '1.10.0', 'a release is saved');

select public.admin_notice_add('news', 'Later', 'बाद में', '', '', '', now() + interval '1 day', now() + interval '2 days');
select is((select count(*)::int from public.notices where title_en = 'Later'), 0, 'news that has not started is not on Home');
select public.admin_notice_end((select id from public.admin_notices() where title_en = 'Later'));
select ok(not exists (select 1 from public.admin_notices() where title_en = 'Later'), 'and can be taken back');

select public.admin_centre_save(null, 'Zzbrand', '', '', '', '1800 111 222', '', '', false);
select is((select count(*)::int from public.service_centres where brand = 'Zzbrand'), 0, 'a number nobody checked is not in the app');
create function pg_temp.zz() returns int language sql as
  $$ select (c->>'id')::int from jsonb_array_elements(public.admin_centres()) c where c->>'brand' = 'Zzbrand' $$;
select public.admin_centre_save(pg_temp.zz(), 'Zzbrand', '', '', '', '1800 111 222', '', '', true);
select is((select count(*)::int from public.service_centres where brand = 'Zzbrand'), 1, 'a checked one is');
select public.admin_centre_save(pg_temp.zz(), 'Zzbrand', '', '', '', '1800 111 333', '', '', false);
select is((select count(*)::int from public.service_centres where brand = 'Zzbrand'), 0, 'and not after the number changed');
select public.admin_centre_delete(pg_temp.zz());
select is(pg_temp.zz(), null, 'it can be deleted');

select public.admin_warranty_save(null, 'zzkind', '', 'Motor', 120, 'zz.com');
select is((select months::int from public.warranty_defaults where category = 'zzkind' and brand is null), 120, 'a usual warranty is saved');

-- Users and Sales: totals, without the team's own accounts
reset role;
create temp table was as select (select count(*) from public.profiles p where p.deleted_at is null
  and not exists (select 1 from public.admins a where a.user_id = p.id)) as people;
grant select on was to authenticated;
update public.profiles set created_at = now() - interval '10 days' where id = 'ad000000-0000-4000-8000-000000000002';
alter table was add column earlier bigint;
update was set earlier = (select count(*) from public.profiles p, (values (now() at time zone 'Asia/Kolkata')) t (n)
  where p.deleted_at is null and not exists (select 1 from public.admins a where a.user_id = p.id)
    and (p.created_at at time zone 'Asia/Kolkata')::date between t.n::date - 29 and t.n::date - 7);
-- Google Play's reviewers, with a plan nobody paid for
insert into auth.users (id, email) values ('ad000000-0000-4000-8000-000000000009', 'reviewer@example.com');
select public.review_plan('ad000000-0000-4000-8000-000000000009');
insert into public.devices (user_id, platform, app_version, last_seen_at) values
  ('ad000000-0000-4000-8000-000000000002', 'android', '9.9.9', now() - interval '3 days'),
  ('ad000000-0000-4000-8000-000000000002', 'android', '9.9.8', now() - interval '5 days'),
  ('ad000000-0000-4000-8000-000000000001', 'android', '9.9.7', now());
insert into public.subscriptions (id, user_id, plan, period, amount_paise, live, status, paid_count, paid_until, bought_at, cancel_at_end) values
  ('sub_adminYear', 'ad000000-0000-4000-8000-000000000002', 'plus', 'year', 119900, true, 'active', 1, now() + interval '300 days', now() - interval '20 days', false),
  ('order_adminOnce', null, 'family', 'month', 29900, true, 'paid', 1, now() + interval '5 days', now() - interval '2 days', false),
  ('sub_adminTest', null, 'plus', 'month', 14900, false, 'active', 1, now() + interval '5 days', now(), false),
  ('sub_adminNever', null, 'plus', 'month', 14900, true, 'created', 0, null, null, false),
  ('order_adminBack', null, 'plus', 'year', 119900, true, 'refunded', 1, now(), now() - interval '1 day', false);
select pg_temp.be(1, 'aal2');
set local role authenticated;
create function pg_temp.u(p text) returns jsonb language sql as $$ select public.admin_users(p) $$;
create function pg_temp.s(p text) returns jsonb language sql as $$ select public.admin_sales(p) $$;
select is((pg_temp.u('all')->>'people')::bigint, (select people from was), 'everybody but the team and Google''s reviewers is counted');
select is((pg_temp.u('7d')->'versions'->>'9.9.9')::int, 1, 'a person counts once, with their newest phone');
select ok(not (pg_temp.u('7d')->'versions' ?| array['9.9.8', '9.9.7']), 'not the older one, nor the team''s');
select is(pg_temp.u('today')->'versions'->>'9.9.9', null, 'nor somebody not seen in the period');
select is((pg_temp.u('30d')->>'joined')::int - (pg_temp.u('7d')->>'joined')::int, (select earlier::int from was), 'who joined 10 days ago is in 30 days, not in 7');
select ok((pg_temp.u('7d')->>'joined_before')::int >= 1, 'but in the 7 before');
select is(pg_temp.u('all')->>'joined_before', null, 'nothing comes before all');
select is(jsonb_array_length(pg_temp.u('7d')->'days'), 7, 'a day each, today with it');
select is((select sum((d->>'joined')::int) from jsonb_array_elements(pg_temp.u('30d')->'days') d), (pg_temp.u('30d')->>'joined')::bigint, 'the days add up to those who joined');
select ok(pg_temp.u('30d')::text not like '%person@%' and pg_temp.u('all')::text not like '%ad000000%', 'nobody''s address or id');
select is((pg_temp.s('all')->>'customers')::int, 2, 'who has paid, for real, and not had it back');
select is((pg_temp.s('all')->>'monthly_paise')::int, 119900 / 12, 'a year counts as a twelfth; paid once does not come again');
select is((pg_temp.s('7d')->>'bought')::int, 2, 'bought in the period');
select is((pg_temp.s('7d')->>'bought_paise')::int, 29900, 'without what was given back');
select is((pg_temp.s('7d')->>'refunded')::int, 1, 'which is counted apart');
select is(jsonb_array_length(pg_temp.s('today')->'latest'), 3, 'the latest, whatever the period, without tests and tries');
select ok(pg_temp.s('all')::text !~ '(sub|order)_admin|ad000000|@', 'and nobody''s number');

select results_eq('select action from public.admin_activity_list() where email = ''boss@example.com'' order by id limit 5',
  array['log_in', 'feedback_done', 'waitlist_download', 'waitlist_remove', 'release'], 'all of it is written down');
select ok(not exists (select 1 from public.admin_activity_list() where detail like '%secret%' or detail like '%w1@%'),
  'without people''s words or addresses');
select is((select count(*) from pg_temp.let_in()), (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname like 'admin\_%' and p.proname <> 'admin_is_member' and has_function_privilege('authenticated', p.oid, 'execute')),
  'the check that lets others into nothing lets an admin into all');
reset role;
select throws_ok('delete from public.admin_activity', '42501', null, 'and stays');
select * from finish();
rollback;
