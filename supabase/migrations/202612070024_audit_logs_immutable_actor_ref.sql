-- 202612070024_audit_logs_immutable_actor_ref.sql
-- Keep `public.audit_logs` strictly append-only while allowing user/school deletions
-- (`super_admin_delete_user` and `auth.admin.deleteUser`) to succeed without triggering
-- `ON DELETE SET NULL` updates on `audit_logs` that conflict with `prevent_audit_log_mutation()`.

ALTER TABLE public.audit_logs
  DROP CONSTRAINT IF EXISTS audit_logs_actor_id_fkey;

ALTER TABLE public.audit_logs
  DROP CONSTRAINT IF EXISTS audit_logs_school_id_fkey;
