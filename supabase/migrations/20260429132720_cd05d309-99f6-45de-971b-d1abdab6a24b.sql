CREATE OR REPLACE FUNCTION public.replace_today_planner_queue(
  _family_id uuid,
  _items jsonb,
  _actor_user_id uuid DEFAULT NULL,
  _scheduled_for date DEFAULT CURRENT_DATE
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  item jsonb;
  concept_id uuid;
  item_position integer;
  item_status text;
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
      jsonb_build_object(
        'symbol', COALESCE(item->>'symbol', '□'),
        'local_queue_item_id', item->>'id'
      ),
      _actor_user_id,
      _actor_user_id
    );
  END LOOP;
END;
$$;