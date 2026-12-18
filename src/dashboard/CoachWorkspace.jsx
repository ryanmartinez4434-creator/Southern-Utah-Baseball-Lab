import React, { useEffect, useRef, useState } from 'react';
import {
  Activity, ArrowDown, ArrowUp, CalendarDays, CheckCircle2, ClipboardCheck, Dumbbell,
  FileVideo, LayoutDashboard, Library, MessageSquare, Plus, Search,
  Settings, StickyNote, Users, Weight,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { loadCoachAthletes } from '../lib/portalData';
import { ConversationThread } from './ConversationThread';
import { AssessmentProgress } from './AssessmentProgress';
import {
  createAssessmentResult,
  loadAssessmentDefinitions,
  loadCoachAssessmentResults,
} from '../lib/assessmentData';
import {
  addWorkoutExercise,
  assignWorkout,
  createCoachFeedback,
  createTrainingExercise,
  createTrainingWorkout,
  isTrainingSchemaUnavailable,
  loadCoachFeedback,
  loadCoachTrainingSummary,
  loadCoachWorkouts,
  loadTrainingExercises,
  loadWorkoutExerciseRows,
  moveWorkoutExercise,
  updateTrainingWorkout,
  updateWorkoutExercise,
} from '../lib/trainingData';
import { Card, EmptyState, PageHeading } from './DashboardLayout';

const coachNavItems = [
  { label: 'Overview', path: '/coach', icon: LayoutDashboard },
  { label: 'Athlete Roster', path: '/coach/athletes', icon: Users },
  { label: 'Programs', path: '/coach/programs', icon: ClipboardCheck },
  { label: 'Workout Builder', path: '/coach/workout-builder', icon: Dumbbell },
  { label: 'Exercise Library', path: '/coach/exercises', icon: Library },
  { label: 'Performance & Assessments', path: '/coach/assessments', icon: Activity },
  { label: 'Video Reviews', path: '/coach/videos', icon: FileVideo },
  { label: 'Workload Monitoring', path: '/coach/workload', icon: Weight },
  { label: 'Messages', path: '/coach/messages', icon: MessageSquare },
  { label: 'Notes', path: '/coach/notes', icon: StickyNote },
  { label: 'Settings', path: '/coach/settings', icon: Settings },
];

const departments = [
  ['pitching', 'Pitching Development'],
  ['hitting', 'Hitting Development'],
  ['athletic_performance', 'Athletic Performance'],
];

function localDateValue() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function safeMessage(error, fallback) {
  if (error?.code === '42501') return 'The database denied this action under its current security policies.';
  if (error?.code === 'TRAINING_VALIDATION') return error.message;
  if (isTrainingSchemaUnavailable(error)) return 'Training records are unavailable. Check your Supabase configuration or contact an administrator.';
  return error?.message || fallback;
}

function PortalNotice({ error, success }) {
  if (error) return <div className="portal-alert error" role="alert">{error}</div>;
  if (success) return <div className="portal-alert success" role="status">{success}</div>;
  return null;
}

function AthleteDetails({ athlete }) {
  const positions = [athlete.primary_position, athlete.secondary_position].filter(Boolean).join(' · ');
  return (
    <div className="portal-athlete-details">
      <div><span>Position</span><strong>{positions || 'Not provided'}</strong></div>
      <div><span>School</span><strong>{athlete.school || 'Not provided'}</strong></div>
      <div><span>Graduation year</span><strong>{athlete.graduation_year || 'Not provided'}</strong></div>
      <div><span>Competition level</span><strong>{athlete.competition_level || 'Not provided'}</strong></div>
      <div className="wide"><span>Training goals</span><strong>{athlete.training_goals || 'No goals entered'}</strong></div>
    </div>
  );
}

function WorkoutExerciseEditor({ item, draft, index, total, busy, canEdit, onSave, onDraftChange, onMove }) {
  const source = draft || item;
  const [values, setValues] = useState({
    sets: source.sets ?? '',
    reps: source.reps ?? '',
    load_text: source.load_text ?? '',
    rest_seconds: source.rest_seconds ?? '',
    coach_notes: source.coach_notes ?? '',
  });

  useEffect(() => {
    const current = draft || item;
    setValues({
      sets: current.sets ?? '',
      reps: current.reps ?? '',
      load_text: current.load_text ?? '',
      rest_seconds: current.rest_seconds ?? '',
      coach_notes: current.coach_notes ?? '',
    });
  }, [item, draft]);

  const updateField = (field, value) => {
    const updated = { ...values, [field]: value };
    setValues(updated);
    onDraftChange(item.id, updated);
  };

  return (
    <article className="portal-record">
      <div className="portal-record-heading">
        <div><span className="portal-eyebrow">Exercise {index + 1}</span><h3>{item.exercise?.name || 'Exercise'}</h3></div>
        <div>
          <button className="secondary-action" type="button" title="Move exercise up" aria-label="Move exercise up" disabled={!canEdit || busy || index === 0} onClick={() => onMove(item.id, -1)}><ArrowUp /></button>
          <button className="secondary-action" type="button" title="Move exercise down" aria-label="Move exercise down" disabled={!canEdit || busy || index === total - 1} onClick={() => onMove(item.id, 1)}><ArrowDown /></button>
        </div>
      </div>
      {item.exercise?.instructions && <p>{item.exercise.instructions}</p>}
      <fieldset disabled={!canEdit || busy}>
        <form className="portal-stack-form" onSubmit={(event) => { event.preventDefault(); onSave(item.id, values); }}>
          <div className="portal-form-grid">
            <label>Sets<input type="number" min="1" value={values.sets} onChange={(event) => updateField('sets', event.target.value)} /></label>
            <label>Reps<input value={values.reps} onChange={(event) => updateField('reps', event.target.value)} /></label>
            <label>Load<input value={values.load_text} onChange={(event) => updateField('load_text', event.target.value)} /></label>
            <label>Rest seconds<input type="number" min="0" value={values.rest_seconds} onChange={(event) => updateField('rest_seconds', event.target.value)} /></label>
          </div>
          <label>Coach notes<textarea rows="2" value={values.coach_notes} onChange={(event) => updateField('coach_notes', event.target.value)} /></label>
          {canEdit && <button className="secondary-action">{busy ? 'Saving…' : 'Save exercise details'}</button>}
        </form>
      </fieldset>
    </article>
  );
}

export function CoachWorkspace({ path, navigate }) {
  const { user, role, profile } = useAuth();
  const [roster, setRoster] = useState([]);
  const [summary, setSummary] = useState({ available: true, assignments: [] });
  const [workouts, setWorkouts] = useState([]);
  const [exercises, setExercises] = useState([]);
  const [workoutExercises, setWorkoutExercises] = useState([]);
  const [workoutExerciseDrafts, setWorkoutExerciseDrafts] = useState({});
  const [workoutExercisesLoading, setWorkoutExercisesLoading] = useState(false);
  const [feedback, setFeedback] = useState([]);
  const [assessmentDefinitions, setAssessmentDefinitions] = useState([]);
  const [assessmentResults, setAssessmentResults] = useState([]);
  const [selectedAssessmentAthleteId, setSelectedAssessmentAthleteId] = useState('');
  const [assessmentResultsLoading, setAssessmentResultsLoading] = useState(false);
  const [assessmentDataError, setAssessmentDataError] = useState('');
  const [assessmentFormError, setAssessmentFormError] = useState('');
  const [assessmentSaving, setAssessmentSaving] = useState(false);
  const assessmentSavingLock = useRef(false);
  const [assessmentForm, setAssessmentForm] = useState({ assessment_id: '', value: '', assessed_at: localDateValue(), notes: '' });
  const [selectedMessageAthleteId, setSelectedMessageAthleteId] = useState('');
  const [messageDraft, setMessageDraft] = useState('');
  const [trainingAvailable, setTrainingAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [exerciseDepartment, setExerciseDepartment] = useState('all');
  const [exerciseCategory, setExerciseCategory] = useState('all');
  const [openExerciseId, setOpenExerciseId] = useState(null);
  const [exerciseDetailsAvailable, setExerciseDetailsAvailable] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submissionLock = useRef(false);
  const [workoutForm, setWorkoutForm] = useState({ title: '', department: 'athletic_performance', description: '', is_published: false });
  const [selectedWorkoutId, setSelectedWorkoutId] = useState('');
  const [selectedWorkoutForm, setSelectedWorkoutForm] = useState({ id: '', title: '', department: 'athletic_performance', description: '' });
  const [exerciseForm, setExerciseForm] = useState({ name: '', department: 'athletic_performance', instructions: '', equipment: '' });
  const [exerciseItemForm, setExerciseItemForm] = useState({ exercise_id: '', sets: '', reps: '', load_text: '', rest_seconds: '', coach_notes: '' });
  const [assignmentForm, setAssignmentForm] = useState({ workout_id: '', athlete_id: '', due_date: '' });
  const [feedbackForm, setFeedbackForm] = useState({ athlete_id: '', message: '' });
  const userId = user?.id;
  const athleteId = path.startsWith('/coach/athletes/') ? path.split('/').pop() : null;

  useEffect(() => {
    if (!userId || !['coach', 'admin'].includes(role)) return undefined;
    let active = true;

    async function load() {
      setLoading(true);
      setError('');
      setAssessmentDataError('');
      try {
        const athletes = await loadCoachAthletes(userId, role);
        if (!active) return;
        setRoster(athletes);
        if (path === '/coach/messages') {
          setSelectedMessageAthleteId((current) => athletes.some((athlete) => athlete.id === current)
            ? current
            : athletes[0]?.id || '');
        }
        if (path === '/coach/assessments') {
          const definitions = await loadAssessmentDefinitions();
          if (!active) return;
          const activeDefinitions = definitions.filter((definition) => definition.is_active);
          setAssessmentDefinitions(definitions);
          setSelectedAssessmentAthleteId((current) => athletes.some((athlete) => athlete.id === current)
            ? current
            : athletes[0]?.id || '');
          setAssessmentForm((current) => ({
            ...current,
            assessment_id: activeDefinitions.some((definition) => definition.id === current.assessment_id)
              ? current.assessment_id
              : activeDefinitions[0]?.id || '',
          }));
        }

        const needsTraining = path === '/coach'
          || path === '/coach/athletes'
          || Boolean(athleteId)
          || path === '/coach/programs'
          || path === '/coach/workout-builder'
          || path === '/coach/exercises';
        const trainingSummary = needsTraining
          ? await loadCoachTrainingSummary(athletes.map((athlete) => athlete.id))
          : { available: true, assignments: [] };

        let workoutResult = { available: true, workouts: [] };
        let exerciseResult = { available: true, exercises: [] };
        let feedbackResult = { available: true, feedback: [] };
        if (path === '/coach/programs' || path === '/coach/workout-builder') {
          workoutResult = await loadCoachWorkouts();
        }
        if (path === '/coach/exercises' || path === '/coach/workout-builder') {
          exerciseResult = await loadTrainingExercises();
        }
        if (path === '/coach/messages') feedbackResult = await loadCoachFeedback();

        if (!active) return;
        setSummary(trainingSummary);
        setWorkouts(workoutResult.workouts);
        setExercises(exerciseResult.exercises);
        setExerciseDetailsAvailable(exerciseResult.detailsAvailable !== false);
        setFeedback(feedbackResult.feedback);
        setTrainingAvailable(
          trainingSummary.available
          && workoutResult.available
          && exerciseResult.available
          && feedbackResult.available,
        );
      } catch (loadError) {
        if (active) {
          if (path === '/coach/assessments') {
            setAssessmentDataError(safeMessage(loadError, 'Assessment data could not be loaded. Please try again.'));
          } else {
            setTrainingAvailable(false);
            setError(safeMessage(loadError, 'Coach data could not be loaded. Please try again.'));
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [userId, role, path, athleteId]);

  useEffect(() => {
    if (path !== '/coach/assessments' || !selectedAssessmentAthleteId) {
      setAssessmentResults([]);
      setAssessmentResultsLoading(false);
      return undefined;
    }
    let active = true;
    setAssessmentResultsLoading(true);
    setAssessmentDataError('');
    loadCoachAssessmentResults(selectedAssessmentAthleteId)
      .then((results) => active && setAssessmentResults(results))
      .catch((loadError) => active && setAssessmentDataError(safeMessage(loadError, 'Assessment history could not be loaded.')))
      .finally(() => active && setAssessmentResultsLoading(false));
    return () => { active = false; };
  }, [path, selectedAssessmentAthleteId]);

  useEffect(() => {
    if (!selectedWorkoutId || path !== '/coach/workout-builder') {
      setWorkoutExercises([]);
      setWorkoutExercisesLoading(false);
      return undefined;
    }
    let active = true;
    setWorkoutExercisesLoading(true);
    setWorkoutExercises([]);
    setError('');
    loadWorkoutExerciseRows(selectedWorkoutId)
      .then((rows) => active && setWorkoutExercises(rows))
      .catch((loadError) => active && setError(safeMessage(loadError, 'Workout details could not be loaded.')))
      .finally(() => active && setWorkoutExercisesLoading(false));
    return () => { active = false; };
  }, [selectedWorkoutId, path]);

  async function submitAction(action, successMessage) {
    if (submissionLock.current) return false;
    submissionLock.current = true;
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      await action();
      setSuccess(successMessage);
      return true;
    } catch (actionError) {
      setError(safeMessage(actionError, 'The requested change could not be saved. Please try again.'));
      return false;
    } finally {
      submissionLock.current = false;
      setSubmitting(false);
    }
  }

  async function onCreateWorkout(event) {
    event.preventDefault();
    const created = await submitAction(async () => {
      const workout = await createTrainingWorkout(workoutForm, userId);
      setWorkouts((current) => [workout, ...current]);
      setWorkoutForm({ title: '', department: 'athletic_performance', description: '', is_published: false });
      setSelectedWorkoutId(workout.id);
      setSelectedWorkoutForm({ id: workout.id, title: workout.title, department: workout.department, description: workout.description });
      if (workout.is_published) setAssignmentForm((current) => ({ ...current, workout_id: workout.id }));
    }, 'Workout saved.');
    return created;
  }

  async function onCreateExercise(event) {
    event.preventDefault();
    await submitAction(async () => {
      const exercise = await createTrainingExercise(exerciseForm, userId);
      setExercises((current) => [...current, {
        ...exercise,
        exercise_code: null,
        source_category: null,
        movement_pattern: null,
        equipment_tier: null,
        purpose_transfer: null,
        setup: null,
        execution_steps: null,
        coaching_cues: null,
        common_errors: null,
        beginner_variation: null,
        developing_variation: null,
        experienced_variation: null,
        advanced_variation: null,
        regression: null,
        progression: null,
        age_readiness: null,
        safety_considerations: null,
        video_status: null,
        video_url: null,
        thumbnail_url: null,
        app_display_notes: null,
        exercise_tags: [],
      }].sort((a, b) => a.name.localeCompare(b.name)));
      setExerciseForm({ name: '', department: 'athletic_performance', instructions: '', equipment: '' });
    }, 'Exercise added to the library.');
  }

  async function onAddExerciseToWorkout(event) {
    event.preventDefault();
    if (!selectedWorkoutId || !exerciseItemForm.exercise_id || !canManageSelectedWorkout) return;
    await submitAction(async () => {
      const position = Math.max(-1, ...workoutExercises.map((item) => item.position)) + 1;
      const item = await addWorkoutExercise({
        workout_id: selectedWorkoutId,
        exercise_id: exerciseItemForm.exercise_id,
        position,
        sets: exerciseItemForm.sets ? Number(exerciseItemForm.sets) : null,
        reps: exerciseItemForm.reps || null,
        load_text: exerciseItemForm.load_text || null,
        rest_seconds: exerciseItemForm.rest_seconds ? Number(exerciseItemForm.rest_seconds) : null,
        coach_notes: exerciseItemForm.coach_notes || null,
      });
      setWorkoutExercises((current) => [...current, item]);
      setExerciseItemForm({ exercise_id: '', sets: '', reps: '', load_text: '', rest_seconds: '', coach_notes: '' });
    }, 'Exercise added to the workout.');
  }

  async function onAssignWorkout(event) {
    event.preventDefault();
    await submitAction(async () => {
      const workoutItems = await loadWorkoutExerciseRows(assignmentForm.workout_id);
      if (workoutItems.length === 0) {
        const validationError = new Error('Add at least one exercise before assigning this workout.');
        validationError.code = 'TRAINING_VALIDATION';
        throw validationError;
      }
      await assignWorkout({
        workout_id: assignmentForm.workout_id,
        athlete_id: assignmentForm.athlete_id,
        assigned_by: userId,
        due_date: assignmentForm.due_date || null,
      });
      setAssignmentForm({ workout_id: '', athlete_id: '', due_date: '' });
    }, 'Workout assigned.');
  }

  async function onPublishWorkout(workout) {
    await submitAction(async () => {
      const pendingWorkout = selectedWorkoutForm.id === workout.id ? selectedWorkoutForm : workout;
      if (!pendingWorkout.title.trim()) {
        const validationError = new Error('Enter a workout name before publishing.');
        validationError.code = 'TRAINING_VALIDATION';
        throw validationError;
      }
      const workoutItems = await loadWorkoutExerciseRows(workout.id);
      if (workoutItems.length === 0) {
        const validationError = new Error('Add at least one exercise in the Workout Builder before publishing.');
        validationError.code = 'TRAINING_VALIDATION';
        throw validationError;
      }
      const draftsToSave = workoutItems.filter((item) => workoutExerciseDrafts[item.id]);
      for (const item of draftsToSave) {
        const draft = workoutExerciseDrafts[item.id];
        await updateWorkoutExercise(item.id, {
          sets: draft.sets === '' ? null : Number(draft.sets),
          reps: draft.reps || null,
          load_text: draft.load_text || null,
          rest_seconds: draft.rest_seconds === '' ? null : Number(draft.rest_seconds),
          coach_notes: draft.coach_notes || null,
        });
      }
      if (draftsToSave.length) {
        setWorkoutExerciseDrafts((current) => {
          const next = { ...current };
          draftsToSave.forEach((item) => delete next[item.id]);
          return next;
        });
      }
      const updated = await updateTrainingWorkout(workout.id, {
        title: pendingWorkout.title.trim(),
        department: pendingWorkout.department,
        description: pendingWorkout.description.trim(),
        is_published: true,
      });
      setWorkouts((current) => current.map((item) => item.id === updated.id ? updated : item));
      setSelectedWorkoutForm({ id: updated.id, title: updated.title, department: updated.department, description: updated.description });
    }, 'Workout published and ready for assignment.');
  }

  async function onSaveSelectedWorkout(event) {
    event.preventDefault();
    if (!selectedWorkout || !canManageSelectedWorkout) return;
    await submitAction(async () => {
      const updated = await updateTrainingWorkout(selectedWorkout.id, {
        title: selectedWorkoutForm.title.trim(),
        department: selectedWorkoutForm.department,
        description: selectedWorkoutForm.description.trim(),
      });
      setWorkouts((current) => current.map((item) => item.id === updated.id ? updated : item));
      setSelectedWorkoutForm({ id: updated.id, title: updated.title, department: updated.department, description: updated.description });
    }, 'Workout saved.');
  }

  async function onSaveWorkoutExercise(id, values) {
    await submitAction(async () => {
      const updated = await updateWorkoutExercise(id, {
        sets: values.sets === '' ? null : Number(values.sets),
        reps: values.reps || null,
        load_text: values.load_text || null,
        rest_seconds: values.rest_seconds === '' ? null : Number(values.rest_seconds),
        coach_notes: values.coach_notes || null,
      });
      setWorkoutExercises((current) => current.map((item) => item.id === id ? updated : item));
      setWorkoutExerciseDrafts((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }, 'Exercise details saved.');
  }

  async function onMoveWorkoutExercise(id, direction) {
    await submitAction(async () => {
      const updated = await moveWorkoutExercise(selectedWorkoutId, id, direction);
      setWorkoutExercises(updated);
    }, 'Workout order saved.');
  }

  async function onSendFeedback(event) {
    event.preventDefault();
    await submitAction(async () => {
      const record = roster.find((athlete) => athlete.id === feedbackForm.athlete_id);
      if (!record) throw new Error('Choose an athlete from your authorized roster.');
      const created = await createCoachFeedback({
        athlete_id: record.id,
        coach_id: userId,
        sender_id: userId,
        assignment_id: null,
        message: feedbackForm.message.trim(),
      });
      setFeedback((current) => [...current, created]);
      setFeedbackForm({ athlete_id: '', message: '' });
    }, 'Feedback sent to the athlete.');
  }

  async function onSendConversationMessage(event) {
    event.preventDefault();
    if (!selectedMessageAthleteId || !messageDraft.trim()) return;
    await submitAction(async () => {
      const created = await createCoachFeedback({
        athlete_id: selectedMessageAthleteId,
        coach_id: userId,
        sender_id: userId,
        assignment_id: null,
        message: messageDraft.trim(),
      });
      setFeedback((current) => [...current, created]);
      setMessageDraft('');
    }, 'Message sent to the athlete.');
  }

  async function onRecordAssessment(event) {
    event.preventDefault();
    if (assessmentSavingLock.current || !selectedAssessmentAthleteId) return;
    const definition = assessmentDefinitions.find((item) => item.id === assessmentForm.assessment_id && item.is_active);
    if (!definition) {
      setAssessmentFormError('Choose an active assessment.');
      return;
    }
    const rawValue = assessmentForm.value.trim();
    const resultValue = Number(rawValue);
    if (!rawValue || !Number.isFinite(resultValue) || resultValue < 0 || resultValue > 999999999.999) {
      setAssessmentFormError('Enter a valid nonnegative result with no more than three decimal places.');
      return;
    }
    const decimalDigits = rawValue.split('.')[1]?.length || 0;
    if (decimalDigits > 3) {
      setAssessmentFormError('Results can include up to three decimal places.');
      return;
    }
    if (definition.measurement_unit === 'reps' && !Number.isInteger(resultValue)) {
      setAssessmentFormError('Rep-based assessments must be entered as a whole number.');
      return;
    }
    if (definition.measurement_unit === 'percentage' && resultValue > 100) {
      setAssessmentFormError('Percentage results must be between 0 and 100.');
      return;
    }
    assessmentSavingLock.current = true;
    setAssessmentSaving(true);
    setAssessmentFormError('');
    setAssessmentDataError('');
    setSuccess('');
    try {
      const created = await createAssessmentResult({
        athlete_id: selectedAssessmentAthleteId,
        assessment_id: definition.id,
        value: resultValue,
        measurement_unit: definition.measurement_unit,
        assessed_at: assessmentForm.assessed_at,
        recorded_by: userId,
        notes: assessmentForm.notes.trim() || null,
      });
      setAssessmentResults((current) => [...current, created].sort((left, right) => (
        left.assessed_at.localeCompare(right.assessed_at)
        || left.created_at.localeCompare(right.created_at)
        || left.id.localeCompare(right.id)
      )));
      setAssessmentForm((current) => ({ ...current, value: '', notes: '' }));
      setSuccess(`Assessment saved for ${roster.find((athlete) => athlete.id === selectedAssessmentAthleteId)?.name || 'athlete'}.`);
    } catch (saveError) {
      setAssessmentFormError(safeMessage(saveError, 'Assessment could not be saved. Please try again.'));
    } finally {
      assessmentSavingLock.current = false;
      setAssessmentSaving(false);
    }
  }

  const isAdmin = role === 'admin';
  const selectedWorkout = workouts.find((workout) => workout.id === selectedWorkoutId);
  const canManageSelectedWorkout = isAdmin || selectedWorkout?.created_by === userId;
  const exerciseCategories = [...new Set(exercises.map((exercise) => exercise.source_category).filter(Boolean))].sort();
  const filteredExercises = exercises.filter((exercise) => {
    const matchesDepartment = exerciseDepartment === 'all' || exercise.department === exerciseDepartment;
    const matchesCategory = exerciseCategory === 'all' || exercise.source_category === exerciseCategory;
    const searchable = [
      exercise.name,
      exercise.exercise_code,
      exercise.source_category,
      exercise.movement_pattern,
      exercise.equipment,
      exercise.purpose_transfer,
      exercise.instructions,
      exercise.coaching_cues,
      ...(exercise.exercise_tags || []),
    ].filter(Boolean).join(' ').toLowerCase();
    return matchesDepartment && matchesCategory && searchable.includes(exerciseSearch.trim().toLowerCase());
  });
  const filteredRoster = roster.filter((athlete) => (
    `${athlete.name} ${athlete.school || ''} ${athlete.primary_position || ''} ${athlete.secondary_position || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
  ));
  const currentAthlete = roster.find((athlete) => athlete.id === athleteId);
  const completionRows = summary.assignments.flatMap((item) => (
    (Array.isArray(item.completion) ? item.completion : item.completion ? [item.completion] : [])
      .map((completion) => ({ athlete_id: item.athlete_id, ...completion }))
  ));
  const pageTitle = isAdmin
    ? (path === '/coach' ? 'Athlete Administration' : path === '/coach/athletes' ? 'Athlete Directory' : 'Admin Workspace')
    : ({
      '/coach': 'Coaching Overview',
      '/coach/athletes': 'Assigned Athletes',
      '/coach/programs': 'Workout Programming',
      '/coach/workout-builder': 'Workout Builder',
      '/coach/exercises': 'Exercise Library',
      '/coach/assessments': 'Performance & Assessments',
      '/coach/videos': 'Video Reviews',
      '/coach/workload': 'Workload Monitoring',
      '/coach/messages': 'Messages',
      '/coach/notes': 'Private Notes',
      '/coach/settings': 'Coach Settings',
    }[path] || 'Coach Workspace');

  return (
    <div className="portal-workspace">
      <PageHeading eyebrow={isAdmin ? 'ADMIN PORTAL' : 'COACH PORTAL'} title={pageTitle} demo={false} />
      <PortalNotice error={error} success={success} />
      {loading ? <div className="portal-loading" role="status">Loading authorized account data…</div> : <>
        {path === '/coach' && <>
          <div className="coach-stat-grid">
            <Card title="Athletes" eyebrow={isAdmin ? 'ALL ATHLETE PROFILES' : 'ASSIGNED ROSTER'}><div className="portal-stat"><strong>{roster.length}</strong><span>visible under your account permissions</span></div></Card>
            <Card title="Assigned workouts" eyebrow="TRAINING"><div className="portal-stat"><strong>{trainingAvailable ? summary.assignments.length : '—'}</strong><span>{trainingAvailable ? 'sessions' : 'training data unavailable'}</span></div></Card>
            <Card title="Completed sessions" eyebrow="RECORDED HISTORY"><div className="portal-stat"><strong>{trainingAvailable ? completionRows.length : '—'}</strong><span>verified completions</span></div></Card>
            <Card title="Assessments" eyebrow="MEASURED PROGRESS"><div className="portal-stat"><strong>—</strong><span>assessment storage not configured</span></div></Card>
          </div>
          <div className="dashboard-grid coach-grid-main">
            <Card title={isAdmin ? 'Athlete directory' : 'Assigned athletes'} eyebrow="DATABASE RECORDS" className="wide-card" action={<button className="card-link" onClick={() => navigate('/coach/athletes')}>Open roster</button>}>
              {roster.length === 0
                ? <EmptyState title={isAdmin ? 'No athlete profiles found' : 'No athletes assigned'} copy={isAdmin ? 'Athlete profiles will appear when they exist in Supabase.' : 'Only athletes assigned to your coach account can appear here.'} />
                : <div className="portal-roster-list">{roster.slice(0, 8).map((athlete) => <button key={athlete.id} onClick={() => navigate(`/coach/athletes/${athlete.id}`)}><span className="avatar">{athlete.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span><span><strong>{athlete.name}</strong><small>{athlete.school || 'School not provided'} · {athlete.primary_position || 'Position not provided'}</small></span><span className="portal-inline-meta">{completionRows.filter((item) => item.athlete_id === athlete.id).length} completed</span></button>)}</div>}
            </Card>
            {!trainingAvailable && <Card title="Training platform" eyebrow="DATA UNAVAILABLE"><EmptyState title="Training data unavailable" copy="Workout programming and completion history could not be loaded. Check the error above or contact an administrator." /></Card>}
          </div>
        </>}

        {path === '/coach/athletes' && <Card title={`${filteredRoster.length} ${isAdmin ? 'athletes' : 'assigned athletes'}`} eyebrow="AUTHORIZED RECORDS">
          <label className="portal-search"><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search visible athlete profiles" /></label>
          {filteredRoster.length === 0
            ? <EmptyState title={roster.length ? 'No athletes match' : isAdmin ? 'No athlete profiles found' : 'No athletes assigned'} copy={roster.length ? 'Try another name, school, or position.' : isAdmin ? 'No athlete profiles are currently available.' : 'This roster is intentionally limited to athletes assigned to your coach account.'} />
            : <div className="portal-roster-list">{filteredRoster.map((athlete) => <button key={athlete.id} onClick={() => navigate(`/coach/athletes/${athlete.id}`)}><span className="avatar">{athlete.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span><span><strong>{athlete.name}</strong><small>{athlete.school || 'School not provided'} · {[athlete.primary_position, athlete.secondary_position].filter(Boolean).join(' / ') || 'Position not provided'}</small></span><span className="portal-inline-meta">{athlete.graduation_year ? `Class of ${athlete.graduation_year}` : ''}</span></button>)}</div>}
        </Card>}

        {athleteId && <>
          {!currentAthlete
            ? <Card title="Athlete unavailable" eyebrow="ACCESS RESTRICTED"><EmptyState title="This athlete is not in your authorized roster" copy="Coach access is limited to assigned athletes. If this assignment is incorrect, contact an administrator." /></Card>
            : <>
              <Card title={currentAthlete.name} eyebrow={isAdmin ? 'ATHLETE PROFILE' : 'ASSIGNED ATHLETE'} action={<button className="secondary-action" onClick={() => navigate('/coach/athletes')}>Back to roster</button>}>
                <AthleteDetails athlete={currentAthlete} />
              </Card>
              <div className="dashboard-grid athlete-detail-grid">
                <Card title="Training progress" eyebrow="RECORDED SESSIONS">
                  {!trainingAvailable
                    ? <EmptyState title="Training data unavailable" copy="Session history could not be loaded. Please try again or contact an administrator." />
                    : <div className="portal-stat"><strong>{completionRows.filter((item) => item.athlete_id === currentAthlete.id).length}</strong><span>completed assigned sessions</span></div>}
                </Card>
                <Card title="Coach feedback" eyebrow="SHARED WITH ATHLETE">
                  {!isAdmin && role === 'coach'
                    ? <form className="portal-stack-form" onSubmit={onSendFeedback}><label>Feedback<textarea rows="4" maxLength="4000" value={feedbackForm.athlete_id === currentAthlete.id ? feedbackForm.message : ''} onChange={(event) => setFeedbackForm({ athlete_id: currentAthlete.id, message: event.target.value })} required /></label><button className="primary-action" disabled={submitting}>{submitting ? 'Sending…' : 'Send feedback'}</button></form>
                    : <EmptyState title="Read-only admin view" copy="Admins can review athlete records. Feedback creation is restricted to coaches assigned to the athlete." />}
                </Card>
              </div>
            </>}
        </>}

        {path === '/coach/programs' && <>
          <div className="dashboard-grid athlete-detail-grid">
            <Card title="Create training workout" eyebrow="PITCHING · HITTING · PERFORMANCE">
              {!trainingAvailable
                ? <EmptyState title="Training data unavailable" copy="Workout creation could not be loaded. No sample workouts are shown." />
                : <form className="portal-stack-form" onSubmit={onCreateWorkout}>
                  <label>Workout title<input value={workoutForm.title} onChange={(event) => setWorkoutForm({ ...workoutForm, title: event.target.value })} maxLength="160" required /></label>
                  <label>Department<select value={workoutForm.department} onChange={(event) => setWorkoutForm({ ...workoutForm, department: event.target.value })}>{departments.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
                  <label>Description<textarea value={workoutForm.description} onChange={(event) => setWorkoutForm({ ...workoutForm, description: event.target.value })} rows="3" maxLength="2000" /></label>
                    <p className="portal-hint">New workouts are saved as drafts. Add exercises in the builder before publishing.</p>
                    <button className="primary-action" type="submit" disabled={submitting}>{submitting ? 'Saving…' : 'Save workout'}</button>
                </form>}
            </Card>
            <Card title="Assign a published workout" eyebrow="ASSIGNED ATHLETES">
              {!trainingAvailable
                ? <EmptyState title="Training data unavailable" copy="Workout assignment could not be loaded. Please try again or contact an administrator." />
                : <form className="portal-stack-form" onSubmit={onAssignWorkout}>
                  <label>Workout<select value={assignmentForm.workout_id} onChange={(event) => setAssignmentForm({ ...assignmentForm, workout_id: event.target.value })} required><option value="">Choose published workout</option>{workouts.filter((workout) => workout.is_published).map((workout) => <option key={workout.id} value={workout.id}>{workout.title}</option>)}</select></label>
                  <label>Athlete<select value={assignmentForm.athlete_id} onChange={(event) => setAssignmentForm({ ...assignmentForm, athlete_id: event.target.value })} required><option value="">Choose athlete</option>{roster.map((athlete) => <option key={athlete.id} value={athlete.id}>{athlete.name}</option>)}</select></label>
                  <label>Due date<input type="date" value={assignmentForm.due_date} onChange={(event) => setAssignmentForm({ ...assignmentForm, due_date: event.target.value })} /></label>
                  <button className="primary-action" disabled={submitting || workouts.every((workout) => !workout.is_published) || roster.length === 0}>{submitting ? 'Assigning…' : 'Assign workout'}</button>
                </form>}
            </Card>
          </div>
          <Card title="Saved workouts" eyebrow="DATABASE WORKOUTS">
            {!trainingAvailable
              ? <EmptyState title="No training schema" copy="No demonstration workouts are being presented as saved records." />
              : workouts.length === 0
                ? <EmptyState title="No workouts created" copy="Create a workout above to start building the training library." />
                : <div className="portal-record-list">{workouts.map((workout) => <article className="portal-record" key={workout.id}><span className="portal-eyebrow">{workout.department.replaceAll('_', ' ')} · {workout.is_published ? 'Published' : 'Draft'}</span><h3>{workout.title}</h3><p>{workout.description}</p><div className="portal-form-actions"><button className="secondary-action" type="button" onClick={() => { setSelectedWorkoutId(workout.id); setSelectedWorkoutForm({ id: workout.id, title: workout.title, department: workout.department, description: workout.description }); navigate('/coach/workout-builder'); }}>Open builder</button>{!workout.is_published && (isAdmin || workout.created_by === userId) && <button className="primary-action" type="button" disabled={submitting} onClick={() => onPublishWorkout(workout)}>{submitting ? 'Publishing…' : 'Publish workout'}</button>}</div></article>)}</div>}
          </Card>
        </>}

        {path === '/coach/workout-builder' && <div className="dashboard-grid athlete-detail-grid">
          <Card title="Workout" eyebrow="SELECT OR CREATE">
            {!trainingAvailable
              ? <EmptyState title="Training data unavailable" copy="The workout builder could not be loaded. Please try again or contact an administrator." />
                : <div className="portal-stack-form">
                  <label>Select workout<select value={selectedWorkoutId} onChange={(event) => {
                    const workoutId = event.target.value;
                    const workout = workouts.find((item) => item.id === workoutId);
                    setSelectedWorkoutId(workoutId);
                    setSelectedWorkoutForm(workout
                      ? { id: workout.id, title: workout.title, department: workout.department, description: workout.description }
                      : { id: '', title: '', department: 'athletic_performance', description: '' });
                  }}><option value="">Choose workout</option>{workouts.map((workout) => <option key={workout.id} value={workout.id}>{workout.title}{workout.is_published ? ' · Published' : ' · Draft'}</option>)}</select></label>
                  {selectedWorkout && canManageSelectedWorkout && <form className="portal-stack-form" onSubmit={onSaveSelectedWorkout}>
                    <label>Workout name<input value={selectedWorkoutForm.title} onChange={(event) => setSelectedWorkoutForm((current) => ({ ...current, title: event.target.value }))} maxLength="160" required /></label>
                    <label>Department<select value={selectedWorkoutForm.department} onChange={(event) => setSelectedWorkoutForm((current) => ({ ...current, department: event.target.value }))}>{departments.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
                    <label>Description<textarea value={selectedWorkoutForm.description} onChange={(event) => setSelectedWorkoutForm((current) => ({ ...current, description: event.target.value }))} rows="3" maxLength="2000" /></label>
                    <button className="primary-action" type="submit" disabled={submitting}>{submitting ? 'Saving…' : 'Save workout'}</button>
                  </form>}
                  <p className="portal-hint">Add exercises and set their order and prescriptions here. Publish drafts from Programs when they are ready.</p>
                  {selectedWorkout && !canManageSelectedWorkout && <p className="portal-hint">This workout is read-only because it was created by another coach.</p>}
                </div>}
          </Card>
          <Card title="Add exercise to workout" eyebrow="PROGRAMMING">
            {!trainingAvailable
              ? <EmptyState title="Exercise data unavailable" copy="Exercise data could not be loaded. Please try again or contact an administrator." />
              : exercises.length === 0
                ? <EmptyState title="Exercise library is empty" copy="Add exercises to the library before programming a workout." />
                : <form className="portal-stack-form" onSubmit={onAddExerciseToWorkout}>
                  <label>Exercise<select value={exerciseItemForm.exercise_id} onChange={(event) => setExerciseItemForm({ ...exerciseItemForm, exercise_id: event.target.value })} required><option value="">Choose exercise</option>{exercises.map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}</select></label>
                  <div className="portal-form-grid"><label>Sets<input type="number" min="1" value={exerciseItemForm.sets} onChange={(event) => setExerciseItemForm({ ...exerciseItemForm, sets: event.target.value })} /></label><label>Reps<input value={exerciseItemForm.reps} onChange={(event) => setExerciseItemForm({ ...exerciseItemForm, reps: event.target.value })} /></label><label>Load<input value={exerciseItemForm.load_text} onChange={(event) => setExerciseItemForm({ ...exerciseItemForm, load_text: event.target.value })} /></label><label>Rest seconds<input type="number" min="0" value={exerciseItemForm.rest_seconds} onChange={(event) => setExerciseItemForm({ ...exerciseItemForm, rest_seconds: event.target.value })} /></label></div>
                  <label>Coach notes<textarea rows="3" value={exerciseItemForm.coach_notes} onChange={(event) => setExerciseItemForm({ ...exerciseItemForm, coach_notes: event.target.value })} /></label>
                  <button className="primary-action" disabled={submitting || !selectedWorkoutId || !canManageSelectedWorkout}>{submitting ? 'Adding…' : 'Add exercise'}</button>
                </form>}
          </Card>
          {trainingAvailable && <Card title="Workout sequence" eyebrow="PROGRAMMED EXERCISES"><div className="portal-record-list">{workoutExercisesLoading
            ? <div className="portal-loading" role="status">Loading workout details…</div>
            : workoutExercises.length === 0
              ? <EmptyState title="No exercises added" copy="Choose a saved workout and add exercises from the library." />
              : workoutExercises.map((item, index) => <WorkoutExerciseEditor key={item.id} item={item} draft={workoutExerciseDrafts[item.id]} index={index} total={workoutExercises.length} busy={submitting} canEdit={canManageSelectedWorkout} onSave={onSaveWorkoutExercise} onDraftChange={(id, values) => setWorkoutExerciseDrafts((current) => ({ ...current, [id]: values }))} onMove={onMoveWorkoutExercise} />)}</div></Card>}
        </div>}

        {path === '/coach/exercises' && <div className="dashboard-grid athlete-detail-grid">
          <Card title="Add exercise" eyebrow="EXERCISE LIBRARY">
            {!trainingAvailable
              ? <EmptyState title="Training data unavailable" copy="The exercise library could not be loaded. Please try again or contact an administrator." />
              : <form className="portal-stack-form" onSubmit={onCreateExercise}>
                <label>Name<input value={exerciseForm.name} onChange={(event) => setExerciseForm({ ...exerciseForm, name: event.target.value })} required maxLength="160" /></label>
                <label>Department<select value={exerciseForm.department} onChange={(event) => setExerciseForm({ ...exerciseForm, department: event.target.value })}>{departments.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
                <label>Equipment<input value={exerciseForm.equipment} onChange={(event) => setExerciseForm({ ...exerciseForm, equipment: event.target.value })} maxLength="160" /></label>
                <label>Instructions<textarea value={exerciseForm.instructions} onChange={(event) => setExerciseForm({ ...exerciseForm, instructions: event.target.value })} rows="4" maxLength="4000" /></label>
                <button className="primary-action" disabled={submitting}>{submitting ? 'Saving…' : 'Save exercise'}</button>
              </form>}
          </Card>
          <Card title="Exercise library" eyebrow="SAVED EXERCISES">
            {!trainingAvailable
              ? <EmptyState title="No training schema" copy="No sample exercises are shown as saved records." />
                : exercises.length === 0
                ? <EmptyState title="No exercises yet" copy="Add the first exercise to the library." />
                : <>
                  {!exerciseDetailsAvailable && <div className="portal-hint" role="status">Basic exercise records are available. Apply the additive exercise-library migration to load full coaching details.</div>}
                  <div className="portal-exercise-filters">
                    <label className="portal-search"><Search /><input value={exerciseSearch} onChange={(event) => setExerciseSearch(event.target.value)} placeholder="Search exercises, cues, equipment, tags" /></label>
                    <label>Department<select value={exerciseDepartment} onChange={(event) => setExerciseDepartment(event.target.value)}><option value="all">All departments</option>{departments.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
                    <label>Category<select value={exerciseCategory} onChange={(event) => setExerciseCategory(event.target.value)}><option value="all">All categories</option>{exerciseCategories.map((category) => <option value={category} key={category}>{category}</option>)}</select></label>
                  </div>
                  {filteredExercises.length === 0
                    ? <EmptyState title="No matching exercises" copy="Try another search or filter." />
                    : <div className="portal-record-list">{filteredExercises.map((exercise) => {
                      const expanded = openExerciseId === exercise.id;
                      return <article className="portal-record" key={exercise.id}>
                        <button className="portal-exercise-summary" type="button" aria-expanded={expanded} onClick={() => setOpenExerciseId(expanded ? null : exercise.id)}>
                          <span><span className="portal-eyebrow">{exercise.department.replaceAll('_', ' ')}{exercise.source_category ? ` · ${exercise.source_category}` : ''}{exercise.exercise_code ? ` · ${exercise.exercise_code}` : ''}</span><strong>{exercise.name}</strong><small>{exercise.purpose_transfer || exercise.instructions || 'No description provided.'}</small></span>
                          <span>{expanded ? 'Hide details' : 'Details'}</span>
                        </button>
                        {expanded && <div className="portal-exercise-details">
                          {exercise.thumbnail_url && <img src={exercise.thumbnail_url} alt={`${exercise.name} thumbnail`} loading="lazy" />}
                          {[
                            ['Purpose and baseball transfer', exercise.purpose_transfer],
                            ['Movement pattern', exercise.movement_pattern],
                            ['Equipment', exercise.equipment],
                            ['Equipment tier', exercise.equipment_tier],
                            ['Setup', exercise.setup],
                            ['Execution steps', exercise.execution_steps || exercise.instructions],
                            ['Coaching cues', exercise.coaching_cues],
                            ['Common errors', exercise.common_errors],
                            ['Beginner variation', exercise.beginner_variation],
                            ['Developing variation', exercise.developing_variation],
                            ['Experienced variation', exercise.experienced_variation],
                            ['Advanced variation', exercise.advanced_variation],
                            ['Regression', exercise.regression],
                            ['Progression', exercise.progression],
                            ['Age and readiness', exercise.age_readiness],
                            ['Safety', exercise.safety_considerations],
                            ['Display notes', exercise.app_display_notes],
                          ].filter(([, value]) => value).map(([label, value]) => <div key={label}><strong>{label}</strong><p>{value}</p></div>)}
                          {exercise.exercise_tags?.length > 0 && <div><strong>Tags</strong><p>{exercise.exercise_tags.join(', ')}</p></div>}
                          {exercise.video_url && <div><strong>Video reference</strong><p><a href={exercise.video_url} target="_blank" rel="noreferrer">Open video reference</a></p></div>}
                          {exercise.video_status && <div><strong>Video status</strong><p>{exercise.video_status}</p></div>}
                        </div>}
                      </article>;
                    })}</div>}
                </>}
          </Card>
        </div>}

        {path === '/coach/messages' && <Card title="Messages" eyebrow="ASSIGNED ATHLETES">
          {!trainingAvailable
            ? <EmptyState title="Messages unavailable" copy="Coach messages could not be loaded. Please try again or contact an administrator." />
            : roster.length === 0
              ? <EmptyState title="No assigned athletes" copy="Conversations are available for athletes assigned to your coaching account." />
              : <>
                <label className="conversation-contact">Athlete<select value={selectedMessageAthleteId} onChange={(event) => setSelectedMessageAthleteId(event.target.value)}>{roster.map((athlete) => <option key={athlete.id} value={athlete.id}>{athlete.name}</option>)}</select></label>
                <ConversationThread
                  messages={feedback.filter((message) => message.athlete_id === selectedMessageAthleteId && (isAdmin || message.coach_id === userId))}
                  currentUserId={userId}
                  senderName={(message) => message.sender_id === userId
                    ? profile?.display_name || 'You'
                    : roster.find((athlete) => athlete.id === message.sender_id)?.name || (isAdmin ? 'Coach' : 'Athlete')}
                  value={messageDraft}
                  onChange={setMessageDraft}
                  onSubmit={onSendConversationMessage}
                  sending={submitting}
                  disabled={isAdmin || !selectedMessageAthleteId}
                  emptyTitle="Start a conversation"
                  emptyCopy={isAdmin ? 'Messages are read-only for administrator accounts.' : 'Send a message to this assigned athlete. Earlier messages will stay here.'}
                />
              </>}
        </Card>}

        {path === '/coach/assessments' && <div className="assessment-workspace">
          <Card title="Record assessment" eyebrow="ATHLETE PERFORMANCE">
            {assessmentDataError && <div className="portal-alert error" role="alert">{assessmentDataError}</div>}
            {assessmentFormError && <div className="portal-alert error" role="alert">{assessmentFormError}</div>}
            {roster.length === 0
              ? <EmptyState title="No assigned athletes" copy="Assessment recording is available for athletes assigned to your coaching account." />
              : <form className="portal-stack-form assessment-entry-form" onSubmit={onRecordAssessment}>
                <label>Athlete<select value={selectedAssessmentAthleteId} onChange={(event) => setSelectedAssessmentAthleteId(event.target.value)} required><option value="">Choose athlete</option>{roster.map((athlete) => <option key={athlete.id} value={athlete.id}>{athlete.name}</option>)}</select></label>
                <label>Assessment<select value={assessmentForm.assessment_id} onChange={(event) => setAssessmentForm((current) => ({ ...current, assessment_id: event.target.value }))} required>
                  <option value="">Choose assessment</option>
                  {['athletic_performance', 'baseball_performance', 'pitching'].map((department) => {
                    const categoryDefinitions = assessmentDefinitions.filter((definition) => definition.is_active && definition.department === department);
                    return categoryDefinitions.length > 0 && <optgroup key={department} label={department.replaceAll('_', ' ')}>{categoryDefinitions.map((definition) => <option key={definition.id} value={definition.id}>{definition.name} · {definition.measurement_unit}</option>)}</optgroup>;
                  })}
                </select></label>
                {assessmentDefinitions.find((definition) => definition.id === assessmentForm.assessment_id) && <p className="portal-hint assessment-definition-hint">{assessmentDefinitions.find((definition) => definition.id === assessmentForm.assessment_id).description}</p>}
                <div className="portal-form-grid">
                  <label>Result ({assessmentDefinitions.find((definition) => definition.id === assessmentForm.assessment_id)?.measurement_unit || 'unit'})<input type="number" min="0" max={assessmentDefinitions.find((definition) => definition.id === assessmentForm.assessment_id)?.measurement_unit === 'percentage' ? '100' : '999999999.999'} step={assessmentDefinitions.find((definition) => definition.id === assessmentForm.assessment_id)?.measurement_unit === 'reps' ? '1' : '0.001'} value={assessmentForm.value} onChange={(event) => setAssessmentForm((current) => ({ ...current, value: event.target.value }))} required /></label>
                  <label>Assessment date<input type="date" value={assessmentForm.assessed_at} onChange={(event) => setAssessmentForm((current) => ({ ...current, assessed_at: event.target.value }))} required /></label>
                </div>
                <label>Notes (optional)<textarea rows="3" maxLength="2000" value={assessmentForm.notes} onChange={(event) => setAssessmentForm((current) => ({ ...current, notes: event.target.value }))} /></label>
                <button className="primary-action" type="submit" disabled={assessmentSaving || !selectedAssessmentAthleteId || !assessmentDefinitions.some((definition) => definition.id === assessmentForm.assessment_id && definition.is_active)}>{assessmentSaving ? 'Saving result…' : 'Save assessment result'}</button>
              </form>}
          </Card>
          <Card title={`${roster.find((athlete) => athlete.id === selectedAssessmentAthleteId)?.name || 'Athlete'} assessment history`} eyebrow="HISTORY AND PERSONAL BESTS">
            {assessmentDataError
              ? <div className="portal-alert error" role="alert">{assessmentDataError}</div>
              : !selectedAssessmentAthleteId
                ? <EmptyState title="Select an athlete" copy="Choose an assigned athlete to view assessment history." />
                : <AssessmentProgress results={assessmentResults} loading={assessmentResultsLoading} />}
          </Card>
        </div>}

        {['/coach/videos', '/coach/workload', '/coach/notes'].includes(path) && (
          <Card title={pageTitle} eyebrow="NOT CONNECTED">
            <EmptyState title="No records available" copy="The current database schema does not contain assessment, video, workload, or private-note records. No demonstration records are shown as real athlete data." />
          </Card>
        )}

        {path === '/coach/settings' && <Card title="Account and workspace" eyebrow="CONFIGURATION"><div className="portal-settings"><div><span>Signed-in account</span><strong>{profile?.display_name || user?.email}</strong></div><div><span>Database role</span><strong>{role}</strong></div><div><span>Supabase client</span><strong>Configured for browser-safe access</strong></div></div><p className="portal-hint">Role changes and service credentials are not managed from this screen.</p></Card>}

        {!coachNavItems.some((item) => item.path === path) && !athleteId && (
          <Card title="Page not found" eyebrow={isAdmin ? 'ADMIN PORTAL' : 'COACH PORTAL'}>
            <EmptyState title="This dashboard page does not exist" copy="Choose a destination from the workspace navigation." />
          </Card>
        )}
      </>}
    </div>
  );
}

export { coachNavItems };