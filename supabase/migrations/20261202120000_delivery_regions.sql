-- Delivery by region (2 Dec 2026). Clara is based in the USA and Canada:
--   inside the USA/Canada: standard (3-5 business days, free), express (1-2 business days), next_day;
--   anywhere else (international): intl_standard (8-12 weeks) and intl_fast (1-2 weeks).
-- The order keeps the country it is delivered to (ISO 3166 alpha-2). Orders from before this have none: they were all US.
alter table public.orders drop constraint orders_shipping_option_check;
alter table public.orders add constraint orders_shipping_option_check
  check (shipping_option in ('standard', 'express', 'next_day', 'intl_standard', 'intl_fast'));

alter table public.orders add column shipping_country char(2);
alter table public.orders add constraint orders_shipping_country_check check (shipping_country ~ '^[A-Z]{2}$');
