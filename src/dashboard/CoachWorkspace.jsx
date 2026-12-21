import React, { useEffect, useRef, useState } from 'react';
import {
  Activity, ArrowDown, ArrowUp, CalendarDays, CheckCircle2, ClipboardCheck, Dumbbell,
  FileVideo, LayoutDashboard, Library, MessageSquare, Plus, Search,
  RefreshCw, Settings, StickyNote, UserPlus, Users, Weight,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import {
  assignExistingAthlete,
  inviteAthlete,
  loadCoachAthletes,
  updateAssignedAthleteProfile,
} from '../lib/portalData';
import { ConversationThread } from './ConversationThread';
import { AssessmentProgress, summarizeAssessmentResults } from './AssessmentProgress';
import {
  createAssessmentResult,
  loadAssessmentDefinitions,
  loadCoachAssessmentResults,
  loadCoachAssessmentResultsForAthletes,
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
import './coach-analytics.css';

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

const RECENT_TRAINING_DAYS = 30;

function dateMilliseconds(value) {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

function athleteWorkoutSummary(athleteId, assignments, now = Date.now()) {
  const rows = assignments.filter((assignment) => assignment.athlete_id === athleteId);
  const completed = rows.flatMap((assignment) => (
    (Array.isArray(assignment.completion) ? assignment.completion : assignment.completion ? [assignment.completion] : [])
      .filter((completion) => completion.completed_at)
      .map((completion) => ({ ...completion, workoutTitle: assignment.workout?.title || 'Workout', assignedAt: assignment.assigned_at }))
  )).sort((left, right) => dateMilliseconds(left.completed_at) - dateMilliseconds(right.completed_at));
  const lastCompletion = completed[completed.length - 1] || null;
  const lastTime = dateMilliseconds(lastCompletion?.completed_at);
  const daysSinceTraining = lastTime === null ? null : (now - lastTime) / 86400000;
  const priorCompletion = completed.length > 1 ? completed[completed.length - 2] : null;
  const gapSincePrior = priorCompletion && lastCompletion
    ? (dateMilliseconds(lastCompletion.completed_at) - dateMilliseconds(priorCompletion.completed_at)) / 86400000
    : null;
  let status = 'No assigned workouts';
  if (rows.length > 0) {
    if (daysSinceTraining === null || daysSinceTraining >= RECENT_TRAINING_DAYS) status = 'No recent training';
    else if (gapSincePrior !== null && gapSincePrior >= RECENT_TRAINING_DAYS) status = 'Recently returned';
    else if (completed.length === rows.length) status = 'All assigned complete';
    else status = 'Incomplete workouts';
  }
  const allAssignedComplete = rows.length > 0 && completed.length === rows.length;
  const incomplete = rows.length > completed.length;
  const noRecentTraining = rows.length > 0 && (daysSinceTraining === null || daysSinceTraining >= RECENT_TRAINING_DAYS);
  const recentlyReturned = rows.length > 0 && daysSinceTraining !== null && daysSinceTraining < RECENT_TRAINING_DAYS
    && gapSincePrior !== null && gapSincePrior >= RECENT_TRAINING_DAYS;
  return {
    assignments: rows,
    completed,
    assignedCount: rows.length,
    completedCount: completed.length,
    completionPercentage: rows.length ? Math.round((completed.length / rows.length) * 100) : null,
    lastCompletion,
    lastTrainingAt: lastCompletion?.completed_at || null,
    status,
    allAssignedComplete,
    incomplete,
    noRecentTraining,
    recentlyReturned,
  };
}

function recentPersonalBestEvents(results, athleteNames) {
  const byAthlete = new Map();
  results.forEach((result) => {
    if (!byAthlete.has(result.athlete_id)) byAthlete.set(result.athlete_id, []);
    byAthlete.get(result.athlete_id).push(result);
  });
  return [...byAthlete].flatMap(([athleteId, athleteResults]) => summarizeAssessmentResults(athleteResults).flatMap(({ assessment, history }) => {
    let best = history[0];
    return history.slice(1).flatMap((result) => {
      const improved = assessment.higher_is_better
        ? Number(result.value) > Number(best.value)
        : Number(result.value) < Number(best.value);
      if (!improved) return [];
      best = result;
      return [{ athleteId, athleteName: athleteNames.get(athleteId) || 'Athlete', assessment, result }];
    });
  })).sort((left, right) => dateMilliseconds(right.result.assessed_at) - dateMilliseconds(left.result.assessed_at));
}

function relativeDate(value) {
  if (!value) return 'No recorded activity';
  const dateValue = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value;
  return new Date(dateValue).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatAssessmentValue(value, unit) {
  return `${Number(value).toLocaleString(undefined, { maximumFractionDigits: unit === 'reps' ? 0 : 3 })} ${unit}`;
}

function safeMessage(error, fallback) {
  if (error?.code === '42501') return 'The database denied this action under its current security policies.';
  if (error?.code === 'PGRST202') return 'The athlete-management backend functions are not installed yet. Apply the approved database migration and try again.';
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
  const [analyticsError, setAnalyticsError] = useState('');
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
  const [rosterPositionFilter, setRosterPositionFilter] = useState('all');
  const [rosterSchoolFilter, setRosterSchoolFilter] = useState('all');
  const [rosterGraduationYearFilter, setRosterGraduationYearFilter] = useState('all');
  const [rosterStatusFilter, setRosterStatusFilter] = useState('all');
  const [rosterRefreshToken, setRosterRefreshToken] = useState(0);
  const [assignmentPanelOpen, setAssignmentPanelOpen] = useState(false);
  const [assignmentAthleteId, setAssignmentAthleteId] = useState('');
  const [assignmentStatus, setAssignmentStatus] = useState({ type: '', message: '' });
  const [invitePanelOpen, setInvitePanelOpen] = useState(false);
  const [inviteStatus, setInviteStatus] = useState({ type: '', message: '' });
  const [inviteForm, setInviteForm] = useState({
    email: '',
    full_name: '',
    school: '',
    primary_position: '',
    secondary_position: '',
    graduation_year: '',
    competition_level: '',
    training_goals: '',
  });
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [profileDraft, setProfileDraft] = useState(null);
  const [profileDraftError, setProfileDraftError] = useState('');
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
      setSuccess('');
      setAssessmentDataError('');
      try {
        const athletes = await loadCoachAthletes(userId, role);
        if (!active) return;
        setRoster(athletes);
        if (path === '/coach/athletes' && rosterRefreshToken > 0) setSuccess('Roster refreshed.');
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

        const needsAnalytics = path === '/coach' || path === '/coach/athletes' || Boolean(athleteId);
        const needsTraining = needsAnalytics
          || path === '/coach/athletes'
          || Boolean(athleteId)
          || path === '/coach/programs'
          || path === '/coach/workout-builder'
          || path === '/coach/exercises';
        const trainingSummary = needsTraining
          ? await loadCoachTrainingSummary(athletes.map((athlete) => athlete.id))
          : { available: true, assignments: [] };

        if (needsAnalytics) {
          try {
            const athleteIds = athletes.map((athlete) => athlete.id);
            const [assessmentRows, feedbackResult] = await Promise.all([
              loadCoachAssessmentResultsForAthletes(athleteIds),
              loadCoachFeedback(athleteIds),
            ]);
            if (!active) return;
            setAssessmentResults(assessmentRows);
            setFeedback(feedbackResult.feedback);
            setAnalyticsError('');
          } catch (analyticsLoadError) {
            if (active) setAnalyticsError(safeMessage(analyticsLoadError, 'Some athlete analytics could not be loaded.'));
          }
        }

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
        if (path === '/coach/messages') setFeedback(feedbackResult.feedback);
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
  }, [userId, role, path, athleteId, rosterRefreshToken]);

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

  async function onUpdateAthleteProfile(event) {
    event.preventDefault();
    const assignedAthlete = roster.find((athlete) => athlete.id === athleteId);
    if (role !== 'coach' || !assignedAthlete || !profileDraft) {
      setError('Only a coach viewing an athlete in their assigned roster can edit this profile.');
      return;
    }

    const graduationYearText = profileDraft.graduation_year.trim();
    const graduationYear = Number(graduationYearText);
    if (graduationYearText && (!/^\d{4}$/.test(graduationYearText) || graduationYear < 2000 || graduationYear > 2100)) {
      setProfileDraftError('Enter a four-digit graduation year from 2000 to 2100.');
      return;
    }

    setProfileDraftError('');
    await submitAction(async () => {
      const savedProfile = await updateAssignedAthleteProfile(assignedAthlete.id, {
        ...profileDraft,
        graduation_year: graduationYearText ? graduationYear : null,
      });
      setRoster((current) => current.map((athlete) => (
        athlete.id === assignedAthlete.id ? { ...athlete, ...savedProfile } : athlete
      )));
      setProfileDraft({
        ...savedProfile,
        graduation_year: savedProfile.graduation_year?.toString() || '',
      });
      setProfileEditorOpen(false);
    }, `${assignedAthlete.name}'s profile was updated.`);
  }

  async function onAssignExistingAthlete(event) {
    event.preventDefault();
    if (role !== 'coach') {
      setAssignmentStatus({ type: 'error', message: 'Only coach accounts can assign athletes.' });
      return;
    }
    const requestedAthleteId = assignmentAthleteId.trim();
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestedAthleteId)) {
      setAssignmentStatus({ type: 'error', message: 'Enter a valid existing athlete profile UUID.' });
      return;
    }
    if (submissionLock.current) {
      setAssignmentStatus({ type: 'loading', message: 'This assignment is already being submitted.' });
      return;
    }

    submissionLock.current = true;
    setSubmitting(true);
    setError('');
    setSuccess('');
    setAssignmentStatus({ type: 'loading', message: 'Assigning athlete…' });
    let assignmentSaved = false;
    try {
      const result = await assignExistingAthlete(requestedAthleteId);
      assignmentSaved = true;
      const refreshedRoster = await loadCoachAthletes(userId, role);
      setRoster(refreshedRoster);
      setAssignmentAthleteId('');
      const message = result.already_assigned
        ? 'This athlete was already assigned. The roster has been refreshed.'
        : 'Athlete assigned successfully. The roster has been refreshed.';
      setAssignmentStatus({ type: 'success', message });
      setSuccess(message);
    } catch (assignmentError) {
      const message = assignmentSaved
        ? `The assignment was saved, but the roster could not be refreshed. ${safeMessage(assignmentError, 'Refresh the roster to confirm the assignment.')}`
        : safeMessage(assignmentError, 'The athlete could not be assigned. Please try again.');
      setAssignmentStatus({ type: 'error', message });
      setError(message);
    } finally {
      submissionLock.current = false;
      setSubmitting(false);
    }
  }

  async function onInviteAthlete(event) {
    event.preventDefault();
    if (role !== 'coach') {
      setInviteStatus({ type: 'error', message: 'Only coach accounts can invite athletes.' });
      return;
    }
    if (submissionLock.current) return;

    const graduationYearText = inviteForm.graduation_year.trim();
    const graduationYear = Number(graduationYearText);
    if (graduationYearText && (!/^\d{4}$/.test(graduationYearText) || graduationYear < 2000 || graduationYear > 2100)) {
      setInviteStatus({ type: 'error', message: 'Graduation year must be a four-digit year from 2000 to 2100.' });
      return;
    }

    submissionLock.current = true;
    setSubmitting(true);
    setError('');
    setSuccess('');
    setInviteStatus({ type: 'loading', message: 'Sending secure invitation…' });
    let invitationSent = false;
    try {
      const result = await inviteAthlete({
        ...inviteForm,
        email: inviteForm.email.trim(),
        full_name: inviteForm.full_name.trim(),
        graduation_year: graduationYearText ? graduationYear : null,
      });
      invitationSent = true;
      setInviteStatus({ type: 'success', message: result.message || 'Invitation sent. Refreshing roster…' });
      setInviteForm({
        email: '',
        full_name: '',
        school: '',
        primary_position: '',
        secondary_position: '',
        graduation_year: '',
        competition_level: '',
        training_goals: '',
      });
      const refreshedRoster = await loadCoachAthletes(userId, role);
      setRoster(refreshedRoster);
      const message = result.message || 'Invitation sent and athlete added to your roster.';
      setInviteStatus({ type: 'success', message });
      setSuccess(message);
    } catch (inviteError) {
      const message = invitationSent
        ? `Invitation sent, but roster refresh failed. Use Refresh roster to check the new athlete. ${safeMessage(inviteError, '')}`.trim()
        : safeMessage(inviteError, 'The invitation could not be sent. Please try again or contact an administrator.');
      setInviteStatus({ type: invitationSent ? 'success' : 'error', message });
      if (invitationSent) setSuccess(message);
      else setError(message);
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
  const completionRows = summary.assignments.flatMap((item) => (
    (Array.isArray(item.completion) ? item.completion : item.completion ? [item.completion] : [])
      .map((completion) => ({ athlete_id: item.athlete_id, ...completion }))
  ));
  const athleteNames = new Map(roster.map((athlete) => [athlete.id, athlete.name]));
  const athleteWorkoutSummaries = new Map(roster.map((athlete) => [
    athlete.id,
    athleteWorkoutSummary(athlete.id, summary.assignments),
  ]));
  const allAssignedCount = summary.assignments.length;
  const allCompletedCount = completionRows.length;
  const overallCompletionPercentage = allAssignedCount ? Math.round((allCompletedCount / allAssignedCount) * 100) : null;
  const assessmentPersonalBests = recentPersonalBestEvents(assessmentResults, athleteNames);
  const recentAssessmentActivity = assessmentResults.map((result) => ({
    id: `assessment-${result.id}`,
    athlete_id: result.athlete_id,
    date: result.assessed_at,
    timestamp: new Date(`${result.assessed_at}T12:00:00`).getTime(),
    label: `${result.assessment?.name || 'Assessment'} · ${formatAssessmentValue(result.value, result.measurement_unit)}`,
    kind: 'Assessment',
  }));
  const recentCompletionActivity = completionRows.map((completion) => ({
    id: `completion-${completion.id}`,
    athlete_id: completion.athlete_id,
    date: completion.completed_at,
    timestamp: dateMilliseconds(completion.completed_at),
    label: `${summary.assignments.find((assignment) => assignment.athlete_id === completion.athlete_id && (Array.isArray(assignment.completion) ? assignment.completion : assignment.completion ? [assignment.completion] : []).some((record) => record.id === completion.id))?.workout?.title || 'Workout'} completed`,
    kind: 'Workout',
  }));
  const recentAssignmentActivity = summary.assignments.map((assignment) => ({
    id: `assignment-${assignment.id}`,
    athlete_id: assignment.athlete_id,
    date: assignment.assigned_at,
    timestamp: dateMilliseconds(assignment.assigned_at),
    label: `${assignment.workout?.title || 'Workout'} assigned`,
    kind: 'Assignment',
  }));
  const recentMessageActivity = feedback.map((message) => ({
    id: `message-${message.id}`,
    athlete_id: message.athlete_id,
    date: message.created_at,
    timestamp: dateMilliseconds(message.created_at),
    label: message.sender_id === userId ? 'Coach message sent' : 'Athlete message received',
    kind: 'Message',
  }));
  const recentAnalyticsActivity = [...recentCompletionActivity, ...recentAssignmentActivity, ...recentAssessmentActivity, ...recentMessageActivity]
    .filter((activity) => activity.timestamp !== null)
    .sort((left, right) => right.timestamp - left.timestamp)
    .slice(0, 10);
  const positionOptions = [...new Set(roster.flatMap((athlete) => [athlete.primary_position, athlete.secondary_position]).filter(Boolean))].sort();
  const schoolOptions = [...new Set(roster.map((athlete) => athlete.school?.trim()).filter(Boolean))].sort((left, right) => left.localeCompare(right));
  const graduationYearOptions = [...new Set(roster.map((athlete) => athlete.graduation_year).filter(Boolean))].sort((left, right) => Number(right) - Number(left));
  const rosterWithMetrics = roster.map((athlete) => ({ athlete, metrics: athleteWorkoutSummaries.get(athlete.id) }));
  const filteredRoster = rosterWithMetrics.filter(({ athlete, metrics }) => {
    const searchable = `${athlete.name} ${athlete.school || ''} ${athlete.primary_position || ''} ${athlete.secondary_position || ''}`.toLowerCase();
    const matchesSearch = searchable.includes(search.trim().toLowerCase());
    const matchesPosition = rosterPositionFilter === 'all'
      || athlete.primary_position === rosterPositionFilter
      || athlete.secondary_position === rosterPositionFilter;
    const matchesSchool = rosterSchoolFilter === 'all' || athlete.school?.trim() === rosterSchoolFilter;
    const matchesGraduationYear = rosterGraduationYearFilter === 'all'
      || String(athlete.graduation_year) === rosterGraduationYearFilter;
    const matchesStatus = rosterStatusFilter === 'all'
      || (rosterStatusFilter === 'All assigned complete' && metrics.allAssignedComplete)
      || (rosterStatusFilter === 'Incomplete workouts' && metrics.incomplete)
      || (rosterStatusFilter === 'No recent training' && metrics.noRecentTraining)
      || (rosterStatusFilter === 'Recently returned' && metrics.recentlyReturned)
      || (rosterStatusFilter === 'No assigned workouts' && metrics.assignedCount === 0);
    return matchesSearch && matchesPosition && matchesSchool && matchesGraduationYear && matchesStatus;
  });
  const currentAthlete = roster.find((athlete) => athlete.id === athleteId);
  const currentAthleteWorkoutSummary = currentAthlete ? athleteWorkoutSummaries.get(currentAthlete.id) : null;
  const currentAthleteResults = assessmentResults.filter((result) => result.athlete_id === athleteId);
  const currentAthleteMessages = feedback.filter((message) => message.athlete_id === athleteId).slice(-5).reverse();
  const currentAthleteRecentActivity = recentAnalyticsActivity.filter((activity) => activity.athlete_id === athleteId).slice(0, 8);
  const pageTitle = athleteId && currentAthlete
    ? `${currentAthlete.name} · Development Report`
    : isAdmin
    ? (path === '/coach' ? 'Athlete Administration' : path === '/coach/athletes' ? 'Athlete Directory' : 'Admin Workspace')
    : ({
      '/coach': 'Coach Command Center',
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
        {path === '/coach' && <div className="coach-analytics">
          {analyticsError && <div className="portal-alert error" role="alert">{analyticsError}</div>}
          <div className="coach-analytics-stats">
            <div className="coach-analytics-stat"><span>Assigned athletes</span><strong>{roster.length}</strong><small>{isAdmin ? 'Athlete accounts in admin view' : 'Current authorized roster'}</small></div>
            <div className="coach-analytics-stat"><span>Assigned workouts</span><strong>{trainingAvailable ? allAssignedCount : '—'}</strong><small>Current athlete assignments</small></div>
            <div className="coach-analytics-stat"><span>Completed workouts</span><strong>{trainingAvailable ? allCompletedCount : '—'}</strong><small>Recorded completions</small></div>
            <div className="coach-analytics-stat"><span>Workout completion</span><strong>{trainingAvailable ? overallCompletionPercentage === null ? '—' : `${overallCompletionPercentage}%` : '—'}</strong><small>{allAssignedCount ? 'Completed assignments / assigned workouts' : 'No assignments yet'}</small></div>
            <div className="coach-analytics-stat"><span>Recorded assessments</span><strong>{analyticsError ? '—' : assessmentResults.length}</strong><small>Official coach-recorded results</small></div>
            <div className="coach-analytics-stat"><span>Recent personal bests</span><strong>{analyticsError ? '—' : assessmentPersonalBests.filter((event) => (Date.now() - dateMilliseconds(event.result.assessed_at)) / 86400000 <= 30).length}</strong><small>New best results in the last 30 days</small></div>
          </div>

          <div className="coach-analytics-grid">
            <Card title="Athlete roster" eyebrow="AUTHORIZED ATHLETES" action={<button className="card-link" onClick={() => navigate('/coach/athletes')}>Full roster</button>}>
              {analyticsError
                ? <div className="portal-alert error" role="alert">{analyticsError}</div>
                : roster.length === 0
                  ? <EmptyState title={isAdmin ? 'No athlete profiles' : 'No assigned athletes'} copy="Athletes will appear here when available under your account permissions." />
                  : <div className="coach-analytics-table-wrap"><table className="coach-analytics-table"><thead><tr><th>Athlete</th><th>Status</th><th>Workouts</th><th>Latest training</th><th>Assessment</th><th /></tr></thead><tbody>{roster.slice(0, 8).map((athlete) => {
                    const metrics = athleteWorkoutSummaries.get(athlete.id);
                    const latestAssessment = assessmentResults.filter((result) => result.athlete_id === athlete.id).at(-1);
                    return <tr key={athlete.id}><td><button className="coach-analytics-link" onClick={() => navigate(`/coach/athletes/${athlete.id}`)}>{athlete.name}</button><small>{[athlete.primary_position, athlete.school].filter(Boolean).join(' · ') || 'Profile details not provided'}</small></td><td><span className={`coach-training-status${metrics.status === 'No recent training' ? ' inactive' : metrics.status === 'Recently returned' ? ' returned' : ''}`}>{metrics.status}</span></td><td>{metrics.completedCount} / {metrics.assignedCount}</td><td>{relativeDate(metrics.lastTrainingAt)}</td><td>{latestAssessment ? relativeDate(latestAssessment.assessed_at) : 'No results'}</td><td><button className="card-link" onClick={() => navigate(`/coach/athletes/${athlete.id}`)}>Report</button></td></tr>;
                  })}</tbody></table></div>}
            </Card>

            <Card title="Recent activity" eyebrow="RECORDED ATHLETE EVENTS">
              {analyticsError
                ? <div className="portal-alert error" role="alert">{analyticsError}</div>
                : recentAnalyticsActivity.length === 0
                  ? <EmptyState title="No recent activity" copy="Workout assignments, completions, messages, and assessment results will appear here when recorded." />
                  : <ul className="coach-analytics-activity">{recentAnalyticsActivity.slice(0, 7).map((activity) => <li key={activity.id}><i /><div><strong>{athleteNames.get(activity.athlete_id) || 'Athlete'} · {activity.label}</strong><small>{activity.kind}</small></div><time>{relativeDate(activity.date)}</time></li>)}</ul>}
            </Card>

            <Card title="Recent achievements" eyebrow="VERIFIED PROGRESS">
              {analyticsError
                ? <div className="portal-alert error" role="alert">{analyticsError}</div>
                : <>
                  {assessmentPersonalBests.filter((event) => (Date.now() - dateMilliseconds(event.result.assessed_at)) / 86400000 <= 30).slice(0, 5).map((event) => <article className="coach-achievement" key={`${event.athleteId}-${event.assessment.id}-${event.result.id}`}><div><strong>{event.athleteName} · {event.assessment.name}</strong><small>Personal best · {relativeDate(event.result.assessed_at)}</small></div><b>{formatAssessmentValue(event.result.value, event.result.measurement_unit)}</b></article>)}
                  {recentCompletionActivity.slice(0, 4).map((event) => <article className="coach-achievement" key={`achievement-${event.id}`}><div><strong>{athleteNames.get(event.athlete_id) || 'Athlete'} · {event.label}</strong><small>Workout completion · {relativeDate(event.date)}</small></div><b>Complete</b></article>)}
                  {!assessmentPersonalBests.length && !recentCompletionActivity.length && <EmptyState title="No recent achievements" copy="New personal bests and completed workouts will appear here." />}
                </>}
            </Card>

            <Card title="Training consistency" eyebrow="30-DAY ACTIVITY WINDOW">
              {analyticsError
                ? <div className="portal-alert error" role="alert">{analyticsError}</div>
                : <>
                  {['All assigned complete', 'Incomplete workouts', 'No recent training', 'Recently returned', 'No assigned workouts'].map((status) => {
                    const count = [...athleteWorkoutSummaries.values()].filter((item) => (
                      status === 'All assigned complete' ? item.allAssignedComplete
                        : status === 'Incomplete workouts' ? item.incomplete
                          : status === 'No recent training' ? item.noRecentTraining
                            : status === 'Recently returned' ? item.recentlyReturned
                              : item.assignedCount === 0
                    )).length;
                    const explanation = status === 'No recent training' ? 'No completion in the last 30 days or none recorded.' : status === 'Recently returned' ? 'A completion in the last 30 days follows a gap of at least 30 days.' : status === 'All assigned complete' ? 'Every current assignment has a completion record; can overlap with no recent training.' : status === 'Incomplete workouts' ? 'At least one current assignment has no completion record.' : 'No current workout assignments.';
                    return <article className="coach-achievement" key={status}><div><strong>{status}</strong><small>{explanation}</small></div><b>{count}</b></article>;
                  })}
                  <p className="coach-consistency-note">Statuses use assigned workout and completed_at timestamps. “Recent” means within 30 days; no streak or unrecorded workout is inferred.</p>
                </>}
            </Card>
          </div>
          {!trainingAvailable && <div className="portal-alert error" role="alert">Workout assignment or completion data is unavailable.</div>}
        </div>}

        {path === '/coach/athletes' && <Card title={`${filteredRoster.length} ${isAdmin ? 'athletes' : 'assigned athletes'}`} eyebrow="AUTHORIZED ROSTER" action={<div className="coach-roster-actions">
          {!isAdmin && role === 'coach' && <button className="primary-action" type="button" onClick={() => {
            setInvitePanelOpen((open) => !open);
            setInviteStatus({ type: '', message: '' });
          }}><UserPlus /> Invite athlete</button>}
          {!isAdmin && role === 'coach' && <button className="secondary-action" type="button" onClick={() => {
            setAssignmentPanelOpen((open) => !open);
            setAssignmentStatus({ type: '', message: '' });
          }}><UserPlus /> Assign existing athlete</button>}
          <button className="secondary-action" type="button" onClick={() => setRosterRefreshToken((token) => token + 1)} disabled={loading}><RefreshCw /> {loading ? 'Refreshing…' : 'Refresh roster'}</button>
        </div>}>
          {analyticsError && <div className="portal-alert error" role="alert">{analyticsError}</div>}
          {invitePanelOpen && !isAdmin && role === 'coach' && <div className="coach-management-notice coach-invite-panel">
            <div className="coach-invite-heading"><div><strong>Invite a new athlete</strong><p>A secure invitation will be sent by Supabase. The athlete will set a password from the email link; the account role is assigned server-side as athlete.</p></div><button className="secondary-action" type="button" onClick={() => setInvitePanelOpen(false)}>Close</button></div>
            <form className="portal-stack-form" onSubmit={onInviteAthlete}>
              <div className="portal-form-grid">
                <label>Email address<input type="email" autoComplete="email" maxLength="254" value={inviteForm.email} onChange={(event) => setInviteForm((current) => ({ ...current, email: event.target.value }))} required /></label>
                <label>Full name<input autoComplete="name" maxLength="120" value={inviteForm.full_name} onChange={(event) => setInviteForm((current) => ({ ...current, full_name: event.target.value }))} required /></label>
                <label>School<input maxLength="160" value={inviteForm.school} onChange={(event) => setInviteForm((current) => ({ ...current, school: event.target.value }))} /></label>
                <label>Primary position<input maxLength="80" value={inviteForm.primary_position} onChange={(event) => setInviteForm((current) => ({ ...current, primary_position: event.target.value }))} /></label>
                <label>Secondary position<input maxLength="80" value={inviteForm.secondary_position} onChange={(event) => setInviteForm((current) => ({ ...current, secondary_position: event.target.value }))} /></label>
                <label>Graduation year<input type="number" min="2000" max="2100" step="1" value={inviteForm.graduation_year} onChange={(event) => setInviteForm((current) => ({ ...current, graduation_year: event.target.value }))} /></label>
                <label>Competition level<input maxLength="100" value={inviteForm.competition_level} onChange={(event) => setInviteForm((current) => ({ ...current, competition_level: event.target.value }))} /></label>
                <label className="wide">Training goals<textarea rows="3" maxLength="2000" value={inviteForm.training_goals} onChange={(event) => setInviteForm((current) => ({ ...current, training_goals: event.target.value }))} /></label>
              </div>
              {inviteStatus.message && <div className={`portal-alert ${inviteStatus.type === 'success' ? 'success' : inviteStatus.type === 'loading' ? 'info' : 'error'}`} role={inviteStatus.type === 'success' || inviteStatus.type === 'loading' ? 'status' : 'alert'}>{inviteStatus.message}</div>}
              <div className="portal-form-actions"><button className="primary-action" type="submit" disabled={submitting || !inviteForm.email.trim() || !inviteForm.full_name.trim()}>{submitting ? 'Sending invitation…' : 'Send invitation'}</button></div>
            </form>
          </div>}
          {assignmentPanelOpen && !isAdmin && role === 'coach' && <div className="coach-management-notice">
            <div><strong>Assign an existing athlete</strong><p>Enter a known athlete profile UUID. The trusted database function verifies the athlete role, uses your signed-in coach identity, and safely handles duplicates. Unassigned athlete discovery is not available in the current client.</p></div>
            <button className="secondary-action" type="button" onClick={() => setAssignmentPanelOpen(false)}>Close</button>
            <form className="portal-stack-form coach-assignment-form" onSubmit={onAssignExistingAthlete}>
              <label>Existing athlete profile UUID<input value={assignmentAthleteId} onChange={(event) => {
                setAssignmentAthleteId(event.target.value);
                if (assignmentStatus.type !== 'loading') setAssignmentStatus({ type: '', message: '' });
              }} maxLength="36" pattern="[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" required /></label>
              <button className="primary-action" type="submit" disabled={submitting || !assignmentAthleteId.trim()}>{submitting ? 'Assigning…' : 'Assign athlete'}</button>
              {assignmentStatus.message && <div className={`portal-alert ${assignmentStatus.type === 'success' ? 'success' : assignmentStatus.type === 'loading' ? 'info' : 'error'}`} role={assignmentStatus.type === 'success' || assignmentStatus.type === 'loading' ? 'status' : 'alert'}>{assignmentStatus.message}</div>}
            </form>
          </div>}
          <div className="coach-analytics-filters coach-roster-filters">
            <label className="portal-search"><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, position, or school" /></label>
            <label>Position<select value={rosterPositionFilter} onChange={(event) => setRosterPositionFilter(event.target.value)}><option value="all">All positions</option>{positionOptions.map((position) => <option key={position} value={position}>{position}</option>)}</select></label>
            <label>School<select value={rosterSchoolFilter} onChange={(event) => setRosterSchoolFilter(event.target.value)}><option value="all">All schools</option>{schoolOptions.map((school) => <option key={school} value={school}>{school}</option>)}</select></label>
            <label>Graduation year<select value={rosterGraduationYearFilter} onChange={(event) => setRosterGraduationYearFilter(event.target.value)}><option value="all">All years</option>{graduationYearOptions.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
            <label>Training status<select value={rosterStatusFilter} onChange={(event) => setRosterStatusFilter(event.target.value)}><option value="all">All statuses</option>{['All assigned complete', 'Incomplete workouts', 'No recent training', 'Recently returned', 'No assigned workouts'].map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
            <button className="card-link coach-clear-filters" type="button" onClick={() => { setSearch(''); setRosterPositionFilter('all'); setRosterSchoolFilter('all'); setRosterGraduationYearFilter('all'); setRosterStatusFilter('all'); }}>Clear filters</button>
          </div>
          {filteredRoster.length === 0
            ? <EmptyState title={roster.length ? 'No athletes match' : 'No athletes available'} copy={roster.length ? 'Adjust the search or filters to find an athlete.' : 'This roster is limited to athletes visible under your current account permissions.'} />
            : <div className="coach-analytics-table-wrap"><table className="coach-analytics-table"><thead><tr><th>Athlete</th><th>Position</th><th>School</th><th>Class</th><th>Status</th><th>Workouts</th><th>Last training</th><th>Last assessment</th><th /></tr></thead><tbody>{filteredRoster.map(({ athlete, metrics }) => {
              const latestAssessment = assessmentResults.filter((result) => result.athlete_id === athlete.id).at(-1);
              return <tr key={athlete.id}><td><strong>{athlete.name}</strong></td><td>{[athlete.primary_position, athlete.secondary_position].filter(Boolean).join(' / ') || '—'}</td><td>{athlete.school || '—'}</td><td>{athlete.graduation_year || '—'}</td><td><span className={`coach-training-status${metrics.status === 'No recent training' ? ' inactive' : metrics.status === 'Recently returned' ? ' returned' : ''}`}>{metrics.status}</span></td><td>{metrics.completedCount} / {metrics.assignedCount}</td><td>{relativeDate(metrics.lastTrainingAt)}</td><td>{latestAssessment ? `${latestAssessment.assessment?.name || 'Assessment'} · ${relativeDate(latestAssessment.assessed_at)}` : '—'}</td><td><button className="secondary-action" onClick={() => navigate(`/coach/athletes/${athlete.id}`)}>Open report</button></td></tr>;
            })}</tbody></table></div>}
        </Card>}

        {athleteId && <>
          {!currentAthlete
            ? <Card title="Athlete unavailable" eyebrow="ACCESS RESTRICTED"><EmptyState title="This athlete is not in your authorized roster" copy="Coach access is limited to assigned athletes. If this assignment is incorrect, contact an administrator." /></Card>
            : <>
              <Card title={currentAthlete.name} eyebrow={isAdmin ? 'ADMIN ATHLETE REPORT' : 'ASSIGNED ATHLETE REPORT'} action={<button className="secondary-action" onClick={() => navigate('/coach/athletes')}>Back to roster</button>}>
                <AthleteDetails athlete={currentAthlete} />
                <div className="coach-report-stats">
                  <div className="coach-report-stat"><span>Training status</span><strong>{currentAthleteWorkoutSummary?.status || 'Unavailable'}</strong><small>Based on completion history</small></div>
                  <div className="coach-report-stat"><span>Assigned workouts</span><strong>{currentAthleteWorkoutSummary?.assignedCount ?? '—'}</strong><small>Current assignments</small></div>
                  <div className="coach-report-stat"><span>Completed workouts</span><strong>{currentAthleteWorkoutSummary ? `${currentAthleteWorkoutSummary.completedCount} / ${currentAthleteWorkoutSummary.assignedCount}` : '—'}</strong><small>{currentAthleteWorkoutSummary?.completionPercentage == null ? 'No assignments' : `${currentAthleteWorkoutSummary.completionPercentage}% complete`}</small></div>
                  <div className="coach-report-stat"><span>Assessment results</span><strong>{analyticsError ? '—' : currentAthleteResults.length}</strong><small>Official recorded results</small></div>
                </div>
              </Card>
              <div className="coach-analytics-grid">
                {analyticsError && <div className="portal-alert error coach-analytics-span" role="alert">{analyticsError}</div>}
                <Card title="Assessment development" eyebrow="ATHLETIC · BASEBALL · PITCHING" className="coach-analytics-span">
                  <AssessmentProgress results={currentAthleteResults} error={analyticsError} />
                </Card>
                <Card title="Athlete profile" eyebrow="PROFILE DETAILS" action={!isAdmin && role === 'coach' && <button className="secondary-action" type="button" onClick={() => {
                  setProfileDraft({
                    primary_position: currentAthlete.primary_position || '',
                    secondary_position: currentAthlete.secondary_position || '',
                    school: currentAthlete.school || '',
                    graduation_year: currentAthlete.graduation_year?.toString() || '',
                    competition_level: currentAthlete.competition_level || '',
                    training_goals: currentAthlete.training_goals || '',
                  });
                  setProfileDraftError('');
                  setProfileEditorOpen((open) => !open);
                }}>{profileEditorOpen ? 'Close editor' : 'Edit profile'}</button>}>
                  <AthleteDetails athlete={currentAthlete} />
                  {profileEditorOpen && !isAdmin && role === 'coach' && <div className="coach-profile-editor">
                    <p className="portal-hint">Only assigned athletes can be edited. The database function and existing field-guard trigger enforce this restriction.</p>
                    <form className="portal-stack-form" onSubmit={onUpdateAthleteProfile}>
                      <div className="portal-form-grid">
                        <label>Primary position<input maxLength="80" value={profileDraft?.primary_position || ''} onChange={(event) => { setProfileDraft((draft) => ({ ...draft, primary_position: event.target.value })); setProfileDraftError(''); }} /></label>
                        <label>Secondary position<input maxLength="80" value={profileDraft?.secondary_position || ''} onChange={(event) => { setProfileDraft((draft) => ({ ...draft, secondary_position: event.target.value })); setProfileDraftError(''); }} /></label>
                        <label>School<input maxLength="160" value={profileDraft?.school || ''} onChange={(event) => { setProfileDraft((draft) => ({ ...draft, school: event.target.value })); setProfileDraftError(''); }} /></label>
                        <label>Graduation year<input type="number" min="2000" max="2100" step="1" value={profileDraft?.graduation_year || ''} onChange={(event) => { setProfileDraft((draft) => ({ ...draft, graduation_year: event.target.value })); setProfileDraftError(''); }} /></label>
                        <label className="wide">Competition level<input maxLength="100" value={profileDraft?.competition_level || ''} onChange={(event) => { setProfileDraft((draft) => ({ ...draft, competition_level: event.target.value })); setProfileDraftError(''); }} /></label>
                        <label className="wide">Training goals<textarea rows="4" maxLength="2000" value={profileDraft?.training_goals || ''} onChange={(event) => { setProfileDraft((draft) => ({ ...draft, training_goals: event.target.value })); setProfileDraftError(''); }} /></label>
                      </div>
                      {profileDraftError && <div className="portal-alert error" role="alert">{profileDraftError}</div>}
                      <div className="portal-form-actions"><button className="primary-action" type="submit" disabled={submitting}>{submitting ? 'Saving…' : 'Save profile'}</button><button className="secondary-action" type="button" onClick={() => { setProfileEditorOpen(false); setProfileDraft(null); setProfileDraftError(''); }}>Discard changes</button></div>
                    </form>
                  </div>}
                </Card>
                <Card title="Workout completion history" eyebrow="ASSIGNMENTS AND COMPLETIONS">
                  {!trainingAvailable
                    ? <EmptyState title="Training data unavailable" copy="Workout history could not be loaded under the current account permissions." />
                    : currentAthleteWorkoutSummary?.assignments.length === 0
                      ? <EmptyState title="No assigned workouts" copy="Workout history will appear when workouts are assigned to this athlete." />
                      : <>
                        <ul className="coach-report-workouts">{[...(currentAthleteWorkoutSummary?.assignments || [])].sort((left, right) => dateMilliseconds(right.assigned_at) - dateMilliseconds(left.assigned_at)).map((assignment) => {
                          const completion = Array.isArray(assignment.completion) ? assignment.completion[0] : assignment.completion;
                          return <li key={assignment.id}><div><strong>{assignment.workout?.title || 'Assigned workout'}</strong><small>Assigned {relativeDate(assignment.assigned_at)}{completion?.completed_at ? ` · Completed ${relativeDate(completion.completed_at)}` : assignment.due_date ? ` · Due ${relativeDate(assignment.due_date)}` : ' · Not completed'}</small></div><span className={`coach-training-status${completion?.completed_at ? ' returned' : ''}`}>{completion?.completed_at ? 'Complete' : 'Incomplete'}</span></li>;
                        })}</ul>
                        <p className="coach-consistency-note">Recent training is based on the most recent completed_at date; “Recently returned” means a completion in the last 30 days after a gap of at least 30 days.</p>
                      </>}
                </Card>
                <Card title="Recent activity" eyebrow="ATHLETE TIMELINE">
                  {currentAthleteRecentActivity.length === 0
                    ? <EmptyState title="No recorded activity" copy="Assignments, completions, messages, and assessment results will appear when recorded." />
                    : <ul className="coach-analytics-activity">{currentAthleteRecentActivity.map((activity) => <li key={activity.id}><i /><div><strong>{activity.label}</strong><small>{activity.kind}</small></div><time>{relativeDate(activity.date)}</time></li>)}</ul>}
                </Card>
                <Card title="Recent communication" eyebrow="COACH AND ATHLETE MESSAGES">
                  {currentAthleteMessages.length === 0
                    ? <EmptyState title="No messages yet" copy="Messages for this athlete will appear here." />
                    : currentAthleteMessages.map((message) => <article className="coach-report-message" key={message.id}><div className="coach-report-message-head"><strong>{message.sender_id === userId ? profile?.display_name || 'Coach' : athleteNames.get(message.sender_id) || currentAthlete.name}</strong><time>{relativeDate(message.created_at)}</time></div><p>{message.message}</p></article>)}
                </Card>
                <Card title="Assessment personal bests" eyebrow="VERIFIED RECORDS">
                  {assessmentPersonalBests.filter((event) => event.athleteId === athleteId).length === 0
                    ? <EmptyState title="No new personal records" copy="A personal best appears here when a result improves on every earlier result for that test." />
                    : assessmentPersonalBests.filter((event) => event.athleteId === athleteId).slice(0, 6).map((event) => <article className="coach-achievement" key={`${event.assessment.id}-${event.result.id}`}><div><strong>{event.assessment.name}</strong><small>{relativeDate(event.result.assessed_at)}</small></div><b>{formatAssessmentValue(event.result.value, event.result.measurement_unit)}</b></article>)}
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