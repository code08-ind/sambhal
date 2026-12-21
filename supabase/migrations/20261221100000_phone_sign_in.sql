-- Phone sign-in (FR-AUTH-7). An account can start with a phone number and no email, and get an email
-- later (Settings > Ways to sign in). The profile keeps a copy of the account's email, which the monthly
-- summary is sent to and email forwarding accepts bills from: it follows the account's, once confirmed.
-- (The auth server changes auth.users.email only after the code sent to the new address is typed.)
create function public.follow_account_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = new.email where id = new.id and email is distinct from new.email;
  return new;
end $$;
revoke all on function public.follow_account_email() from public, anon, authenticated;

create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.follow_account_email();

-- Accounts made with a phone before this trigger, that have added an email since
update public.profiles p set email = u.email from auth.users u
  where u.id = p.id and u.email is not null and p.email is distinct from u.email;
