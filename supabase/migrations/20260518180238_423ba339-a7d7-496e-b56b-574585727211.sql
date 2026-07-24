-- 1. Collapse existing duplicates: keep the newest live row per (family_id, plan_date),
--    soft-delete the rest with a clear reason in metadata.
WITH ranked AS (
  SELECT id,
         family_id,
         plan_date,
         created_at,
         ROW_NUMBER() OVER (
           PARTITION BY family_id, plan_date
           ORDER BY created_at DESC, id DESC
         ) AS rn
  FROM public.planned_days
  WHERE is_deleted = false
)
UPDATE public.planned_days pd
SET is_deleted = true,
    updated_at = now()
FROM ranked r
WHERE pd.id = r.id
  AND r.rn > 1;

-- 2. Partial unique index — only one LIVE planned_day per (family_id, plan_date).
CREATE UNIQUE INDEX IF NOT EXISTS planned_days_family_date_live_uniq
  ON public.planned_days (family_id, plan_date)
  WHERE is_deleted = false;