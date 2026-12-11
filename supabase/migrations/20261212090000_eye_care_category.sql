-- Eye care: the AI layer's under-eye creams (category code eye_care), picked when dark circles are seen or named.
insert into public.product_categories (code, name, position) values ('eye_care', 'Eye care', 6)
on conflict (code) do nothing;
