-- What the security review of extra-private things changed (20261222150000_extra_private_review.sql):
-- old sealed copies are refused, not taken; forwarded copies go; the purge; new recovery codes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'amit@example.com', '{"name":"Amit"}', 'authenticated', 'authenticated');
create temp table ids as select
  (select id from public.vaults where owner_id = '00000000-0000-0000-0000-00000000000a' and kind = 'personal') as mine,
  '20000000-0000-0000-0000-000000000001'::uuid as passport,
  '20000000-0000-0000-0000-000000000002'::uuid as fridge;
grant select on ids to authenticated;

create schema tests;
grant usage on schema tests to authenticated;
create function tests.as_amit(signed_in timestamptz default now(), method text default 'otp') returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000a',
    'role', 'authenticated', 'amr', json_build_array(json_build_object('method', method,
      'timestamp', extract(epoch from signed_in)::bigint)))::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
/** One change of one item, pushed */
create function tests.push(change jsonb, base_seq bigint, base jsonb) returns jsonb language sql as $$
  select public.sync_push(jsonb_build_array(jsonb_build_object('table', 'items', 'op', 'upsert',
    'base_seq', base_seq, 'base', base, 'row', change || jsonb_build_object('updated_at', now()))))
$$;
create function tests.seq(item uuid) returns bigint language sql as $$
  select server_seq from public.items where id = item
$$;
grant execute on all functions in schema tests to authenticated;
select tests.as_amit();

-- 1. Making a thing private over words this phone hasn't seen -----------------------------------------
insert into public.items (id, vault_id, name, notes) select passport, mine, 'Passport', 'Old note' from ids;
create temp table seen as select tests.seq(passport) as seq from ids;
grant select on seen to authenticated;
update public.items set notes = 'New note from the other phone' from ids where id = passport;
create temp table answer as select tests.push(
  jsonb_build_object('id', passport, 'vault_id', mine, 'name', 'Extra private', 'notes', null, 'sealed', 'v1.T2xk'),
  (select seq from seen), '{"sealed": null, "name": "Passport", "notes": "Old note"}') a from ids;
select is((select a->'rejected'->0->>'code' from answer), 'stale_sealed', 'made from an older copy: refused');
select is((select a->'rejected'->0->'server_row'->>'notes' from answer), 'New note from the other phone',
          'with the row as it is now, to merge');
select is((select notes from public.items, ids where id = passport), 'New note from the other phone', 'nothing is lost');
select is((select jsonb_array_length(tests.push(
  jsonb_build_object('id', passport, 'vault_id', mine, 'name', 'Extra private', 'notes', null, 'sealed', 'v1.TmV3'),
  tests.seq(passport), '{"sealed": null, "name": "Passport", "notes": "New note from the other phone"}')->'applied')
  from ids), 1, 'merged and sealed again, it is taken');

-- Two private edits of the same thing
select is((select tests.push(jsonb_build_object('id', passport, 'vault_id', mine, 'name', 'Extra private', 'sealed', 'v1.Qg'),
  tests.seq(passport), '{"sealed": "v1.T2xk"}')->'rejected'->0->>'code' from ids), 'stale_sealed',
  'a sealed copy made from another sealed copy than the server''s is refused');
select is((select jsonb_array_length(tests.push(jsonb_build_object('id', passport, 'vault_id', mine, 'name', 'Extra private',
  'sealed', 'v1.Qg'), 0, '{"sealed": "v1.TmV3"}')->'applied') from ids), 1,
  'one made from the server''s own is taken, whatever changed beside it');
-- A change to readable columns brings the sealed copy along, unchanged
select is((select jsonb_array_length(tests.push(jsonb_build_object('id', passport, 'vault_id', mine, 'name', 'Extra private',
  'status', 'sold', 'sealed', 'v1.TmV3'), 0, '{"status": "active"}')->'applied') from ids), 1,
  'a change to readable columns with an older sealed copy is taken');
select is((select sealed || ' ' || status from public.items, ids where id = passport), 'v1.Qg sold',
  'and leaves the sealed copy alone');

-- Turning it off with a copy older than the server's
select is((select tests.push(jsonb_build_object('id', passport, 'vault_id', mine, 'name', 'Passport', 'sealed', null),
  0, '{"sealed": "v1.TmV3", "name": "Extra private"}')->'rejected'->0->>'code' from ids), 'stale_sealed',
  'turned off from an older copy: refused');
