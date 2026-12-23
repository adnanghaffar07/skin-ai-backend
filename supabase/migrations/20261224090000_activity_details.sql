-- More detail for the team's Activity page: roughly where a phone is and what phone it is, and which people are testers.
-- The place comes from the internet connection (the hosting edge works it out), so it is approximate. The IP address
-- itself and the phone's GPS position are never stored. Run this before deploying the backend that uses it.

alter table public.analytics_events
  add column if not exists region varchar(8),
  add column if not exists city varchar(80),
  add column if not exists device varchar(60);

create index if not exists analytics_events_phone_time_idx on public.analytics_events (anonymous_id, occurred_at);

-- People the team marked as testers, left out of the numbers: an account, or a phone that never signed in.
create table if not exists public.analytics_test_marks (
  kind varchar(8) not null check (kind in ('user', 'phone')),
  id uuid not null,
  created_at timestamptz not null default now(),
  primary key (kind, id)
);

alter table public.analytics_test_marks enable row level security;
revoke all on table public.analytics_test_marks from anon, authenticated;
