-- Pictures sent with feedback (feedback-screenshot): the function writes where they are, and they are
-- deleted from the storage with the message, which goes with the account.
grant select, update on public.feedback to service_role;

create function public.feedback_file_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.files_to_delete (file_key) values (old.screenshot_key) on conflict do nothing;
  return old;
end $$;
revoke all on function public.feedback_file_gone() from public, anon, authenticated;

create trigger feedback_file_gone after delete on public.feedback
  for each row when (old.screenshot_key is not null) execute function public.feedback_file_gone();
