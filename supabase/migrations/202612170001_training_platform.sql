BEGIN;

DO $preflight$
DECLARE
  role_helper oid;
  postgres_role oid;
  authenticated_role oid;
  anon_role oid;
  service_role oid;
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.athlete_profiles') IS NULL
     OR to_regclass('public.coach_athlete_assignments') IS NULL THEN
    RAISE EXCEPTION 'Required Southern Utah Baseball Lab tables are missing.';
  END IF;

  SELECT oid INTO role_helper
  FROM pg_proc
  WHERE oid = to_regprocedure('public.subl_current_user_has_role(text)');

  SELECT oid INTO postgres_role
  FROM pg_roles
  WHERE rolname = 'postgres';

  SELECT oid INTO authenticated_role
  FROM pg_roles
  WHERE rolname = 'authenticated';

  SELECT oid INTO anon_role
  FROM pg_roles
  WHERE rolname = 'anon';

  SELECT oid INTO service_role
  FROM pg_roles
  WHERE rolname = 'service_role';

  IF role_helper IS NULL
     OR postgres_role IS NULL
     OR authenticated_role IS NULL
     OR anon_role IS NULL
     OR service_role IS NULL THEN
    RAISE EXCEPTION
      'A required Supabase role or the reviewed role helper is missing.';
  END IF;

  IF NOT pg_has_role(current_user::text::regrole::oid, postgres_role, 'MEMBER') THEN
    RAISE EXCEPTION
      'Migration runner cannot assign trigger/helper ownership to postgres.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc
    WHERE oid = role_helper
      AND prosecdef
      AND proowner = postgres_role
      AND proconfig @> ARRAY['search_path=""']::text[]
  ) THEN
    RAISE EXCEPTION
      'The role helper is not SECURITY DEFINER, postgres-owned, and fixed to an empty search_path.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname IN ('anon', 'authenticated')
      AND (rolsuper OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'An API role can bypass RLS.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_roles AS api_role
    CROSS JOIN pg_roles AS trusted_role
    WHERE api_role.rolname IN ('anon', 'authenticated')
      AND trusted_role.rolname IN ('postgres', 'service_role')
      AND pg_has_role(api_role.oid, trusted_role.oid, 'MEMBER')
  ) THEN
    RAISE EXCEPTION
      'An API role can assume postgres or service_role.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_class AS relation
    JOIN pg_namespace AS schema_info
      ON schema_info.oid = relation.relnamespace
    WHERE schema_info.nspname = 'public'
      AND relation.relname IN (
        'profiles',
        'athlete_profiles',
        'coach_athlete_assignments'
      )
      AND relation.relkind IN ('r', 'p')
      AND (
        NOT relation.relrowsecurity
        OR relation.relforcerowsecurity
        OR relation.relowner <> postgres_role
        OR pg_has_role(
          authenticated_role,
          relation.relowner,
          'MEMBER'
        )
        OR pg_has_role(anon_role, relation.relowner, 'MEMBER')
      )
  ) THEN
    RAISE EXCEPTION
      'Base table RLS, ownership, or FORCE RLS state differs from the audited security design.';
  END IF;

  IF NOT has_function_privilege(
       authenticated_role,
       role_helper,
       'EXECUTE'
     )
     OR has_function_privilege(anon_role, role_helper, 'EXECUTE') THEN
    RAISE EXCEPTION
      'The role helper execute grants differ from the audited security design.';
  END IF;

  IF to_regclass('public.training_exercises') IS NOT NULL
     OR to_regclass('public.training_workouts') IS NOT NULL
     OR to_regclass('public.training_workout_exercises') IS NOT NULL
     OR to_regclass('public.training_assignments') IS NOT NULL
     OR to_regclass('public.training_completions') IS NOT NULL
     OR to_regclass('public.coach_feedback') IS NOT NULL THEN
    RAISE EXCEPTION
      'A proposed training table already exists; inspect it rather than creating duplicate tables.';
  END IF;

  IF to_regprocedure('public.subl_touch_training_updated_at()') IS NOT NULL
     OR to_regprocedure('public.subl_validate_training_assignment()') IS NOT NULL
      OR to_regprocedure('public.subl_set_training_completion_time()') IS NOT NULL
      OR to_regprocedure('public.subl_set_coach_feedback_created_at()') IS NOT NULL
     OR EXISTS (
       SELECT 1
       FROM pg_trigger
       WHERE NOT tgisinternal
         AND tgname IN (
           'training_exercises_touch_updated_at',
           'training_workouts_touch_updated_at',
           'training_assignments_validate',
           'training_completions_set_completed_at',
           'coach_feedback_set_created_at'
         )
     ) THEN
    RAISE EXCEPTION
      'A proposed training trigger or function name already exists.';
  END IF;
