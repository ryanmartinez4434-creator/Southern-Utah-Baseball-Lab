BEGIN;

-- Called only by the authenticated invitation Edge Function using service_role.
CREATE OR REPLACE FUNCTION public.subl_provision_invited_athlete(
  p_coach_id uuid,
  p_athlete_id uuid,
  p_display_name text,
  p_school text,
  p_primary_position text,
  p_secondary_position text,
  p_graduation_year integer,
  p_competition_level text,
  p_training_goals text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Only the trusted invitation service may provision an athlete.'
      USING ERRCODE = '42501';
  END IF;

  IF p_coach_id IS NULL OR p_athlete_id IS NULL
     OR p_display_name IS NULL OR pg_catalog.btrim(p_display_name) = ''
     OR pg_catalog.char_length(p_display_name) > 120
     OR (p_school IS NOT NULL AND pg_catalog.char_length(p_school) > 160)
     OR (p_primary_position IS NOT NULL AND pg_catalog.char_length(p_primary_position) > 80)
     OR (p_secondary_position IS NOT NULL AND pg_catalog.char_length(p_secondary_position) > 80)
     OR (p_competition_level IS NOT NULL AND pg_catalog.char_length(p_competition_level) > 100)
     OR (p_training_goals IS NOT NULL AND pg_catalog.char_length(p_training_goals) > 2000)
     OR (p_graduation_year IS NOT NULL AND p_graduation_year NOT BETWEEN 2000 AND 2100) THEN
    RAISE EXCEPTION 'One or more athlete invitation fields are invalid.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM 1
  FROM public.profiles AS coach_profile
  WHERE coach_profile.id = p_coach_id
    AND coach_profile.role = 'coach'
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The inviting account is not a coach.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.profiles AS athlete_profile (id, display_name, role)
  VALUES (p_athlete_id, pg_catalog.btrim(p_display_name), 'athlete')
  ON CONFLICT (id) DO UPDATE
    SET display_name = EXCLUDED.display_name
    WHERE athlete_profile.role = 'athlete';

  PERFORM 1
  FROM public.profiles AS verified_athlete
  WHERE verified_athlete.id = p_athlete_id
    AND verified_athlete.role = 'athlete'
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The invited account already has a non-athlete profile.'
      USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.athlete_profiles AS athlete_details (
    user_id,
    primary_position,
    secondary_position,
    school,
    graduation_year,
    competition_level,
    training_goals
  )
  VALUES (
    p_athlete_id,
    p_primary_position,
    p_secondary_position,
    p_school,
    p_graduation_year,
    p_competition_level,
    p_training_goals
  )
  ON CONFLICT (user_id) DO UPDATE
    SET primary_position = EXCLUDED.primary_position,
        secondary_position = EXCLUDED.secondary_position,
        school = EXCLUDED.school,
        graduation_year = EXCLUDED.graduation_year,
        competition_level = EXCLUDED.competition_level,
        training_goals = EXCLUDED.training_goals,
        updated_at = pg_catalog.now();

  INSERT INTO public.coach_athlete_assignments AS assignment (
    coach_id,
    athlete_id,
    created_at
  )
  VALUES (p_coach_id, p_athlete_id, pg_catalog.now())
  ON CONFLICT DO NOTHING;
END;
$function$;

ALTER FUNCTION public.subl_provision_invited_athlete(
  uuid, uuid, text, text, text, text, integer, text, text
) OWNER TO postgres;
REVOKE ALL
  ON FUNCTION public.subl_provision_invited_athlete(
    uuid, uuid, text, text, text, text, integer, text, text
  )
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE
  ON FUNCTION public.subl_provision_invited_athlete(
    uuid, uuid, text, text, text, text, integer, text, text
  )
  TO service_role;

COMMENT ON FUNCTION public.subl_provision_invited_athlete(
  uuid, uuid, text, text, text, text, integer, text, text
) IS 'Atomically provisions an athlete profile and coach assignment for the trusted invitation Edge Function.';

COMMIT;