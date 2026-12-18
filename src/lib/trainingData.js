import { supabase } from './supabase';

const workoutSelection = `
  id,
  assigned_at,
  due_date,
  workout:training_workouts (
    id,
    title,
    department,
    description,
    workout_exercises:training_workout_exercises (
      id,
      position,
      sets,
      reps,
      load_text,
      rest_seconds,
      coach_notes,
      exercise:training_exercises (name, instructions, equipment)
    )
  ),
  completion:training_completions (id, completed_at, athlete_notes)
`;

function clientOrThrow() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export function isTrainingSchemaUnavailable(error) {
  return ['42P01', 'PGRST200', 'PGRST201', 'PGRST202', 'PGRST205'].includes(error?.code);
}

export async function loadAthleteAssignments(athleteId) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('training_assignments')
    .select(workoutSelection)
    .eq('athlete_id', athleteId)
    .order('assigned_at', { ascending: false });

  if (error) {
    if (isTrainingSchemaUnavailable(error)) return { available: false, assignments: [] };
    throw error;
  }

  return { available: true, assignments: data || [] };
}

export async function completeTrainingAssignment(assignmentId, athleteId, athleteNotes) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('training_completions')
    .insert({
      assignment_id: assignmentId,
      athlete_id: athleteId,
      athlete_notes: athleteNotes.trim() || null,
    })
    .select('id, completed_at, athlete_notes')
    .single();

  if (error) throw error;
  return data;
}

export async function loadCoachTrainingSummary(athleteIds) {
  if (athleteIds.length === 0) return { available: true, assignments: [] };

  const client = clientOrThrow();
  const { data, error } = await client
    .from('training_assignments')
    .select(`
      id,
      athlete_id,
      assigned_at,
      due_date,
      workout:training_workouts (title),
      completion:training_completions (id, completed_at)
    `)
    .in('athlete_id', athleteIds);

  if (error) {
    if (isTrainingSchemaUnavailable(error)) return { available: false, assignments: [] };
    throw error;
  }

  return { available: true, assignments: data || [] };
}

export async function loadCoachWorkouts() {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('training_workouts')
    .select('id, title, department, description, is_published, created_at, created_by')
    .order('created_at', { ascending: false });

  if (error) {
    if (isTrainingSchemaUnavailable(error)) return { available: false, workouts: [] };
    throw error;
  }

  return { available: true, workouts: data || [] };
}

export async function loadTrainingExercises() {
  const client = clientOrThrow();
  const expandedQuery = await client
    .from('training_exercises')
    .select(`
      id,
      exercise_code,
      department,
      source_category,
      movement_pattern,
      equipment_tier,
      name,
      instructions,
      equipment,
      purpose_transfer,
      setup,
      execution_steps,
      coaching_cues,
      common_errors,
      beginner_variation,
      developing_variation,
      experienced_variation,
      advanced_variation,
      regression,
      progression,
      age_readiness,
      safety_considerations,
      video_status,
      video_url,
      thumbnail_url,
      app_display_notes,
      exercise_tags
    `)
    .order('name');

  if (!expandedQuery.error) {
    return { available: true, exercises: expandedQuery.data || [], detailsAvailable: true };
  }

  if (isTrainingSchemaUnavailable(expandedQuery.error)) {
    return { available: false, exercises: [], detailsAvailable: false };
  }

  if (!['42703', 'PGRST204'].includes(expandedQuery.error.code)) throw expandedQuery.error;

  const { data, error } = await client
    .from('training_exercises')
    .select('id, department, name, instructions, equipment')
    .order('name');

  if (error) {
    if (isTrainingSchemaUnavailable(error)) return { available: false, exercises: [], detailsAvailable: false };
    throw error;
  }

  return {
    available: true,
    detailsAvailable: false,
    exercises: (data || []).map((exercise) => ({
      ...exercise,
      source_category: null,
      exercise_tags: [],
    })),
  };
}

export async function createTrainingExercise(values, userId) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('training_exercises')
    .insert({ ...values, created_by: userId })
    .select('id, department, name, instructions, equipment')
    .single();

  if (error) throw error;
  return data;
}

export async function createTrainingWorkout(values, userId) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('training_workouts')
    .insert({ ...values, created_by: userId })
    .select('id, title, department, description, is_published, created_at, created_by')
    .single();

  if (error) throw error;
  return data;
}

