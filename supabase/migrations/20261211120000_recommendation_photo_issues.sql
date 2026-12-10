-- The AI service's own photo problems for the scan a plan was built from (analysis.photo_issues, AI layer 10 Dec 2026):
-- heavy_filter_or_makeup, blurry, low_light, face_too_far... The app shows a retake warning instead of "Clear photo".
-- Empty for plans built without a scan, by Clara's own rules, or from an earlier photo reading.
alter table public.recommendation_sets add column if not exists photo_issues text[] not null default '{}';