select is((select tests.push(jsonb_build_object('id', passport, 'vault_id', mine, 'name', 'Passport', 'sealed', null),
  0, null)->'rejected'->0->>'code' from ids), 'stale_sealed', 'a whole row without a base too');
select is((select jsonb_array_length(tests.push(jsonb_build_object('id', passport, 'vault_id', mine, 'name', 'Passport',
  'sealed', null), tests.seq(passport), '{"sealed": "v1.Qg", "name": "Extra private"}')->'applied') from ids), 1,
  'from the newest copy it is taken');
select is((select name from public.items, ids where id = passport), 'Passport', 'and the words are readable again');
-- The web dashboard sends neither `sealed` nor a base
select is((select jsonb_array_length(tests.push(jsonb_build_object('id', passport, 'vault_id', mine, 'name', 'Passport 2'),
  tests.seq(passport), null)->'applied') from ids), 1, 'a change that says nothing about sealing works as before');

-- 2. Forwarded copies --------------------------------------------------------------------------------
insert into public.items (id, vault_id, name) select fridge, mine, 'Fridge' from ids;
reset role;
insert into public.inbound_emails (user_id, message_id, from_addr, subject, received_at, raw_key) values
  ('00000000-0000-0000-0000-00000000000a', 'm1', 'shop@example.com', 'Your fridge', '2026-12-20T10:00:00Z', 'raw/m1.eml');
insert into public.forwarded_bills (id, user_id, channel, title, body, file_name, mime_type, file_key, state, item_id, received_at)
  select x.id::uuid, '00000000-0000-0000-0000-00000000000a', 'email', 'Your fridge', 'LG 260 L', x.name, 'application/pdf',
         x.key, x.state, case when x.linked then ids.fridge end, '2026-12-20T10:00:00Z'
  from ids, (values ('70000000-0000-0000-0000-000000000001', 'bill.pdf', 'f/1', 'saved', true),
                    ('70000000-0000-0000-0000-000000000002', 'other.pdf', 'f/2', 'new', false)) x(id, name, key, state, linked);
insert into public.forwarded_bills (id, user_id, channel, title, body, state, received_at) values
  ('70000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000a', 'whatsapp', 'Stabiliser', 'V-Guard', 'new', now());
select tests.as_amit();
update public.items set status = 'sold' from ids where id = fridge;
select is((select count(*)::int from public.forwarded_bills), 3, 'a thing that isn''t private keeps its forwarded bill');
update public.items set sealed = 'v1.RnJpZGdl' from ids where id = fridge;
reset role;
select is((select array_agg(id::text order by id) from public.forwarded_bills
           where user_id = '00000000-0000-0000-0000-00000000000a'), array[
  '70000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000003'],
  'made private, the readable copy of its bill goes');
select is((select title || body from public.forwarded_bills where id = '70000000-0000-0000-0000-000000000002'), null,
  'and the email''s words on another bill of it');
select is((select body from public.forwarded_bills where id = '70000000-0000-0000-0000-000000000003'), 'V-Guard',
  'other bills stay as they are');
select is((select array_agg(file_key order by file_key) from public.files_to_delete where file_key in ('f/1', 'f/2', 'raw/m1.eml')),
  array['f/1', 'raw/m1.eml'], 'their files are deleted');
select is((select from_addr || coalesce(subject, '') || coalesce(raw_key, '') || message_id from public.inbound_emails
  where message_id = 'm1'), '-m1', 'of the email only its id stays');
select tests.as_amit();
update public.forwarded_bills set state = 'saved', item_id = (select fridge from ids)
  where id = '70000000-0000-0000-0000-000000000003';
reset role;
select is((select count(*)::int from public.forwarded_bills where id = '70000000-0000-0000-0000-000000000003'), 0,
  'saved to a thing that is private already, it goes at once');
select tests.as_amit();
select throws_ok('select public.drop_forwarded(fridge) from ids', '42501', null, 'the app can''t call it');

-- 3. The purge ----------------------------------------------------------------------------------------
insert into public.coverages (vault_id, item_id, kind, provider, starts_on, ends_on, sealed)
  select mine, fridge, 'warranty', 'LG', '2026-01-01', '2027-01-01', 'v1.Q292' from ids;
insert into public.renewals (vault_id, item_id, kind, title, due_on, sealed)
  select mine, fridge, 'amc', 'AMC', '2027-01-01', 'v1.UmVu' from ids;
