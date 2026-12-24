-- The nightly purge: what goes, what stays, and that nothing can stop it.
begin;
select plan(39);

insert into auth.users (id, email)
  select ('ee000000-0000-4000-8000-00000000000' || n)::uuid, 'purge' || n || '@example.com' from generate_series(1, 4) n;
create function pg_temp.u(n int) returns uuid language sql immutable as $$ select ('ee000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.home(n int) returns uuid language sql as
  $$ select id from public.vaults where owner_id = pg_temp.u(n) and kind = 'personal' $$;
create function pg_temp.act(n int) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated')::text, true) $$;

-- Person 1 leaves; 2 left only 10 days ago; 3 stays. 1 and 3 share a vault that 1 owns.
select pg_temp.act(1);
insert into public.entitlements (user_id, plan, source) select pg_temp.u(1), 'family', 'manual' on conflict (user_id) do update set plan = excluded.plan, source = excluded.source;
create temp table f as select public.vault_create('Family') v;
create temp table inv as select public.vault_invite((select v from f))->>'code' code;
create temp table spare as select public.vault_invite((select v from f)) j;
select pg_temp.act(3);
select public.vault_join((select code from inv));

create function pg_temp.fill(n int, vault uuid, word text) returns void language plpgsql as $$
declare i uuid; c uuid; r uuid; d uuid; k uuid;
begin
  perform pg_temp.act(n);
  insert into public.items (vault_id, name, category, notes) values (vault, word, 'other', word) returning id into i;
  insert into public.coverages (vault_id, item_id, kind, part_name, provider, starts_on, ends_on)
    values (vault, i, 'part_warranty', word, word, '2026-01-01', '2027-01-01') returning id into c;
  insert into public.renewals (vault_id, item_id, kind, title, due_on, notes)
    values (vault, i, 'amc', word, '2027-01-01', word) returning id into r;
  insert into public.documents (vault_id, item_id, file_key, mime_type, bytes, sha256, source, upload_state, extracted)
    values (vault, i, 'files/' || word, 'application/pdf', 10, encode(sha256(word::bytea), 'hex'), 'upload', 'uploaded',
            jsonb_build_object('text', word)) returning id into d;
  insert into public.documents (vault_id, renewal_id, file_key, mime_type, bytes, sha256, source)
    values (vault, r, 'local/' || word, 'application/pdf', 10, encode(sha256(('r' || word)::bytea), 'hex'), 'upload');
  insert into public.service_events (vault_id, item_id, document_id, happened_on, summary, provider, note) values (vault, i, d, '2026-02-01', word, word, word);
  insert into public.claims (vault_id, item_id, coverage_id, opened_on, fault_text) values (vault, i, c, '2026-03-01', word) returning id into k;
  insert into public.claim_events (vault_id, claim_id, status, note) values (vault, k, 'open', word);
end $$;
select pg_temp.fill(1, pg_temp.home(1), 'secret1');
select pg_temp.fill(1, (select v from f), 'shared');
select pg_temp.fill(2, pg_temp.home(2), 'secret2');
select pg_temp.fill(3, pg_temp.home(3), 'kept');
select pg_temp.fill(3, pg_temp.home(3), 'binned');
select pg_temp.fill(3, pg_temp.home(3), 'justbinned');
insert into public.feedback (user_id, kind, message) values (pg_temp.u(1), 'idea', 'hello');
insert into public.consents (user_id, purpose, granted, notice_version) values (pg_temp.u(1), 'email_ingest', true, 'v1');
insert into public.forwarded_bills (user_id, channel, body, state, received_at, title) values
  (pg_temp.u(1), 'email', 'x', 'new', now(), 'erased'),
  (pg_temp.u(3), 'email', 'x', 'saved', now() - interval '31 days', 'old reviewed'),
  (pg_temp.u(3), 'email', 'x', 'new', now() - interval '31 days', 'old waiting'),
  (pg_temp.u(3), 'email', 'x', 'new', now() - interval '91 days', 'ancient');
insert into public.whatsapp_messages (wamid, outcome, received_at) values ('purge-old', 'x', now() - interval '31 days'), ('purge-new', 'x', now());

do $$ declare t text; begin
  foreach t in array array['claim_events', 'claims', 'service_events', 'documents', 'coverages', 'renewals', 'items'] loop
    execute format($q$update public.%I set deleted_at = now() - interval '31 days'
      where vault_id = pg_temp.home(3) and to_jsonb(%I.*)::text ~ '["/]binned"'$q$, t, t);
    execute format($q$update public.%I set deleted_at = now() - interval '5 days'
      where vault_id = pg_temp.home(3) and to_jsonb(%I.*)::text like '%%justbinned%%'$q$, t, t);
  end loop;
end $$;
update public.profiles set deleted_at = now() - interval '29 days 1 hour' where id = pg_temp.u(1);
update public.profiles set deleted_at = now() - interval '10 days' where id = pg_temp.u(2);
insert into auth.audit_log_entries (id, payload, created_at)
  select gen_random_uuid(), x.p::json, now() - x.age from (values
    (format('{"actor_id":"%s","actor_username":"purge1@example.com","action":"login"}', pg_temp.u(1)), interval '1 day'),
    (format('{"actor_id":"%s","actor_username":"service_role","traits":{"user_id":"%s","user_email":"purge1@example.com"}}',
      '00000000-0000-0000-0000-000000000000', pg_temp.u(1)), interval '1 day'),
    (format('{"actor_id":"%s","actor_username":"purge3@example.com","action":"login"}', pg_temp.u(3)), interval '89 days'),
    (format('{"actor_id":"%s","actor_username":"purge3@example.com","action":"old"}', pg_temp.u(3)), interval '91 days')) x(p, age);
create temp table seq as select max(server_seq) s from public.items;
grant select on seq to authenticated;
select set_config('request.jwt.claims', '', true);

select lives_ok('select public.purge()', 'the purge runs');
select is((select array[accounts, failed] from public.purge_runs order by id desc limit 1), array[1, 0], 'one account erased');

-- Person 1
select is((select count(*)::int from auth.users where id = pg_temp.u(1)), 0, 'the login is gone');
select is((select count(*)::int from public.profiles where id = pg_temp.u(1)), 0, 'and the profile');
select is((select count(*)::int from public.vaults where owner_id = pg_temp.u(1)), 0, 'and their vault');
select is((select count(*)::int from public.items where name = 'secret1'), 0, 'and their things');
select is((select count(*)::int from public.documents where file_key like '%secret1'), 0, 'and their bills');
select is((select count(*)::int from auth.audit_log_entries where payload::text like '%purge1@example.com%'), 0, 'and their log-ins');
select is((select string_agg(payload->>'action', ',') from auth.audit_log_entries where payload::text like '%purge3@example.com%'),
  'login', 'other people''s stay for 90 days');
select is((select count(*)::int from public.feedback where user_id = pg_temp.u(1)), 0, 'and their feedback');
select is((select count(*)::int from public.forwarded_bills where title = 'erased'), 0, 'and forwarded bills');
select is((select count(*)::int from public.audit_log where actor_id = pg_temp.u(1) or target_id = pg_temp.u(1)), 0, 'the log no longer points at them');
select ok(exists (select 1 from public.files_to_delete where file_key = 'files/secret1'), 'stored files are queued');
select ok(not exists (select 1 from public.files_to_delete where file_key like 'local/%'), 'ones never uploaded are not');

-- The family
select is((select owner_id from public.vaults where id = (select v from f)), pg_temp.u(3), 'the family vault has a new owner');
select is((select count(*)::int from public.items where name = 'shared'), 1, 'and keeps its things');
select ok(not exists (select 1 from public.files_to_delete where file_key = 'files/shared'), 'and its files');

-- The others
select is((select count(*)::int from public.items where name = 'secret2'), 1, 'someone who left 10 days ago is not erased yet');
select is((select count(*)::int from public.items where name = 'kept' and notes = 'kept'), 1, 'live things are untouched');
select is((select count(*)::int from public.items where name = 'justbinned'), 1, 'nor recently deleted ones');

-- Deleted long ago: blank, but still there for phones
select is((select count(*)::int from (
  select to_jsonb(x)::text j from public.items x union all select to_jsonb(x)::text from public.coverages x
  union all select to_jsonb(x)::text from public.renewals x union all select to_jsonb(x)::text from public.documents x
  union all select to_jsonb(x)::text from public.service_events x union all select to_jsonb(x)::text from public.claims x
  union all select to_jsonb(x)::text from public.claim_events x) a where j like '%"binned"%' or j like '%/binned"%'), 0, 'no word of it is left');
select is((select count(*)::int from public.items where vault_id = pg_temp.home(3) and name = '-' and deleted_at is not null), 1, 'the empty row stays');
select pg_temp.act(3);
set local role authenticated;
select ok(exists (select 1 from jsonb_array_elements(public.sync_pull((select s from seq))->'rows'->'items') r where r->>'name' = '-'),
  'phones are told');
reset role;
select is((select count(*)::int from public.forwarded_bills where title = 'old reviewed'), 0, 'reviewed bills go after 30 days');
select is((select count(*)::int from public.forwarded_bills where title = 'old waiting'), 1, 'waiting ones stay');
select is((select count(*)::int from public.forwarded_bills where title = 'ancient'), 0, 'until 90 days');
select is((select array_agg(wamid) from public.whatsapp_messages where wamid like 'purge-%'), array['purge-new'], 'old message ids go');

-- Again: nothing left to do
select set_config('request.jwt.claims', '', true);
select public.purge();
select is((select array[accounts, failed, blanked] from public.purge_runs order by id desc limit 1), array[0, 0, 0], 'a second run changes nothing');

-- One account that can't be erased doesn't stop the next
update public.profiles set deleted_at = now() - interval '40 days' where id in (pg_temp.u(2), pg_temp.u(4));
create function pg_temp.refuse() returns trigger language plpgsql as $$ begin
  if old.id = pg_temp.u(2) then raise exception 'no'; end if; return old; end $$;
create trigger purge_test before delete on public.profiles for each row execute function pg_temp.refuse();
select public.purge();
select is((select array[accounts, failed] from public.purge_runs order by id desc limit 1), array[1, 1], 'one problem, one erased');

-- A step that fails is told of, and undoes nothing
update public.profiles set deleted_at = now() - interval '40 days' where id = pg_temp.u(3);
insert into public.whatsapp_messages (wamid, outcome, received_at) values ('purge-old2', 'x', now() - interval '31 days');
insert into public.vault_invites (vault_id, created_by, token_hash, expires_at)
  select pg_temp.home(2), pg_temp.u(2), 'x', now() - interval '31 days';
create function pg_temp.stuck() returns trigger language plpgsql as $$ begin raise exception 'no'; end $$;
create trigger purge_test before delete on public.whatsapp_messages for each row execute function pg_temp.stuck();
create trigger purge_test before update on public.items for each row when (new.name = '-') execute function pg_temp.stuck();
update public.items set deleted_at = now() - interval '31 days' where vault_id = pg_temp.home(2);
select lives_ok('select public.purge()', 'a step that fails does not stop the purge');
select is((select accounts from public.purge_runs order by id desc limit 1), 1, 'the account stays erased');
select is((select count(*)::int from auth.users where id = pg_temp.u(3)), 0, 'really');
select is((select problems from public.purge_runs order by id desc limit 1), array['whatsapp', 'deleted things'], 'what failed is kept');
select is((select count(*)::int from public.vault_invites where expires_at < now() - interval '30 days'), 0, 'the steps after it are done');
select ok('The last purge could not clear: whatsapp, deleted things' in (select public.health_problems()), 'and health.yml says so');
select throws_ok($$set local role authenticated; select public.erase_login_history('ee000000-0000-4000-8000-000000000002')$$, '42501', null, 'nobody else''s log-ins can be cleared');
reset role;

select is((select schedule from cron.job where jobname = 'purge'), '0 22 * * *', 'it runs every night at 03:30 in India');
set local role authenticated;
select throws_ok('select public.purge()', '42501', null, 'the app cannot run it');
select throws_ok($$select public.erase_account('ee000000-0000-4000-8000-000000000003')$$, '42501', null, 'or erase anyone');

select * from finish();
rollback;