END;
$preflight$;

CREATE TABLE public.training_exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department text NOT NULL CHECK (
    department IN ('pitching', 'hitting', 'athletic_performance')
  ),
  name text NOT NULL,
  instructions text NOT NULL DEFAULT '',
  equipment text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.training_workouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  department text NOT NULL CHECK (
    department IN ('pitching', 'hitting', 'athletic_performance')
  ),
  description text NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT false,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.training_workout_exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workout_id uuid NOT NULL REFERENCES public.training_workouts(id) ON DELETE CASCADE,
  exercise_id uuid NOT NULL REFERENCES public.training_exercises(id) ON DELETE RESTRICT,
  position integer NOT NULL CHECK (position >= 0),
  sets integer CHECK (sets IS NULL OR sets > 0),
  reps text,
  load_text text,
  rest_seconds integer CHECK (rest_seconds IS NULL OR rest_seconds >= 0),
  coach_notes text,
  UNIQUE (workout_id, position)
);

CREATE TABLE public.training_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workout_id uuid NOT NULL REFERENCES public.training_workouts(id) ON DELETE RESTRICT,
  athlete_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  due_date date
);

CREATE TABLE public.training_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL UNIQUE
    REFERENCES public.training_assignments(id) ON DELETE CASCADE,
  athlete_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now(),
  athlete_notes text
);

