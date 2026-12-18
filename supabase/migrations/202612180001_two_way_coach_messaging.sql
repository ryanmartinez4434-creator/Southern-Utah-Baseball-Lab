BEGIN;

ALTER TABLE public.coach_feedback
  ADD COLUMN IF NOT EXISTS sender_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT;

UPDATE public.coach_feedback
SET sender_id = coach_id
WHERE sender_id IS NULL;

ALTER TABLE public.coach_feedback
  ALTER COLUMN sender_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS coach_feedback_conversation_created_idx
  ON public.coach_feedback (athlete_id, coach_id, created_at, id);

CREATE OR REPLACE FUNCTION public.subl_can_message_pair(
  requested_coach_id uuid,
  requested_athlete_id uuid
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT (
    (
      requested_athlete_id = (SELECT auth.uid())
      AND public.subl_current_user_has_role('athlete')
    )
    OR (
      requested_coach_id = (SELECT auth.uid())
      AND public.subl_current_user_has_role('coach')
    )
  )
  AND EXISTS (
    SELECT 1
    FROM public.coach_athlete_assignments AS assignment
    JOIN public.profiles AS coach
      ON coach.id = assignment.coach_id
    JOIN public.profiles AS athlete
      ON athlete.id = assignment.athlete_id
    WHERE assignment.coach_id = requested_coach_id
      AND assignment.athlete_id = requested_athlete_id
      AND coach.role = 'coach'
      AND athlete.role = 'athlete'
  );
$function$;

ALTER FUNCTION public.subl_can_message_pair(uuid, uuid) OWNER TO postgres;
REVOKE ALL
  ON FUNCTION public.subl_can_message_pair(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE
  ON FUNCTION public.subl_can_message_pair(uuid, uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.subl_list_assigned_messaging_coaches()
RETURNS TABLE (coach_id uuid, coach_name text)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO ''
AS $function$
    SELECT assignment.coach_id,
    COALESCE(NULLIF(pg_catalog.btrim(coach.display_name), ''), 'Coach') AS coach_name
  FROM public.coach_athlete_assignments AS assignment
  JOIN public.profiles AS coach
    ON coach.id = assignment.coach_id
  WHERE assignment.athlete_id = (SELECT auth.uid())
    AND coach.role = 'coach'
    AND public.subl_current_user_has_role('athlete')
  ORDER BY coach_name, assignment.coach_id;
$function$;

ALTER FUNCTION public.subl_list_assigned_messaging_coaches() OWNER TO postgres;
REVOKE ALL
  ON FUNCTION public.subl_list_assigned_messaging_coaches()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE
  ON FUNCTION public.subl_list_assigned_messaging_coaches()
  TO authenticated;

DROP POLICY IF EXISTS coach_feedback_athlete_select_own
  ON public.coach_feedback;
CREATE POLICY coach_feedback_athlete_select_own
  ON public.coach_feedback FOR SELECT TO authenticated
  USING (
    athlete_id = (SELECT auth.uid())
    AND public.subl_current_user_has_role('athlete')
    AND public.subl_can_message_pair(coach_id, athlete_id)
  );

DROP POLICY IF EXISTS coach_feedback_coach_insert_assigned
  ON public.coach_feedback;
CREATE POLICY coach_feedback_coach_insert_assigned
  ON public.coach_feedback FOR INSERT TO authenticated
  WITH CHECK (
    coach_id = (SELECT auth.uid())
    AND sender_id = (SELECT auth.uid())
    AND public.subl_current_user_has_role('coach')
    AND public.subl_can_message_pair(coach_id, athlete_id)
    AND (
      assignment_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.training_assignments AS assignment
        WHERE assignment.id = coach_feedback.assignment_id
          AND assignment.athlete_id = coach_feedback.athlete_id
      )
    )
  );

CREATE POLICY coach_feedback_athlete_insert_assigned
  ON public.coach_feedback FOR INSERT TO authenticated
  WITH CHECK (
    athlete_id = (SELECT auth.uid())
    AND sender_id = (SELECT auth.uid())
    AND assignment_id IS NULL
    AND public.subl_current_user_has_role('athlete')
    AND public.subl_can_message_pair(coach_id, athlete_id)
  );

COMMIT;