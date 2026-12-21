-- Phone sign-in (20261221100000_phone_sign_in.sql)
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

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

select * from finish();
rollback;
