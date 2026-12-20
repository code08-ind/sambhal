begin;
create extension if not exists pgtap with schema extensions;
select plan(7);
insert into public.service_centres (brand, phone, whatsapp, url, verified_at) values
  ('Testbrand', '1800 000 0000', '919800000000', 'https://example.com', '2026-12-02'),
  ('Unchecked', '1800 000 0001', null, 'https://example.com', null);
select throws_ok($$insert into public.service_centres (brand, phone) values ('testbrand', '1')$$, null, null, 'one all-India line for each brand');
select throws_ok($$insert into public.service_centres (brand, url) values ('A', 'https://example.com')$$, '23514', null, 'some way to reach them');
select throws_ok($$insert into public.service_centres (brand, phone) values ('A', 'javascript:alert(1)')$$, '23514', null, 'only a number');
select throws_ok($$insert into public.service_centres (brand, phone, url) values ('A', '1800 1', 'http://example.com')$$, '23514', null, 'only a safe page');
set local role authenticated;
select is((select count(*)::int from public.service_centres where brand = 'Testbrand'), 1, 'a checked number is there for everyone');
select is((select count(*)::int from public.service_centres where brand = 'Unchecked'), 0, 'an unchecked one never leaves the server');
select throws_ok($$update public.service_centres set phone = '1800 666'$$, '42501', null, 'nobody can change them');
select * from finish();
rollback;
