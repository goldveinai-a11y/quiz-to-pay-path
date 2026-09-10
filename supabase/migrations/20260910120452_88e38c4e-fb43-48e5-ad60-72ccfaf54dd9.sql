-- The old (user_id, book_slug) constraint blocked legitimate re-purchases and
-- raced fulfilment calls. The app keeps exactly one active plan per user.
alter table public.user_plans drop constraint if exists user_plans_user_book_key;

create unique index if not exists user_plans_one_active
  on public.user_plans (user_id) where is_active;