export async function updateTrainingWorkout(workoutId, values) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('training_workouts')
    .update(values)
    .eq('id', workoutId)
    .select('id, title, department, description, is_published, created_at, created_by')
    .single();

  if (error) throw error;
  return data;
}

export async function addWorkoutExercise(values) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('training_workout_exercises')
    .insert(values)
    .select('id, workout_id, exercise_id, position, sets, reps, load_text, rest_seconds, coach_notes')
    .single();

  if (error) throw error;
  return data;
}

export async function loadWorkoutExerciseRows(workoutId) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('training_workout_exercises')
    .select(`
      id,
      position,
      sets,
      reps,
      load_text,
      rest_seconds,
      coach_notes,
      exercise:training_exercises (id, name, department, instructions, equipment)
    `)
    .eq('workout_id', workoutId)
    .order('position');

  if (error) throw error;
  return data || [];
}

export async function updateWorkoutExercise(id, values) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('training_workout_exercises')
    .update(values)
    .eq('id', id)
    .select(`
      id,
      position,
      sets,
      reps,
      load_text,
      rest_seconds,
      coach_notes,
      exercise:training_exercises (id, name, department, instructions, equipment)
    `)
    .single();

  if (error) throw error;
  return data;
}

export async function moveWorkoutExercise(workoutId, id, direction) {
  const client = clientOrThrow();
  const rows = await loadWorkoutExerciseRows(workoutId);
  if (![-1, 1].includes(direction)) return rows;
  const currentIndex = rows.findIndex((row) => row.id === id);
  const nextIndex = currentIndex + direction;
  if (currentIndex < 0 || nextIndex < 0 || nextIndex >= rows.length) return rows;

  const current = rows[currentIndex];
  const neighbor = rows[nextIndex];
  const temporaryPosition = Math.max(...rows.map((row) => row.position), 0) + 1;
  const setPosition = async (rowId, position) => {
    const { error } = await client
      .from('training_workout_exercises')
      .update({ position })
      .eq('id', rowId)
      .select('id')
      .single();
    if (error) throw error;
  };

  let currentMovedToTemporaryPosition = false;
  let neighborMovedToCurrentPosition = false;
  try {
    await setPosition(current.id, temporaryPosition);
    currentMovedToTemporaryPosition = true;
    await setPosition(neighbor.id, current.position);
    neighborMovedToCurrentPosition = true;
    await setPosition(current.id, neighbor.position);
  } catch (error) {
    if (neighborMovedToCurrentPosition) {
      try { await setPosition(neighbor.id, neighbor.position); } catch {}
    }
    if (currentMovedToTemporaryPosition) {
      try { await setPosition(current.id, current.position); } catch {}
    }
    throw error;
  }

  return loadWorkoutExerciseRows(workoutId);
}

export async function assignWorkout(values) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('training_assignments')
    .insert(values)
    .select('id, workout_id, athlete_id, assigned_at, due_date')
    .single();

  if (error) throw error;
  return data;
}

export async function loadAthleteFeedback(athleteId) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('coach_feedback')
    .select('id, message, created_at, sender_id, coach_id, athlete_id')
    .eq('athlete_id', athleteId)
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });

  if (error) {
    if (isTrainingSchemaUnavailable(error)) return { available: false, feedback: [] };
    throw error;
  }

  return { available: true, feedback: data || [] };
}

export async function createCoachFeedback(values) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('coach_feedback')
    .insert(values)
    .select('id, message, created_at, sender_id, athlete_id, coach_id')
    .single();

  if (error) throw error;
  return data;
}

export async function loadCoachFeedback(athleteIds) {
  if (Array.isArray(athleteIds) && athleteIds.length === 0) return { available: true, feedback: [] };
  const client = clientOrThrow();
  let query = client
    .from('coach_feedback')
    .select('id, message, created_at, sender_id, athlete_id, coach_id')
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });

  if (Array.isArray(athleteIds)) query = query.in('athlete_id', athleteIds);
  const { data, error } = await query;

  if (error) {
    if (isTrainingSchemaUnavailable(error)) return { available: false, feedback: [] };
    throw error;
  }

  return { available: true, feedback: data || [] };
}

export async function loadAssignedMessagingCoaches() {
  const client = clientOrThrow();
  const { data, error } = await client.rpc('subl_list_assigned_messaging_coaches');

  if (error) throw error;
  return data || [];
}