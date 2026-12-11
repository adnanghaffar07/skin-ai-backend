-- Push notifications for shopping (Dec 2026): abandoned-cart reminders and wishlist back-in-stock alerts, sent through
-- Firebase Cloud Messaging to the phones the person has signed in on. Safe to run more than once.
--
-- * push_devices: one row per FCM registration token. A token belongs to one phone app install; when another person
--   signs in on that phone the row moves to them. Rows go with the account (cascade from auth.users).
-- * user_saved_lists.cart_changed_at / cart_reminder_stage: when the cart's contents last changed, and how many
--   reminders were sent since (0 none yet, 3 all sent). Set by PUT /me/saved; a wishlist-only change keeps them.
-- * wishlist_stock_watch: wishlisted products seen out of stock, so a push goes out once when they come back.
-- * user_profiles.shopping_notifications: the person's on/off switch for these pushes (on by default).
-- The 15-minute schedule that runs the job is in supabase/notifications-schedule.example.sql (it holds a secret).

create table if not exists public.push_devices (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  time_zone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_devices_user_id_idx on public.push_devices (user_id);

alter table public.push_devices enable row level security;
revoke all on table public.push_devices from anon, authenticated;

alter table public.user_saved_lists
  add column if not exists cart_changed_at timestamptz,
  add column if not exists cart_reminder_stage int not null default 0;

create table if not exists public.wishlist_stock_watch (
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  out_since timestamptz not null default now(),
  primary key (user_id, product_id)
);

alter table public.wishlist_stock_watch enable row level security;
revoke all on table public.wishlist_stock_watch from anon, authenticated;

alter table public.user_profiles add column if not exists shopping_notifications boolean not null default true;
