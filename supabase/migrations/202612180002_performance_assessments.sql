BEGIN;

CREATE TABLE public.performance_assessment_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (length(btrim(code)) > 0),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  department text NOT NULL CHECK (
    department IN ('athletic_performance', 'baseball_performance', 'pitching')
  ),
  measurement_unit text NOT NULL CHECK (
    measurement_unit IN ('seconds', 'mph', 'inches', 'reps', 'pounds', 'percentage')
  ),
  description text NOT NULL DEFAULT '',
  higher_is_better boolean NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.performance_assessment_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assessment_id uuid NOT NULL REFERENCES public.performance_assessment_definitions(id) ON DELETE RESTRICT,
  value numeric(12, 3) NOT NULL CHECK (value >= 0),
  measurement_unit text NOT NULL CHECK (
    measurement_unit IN ('seconds', 'mph', 'inches', 'reps', 'pounds', 'percentage')
  ),
  assessed_at date NOT NULL DEFAULT CURRENT_DATE,
  recorded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT performance_assessment_results_percentage_range
    CHECK (measurement_unit <> 'percentage' OR value <= 100),
  CONSTRAINT performance_assessment_results_reps_integer
    CHECK (measurement_unit <> 'reps' OR value = trunc(value))
);

CREATE INDEX performance_assessment_definitions_department_active_idx
  ON public.performance_assessment_definitions (department, is_active, name);
CREATE INDEX performance_assessment_results_athlete_assessment_date_idx
  ON public.performance_assessment_results (athlete_id, assessment_id, assessed_at DESC, created_at DESC);
CREATE INDEX performance_assessment_results_recorder_date_idx
  ON public.performance_assessment_results (recorded_by, created_at DESC);

ALTER TABLE public.performance_assessment_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.performance_assessment_results ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.performance_assessment_definitions, public.performance_assessment_results
  FROM PUBLIC, anon;
REVOKE ALL ON public.performance_assessment_definitions, public.performance_assessment_results
  FROM authenticated;
GRANT SELECT ON public.performance_assessment_definitions TO authenticated;
GRANT SELECT, INSERT ON public.performance_assessment_results TO authenticated;

CREATE FUNCTION public.subl_set_performance_assessment_created_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  NEW.created_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.subl_set_performance_assessment_created_at() OWNER TO postgres;
REVOKE ALL
  ON FUNCTION public.subl_set_performance_assessment_created_at()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER performance_assessment_results_set_created_at
  BEFORE INSERT ON public.performance_assessment_results
  FOR EACH ROW EXECUTE FUNCTION public.subl_set_performance_assessment_created_at();

CREATE POLICY performance_assessment_definitions_read
  ON public.performance_assessment_definitions FOR SELECT TO authenticated
  USING (
    public.subl_current_user_has_role('admin')
    OR public.subl_current_user_has_role('coach')
    OR public.subl_current_user_has_role('athlete')
  );

CREATE POLICY performance_assessment_results_athlete_read_own
  ON public.performance_assessment_results FOR SELECT TO authenticated
  USING (
    athlete_id = (SELECT auth.uid())
    AND public.subl_current_user_has_role('athlete')
  );

CREATE POLICY performance_assessment_results_coach_read_assigned
  ON public.performance_assessment_results FOR SELECT TO authenticated
  USING (
    public.subl_current_user_has_role('coach')
    AND EXISTS (
      SELECT 1
      FROM public.coach_athlete_assignments AS assignment
      WHERE assignment.coach_id = (SELECT auth.uid())
        AND assignment.athlete_id = performance_assessment_results.athlete_id
    )
  );

CREATE POLICY performance_assessment_results_admin_read
  ON public.performance_assessment_results FOR SELECT TO authenticated
  USING (public.subl_current_user_has_role('admin'));

CREATE POLICY performance_assessment_results_coach_insert_assigned
  ON public.performance_assessment_results FOR INSERT TO authenticated
  WITH CHECK (
    recorded_by = (SELECT auth.uid())
    AND public.subl_current_user_has_role('coach')
    AND EXISTS (
      SELECT 1
      FROM public.coach_athlete_assignments AS assignment
      WHERE assignment.coach_id = (SELECT auth.uid())
        AND assignment.athlete_id = performance_assessment_results.athlete_id
    )
    AND EXISTS (
      SELECT 1
      FROM public.performance_assessment_definitions AS definition
      WHERE definition.id = performance_assessment_results.assessment_id
        AND definition.is_active
        AND definition.measurement_unit = performance_assessment_results.measurement_unit
    )
  );

