begin;
select plan(2);

select has_column('public', 'items', 'archived_at', 'items can be archived');
select ok(
  'archived_at' = any (public.sync_columns('items')),
  'a device can sync archived_at'
);

select * from finish();
rollback;