CREATE TABLE public.coach_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid REFERENCES public.training_assignments(id) ON DELETE SET NULL,
  athlete_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  coach_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  message text NOT NULL CHECK (length(trim(message)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX training_workout_exercises_exercise_idx
  ON public.training_workout_exercises (exercise_id);
CREATE INDEX training_assignments_athlete_assigned_idx
  ON public.training_assignments (athlete_id, assigned_at DESC);
CREATE INDEX training_assignments_workout_idx
  ON public.training_assignments (workout_id);
CREATE INDEX coach_feedback_athlete_created_idx
  ON public.coach_feedback (athlete_id, created_at DESC);
CREATE INDEX coach_feedback_coach_created_idx
  ON public.coach_feedback (coach_id, created_at DESC);

ALTER TABLE public.training_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_workout_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coach_feedback ENABLE ROW LEVEL SECURITY;

REVOKE ALL
  ON public.training_exercises,
     public.training_workouts,
     public.training_workout_exercises,
     public.training_assignments,
     public.training_completions,
     public.coach_feedback
  FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.training_exercises,
     public.training_workouts,
     public.training_workout_exercises
  TO authenticated;
GRANT SELECT, INSERT ON public.training_assignments TO authenticated;
GRANT SELECT, INSERT ON public.training_completions TO authenticated;
GRANT SELECT, INSERT ON public.coach_feedback TO authenticated;

CREATE POLICY training_exercises_staff_select
  ON public.training_exercises FOR SELECT TO authenticated
  USING (
    public.subl_current_user_has_role('coach')
    OR public.subl_current_user_has_role('admin')
  );
CREATE POLICY training_exercises_athlete_select_assigned
  ON public.training_exercises FOR SELECT TO authenticated
  USING (
    public.subl_current_user_has_role('athlete')
    AND EXISTS (
      SELECT 1
      FROM public.training_workout_exercises AS item
      JOIN public.training_assignments AS assignment
        ON assignment.workout_id = item.workout_id
      JOIN public.training_workouts AS workout
        ON workout.id = assignment.workout_id
      WHERE item.exercise_id = training_exercises.id
        AND assignment.athlete_id = (SELECT auth.uid())
        AND workout.is_published
    )
  );
CREATE POLICY training_exercises_staff_insert
  ON public.training_exercises FOR INSERT TO authenticated
  WITH CHECK (
    (public.subl_current_user_has_role('coach')
      OR public.subl_current_user_has_role('admin'))
    AND created_by = (SELECT auth.uid())
  );
CREATE POLICY training_exercises_staff_update
  ON public.training_exercises FOR UPDATE TO authenticated
  USING (
    public.subl_current_user_has_role('admin')
    OR (
      public.subl_current_user_has_role('coach')
      AND created_by = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    public.subl_current_user_has_role('admin')
    OR (
      public.subl_current_user_has_role('coach')
      AND created_by = (SELECT auth.uid())
    )
  );
CREATE POLICY training_exercises_staff_delete
  ON public.training_exercises FOR DELETE TO authenticated
  USING (
    public.subl_current_user_has_role('admin')
    OR (
      public.subl_current_user_has_role('coach')
      AND created_by = (SELECT auth.uid())
    )
  );

CREATE POLICY training_workouts_staff_select
  ON public.training_workouts FOR SELECT TO authenticated
  USING (
    public.subl_current_user_has_role('coach')
    OR public.subl_current_user_has_role('admin')
  );
CREATE POLICY training_workouts_athlete_select_assigned
  ON public.training_workouts FOR SELECT TO authenticated
  USING (
    is_published
    AND public.subl_current_user_has_role('athlete')
    AND EXISTS (
      SELECT 1
      FROM public.training_assignments AS assignment
      WHERE assignment.workout_id = training_workouts.id
        AND assignment.athlete_id = (SELECT auth.uid())
    )
  );
CREATE POLICY training_workouts_staff_insert
  ON public.training_workouts FOR INSERT TO authenticated
  WITH CHECK (
    (public.subl_current_user_has_role('coach')
      OR public.subl_current_user_has_role('admin'))
    AND created_by = (SELECT auth.uid())
  );
CREATE POLICY training_workouts_staff_update
  ON public.training_workouts FOR UPDATE TO authenticated
  USING (
    public.subl_current_user_has_role('admin')
    OR (
      public.subl_current_user_has_role('coach')
      AND created_by = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    public.subl_current_user_has_role('admin')
    OR (
      public.subl_current_user_has_role('coach')
      AND created_by = (SELECT auth.uid())
    )
  );
CREATE POLICY training_workouts_staff_delete
  ON public.training_workouts FOR DELETE TO authenticated
  USING (
    public.subl_current_user_has_role('admin')
    OR (
      public.subl_current_user_has_role('coach')
      AND created_by = (SELECT auth.uid())
    )
  );

CREATE POLICY training_workout_exercises_staff_select
  ON public.training_workout_exercises FOR SELECT TO authenticated
  USING (
    public.subl_current_user_has_role('coach')
    OR public.subl_current_user_has_role('admin')
  );
CREATE POLICY training_workout_exercises_athlete_select_assigned
  ON public.training_workout_exercises FOR SELECT TO authenticated
  USING (
    public.subl_current_user_has_role('athlete')
    AND EXISTS (
      SELECT 1
      FROM public.training_assignments AS assignment
      JOIN public.training_workouts AS workout
        ON workout.id = assignment.workout_id
      WHERE assignment.workout_id = training_workout_exercises.workout_id
        AND assignment.athlete_id = (SELECT auth.uid())
        AND workout.is_published
    )
  );
CREATE POLICY training_workout_exercises_staff_insert
  ON public.training_workout_exercises FOR INSERT TO authenticated
  WITH CHECK (
    public.subl_current_user_has_role('admin')
    OR (
      public.subl_current_user_has_role('coach')
      AND EXISTS (
        SELECT 1
        FROM public.training_workouts AS workout
        WHERE workout.id = training_workout_exercises.workout_id
          AND workout.created_by = (SELECT auth.uid())
      )
    )
  );
CREATE POLICY training_workout_exercises_staff_update
  ON public.training_workout_exercises FOR UPDATE TO authenticated
  USING (
    public.subl_current_user_has_role('admin')
    OR (
      public.subl_current_user_has_role('coach')
      AND EXISTS (
        SELECT 1
        FROM public.training_workouts AS workout
        WHERE workout.id = training_workout_exercises.workout_id
          AND workout.created_by = (SELECT auth.uid())
      )
    )
  )
  WITH CHECK (
    public.subl_current_user_has_role('admin')
    OR (
      public.subl_current_user_has_role('coach')
      AND EXISTS (
        SELECT 1
        FROM public.training_workouts AS workout
        WHERE workout.id = training_workout_exercises.workout_id
          AND workout.created_by = (SELECT auth.uid())
      )
    )
  );
CREATE POLICY training_workout_exercises_staff_delete
  ON public.training_workout_exercises FOR DELETE TO authenticated
  USING (
    public.subl_current_user_has_role('admin')
    OR (
      public.subl_current_user_has_role('coach')
      AND EXISTS (
        SELECT 1
        FROM public.training_workouts AS workout
        WHERE workout.id = training_workout_exercises.workout_id
          AND workout.created_by = (SELECT auth.uid())
      )
    )
  );

CREATE POLICY training_assignments_athlete_select_own
  ON public.training_assignments FOR SELECT TO authenticated
  USING (
    athlete_id = (SELECT auth.uid())
    AND public.subl_current_user_has_role('athlete')
  );
CREATE POLICY training_assignments_coach_select_assigned
  ON public.training_assignments FOR SELECT TO authenticated
  USING (
    public.subl_current_user_has_role('coach')
    AND EXISTS (
      SELECT 1
      FROM public.coach_athlete_assignments AS ca
      WHERE ca.coach_id = (SELECT auth.uid())
        AND ca.athlete_id = training_assignments.athlete_id
    )
  );
CREATE POLICY training_assignments_admin_select
  ON public.training_assignments FOR SELECT TO authenticated
  USING (public.subl_current_user_has_role('admin'));
CREATE POLICY training_assignments_staff_insert
  ON public.training_assignments FOR INSERT TO authenticated
  WITH CHECK (
    assigned_by = (SELECT auth.uid())
    AND (
      public.subl_current_user_has_role('admin')
      OR (
        public.subl_current_user_has_role('coach')
        AND EXISTS (
          SELECT 1
          FROM public.coach_athlete_assignments AS ca
          WHERE ca.coach_id = (SELECT auth.uid())
            AND ca.athlete_id = training_assignments.athlete_id
        )
      )
    )
  );

CREATE POLICY training_completions_athlete_select_own
  ON public.training_completions FOR SELECT TO authenticated
  USING (
    athlete_id = (SELECT auth.uid())
    AND public.subl_current_user_has_role('athlete')
  );
CREATE POLICY training_completions_coach_select_assigned
  ON public.training_completions FOR SELECT TO authenticated
  USING (
    public.subl_current_user_has_role('coach')
    AND EXISTS (
      SELECT 1
      FROM public.coach_athlete_assignments AS ca
      WHERE ca.coach_id = (SELECT auth.uid())
        AND ca.athlete_id = training_completions.athlete_id
    )
  );
CREATE POLICY training_completions_admin_select
  ON public.training_completions FOR SELECT TO authenticated
  USING (public.subl_current_user_has_role('admin'));
CREATE POLICY training_completions_athlete_insert_own
  ON public.training_completions FOR INSERT TO authenticated
  WITH CHECK (
    athlete_id = (SELECT auth.uid())
    AND public.subl_current_user_has_role('athlete')
    AND EXISTS (
      SELECT 1
      FROM public.training_assignments AS assignment
      WHERE assignment.id = training_completions.assignment_id
        AND assignment.athlete_id = (SELECT auth.uid())
    )
  );

CREATE FUNCTION public.subl_set_training_completion_time()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  NEW.completed_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.subl_set_training_completion_time() OWNER TO postgres;
REVOKE ALL
  ON FUNCTION public.subl_set_training_completion_time()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER training_completions_set_completed_at
  BEFORE INSERT ON public.training_completions
  FOR EACH ROW EXECUTE FUNCTION public.subl_set_training_completion_time();

CREATE FUNCTION public.subl_set_coach_feedback_created_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  NEW.created_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.subl_set_coach_feedback_created_at() OWNER TO postgres;
REVOKE ALL
  ON FUNCTION public.subl_set_coach_feedback_created_at()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER coach_feedback_set_created_at
  BEFORE INSERT ON public.coach_feedback
  FOR EACH ROW EXECUTE FUNCTION public.subl_set_coach_feedback_created_at();

CREATE POLICY coach_feedback_athlete_select_own
  ON public.coach_feedback FOR SELECT TO authenticated
  USING (
    athlete_id = (SELECT auth.uid())
    AND public.subl_current_user_has_role('athlete')
  );
CREATE POLICY coach_feedback_coach_select_assigned
  ON public.coach_feedback FOR SELECT TO authenticated
  USING (
    public.subl_current_user_has_role('coach')
    AND coach_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.coach_athlete_assignments AS ca
      WHERE ca.coach_id = (SELECT auth.uid())
        AND ca.athlete_id = coach_feedback.athlete_id
    )
  );
CREATE POLICY coach_feedback_admin_select
  ON public.coach_feedback FOR SELECT TO authenticated
  USING (public.subl_current_user_has_role('admin'));
CREATE POLICY coach_feedback_coach_insert_assigned
  ON public.coach_feedback FOR INSERT TO authenticated
  WITH CHECK (
    coach_id = (SELECT auth.uid())
    AND public.subl_current_user_has_role('coach')
    AND EXISTS (
      SELECT 1
      FROM public.coach_athlete_assignments AS ca
      WHERE ca.coach_id = (SELECT auth.uid())
        AND ca.athlete_id = coach_feedback.athlete_id
    )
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

CREATE FUNCTION public.subl_touch_training_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := pg_catalog.now();
    NEW.updated_at := NEW.created_at;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION
      'Training record identity, creator, and creation time are server-managed'
      USING ERRCODE = '42501';
  END IF;

  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.subl_touch_training_updated_at() OWNER TO postgres;
REVOKE ALL
  ON FUNCTION public.subl_touch_training_updated_at()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER training_exercises_touch_updated_at
  BEFORE INSERT OR UPDATE ON public.training_exercises
  FOR EACH ROW EXECUTE FUNCTION public.subl_touch_training_updated_at();
CREATE TRIGGER training_workouts_touch_updated_at
  BEFORE INSERT OR UPDATE ON public.training_workouts
  FOR EACH ROW EXECUTE FUNCTION public.subl_touch_training_updated_at();

CREATE FUNCTION public.subl_validate_training_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  workout_is_published boolean;
BEGIN
  PERFORM profile_row.id
  FROM public.profiles AS profile_row
  WHERE profile_row.id IN (NEW.athlete_id, NEW.assigned_by)
  ORDER BY profile_row.id
  FOR SHARE;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS athlete_profile
    WHERE athlete_profile.id = NEW.athlete_id
      AND athlete_profile.role = 'athlete'
  ) THEN
    RAISE EXCEPTION 'Assignments must target an athlete profile'
      USING ERRCODE = '23514';
  END IF;

  SELECT workout.is_published
  INTO workout_is_published
  FROM public.training_workouts AS workout
  WHERE workout.id = NEW.workout_id
  FOR SHARE;

  IF workout_is_published IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Only published workouts can be assigned'
      USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.training_workout_exercises AS workout_item
    WHERE workout_item.workout_id = NEW.workout_id
  ) THEN
    RAISE EXCEPTION 'A workout must contain an exercise before it can be assigned'
      USING ERRCODE = '23514';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles AS assigned_by_profile
    WHERE assigned_by_profile.id = NEW.assigned_by
      AND assigned_by_profile.role IN ('coach', 'admin')
  ) THEN
    RAISE EXCEPTION 'Assignments must be created by a coach or admin profile'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.profiles AS assigned_by_profile
    WHERE assigned_by_profile.id = NEW.assigned_by
      AND assigned_by_profile.role = 'coach'
  ) AND NOT EXISTS (
    SELECT 1
    FROM public.coach_athlete_assignments AS ca
    WHERE ca.coach_id = NEW.assigned_by
      AND ca.athlete_id = NEW.athlete_id
  ) THEN
    RAISE EXCEPTION 'Coaches may assign workouts only to assigned athletes'
      USING ERRCODE = '42501';
  END IF;

  NEW.assigned_at := pg_catalog.now();
  RETURN NEW;
END;
$function$;

ALTER FUNCTION public.subl_validate_training_assignment() OWNER TO postgres;
REVOKE ALL
  ON FUNCTION public.subl_validate_training_assignment()
  FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER training_assignments_validate
  BEFORE INSERT ON public.training_assignments
  FOR EACH ROW EXECUTE FUNCTION public.subl_validate_training_assignment();

COMMIT;