begin;
select plan(7);

insert into public.notices (kind, title_en, title_hi) values ('problem', 'Backup is slow today', 'आज बैकअप धीमा है');
insert into public.notices (kind, title_en, title_hi, page, starts_at, ends_at) values
  ('policy', 'Later', 'बाद में', 'privacy', now() + interval '1 day', now() + interval '9 days'),
  ('news', 'Over', 'ख़त्म', null, now() - interval '9 days', now() - interval '1 day');
select throws_ok(
  $$insert into public.notices (kind, title_en, title_hi, page) values ('news', 'x', 'x', 'https://elsewhere.example')$$,
  '23514', null, 'a notice can only lead to our own pages');
select throws_ok(
  $$insert into public.notices (kind, title_en, title_hi, ends_at) values ('news', 'x', 'x', now() - interval '1 day')$$,
  '23514', null, 'one that ends before it starts is refused');

set local role anon;
select results_eq('select title_en from public.notices', array['Backup is slow today'],
  'anyone reads what is on now: not what is over, nor what is to come');
set local role authenticated;
select is((select count(*)::int from public.notices), 1, 'the same signed in');
select throws_ok(
  $$insert into public.notices (kind, title_en, title_hi) values ('news', 'x', 'x')$$,
  '42501', null, 'the app cannot write one');
select throws_ok($$update public.notices set title_en = 'x'$$, '42501', null, 'nor change one');
select throws_ok($$delete from public.notices$$, '42501', null, 'nor delete one');

select * from finish();
rollback;