insert into public.service_events (vault_id, item_id, happened_on, summary, sealed)
  select mine, fridge, '2026-02-01', 'Gas', 'v1.U2Vy' from ids;
insert into public.claims (id, vault_id, item_id, fault_text, sealed)
  select '50000000-0000-0000-0000-000000000001', mine, fridge, 'Leaks', 'v1.Q2xh' from ids;
insert into public.claim_events (vault_id, claim_id, status, note, sealed)
  select mine, '50000000-0000-0000-0000-000000000001', 'open', 'Called', 'v1.RXZl' from ids;
insert into public.documents (vault_id, item_id, kind, file_key, mime_type, bytes, sha256, source, sealed)
  select mine, fridge, 'invoice', 'x', 'application/pdf', 100, repeat('d', 64), 'scan', 'v1.RG9j' from ids;
reset role;
do $$ declare t text; begin
  foreach t in array array['claim_events', 'claims', 'service_events', 'documents', 'coverages', 'renewals', 'items'] loop
    execute format('update public.%I set deleted_at = now() - interval ''31 days'' where vault_id = (select mine from ids)
                    and sealed is not null', t);
  end loop;
end $$;
select is(public.blank_deleted_rows(now() - interval '30 days'), 7, 'each deleted private row is blanked');
select is((select count(*)::int from (
    select sealed from public.items where vault_id = (select mine from ids) and deleted_at is not null
    union all select sealed from public.coverages where vault_id = (select mine from ids)
    union all select sealed from public.renewals where vault_id = (select mine from ids)
    union all select sealed from public.service_events where vault_id = (select mine from ids)
    union all select sealed from public.claims where vault_id = (select mine from ids)
    union all select sealed from public.claim_events where vault_id = (select mine from ids)
    union all select sealed from public.documents where vault_id = (select mine from ids)) x where sealed is not null), 0,
  'and its sealed copy goes too');
select is((select name from public.items, ids where id = fridge), '-', 'no placeholder is put back');
select is(public.blank_deleted_rows(now() - interval '30 days'), 0, 'the next night finds nothing to do');

-- 4. A new recovery code --------------------------------------------------------------------------------
select tests.as_amit();
select is(public.private_key_renew('v1.TmV3', '0123456789abcdef')->>'outcome', 'other_key', 'nothing to renew before set up');
select public.private_key_save('v1.T2xk', '0123456789abcdef');
select tests.as_amit(now() - interval '11 minutes');
select is(public.private_key_renew('v1.TmV3', '0123456789abcdef')->>'outcome', 'sign_in', 'only straight after signing in');
select tests.as_amit(now(), 'token_refresh');
select is(public.private_key_renew('v1.TmV3', '0123456789abcdef')->>'outcome', 'sign_in', 'a refreshed session isn''t that');
select tests.as_amit();
select is(public.private_key_renew('v1.TmV3', 'fedcba9876543210')->>'outcome', 'other_key', 'and only the same key');
select is(public.private_key_renew('v1.TmV3', '0123456789abcdef')->>'outcome', 'saved', 'then it is saved');
select is(public.private_key_get(), '{"locked": "v1.TmV3", "key_id": "0123456789abcdef", "older": ["v1.T2xk"]}'::jsonb,
  'the copy for the old code stays for now');
select is(public.private_key_renew('v1.TmV3', '0123456789abcdef')->>'outcome', 'saved', 'the same again changes nothing');
do $$ begin
  for i in 1 .. 4 loop perform public.private_key_renew('v1.Tm' || i, '0123456789abcdef'); end loop;
end $$;
select is(public.private_key_renew('v1.Tm9', '0123456789abcdef')->>'outcome', 'too_many', 'five times a week at most');
select throws_ok('select * from public.private_keys_old', '42501', null, 'the table itself is closed');
reset role;
update public.private_keys_old set until = now() - interval '1 minute';
select tests.as_amit();
select is(public.private_key_get()->'older', '[]'::jsonb, 'after a week the old codes open nothing');
reset role;
select is((select schedule from cron.job where jobname = 'old-recovery-codes'), '40 22 * * *', 'and are deleted every night');
delete from auth.identities where user_id = '00000000-0000-0000-0000-00000000000a';
delete from public.private_keys where user_id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.private_keys_old where user_id = '00000000-0000-0000-0000-00000000000a'), 0, 'they go with the account''s key');

select * from finish();
rollback;
