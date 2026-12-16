-- Indexes for the lookups the app makes on every screen, so they stay fast as users and orders grow.
-- Supabase's performance advisor listed these foreign keys as unindexed. The tables are small today, so each
-- index builds in well under a second. Safe to run more than once.

-- A plan's products, a plan's routine, a scan's plan (Home, Scan, Routine, skin report).
create index if not exists recommendation_items_set_idx on public.recommendation_items (recommendation_set_id);
create index if not exists recommendation_items_product_idx on public.recommendation_items (product_id);
create index if not exists recommendation_sets_scan_idx on public.recommendation_sets (scan_id);
create index if not exists recommendation_sets_submission_idx on public.recommendation_sets (submission_id);
create index if not exists skincare_routines_set_idx on public.skincare_routines (recommendation_set_id);
create index if not exists skincare_routine_steps_product_idx on public.skincare_routine_steps (product_id);

-- Products: variants, photos, ratings, brand and category filters (Shop, product page, cart).
create index if not exists product_variants_product_idx on public.product_variants (product_id);
create index if not exists product_media_product_idx on public.product_media (product_id);
create index if not exists product_rating_snapshots_product_idx on public.product_rating_snapshots (product_id);
create index if not exists products_brand_idx on public.products (brand_id);
create index if not exists products_category_idx on public.products (category_code);
create index if not exists product_ingredients_ingredient_idx on public.product_ingredients (ingredient_id);

-- A person's own records (Progress, Routine ticks, reviews, shelf, sign-in).
create index if not exists progress_entries_user_idx on public.progress_entries (user_id);
create index if not exists routine_step_completions_user_idx on public.routine_step_completions (user_id);
create index if not exists skin_assessments_user_idx on public.skin_assessments (user_id);
create index if not exists onboarding_sessions_user_idx on public.onboarding_sessions (user_id);
create index if not exists product_reviews_user_idx on public.product_reviews (user_id);
create index if not exists user_shelf_items_product_idx on public.user_shelf_items (product_id);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_user_id);

-- Orders and stock alerts.
create index if not exists order_items_product_idx on public.order_items (product_id);
create index if not exists wishlist_stock_watch_product_idx on public.wishlist_stock_watch (product_id);
create index if not exists audit_events_actor_idx on public.audit_events (actor_user_id);
