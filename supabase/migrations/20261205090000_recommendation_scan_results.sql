-- What the face scan assessed, as the AI service reported it (analysis.scan_results, AI layer 4 Dec 2026): a list of
-- { code, level, confidence }. The app shows it before the products; "unknown" reads as "not assessed". Null for plans
-- built without a scan, or by Clara's own rules.
alter table public.recommendation_sets add column scan_results jsonb;
alter table public.recommendation_sets add constraint recommendation_sets_scan_results_check
  check (scan_results is null or jsonb_typeof(scan_results) = 'array');
