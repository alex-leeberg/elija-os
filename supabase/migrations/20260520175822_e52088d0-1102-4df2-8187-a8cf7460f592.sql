
CREATE OR REPLACE FUNCTION public.system_append_planned_day_item(
  _family_id uuid,
  _plan_date date,
  _activity_concept_id uuid,
  _concept_key text,
  _label text,
  _symbol text,
  _day_segment text,
  _start_time time,
  _min_duration_seconds int,
  _estimated_duration_minutes int,
  _insert_at_top boolean,
  _insert_at_position int,
  _parent_item_id uuid,
  _source text,
  _is_locked boolean,
  _ai_rationale text,
  _metadata jsonb,
  _idempotency_key text,
  _idempotency_value text
) RETURNS TABLE(item_id uuid, already_exists boolean, day_locked boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _planned_day_id uuid;
  _planned_day_locked boolean;
  _dup_id uuid;
  _target_position int;
  _sibling_count int;
  _merged_metadata jsonb;
  _normalized_segment text;
  _new_item_id uuid;
BEGIN
  -- Serialize all system writes for a given (family, date) so concurrent
  -- crons cannot corrupt position integers.
  PERFORM pg_advisory_xact_lock(
    hashtextextended('planned_day_v1:' || _family_id::text || ':' || _plan_date::text, 0)
  );

  -- 1. Find-or-create the planned_day for this date (system writer → null actor).
  SELECT id, is_locked
    INTO _planned_day_id, _planned_day_locked
  FROM public.planned_days
  WHERE family_id = _family_id
    AND plan_date = _plan_date
    AND is_deleted = false
  LIMIT 1;

  IF _planned_day_id IS NULL THEN
    INSERT INTO public.planned_days (family_id, plan_date, status, source, created_by, updated_by)
    VALUES (_family_id, _plan_date, 'draft',
            CASE WHEN _source = 'ai' THEN 'ai' ELSE 'manual' END,
            NULL, NULL)
    RETURNING id, is_locked
    INTO _planned_day_id, _planned_day_locked;
  END IF;

  IF _planned_day_locked THEN
    RETURN QUERY SELECT NULL::uuid, false, true;
    RETURN;
  END IF;

  -- 2. Idempotency probe.
  IF _idempotency_key IS NOT NULL AND _idempotency_value IS NOT NULL THEN
    SELECT id INTO _dup_id
    FROM public.planned_day_items
    WHERE planned_day_id = _planned_day_id
      AND is_deleted = false
      AND metadata @> jsonb_build_object(_idempotency_key, _idempotency_value)
    LIMIT 1;

    IF _dup_id IS NOT NULL THEN
      RETURN QUERY SELECT _dup_id, true, false;
      RETURN;
    END IF;
  END IF;

  -- 3. Position math (top-level siblings unless parent_item_id given).
  SELECT COUNT(*) INTO _sibling_count
  FROM public.planned_day_items
  WHERE planned_day_id = _planned_day_id
    AND is_deleted = false
    AND ((parent_item_id IS NULL AND _parent_item_id IS NULL)
      OR parent_item_id = _parent_item_id);

  IF _insert_at_top THEN
    _target_position := 0;
  ELSIF _insert_at_position IS NOT NULL THEN
    _target_position := GREATEST(0, LEAST(_insert_at_position, _sibling_count));
  ELSE
    _target_position := _sibling_count;
  END IF;

  -- Shift siblings at/after target down by 1. Done as one SQL statement;
  -- ordering inside a single UPDATE is fine because all values are computed
  -- from the pre-update snapshot.
  UPDATE public.planned_day_items
  SET position = position + 1,
      updated_at = now()
  WHERE planned_day_id = _planned_day_id
    AND is_deleted = false
    AND ((parent_item_id IS NULL AND _parent_item_id IS NULL)
      OR parent_item_id = _parent_item_id)
    AND position >= _target_position;

  -- 4. Insert.
  _normalized_segment := COALESCE(NULLIF(_day_segment, ''), 'morning');
  IF _normalized_segment NOT IN ('morning','late_morning','noon','afternoon','evening') THEN
    _normalized_segment := 'morning';
  END IF;

  _merged_metadata := COALESCE(_metadata, '{}'::jsonb);
  IF _symbol IS NOT NULL AND _symbol <> '' THEN
    _merged_metadata := _merged_metadata || jsonb_build_object('symbol', _symbol);
  END IF;

  INSERT INTO public.planned_day_items (
    planned_day_id, family_id, position, day_segment, start_time,
    activity_concept_id, concept_key, label, symbol,
    min_duration_seconds, estimated_duration_minutes,
    source, is_locked, ai_rationale, parent_item_id, metadata
  ) VALUES (
    _planned_day_id, _family_id, _target_position, _normalized_segment, _start_time,
    _activity_concept_id, _concept_key, _label, COALESCE(NULLIF(_symbol, ''), '□'),
    COALESCE(_min_duration_seconds, 0),
    CASE
      WHEN _estimated_duration_minutes IS NOT NULL AND _estimated_duration_minutes > 0
      THEN LEAST(1440, _estimated_duration_minutes)
      ELSE NULL
    END,
    COALESCE(NULLIF(_source, ''), 'ai'),
    COALESCE(_is_locked, false),
    _ai_rationale,
    _parent_item_id,
    _merged_metadata
  )
  RETURNING id INTO _new_item_id;

  RETURN QUERY SELECT _new_item_id, false, false;
END;
$function$;

REVOKE ALL ON FUNCTION public.system_append_planned_day_item(
  uuid, date, uuid, text, text, text, text, time, int, int, boolean, int, uuid,
  text, boolean, text, jsonb, text, text
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.system_append_planned_day_item(
  uuid, date, uuid, text, text, text, text, time, int, int, boolean, int, uuid,
  text, boolean, text, jsonb, text, text
) TO service_role;
