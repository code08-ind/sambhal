-- Email forwarding (FR-CAP-6): the address, who may send, consent, quota, repeats.
begin;
select plan(25);
select is(public.inbound_monthly_limit('free'), 3, 'three a month on the free plan');
-- Ten here, so that emails with many files can be tried
create or replace function public.inbound_monthly_limit(p public.plan_code) returns int
language sql immutable set search_path = '' as $$ select case p when 'free' then 10 else null end $$;

insert into auth.users (id, email) values
  ('a0000000-0000-4000-8000-000000000001', 'Amit.K@example.com'),
  ('a0000000-0000-4000-8000-000000000002', 'other@example.com');
create function pg_temp.as_user(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'a0000000-0000-4000-8000-00000000000' || n, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create temp table addr (local text);
grant all on addr to authenticated;
create function pg_temp.receive(id text, extra jsonb default '{}') returns text language sql as $$
  select public.email_receive(jsonb_build_object('to', (select local from addr), 'from', 'amit.k@example.com',
    'message_id', id, 'title', 'Your order', 'body', 'Total Rs 100') || extra)
$$;
create function pg_temp.files(n int) returns jsonb language sql as $$
  select jsonb_build_object('files', jsonb_agg(jsonb_build_object('file_key', 'inbound/x/' || i || '.pdf',
    'file_name', i || '.pdf', 'mime_type', 'application/pdf'))) from generate_series(1, n) i
$$;

select pg_temp.as_user(1);
select is(public.forwarding_status()->>'email_local', null, 'no address until asked for');
insert into addr select public.forwarding_address();
select matches((select local from addr), '^amitk\.[a-hjkmnp-z2-9]{6}$', 'an address that looks like its owner');
select is(public.forwarding_address(), (select local from addr), 'asking again gives the same one');
select is(public.forwarding_status()->>'email_local', (select local from addr), 'and the status shows it');
select throws_ok($$select * from public.inbound_addresses$$, '42501', null, 'the table is server only');
select throws_ok($$select public.email_receive('{}')$$, '42501', null, 'the app cannot act as the webhook');
reset role;

select is(pg_temp.receive('m0', '{"to":"nobody.abcdef"}'), 'refused', 'an unknown address');
select is(pg_temp.receive('m0', '{"from":"other@example.com"}'), 'refused', 'someone else''s email');
select is((select count(*)::int from public.inbound_emails where user_id::text like 'a0000000%'), 0, 'leaves no trace');
select is(pg_temp.receive('m1'), 'consent_off', 'no consent, no bill');
insert into public.consents (user_id, purpose, granted, notice_version) values
  ('a0000000-0000-4000-8000-000000000001', 'email_ingest', true, 'v1');
select is(pg_temp.receive('m2', jsonb_build_object('from', ' AMIT.K@Example.com ', 'to', upper((select local from addr)))),
  'saved', 'capitals do not matter');
select is(pg_temp.receive('m2'), 'repeat', 'the same email again is ignored');
select is(pg_temp.receive('m3', '{"body":null}'), 'empty', 'nothing to keep');
select is(pg_temp.receive('m4', pg_temp.files(3)), 'saved', 'three files');
select is((select count(*)::int from public.forwarded_bills where channel = 'email' and file_key is not null
  and user_id = 'a0000000-0000-4000-8000-000000000001'), 3, 'are three bills');
select is((select value::int from public.usage_counters where user_id = 'a0000000-0000-4000-8000-000000000001' and metric = 'inbound'),
  4, 'each counts');
select is(pg_temp.receive('m5', pg_temp.files(5)), 'saved', 'nine used');
select is(pg_temp.receive('m6', pg_temp.files(2)), 'quota', 'two more do not fit in ten');
select is(pg_temp.receive('m7'), 'saved', 'one does');
select is(pg_temp.receive('m8'), 'quota', 'then it is full');

select pg_temp.as_user(1);
select is((select count(*)::int from public.forwarded_bills), 10, 'the user sees their bills');
select isnt(public.forwarding_address(true), (select local from addr), 'a new address replaces the old');
select pg_temp.as_user(2);
select is((select count(*)::int from public.forwarded_bills), 0, 'others see nothing');
reset role;
select is(pg_temp.receive('m9'), 'refused', 'and the old one stops working');

select * from finish();
rollback;
