BEGIN;

-- Permit assigned coaches to update only the approved athlete profile fields.
CREATE OR REPLACE FUNCTION public.subl_update_assigned_athlete_profile(
  p_athlete_id uuid,
  p_primary_position text,
  p_secondary_position text,
  p_school text,
  p_graduation_year integer,
  p_competition_level text,
  p_training_goals text
)
RETURNS TABLE (
  user_id uuid,
  primary_position text,
  secondary_position text,
  school text,
  graduation_year integer,
  competition_level text,
  training_goals text,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  caller_id uuid := (SELECT auth.uid());
BEGIN
  IF caller_id IS NULL
     OR NOT public.subl_current_user_has_role('coach') THEN
    RAISE EXCEPTION 'Only an authenticated coach may update athlete profiles.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.coach_athlete_assignments AS assignment
  WHERE assignment.coach_id = caller_id
    AND assignment.athlete_id = p_athlete_id
  FOR UPDATE OF assignment;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The athlete is not assigned to the authenticated coach.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.profiles AS athlete
  WHERE athlete.id = p_athlete_id
    AND athlete.role = 'athlete'
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The assigned profile is not an athlete.'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM 1
  FROM public.athlete_profiles AS athlete_profile
  WHERE athlete_profile.user_id = p_athlete_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The athlete profile record does not exist.'
      USING ERRCODE = 'P0002';
  END IF;

  IF p_graduation_year IS NOT NULL
     AND p_graduation_year NOT BETWEEN 2000 AND 2100 THEN
    RAISE EXCEPTION 'Graduation year must be between 2000 and 2100.'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  UPDATE public.athlete_profiles AS athlete_profile
  SET primary_position = p_primary_position,
      secondary_position = p_secondary_position,
      school = p_school,
      graduation_year = p_graduation_year,
      competition_level = p_competition_level,
      training_goals = p_training_goals,
      updated_at = pg_catalog.now()
  WHERE athlete_profile.user_id = p_athlete_id
  RETURNING athlete_profile.user_id,
            athlete_profile.primary_position,
            athlete_profile.secondary_position,
            athlete_profile.school,
            athlete_profile.graduation_year,
            athlete_profile.competition_level,
            athlete_profile.training_goals,
            athlete_profile.updated_at;
END;
$function$;

ALTER FUNCTION public.subl_update_assigned_athlete_profile(
  uuid, text, text, text, integer, text, text
) OWNER TO postgres;
REVOKE ALL
  ON FUNCTION public.subl_update_assigned_athlete_profile(
    uuid, text, text, text, integer, text, text
  )
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE
  ON FUNCTION public.subl_update_assigned_athlete_profile(
    uuid, text, text, text, integer, text, text
  )
  TO authenticated;

COMMENT ON FUNCTION public.subl_update_assigned_athlete_profile(
  uuid, text, text, text, integer, text, text
) IS 'Updates only the approved fields for an athlete assigned to the authenticated coach.';

-- Allow a coach to link an existing athlete without accepting a client-supplied coach ID.
CREATE OR REPLACE FUNCTION public.subl_assign_existing_athlete(
  p_athlete_id uuid
)
RETURNS TABLE (
  coach_id uuid,
  athlete_id uuid,
  created_at timestamptz,
  already_assigned boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  caller_id uuid := (SELECT auth.uid());
  assignment_created_at timestamptz;
BEGIN
  IF caller_id IS NULL
     OR NOT public.subl_current_user_has_role('coach') THEN
    RAISE EXCEPTION 'Only an authenticated coach may assign an athlete.'
      USING ERRCODE = '42501';
  END IF;

  IF p_athlete_id IS NULL THEN
    RAISE EXCEPTION 'An athlete profile ID is required.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      caller_id::text || ':' || p_athlete_id::text,
      0::bigint
    )
  );

  PERFORM 1
  FROM public.profiles AS athlete
  WHERE athlete.id = p_athlete_id
    AND athlete.role = 'athlete'
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The requested profile does not exist or is not an athlete.'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.coach_athlete_assignments AS inserted_assignment
    (coach_id, athlete_id, created_at)
  VALUES (caller_id, p_athlete_id, pg_catalog.now())
  ON CONFLICT (coach_id, athlete_id) DO NOTHING
  RETURNING inserted_assignment.created_at
  INTO assignment_created_at;

  IF FOUND THEN
    RETURN QUERY
    SELECT caller_id, p_athlete_id, assignment_created_at, false;
    RETURN;
  END IF;

  SELECT existing_assignment.created_at
  INTO assignment_created_at
  FROM public.coach_athlete_assignments AS existing_assignment
  WHERE existing_assignment.coach_id = caller_id
    AND existing_assignment.athlete_id = p_athlete_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The assignment changed while the request was being processed; retry.'
      USING ERRCODE = '40001';
  END IF;

  RETURN QUERY
  SELECT caller_id, p_athlete_id, assignment_created_at, true;
END;
$function$;

ALTER FUNCTION public.subl_assign_existing_athlete(uuid) OWNER TO postgres;
REVOKE ALL
  ON FUNCTION public.subl_assign_existing_athlete(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE
  ON FUNCTION public.subl_assign_existing_athlete(uuid)
  TO authenticated;

COMMENT ON FUNCTION public.subl_assign_existing_athlete(uuid)
  IS 'Assigns an existing athlete profile to the authenticated coach; duplicate assignments are reported without creating duplicate rows.';

COMMIT;