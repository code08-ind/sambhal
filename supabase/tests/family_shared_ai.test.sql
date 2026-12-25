begin;
select plan(12);
create function pg_temp.who(n int) returns uuid language sql as $$ select ('fa000000-0000-4000-8000-00000000000' || n)::uuid $$;
insert into auth.users (id, email) select pg_temp.who(n), 'shared' || n || '@example.com' from generate_series(1, 4) n;
insert into public.consents (user_id, purpose, granted, notice_version) select pg_temp.who(n), 'ai_processing', true, 'v1' from generate_series(1, 4) n;
insert into public.entitlements (user_id, plan, source) values (pg_temp.who(1), 'family', 'manual'), (pg_temp.who(3), 'plus', 'manual')
  on conflict (user_id) do update set plan = excluded.plan, source = excluded.source;
-- 1 pays for Family; 2 is on it; 3 is in the family with a Plus plan of their own; 4 is a stranger on Free
insert into public.vaults (id, kind, name, owner_id) values ('fa000000-0000-4000-8000-0000000000f0', 'family', 'Garg', pg_temp.who(1));
insert into public.vault_members (vault_id, user_id, role) values
  ('fa000000-0000-4000-8000-0000000000f0', pg_temp.who(1), 'owner'),
  ('fa000000-0000-4000-8000-0000000000f0', pg_temp.who(2), 'member'),
  ('fa000000-0000-4000-8000-0000000000f0', pg_temp.who(3), 'member') on conflict do nothing;
create function pg_temp.go(n int, what text default 'extract') returns jsonb language sql as $$ select public.ai_start(pg_temp.who(n), 'test', what) $$;
create function pg_temp.used(n int, m text default 'ai_extract') returns int language sql as $$
  select coalesce((select value::int from public.usage_counters where user_id = pg_temp.who(n) and metric = m), 0) $$;
create function pg_temp.sees(n int, what text default 'extract') returns jsonb language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.who(n), 'role', 'authenticated')::text, true);
  select public.ai_usage(what) $$;

select is(pg_temp.go(1)->>'outcome', 'ok', 'the owner reads a bill');
create temp table j as select pg_temp.go(2) r;
select is((select r->>'outcome' from j), 'ok', 'and so does a member');
select is(array[pg_temp.used(1), pg_temp.used(2)], array[2, 0], 'in one count');
select is(pg_temp.sees(2), '{"used": 2, "limit": 300, "once": false}'::jsonb, 'which the member sees');
update public.vault_members set deleted_at = now() where user_id = pg_temp.who(2);
select public.ai_finish((select (r->>'job')::uuid from j), 'timeout', null, null);
select is(pg_temp.used(1), 1, 'one that failed is given back there, though the member has left');
select is(pg_temp.sees(2), '{"used": 0, "limit": 5, "once": true}'::jsonb, 'who is on Free now, with their own tries');
update public.vault_members set deleted_at = null where user_id = pg_temp.who(2);

update public.usage_counters set value = 300 where user_id = pg_temp.who(1);
select is(pg_temp.go(2)->>'outcome', 'quota', 'three hundred between them');
select is(pg_temp.go(3)->>'outcome', 'ok', 'somebody with their own plan has their own count');
select is(pg_temp.go(4)->>'outcome', 'ok', 'and so has somebody outside the family');
select is(array[pg_temp.used(3), pg_temp.used(4)], array[1, 1], 'each on their own');
select pg_temp.go(1, 'qa'), pg_temp.go(2, 'complaint_draft');
select is(pg_temp.sees(1, 'qa'), '{"used": 2, "limit": 100, "once": false}'::jsonb, 'questions and letters are shared too');
set local role authenticated;
select throws_ok($$select public.ai_payer(auth.uid())$$, '42501', null, 'nobody can ask who pays for whom');
reset role;
select * from finish();
rollback;
