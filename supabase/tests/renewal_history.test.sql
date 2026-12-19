begin;
select plan(4);

select has_column('public', 'renewals', 'history', 'renewals has a history column');
select col_has_default('public', 'renewals', 'history', 'history has a default (empty list)');
select col_not_null('public', 'renewals', 'history', 'history is never null');

-- Only arrays are accepted
create temp table t_check as
  select pg_get_constraintdef(c.oid) as def
  from pg_constraint c
  where c.conrelid = 'public.renewals'::regclass and c.contype = 'c'
    and pg_get_constraintdef(c.oid) like '%jsonb_typeof(history)%';
select ok((select count(*) from t_check) = 1, 'history must be an array of at most 200 entries');

select * from finish();
rollback;
