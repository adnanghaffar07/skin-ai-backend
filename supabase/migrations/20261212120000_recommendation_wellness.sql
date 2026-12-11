-- Wellness notes from the AI service (analysis.wellness, contract v1.1): intro, one note per main concern with a habit
-- and the plan's products for it, and the reminder that must be shown with them. Null when the service sent none.
alter table public.recommendation_sets add column if not exists wellness jsonb;