CREATE POLICY performance_assessment_results_admin_insert
  ON public.performance_assessment_results FOR INSERT TO authenticated
  WITH CHECK (
    recorded_by = (SELECT auth.uid())
    AND public.subl_current_user_has_role('admin')
    AND EXISTS (
      SELECT 1
      FROM public.performance_assessment_definitions AS definition
      WHERE definition.id = performance_assessment_results.assessment_id
        AND definition.is_active
        AND definition.measurement_unit = performance_assessment_results.measurement_unit
    )
  );

INSERT INTO public.performance_assessment_definitions
  (code, name, department, measurement_unit, description, higher_is_better)
VALUES
  ('ATH-10Y', '10-yard sprint', 'athletic_performance', 'seconds', 'Timed acceleration over 10 yards from a standardized start.', false),
  ('ATH-20Y', '20-yard sprint', 'athletic_performance', 'seconds', 'Timed acceleration over 20 yards from a standardized start.', false),
  ('ATH-60YD', '60-yard dash', 'athletic_performance', 'seconds', 'Timed 60-yard run using consistent surface, start, and timing method.', false),
  ('ATH-VJUMP', 'Vertical jump', 'athletic_performance', 'inches', 'Vertical displacement measured with the same jump and testing method each time.', true),
  ('ATH-BROAD', 'Broad jump', 'athletic_performance', 'inches', 'Standing horizontal jump distance measured to the nearest landing mark.', true),
  ('ATH-MB-ROT', 'Medicine ball rotational throw', 'athletic_performance', 'inches', 'Rotational medicine-ball throw distance using the same ball and side-specific protocol.', true),
  ('ATH-MB-OH', 'Medicine ball overhead throw', 'athletic_performance', 'inches', 'Overhead medicine-ball throw distance using the same ball and protocol.', true),
  ('ATH-SQUAT', 'Squat strength', 'athletic_performance', 'pounds', 'Recorded squat load using a consistent depth and technique standard.', true),
  ('ATH-BENCH', 'Bench press strength', 'athletic_performance', 'pounds', 'Recorded bench press load using a consistent range and technique standard.', true),
  ('ATH-PULLUP', 'Pull-up test', 'athletic_performance', 'reps', 'Number of strict, complete pull-ups in one set under a consistent standard.', true),
  ('BAS-EXIT', 'Exit velocity', 'baseball_performance', 'mph', 'Batted-ball exit velocity measured with the same device and ball protocol.', true),
  ('BAS-THROW', 'Throwing velocity', 'baseball_performance', 'mph', 'Throwing velocity measured with a consistent intent, distance, and device.', true),
  ('BAS-IF-THROW', 'Infield throwing velocity', 'baseball_performance', 'mph', 'Infield throwing velocity measured with a consistent position-specific protocol.', true),
  ('BAS-OF-THROW', 'Outfield throwing velocity', 'baseball_performance', 'mph', 'Outfield throwing velocity measured with a consistent position-specific protocol.', true),
  ('BAS-POP', 'Catcher pop time', 'baseball_performance', 'seconds', 'Time from receiving the pitch to the ball reaching the target at second base.', false),
  ('BAS-H1', 'Home-to-first time', 'baseball_performance', 'seconds', 'Home-to-first running time using a consistent start, finish, and surface.', false),
  ('PIT-FASTBALL', 'Fastball velocity', 'pitching', 'mph', 'Fastball velocity measured with a consistent device, effort, and throwing protocol.', true),
  ('PIT-CHANGEUP', 'Changeup velocity', 'pitching', 'mph', 'Changeup velocity measured with a consistent device and throwing protocol.', true),
  ('PIT-BREAKING', 'Breaking ball velocity', 'pitching', 'mph', 'Breaking-ball velocity measured with a consistent pitch type and protocol.', true),
  ('PIT-BULLPEN-CMD', 'Bullpen fastball command', 'pitching', 'percentage', 'Percentage of fastballs meeting the coach-defined target-zone command standard.', true),
  ('PIT-BULLPEN-STRIKE', 'Bullpen strike percentage', 'pitching', 'percentage', 'Percentage of bullpen pitches recorded as strikes using a consistent zone and protocol.', true)
ON CONFLICT (code) DO NOTHING;

COMMIT;