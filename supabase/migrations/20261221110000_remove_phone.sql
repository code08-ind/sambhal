-- Settings > Ways to sign in: take the phone number off an account (FR-AUTH-7), for a lost or changed SIM,
-- whose next owner could otherwise receive the codes. The auth API can add and change a number but not
-- remove one, so this does it, and only while a confirmed email is left to sign in with.
create function public.remove_sign_in_phone() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = uid
                 and coalesce(u.email, '') <> '' and u.email_confirmed_at is not null) then
    raise exception 'no_email' using errcode = 'P0001',
      hint = 'An account needs another way in before its phone number can go';
  end if;
  update auth.users set phone = null, phone_confirmed_at = null, phone_change = '',
                        phone_change_token = '', phone_change_sent_at = null
    where id = uid;
  delete from auth.identities where user_id = uid and provider = 'phone';
end $$;
revoke all on function public.remove_sign_in_phone() from public, anon;
grant execute on function public.remove_sign_in_phone() to authenticated;
