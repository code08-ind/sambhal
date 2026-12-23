begin;
select plan(13);
delete from public.feedback;

set local role anon;
select lives_ok($$select public.send_feedback('bug', ' The bill scan stops ', ' Amit@Example.com ', 'en', 'app', 'Realme GT')$$, 'anybody can write');
select lives_ok($$select public.send_feedback('idea', 'Dark home page', '', 'hi', 'website')$$, 'an email is not needed');
select throws_ok($$select public.send_feedback('bug', 'x', 'nope')$$, 'bad_email');
select throws_ok($$select public.send_feedback('spam', 'x')$$, '23514');
select throws_ok($$select public.send_feedback('bug', '  ')$$, '23514');
select throws_ok($$select * from public.feedback$$, '42501');
select throws_ok($$select * from public.feedback_to_mail()$$, '42501');
reset role;

select results_eq($$select message, reply_email, platform, device_model from public.feedback where kind = 'bug'$$,
  $$values ('The bill scan stops', 'amit@example.com', null::text, 'Realme GT')$$, 'kept tidily');
select is((select platform from public.feedback where kind = 'idea'), 'web', 'about the website');

set local role service_role;
select is((select count(*)::int from public.feedback_to_mail()), 2, 'both wait for the email');
select public.feedback_mailed(array(select id from public.feedback where kind = 'bug'));
select is((select string_agg(kind, ',') from public.feedback_to_mail()), 'idea', 'each is emailed once');
reset role;

insert into public.feedback (kind, message) select 'bug', 'n' || n from generate_series(1, 58) n;
select throws_ok($$select public.send_feedback('bug', 'one more')$$, 'too_many');
insert into public.feedback_mail select id, now() - (row_number() over ()) * interval '1 minute'
  from public.feedback where message like 'n%' limit 20;
select is((select count(*)::int from public.feedback_to_mail()), 0, 'no more than 20 emails a day');
select * from finish();
rollback;
