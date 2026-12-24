begin;
select plan(22);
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

-- A picture with a message from the website
delete from public.feedback;
select isnt(public.send_feedback('bug', 'with a picture'), null, 'the writer gets the id');
set local role anon;
select throws_ok($$select public.feedback_web_picture(gen_random_uuid(), 'k')$$, '42501');
reset role;
set local role service_role;
select is(public.feedback_web_picture((select id from public.feedback), 'a.png'), 'ok');
select is(public.feedback_web_picture((select id from public.feedback), 'a.png'), 'ok', 'asked again');
select is(public.feedback_web_picture((select id from public.feedback), 'b.png'), 'forbidden', 'only one');
select is(public.feedback_web_picture(gen_random_uuid(), 'c.png'), 'not_found');
reset role;
insert into public.feedback (kind, message, created_at) values ('bug', 'old', now() - interval '16 minutes');
select is(public.feedback_web_picture((select id from public.feedback where message = 'old'), 'd.png'), 'not_found',
  'soon after the message');
insert into public.feedback (kind, message, screenshot_key) select 'bug', 'm' || n, 'k' || n from generate_series(1, 19) n;
insert into public.feedback (kind, message) values ('bug', 'last');
select is(public.feedback_web_picture((select id from public.feedback where message = 'last'), 'e.png'), 'rate_limited',
  '20 a day');
delete from public.feedback where message = 'with a picture';
select is((select count(*)::int from public.files_to_delete where file_key = 'a.png'), 1, 'it goes with the message');
select * from finish();
rollback;
