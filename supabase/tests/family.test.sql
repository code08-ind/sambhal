-- Family vaults: who may do what, invites, moving things, leaving, and what sync tells each phone.
begin;
select plan(73);

insert into auth.users (id, email, raw_user_meta_data)
select ('fa000000-0000-4000-8000-00000000000' || n)::uuid, 'fam' || n || '@example.com', '{}'::jsonb
from generate_series(1, 8) n;
update public.profiles set display_name = case email
  when 'fam1@example.com' then 'Amit Garg' when 'fam2@example.com' then 'Sunita Garg'
  when 'fam3@example.com' then 'Rohan Garg' else 'Person' end where email like 'fam%@example.com';

-- fam(n): the person; home(n): their own vault; as_user(n): act as them
create function pg_temp.fam(n int) returns uuid language sql immutable as
  $$ select ('fa000000-0000-4000-8000-00000000000' || n)::uuid $$;
create temp table homes as select owner_id, id from public.vaults where kind = 'personal' and owner_id::text like 'fa000000%';
create temp table got (k text primary key, v text);
grant select on homes to authenticated;
grant all on got to authenticated;
create function pg_temp.home(n int) returns uuid language sql as $$ select id from homes where owner_id = pg_temp.fam(n) $$;
create function pg_temp.as_user(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', pg_temp.fam(n), 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
create function pg_temp.val(key text) returns text language sql as $$ select v from got where k = key $$;

-- Create ------------------------------------------------------------------------------------------
-- (who may: paid_rules.test.sql)
insert into public.entitlements (user_id, plan, source) select id, 'family', 'manual' from auth.users on conflict (user_id) do update set plan = excluded.plan, source = excluded.source;
select pg_temp.as_user(1);
select throws_ok($$select public.vault_create('  ')$$, 'P0001', 'bad_name', 'a vault needs a name');
insert into got values ('v', public.vault_create(' Garg family vault '));
select is((select name from public.vaults where id = pg_temp.val('v')::uuid), 'Garg family vault', 'the creator sees the vault');
select is((select role::text from public.vault_members where vault_id = pg_temp.val('v')::uuid), 'owner', 'and owns it');
select throws_ok($$select public.vault_create('Another')$$, 'P0001', 'already_in_family', 'one family vault at a time');
select lives_ok($$select public.vault_rename(pg_temp.val('v')::uuid, 'Garg family')$$, 'the owner renames it');

-- Invite ------------------------------------------------------------------------------------------
insert into got select 'invite', public.vault_invite(pg_temp.val('v')::uuid)::text;
insert into got select 'code', pg_temp.val('invite')::jsonb->>'code';
select matches(pg_temp.val('code'), '^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$', 'a code that can be typed');
select is((select count(*)::int from public.vault_invites), 1, 'the owner sees the waiting invite');
select throws_ok($$select token_hash from public.vault_invites$$, '42501', null, 'but not its hash');
select throws_ok($$select public.vault_invite(pg_temp.val('v')::uuid, 'owner')$$, 'P0001', 'bad_role', 'nobody is invited as owner');

select pg_temp.as_user(2);
select is((select count(*)::int from public.vault_invites), 0, 'others do not see invites');
select is((select count(*)::int from public.vaults where id = pg_temp.val('v')::uuid), 0, 'or the vault');
select throws_ok($$select public.vault_invite(pg_temp.val('v')::uuid)$$, 'P0001', 'forbidden', 'or invite people to it');
select throws_ok($$select public.vault_invite_preview('AAAAA-AAAAA')$$, 'P0001', 'invite_not_found', 'a wrong code');
insert into got select 'preview', public.vault_invite_preview(pg_temp.val('code'))::text;
select is(pg_temp.val('preview')::jsonb->>'invited_by', 'Amit Garg', 'the preview says who invited them');
select is(pg_temp.val('preview')::jsonb->>'state', 'open', 'and that they can join');
insert into got select 'seq2', public.sync_pull(0)->>'next_since';
select is(public.vault_join(lower(replace(pg_temp.val('code'), '-', ' ')))::text, pg_temp.val('v'), 'joining, typed in lower case');
select throws_ok($$select public.vault_invite_preview(pg_temp.val('code'))$$, 'P0001', 'invite_used', 'a used invite says so');
select is(public.sync_pull(pg_temp.val('seq2')::bigint)->'joined_vaults'->>0, pg_temp.val('v'), 'sync says to fetch the vault');
select throws_ok($$select public.vault_create('Mine')$$, 'P0001', 'already_in_family', 'a member cannot start a second family');

select pg_temp.as_user(3);
select throws_ok($$select public.vault_join(pg_temp.val('code'))$$, 'P0001', 'invite_used', 'one invite, one person');

-- The others learn the new member's name, though it was saved long before
select pg_temp.as_user(1);
select ok(exists (select 1 from jsonb_array_elements(public.sync_pull(pg_temp.val('seq2')::bigint)->'rows'->'profiles') p
  where p->>'display_name' = 'Sunita Garg'), 'the owner''s phone gets the new member''s name');

-- An invite's role can change until it is used; expired ones are refused
insert into got select 'i3', public.vault_invite(pg_temp.val('v')::uuid, 'member')::text;
select lives_ok($$select public.vault_invite_role((pg_temp.val('i3')::jsonb->>'id')::uuid, 'viewer')$$, 'the role of a waiting invite changes');
reset role;
update public.vault_invites set expires_at = now() - interval '1 minute' where id = (pg_temp.val('i3')::jsonb->>'id')::uuid;
select pg_temp.as_user(3);
select throws_ok($$select public.vault_join(pg_temp.val('i3')::jsonb->>'code')$$, 'P0001', 'invite_expired', 'an expired invite');
reset role;
update public.vault_invites set expires_at = now() + interval '1 day' where id = (pg_temp.val('i3')::jsonb->>'id')::uuid;
select pg_temp.as_user(3);
select lives_ok($$select public.vault_join(pg_temp.val('i3')::jsonb->>'code')$$, 'Rohan joins');
select is((select role::text from public.vault_members where user_id = auth.uid() and vault_id = pg_temp.val('v')::uuid),
  'viewer', 'as the role picked last');

-- Roles and reminders -----------------------------------------------------------------------------
select pg_temp.as_user(2);
select throws_ok($$select public.vault_member_update(pg_temp.val('v')::uuid, pg_temp.fam(3), 'admin')$$, 'P0001', 'forbidden', 'a member cannot change roles');
select throws_ok($$select public.vault_member_update(pg_temp.val('v')::uuid, auth.uid(), 'admin')$$, 'P0001', 'forbidden', 'even their own');
select throws_ok($$select public.vault_member_update(pg_temp.val('v')::uuid, pg_temp.fam(3), null, false)$$, 'P0001', 'forbidden', 'or someone else''s reminders');
select lives_ok($$select public.vault_member_update(pg_temp.val('v')::uuid, auth.uid(), null, false)$$, 'but can turn off their own');
select is((select gets_reminders from public.vault_members where user_id = auth.uid() and vault_id = pg_temp.val('v')::uuid), false, 'and it sticks');
select throws_ok($$update public.vault_members set role = 'owner' where user_id = auth.uid()$$, '42501', null, 'the table itself is closed');

select pg_temp.as_user(1);
select lives_ok($$select public.vault_member_update(pg_temp.val('v')::uuid, pg_temp.fam(3), 'admin')$$, 'the owner makes Rohan an admin');
select pg_temp.as_user(3);
select throws_ok($$select public.vault_member_update(pg_temp.val('v')::uuid, pg_temp.fam(1), 'member')$$, 'P0001', 'forbidden', 'an admin cannot demote the owner');
select throws_ok($$select public.vault_member_update(pg_temp.val('v')::uuid, pg_temp.fam(2), 'owner')$$, 'P0001', 'forbidden', 'or give the vault away');
select throws_ok($$select public.vault_member_remove(pg_temp.val('v')::uuid, pg_temp.fam(1))$$, 'P0001', 'forbidden', 'or remove the owner');

-- Helping a Simple Mode member ----------------------------------------------------------------------
select pg_temp.as_user(1);
select throws_ok($$select public.vault_member_update(pg_temp.val('v')::uuid, pg_temp.fam(2), null, null, true)$$, 'P0001', 'not_simple', 'only someone in Simple Mode is helped');
reset role;
update public.profiles set ui_mode = 'simple' where id = pg_temp.fam(2);
select pg_temp.as_user(1);
select throws_ok($$select public.helped_settings(pg_temp.val('v')::uuid, pg_temp.fam(2), 'hi')$$, 'P0001', 'forbidden', 'settings need the help switched on');
select lives_ok($$select public.vault_member_update(pg_temp.val('v')::uuid, pg_temp.fam(2), null, null, true)$$, 'Amit helps Sunita');
select lives_ok($$select public.helped_settings(pg_temp.val('v')::uuid, pg_temp.fam(2), 'hi')$$, 'and sets her language');
select is((select language from public.profiles where id = pg_temp.fam(2)), 'hi', 'which changes');
select is((select count(*)::int from public.items where vault_id = pg_temp.home(2)), 0, 'her own vault stays closed to him');
select pg_temp.as_user(2);
select lives_ok($$select public.vault_member_update(pg_temp.val('v')::uuid, auth.uid(), null, null, false)$$, 'she can end it herself');

-- Moving --------------------------------------------------------------------------------------------
select pg_temp.as_user(1);
insert into public.items (id, vault_id, name, category, created_by) values
  ('fb000000-0000-4000-8000-000000000001', pg_temp.home(1), 'Fridge', 'appliance', pg_temp.fam(3));
select is((select created_by from public.items where name = 'Fridge'), pg_temp.fam(1), 'who added an item cannot be made up');
insert into public.coverages (id, vault_id, item_id, kind, starts_on, ends_on) values
  ('fb000000-0000-4000-8000-000000000002', pg_temp.home(1), 'fb000000-0000-4000-8000-000000000001', 'warranty', '2026-01-01', '2027-01-01');
insert into public.renewals (id, vault_id, item_id, kind, title, due_on) values
  ('fb000000-0000-4000-8000-000000000003', pg_temp.home(1), 'fb000000-0000-4000-8000-000000000001', 'amc', 'Fridge AMC', '2027-01-01'),
  ('fb000000-0000-4000-8000-000000000004', pg_temp.home(1), null, 'puc', 'PUC', '2027-01-01');
insert into public.documents (id, vault_id, item_id, file_key, mime_type, bytes, sha256, source) values
  ('fb000000-0000-4000-8000-000000000005', pg_temp.home(1), 'fb000000-0000-4000-8000-000000000001',
   'v/' || pg_temp.home(1) || '/d/fb000000-0000-4000-8000-000000000005.pdf', 'application/pdf', 10, repeat('a', 64), 'upload');
insert into public.claims (id, vault_id, item_id, coverage_id, opened_on) values
  ('fb000000-0000-4000-8000-000000000006', pg_temp.home(1), 'fb000000-0000-4000-8000-000000000001', 'fb000000-0000-4000-8000-000000000002', '2026-12-01');
insert into public.claim_events (id, vault_id, claim_id, status) values
  ('fb000000-0000-4000-8000-000000000007', pg_temp.home(1), 'fb000000-0000-4000-8000-000000000006', 'open');

select lives_ok($$select public.item_move('fb000000-0000-4000-8000-000000000001', pg_temp.val('v')::uuid)$$, 'the fridge moves to the family');
select is((select count(*)::int from (
  select vault_id from public.items where id = 'fb000000-0000-4000-8000-000000000001'
  union all select vault_id from public.coverages where id = 'fb000000-0000-4000-8000-000000000002'
  union all select vault_id from public.renewals where id = 'fb000000-0000-4000-8000-000000000003'
  union all select vault_id from public.documents where id = 'fb000000-0000-4000-8000-000000000005'
  union all select vault_id from public.claims where id = 'fb000000-0000-4000-8000-000000000006'
  union all select vault_id from public.claim_events where id = 'fb000000-0000-4000-8000-000000000007') x
  where vault_id = pg_temp.val('v')::uuid), 6, 'with everything that belongs to it');
select is((select file_key from public.documents where id = 'fb000000-0000-4000-8000-000000000005'),
  'v/' || pg_temp.val('v') || '/d/fb000000-0000-4000-8000-000000000005.pdf', 'and its file key');
select throws_ok($$select public.renewal_move('fb000000-0000-4000-8000-000000000003', pg_temp.home(1))$$, 'P0001', 'has_item', 'a linked renewal only moves with its item');
select lives_ok($$select public.renewal_move('fb000000-0000-4000-8000-000000000004', pg_temp.val('v')::uuid)$$, 'one on its own moves alone');

select pg_temp.as_user(2);
select is((select count(*)::int from public.items where name = 'Fridge'), 1, 'Sunita sees the fridge');
insert into got select 'before', public.sync_pull(0)->>'next_since';
select throws_ok($$select public.item_move('fb000000-0000-4000-8000-000000000001', pg_temp.home(1))$$, 'P0001', 'forbidden', 'but cannot move it into a vault she is not in');

-- A phone that hasn't heard of the move still says the old vault
select pg_temp.as_user(1);
insert into got select 'push', public.sync_push(jsonb_build_array(
  jsonb_build_object('table', 'items', 'op', 'upsert', 'base_seq', 999999999, 'row', jsonb_build_object(
    'id', 'fb000000-0000-4000-8000-000000000001', 'vault_id', pg_temp.home(1), 'name', 'Big fridge', 'updated_at', now())),
  jsonb_build_object('table', 'coverages', 'op', 'upsert', 'base_seq', 0, 'row', jsonb_build_object(
    'id', 'fb000000-0000-4000-8000-000000000008', 'vault_id', pg_temp.home(1), 'item_id', 'fb000000-0000-4000-8000-000000000001',
    'kind', 'amc', 'starts_on', '2026-01-01', 'ends_on', '2027-06-01'))))::text;
select is(jsonb_array_length(pg_temp.val('push')::jsonb->'applied'), 2, 'its edit and its new coverage are kept');
select is((select vault_id::text from public.coverages where id = 'fb000000-0000-4000-8000-000000000008'), pg_temp.val('v'), 'in the vault the item is in now');

-- Who gets reminders, then back out of the family
update public.coverages set remind_user_ids = array[pg_temp.fam(2)] where id = 'fb000000-0000-4000-8000-000000000002';
update public.renewals set remind_user_ids = array[pg_temp.fam(1), pg_temp.fam(2)] where id = 'fb000000-0000-4000-8000-000000000004';

-- Same bill in both vaults
insert into public.items (id, vault_id, name, category) values
  ('fb000000-0000-4000-8000-00000000000a', pg_temp.home(1), 'Other', 'other');
insert into public.documents (id, vault_id, item_id, file_key, mime_type, bytes, sha256, source) values
  ('fb000000-0000-4000-8000-000000000009', pg_temp.home(1), 'fb000000-0000-4000-8000-00000000000a', 'v/y', 'application/pdf', 10, repeat('a', 64), 'upload');
select throws_ok($$select public.item_move('fb000000-0000-4000-8000-000000000001', pg_temp.home(1))$$, 'P0001', 'duplicate_file', 'a bill that vault already has');
select is((select vault_id::text from public.items where name = 'Big fridge'), pg_temp.val('v'), 'leaves everything where it was');
update public.documents set deleted_at = now() where id = 'fb000000-0000-4000-8000-000000000009';

-- Removing a member ---------------------------------------------------------------------------------
select lives_ok($$select public.vault_member_remove(pg_temp.val('v')::uuid, pg_temp.fam(2))$$, 'Amit removes Sunita');
select is((select remind_user_ids from public.coverages where id = 'fb000000-0000-4000-8000-000000000002'), null, 'a reminder only she got goes back to everyone');
select is((select remind_user_ids from public.renewals where id = 'fb000000-0000-4000-8000-000000000004'), array[pg_temp.fam(1)], 'and she leaves the other lists');
select pg_temp.as_user(2);
select is((select count(*)::int from public.items), 0, 'she no longer sees family things');
select is(public.sync_pull(pg_temp.val('before')::bigint)->'removed_vaults'->>0, pg_temp.val('v'), 'and her phone is told to drop them');

-- Moving out: the rest of the family must drop their copy
select pg_temp.as_user(3);
insert into got select 'seq3', public.sync_pull(0)->>'next_since';
select pg_temp.as_user(1);
select lives_ok($$select public.item_move('fb000000-0000-4000-8000-000000000001', pg_temp.home(1))$$, 'Amit takes the fridge back');
select is(public.sync_pull(pg_temp.val('seq3')::bigint)->'removed_rows', '[]'::jsonb, 'his own phone keeps it');
select pg_temp.as_user(3);
select is(public.sync_pull(pg_temp.val('seq3')::bigint)->'removed_rows'->0->>'id', 'fb000000-0000-4000-8000-000000000001', 'Rohan''s phone is told to drop it');

-- Leaving -------------------------------------------------------------------------------------------
select pg_temp.as_user(1);
select throws_ok($$select public.vault_leave(pg_temp.val('v')::uuid)$$, 'P0001', 'owner_must_transfer', 'the owner hands over first');
select lives_ok($$select public.vault_member_update(pg_temp.val('v')::uuid, pg_temp.fam(3), 'owner')$$, 'Rohan becomes the owner');
select is((select string_agg(role::text, ',' order by role) from public.vault_members where vault_id = pg_temp.val('v')::uuid and deleted_at is null),
  'owner,admin', 'and Amit an admin');
select lives_ok($$select public.vault_leave(pg_temp.val('v')::uuid)$$, 'Amit leaves');
select pg_temp.as_user(3);
select is((select vault_id::text from public.renewals where title = 'PUC'), pg_temp.val('v'), 'what he shared stays with the family');
select lives_ok($$select public.vault_leave(pg_temp.val('v')::uuid)$$, 'the last one out closes the vault');
select is((select vault_id from public.renewals where title = 'PUC'), pg_temp.home(3), 'and keeps its things');

-- Full, and account deletion --------------------------------------------------------------------------
select pg_temp.as_user(4);
insert into got values ('w', public.vault_create('Full house'));
reset role;
insert into public.vault_members (vault_id, user_id, role, joined_at)
  select pg_temp.val('w')::uuid, pg_temp.fam(n), case n when 6 then 'admin' else 'member' end::public.member_role, now() + n * interval '1 minute'
  from generate_series(5, 8) n;
select pg_temp.as_user(4);
insert into got select 'last', public.vault_invite(pg_temp.val('w')::uuid)->>'code';
insert into got select 'extra', public.vault_invite(pg_temp.val('w')::uuid)->>'code';
select pg_temp.as_user(1);
select public.vault_join(pg_temp.val('last'));
select pg_temp.as_user(2);
select throws_ok($$select public.vault_join(pg_temp.val('extra'))$$, 'P0001', 'vault_full', 'six people at most');
reset role;
select lives_ok($$select public.family_on_account_delete(pg_temp.fam(4))$$, 'the owner deletes their account');
select is((select owner_id from public.vaults where id = pg_temp.val('w')::uuid), pg_temp.fam(6), 'the admin becomes the owner');
select is((select count(*)::int from public.vault_members where vault_id = pg_temp.val('w')::uuid and deleted_at is null), 5, 'and the rest stay');

select * from finish();
rollback;
