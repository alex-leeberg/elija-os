ALTER TABLE public.planner_items
  ADD COLUMN IF NOT EXISTS start_time time,
  ADD COLUMN IF NOT EXISTS end_time time,
  ADD COLUMN IF NOT EXISTS day_segment text NOT NULL DEFAULT 'morning';

ALTER TABLE public.template_items
  ADD COLUMN IF NOT EXISTS start_time time,
  ADD COLUMN IF NOT EXISTS end_time time,
  ADD COLUMN IF NOT EXISTS day_segment text NOT NULL DEFAULT 'morning';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'planner_items_day_segment_check'
  ) THEN
    ALTER TABLE public.planner_items
      ADD CONSTRAINT planner_items_day_segment_check
      CHECK (day_segment IN ('morning', 'late_morning', 'noon', 'afternoon', 'evening'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'template_items_day_segment_check'
  ) THEN
    ALTER TABLE public.template_items
      ADD CONSTRAINT template_items_day_segment_check
      CHECK (day_segment IN ('morning', 'late_morning', 'noon', 'afternoon', 'evening'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_planner_items_family_day_position
  ON public.planner_items (family_id, scheduled_for, position)
  WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS idx_planner_items_family_day_segment_position
  ON public.planner_items (family_id, scheduled_for, day_segment, position)
  WHERE is_deleted = false;

CREATE INDEX IF NOT EXISTS idx_template_items_template_position
  ON public.template_items (template_id, position)
  WHERE is_deleted = false;

CREATE OR REPLACE FUNCTION public.replace_today_planner_queue(
  _family_id uuid,
  _items jsonb,
  _actor_user_id uuid DEFAULT NULL::uuid,
  _scheduled_for date DEFAULT CURRENT_DATE
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  item jsonb;
  concept_id uuid;
  item_position integer;
  item_status text;
  item_day_segment text;
  item_start_time time;
  item_end_time time;
BEGIN
  UPDATE public.planner_items
  SET is_deleted = true,
      updated_at = now(),
      updated_by = _actor_user_id
  WHERE family_id = _family_id
    AND scheduled_for = _scheduled_for
    AND is_deleted = false;

  FOR item IN SELECT * FROM jsonb_array_elements(_items)
  LOOP
    item_position := COALESCE((item->>'position')::integer, 0);
    item_status := CASE WHEN item_position = 0 THEN 'active' ELSE 'queued' END;
    item_day_segment := COALESCE(NULLIF(item->>'daySegment', ''), 'morning');

    IF item_day_segment NOT IN ('morning', 'late_morning', 'noon', 'afternoon', 'evening') THEN
      item_day_segment := 'morning';
    END IF;

    item_start_time := CASE
      WHEN NULLIF(item->>'startTime', '') IS NULL THEN NULL
      ELSE (item->>'startTime')::time
    END;

    item_end_time := CASE
      WHEN NULLIF(item->>'endTime', '') IS NULL THEN NULL
      ELSE (item->>'endTime')::time
    END;

    SELECT id INTO concept_id
    FROM public.activity_concepts
    WHERE family_id = _family_id
      AND concept_key = item->>'conceptId'
      AND is_deleted = false
    ORDER BY created_at ASC
    LIMIT 1;

    IF concept_id IS NULL THEN
      INSERT INTO public.activity_concepts (
        family_id,
        concept_key,
        label,
        default_min_duration_seconds,
        created_by,
        updated_by
      )
      VALUES (
        _family_id,
        item->>'conceptId',
        COALESCE(NULLIF(item->>'label', ''), 'Aktivität'),
        COALESCE((item->>'minDurationSeconds')::integer, 0),
        _actor_user_id,
        _actor_user_id
      )
      RETURNING id INTO concept_id;
    ELSE
      UPDATE public.activity_concepts
      SET label = COALESCE(NULLIF(item->>'label', ''), label),
          default_min_duration_seconds = COALESCE((item->>'minDurationSeconds')::integer, default_min_duration_seconds),
          updated_at = now(),
          updated_by = _actor_user_id
      WHERE id = concept_id;
    END IF;

    INSERT INTO public.planner_items (
      family_id,
      activity_concept_id,
      position,
      status,
      min_duration_seconds,
      scheduled_for,
      day_segment,
      start_time,
      end_time,
      metadata,
      created_by,
      updated_by
    )
    VALUES (
      _family_id,
      concept_id,
      item_position,
      item_status,
      COALESCE((item->>'minDurationSeconds')::integer, 0),
      _scheduled_for,
      item_day_segment,
      item_start_time,
      item_end_time,
      jsonb_build_object(
        'symbol', COALESCE(item->>'symbol', '□'),
        'local_queue_item_id', item->>'id'
      ),
      _actor_user_id,
      _actor_user_id
    );
  END LOOP;
END;
$function$;