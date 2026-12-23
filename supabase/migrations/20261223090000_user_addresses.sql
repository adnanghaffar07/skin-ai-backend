-- Delivery addresses a person saves in Profile, so checkout can fill itself in. One of them is the default.
-- An order keeps its own copy of the address, so changing or removing one here never changes a past order.
-- Deleting the account deletes the addresses.

create table public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  full_name varchar(120) not null,
  -- The number without its dialling code, and the country whose dialling code it uses, as the app's phone field has them.
  phone varchar(15) not null,
  phone_country varchar(2) not null,
  country varchar(2) not null,
  street varchar(160) not null,
  unit varchar(80),
  city varchar(80) not null,
  region varchar(80),
  postal_code varchar(16),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index user_addresses_user_idx on public.user_addresses (user_id, created_at desc);
-- At most one default per person.
create unique index user_addresses_default_idx on public.user_addresses (user_id) where is_default;

create trigger user_addresses_set_updated_at
  before update on public.user_addresses
  for each row execute function public.set_updated_at();

alter table public.user_addresses enable row level security;
revoke all on table public.user_addresses from anon, authenticated;
