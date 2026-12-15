-- WhatsApp forwarding (FR-CAP-10): linking, consent, quota, repeats, and who can read what.
begin;
select plan(27);

insert into auth.users (id, email) values
  ('a0000000-0000-4000-8000-000000000001', 'wa-a@example.com'),
  ('a0000000-0000-4000-8000-000000000002', 'wa-b@example.com');

create function pg_temp.as_user(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'a0000000-0000-4000-8000-00000000000' || n, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.receive(id text, kind text, extra jsonb default '{}', sender text default 'IN.111')
returns text language sql as $$
  select public.whatsapp_receive(jsonb_build_object('wamid', id, 'kind', kind, 'wa_user_id', sender,
    'phone', '919876543210') || extra)->>'outcome'
$$;

-- Linking
select is(pg_temp.receive('m1', 'bill', '{"body":"x"}'), 'not_linked', 'an unknown sender is told to link');
select is((select count(*)::int from public.forwarded_bills where user_id::text like 'a0000000-0000-4000-8000-%'), 0, 'and nothing of theirs is kept');
select is((select user_id from public.whatsapp_messages where wamid = 'm1'), null, 'not even who they are');

select pg_temp.as_user(1);
create temp table codes as select public.new_whatsapp_link_code()->>'code' code;
select matches((select code from codes), '^[A-HJKMNP-Z2-9]{6}$', 'a code has 6 clear characters');
select throws_ok($$select * from public.whatsapp_link_codes$$, '42501', null, 'codes are server only');
select throws_ok($$select public.whatsapp_receive('{}')$$, '42501', null, 'the app cannot act as the webhook');
select is(public.forwarding_status()->>'linked', 'false', 'not linked yet');
reset role;

select is(pg_temp.receive('m2', 'link', '{"code":"WRONG2"}'), 'bad_code', 'a wrong code does nothing');
select is(pg_temp.receive('m3', 'link', (select jsonb_build_object('code', code) from codes)), 'linked', 'the code links');
select is(pg_temp.receive('m4', 'link', (select jsonb_build_object('code', code) from codes), 'IN.222'), 'bad_code', 'only once');

select pg_temp.as_user(2);
create temp table codes2 as select public.new_whatsapp_link_code()->>'code' code;
reset role;
select is(pg_temp.receive('m5', 'link', (select jsonb_build_object('code', code) from codes2)), 'linked_elsewhere',
  'one WhatsApp account cannot serve two Sambhal accounts');

select pg_temp.as_user(2);
create temp table codes3 as select public.new_whatsapp_link_code()->>'code' code;
reset role;
update public.whatsapp_link_codes set expires_at = now() - interval '1 second';
select is(pg_temp.receive('m6', 'link', (select jsonb_build_object('code', code) from codes3), 'IN.222'), 'bad_code',
  'an old code does nothing');

-- Consent and quota
select is(pg_temp.receive('m7', 'bill', '{"body":"x"}'), 'consent_off', 'no consent, no bill');
insert into public.consents (user_id, purpose, granted, notice_version, created_at) values
  ('a0000000-0000-4000-8000-000000000001', 'email_ingest', false, 'v1', now() - interval '1 hour'),
  ('a0000000-0000-4000-8000-000000000001', 'email_ingest', true, 'v1', now());
select is(pg_temp.receive('m8', 'bill', '{"title":"invoice.pdf","file_name":"invoice.pdf","mime_type":"application/pdf","media_id":"77"}'),
  'saved', 'a bill is kept for review');
select is(pg_temp.receive('m8', 'bill', '{"body":"x"}'), 'repeat', 'the same message again is ignored');
select is(pg_temp.receive('m9', 'chat'), 'chat', 'chat does not use up the quota');
select is((select array_agg(distinct pg_temp.receive('q' || i, 'bill', '{"body":"x"}')) from generate_series(2, 10) i),
  array['saved'], 'ten bills a month on the free plan');
select is(pg_temp.receive('m10', 'bill', '{"body":"x"}'), 'quota', 'then the limit');
update public.entitlements set plan = 'plus' where user_id = 'a0000000-0000-4000-8000-000000000001';
select is(pg_temp.receive('m11', 'bill', '{"body":"x"}'), 'saved', 'paid plans have no limit');

-- Reading and reviewing
select pg_temp.as_user(1);
select is((select count(*)::int from public.forwarded_bills), 11, 'the user reads their own bills');
select is(public.forwarding_status()->>'used', '11', 'and sees how many are used');
select lives_ok($$update public.forwarded_bills set state = 'saved', item_id = gen_random_uuid() where media_id = '77'$$,
  'and marks one saved');
select throws_ok($$update public.forwarded_bills set body = 'changed'$$, '42501', null, 'but cannot rewrite it');
select pg_temp.as_user(2);
update public.forwarded_bills set state = 'discarded';
delete from public.whatsapp_links;
select is((select count(*)::int from public.forwarded_bills), 0, 'another user sees none of it');
reset role;
select is((select count(*)::int from public.forwarded_bills where user_id::text like 'a0000000-0000-4000-8000-%' and state = 'discarded'), 0, 'and changes none of it');
select is((select count(*)::int from public.whatsapp_links where user_id::text like 'a0000000-0000-4000-8000-%'), 1, 'nor the link');

select is(pg_temp.receive('m12', 'unlink'), 'unlinked', 'UNLINK in the chat unlinks');

select * from finish();
rollback;
