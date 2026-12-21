-- Phone sign-in (20261221100000_phone_sign_in.sql)
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, phone, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', '919876500001', '{"language":"hi"}', 'authenticated', 'authenticated');

select is((select email from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), null,
  'an account made with a phone has no email');
select is((select display_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'Me',
  'and a name to change');
select is((select count(*)::int from public.vaults where owner_id = '00000000-0000-0000-0000-0000000000a1'), 1,
  'and its own vault');

update auth.users set email_change = 'amit@example.com' where id = '00000000-0000-0000-0000-0000000000a1';
select is((select email from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), null,
  'an email waiting for its code is not copied');

update auth.users set email = 'amit@example.com', email_change = '' where id = '00000000-0000-0000-0000-0000000000a1';
select is((select email from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'amit@example.com',
  'a confirmed email is copied to the profile');

select is(has_function_privilege('authenticated', 'public.follow_account_email()', 'execute'), false,
  'people cannot call it');

-- Taking the number off
create function pg_temp.as_user(uid text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
insert into auth.users (id, phone, phone_confirmed_at, aud, role) values
  ('00000000-0000-0000-0000-0000000000a2', '919876500002', now(), 'authenticated', 'authenticated');
insert into auth.identities (provider_id, user_id, identity_data, provider) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', '{"sub":"x"}', 'phone');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select throws_ok('select public.remove_sign_in_phone()', 'P0001', 'no_email',
  'not while the phone is the only way in');
reset role;
update auth.users set email = 'priya@example.com' where id = '00000000-0000-0000-0000-0000000000a2';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select throws_ok('select public.remove_sign_in_phone()', 'P0001', 'no_email',
  'nor while the email is not confirmed');
reset role;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000a2';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select lives_ok('select public.remove_sign_in_phone()', 'removed once there is a confirmed email');
reset role;
select is((select phone from auth.users where id = '00000000-0000-0000-0000-0000000000a2'), null, 'the number is gone');
select is((select count(*)::int from auth.identities where user_id = '00000000-0000-0000-0000-0000000000a2'
           and provider = 'phone'), 0, 'and its sign-in with it');

select * from finish();
rollback;
