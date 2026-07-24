
ALTER TABLE public.family_settings
  ADD COLUMN IF NOT EXISTS is_heartbeat_paused boolean NOT NULL DEFAULT false;

UPDATE public.families f
SET created_by = sub.user_id
FROM (
  SELECT DISTINCT ON (family_id) family_id, user_id
  FROM public.user_roles
  WHERE role = 'admin' AND is_deleted = false
  ORDER BY family_id, created_at ASC
) sub
WHERE f.created_by IS NULL AND f.id = sub.family_id;
