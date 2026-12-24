-- Numbers read on the brand's own website, which nobody has called yet (asked for by Aryan, 24 Dec 2026).
-- The app shows them marked as not checked. They go out through brand_numbers() and not through the
-- table, whose readers (older versions of the app) call every row "Checked".
alter table public.service_centres add column seen_at date;
comment on column public.service_centres.seen_at is 'The day the number was read on the brand''s own website. Shown as not checked while verified_at is empty';

-- A changed number was not the one that was seen
create function public.forget_seen_number() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.phone, new.whatsapp) is distinct from (old.phone, old.whatsapp) and new.seen_at is not distinct from old.seen_at then
    new.seen_at := null;
  end if;
  return new;
end $$;
create trigger service_centres_seen before update on public.service_centres
for each row execute function public.forget_seen_number();
revoke all on function public.forget_seen_number() from public, anon, authenticated;

create function public.brand_numbers() returns setof public.service_centres
language sql stable security definer set search_path = '' as $$
  select * from public.service_centres where verified_at is not null or seen_at is not null order by lower(brand), id
$$;
revoke all on function public.brand_numbers() from public, anon;
grant execute on function public.brand_numbers() to authenticated;
