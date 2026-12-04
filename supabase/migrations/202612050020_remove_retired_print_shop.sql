-- 202612050020_remove_retired_print_shop.sql
-- Permanently removes all retired Print Shop SQL artifacts:
-- 1. Drop `handouts` storage RLS policy (bucket removed via official Supabase Storage API).
-- 2. Drop `public.print_orders` and `public.print_partners` tables (plus dependent policies/indexes/triggers).

DROP POLICY IF EXISTS handouts_storage_teacher_all ON storage.objects;
DROP TABLE IF EXISTS public.print_orders CASCADE;
DROP TABLE IF EXISTS public.print_partners CASCADE;
