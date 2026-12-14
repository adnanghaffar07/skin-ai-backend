-- Reporting and hiding reviews (Google Play and App Store rules for user content).
-- A report hides that review from the person who reported it; three reports from different people hide it from everyone
-- until the team looks at it. "Hide reviews from this person" hides all of that author's reviews from the caller.

alter table public.product_reviews add column if not exists hidden_at timestamptz;

create table if not exists public.product_review_reports (
  review_id uuid not null references public.product_reviews (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  reason varchar(20) not null,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id),
  constraint product_review_reports_reason_check check (reason in ('spam', 'offensive', 'misleading', 'other'))
);

create table if not exists public.user_blocks (
  user_id uuid not null references public.users (id) on delete cascade,
  blocked_user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_user_id),
  constraint user_blocks_not_self check (user_id <> blocked_user_id)
);

alter table public.product_review_reports enable row level security;
alter table public.user_blocks enable row level security;
revoke all on table public.product_review_reports from anon, authenticated;
revoke all on table public.user_blocks from anon, authenticated;
