-- The person's Stripe Customer (cus_...), which holds the cards they chose to save in the app's payment sheet. The cards
-- themselves stay with Stripe; Clara keeps only this id. Null until the person first opens the in-app payment sheet.
alter table public.user_profiles add column if not exists stripe_customer_id text;
