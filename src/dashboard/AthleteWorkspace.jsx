import React, { useEffect, useRef, useState } from 'react';
import {
  Activity, CalendarDays, CheckCircle2, ClipboardCheck, Dumbbell,
  FileVideo, Gauge, LayoutDashboard, MessageSquare, User,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import {
  completeTrainingAssignment,
  createCoachFeedback,
  isTrainingSchemaUnavailable,
  loadAssignedMessagingCoaches,
  loadAthleteAssignments,
  loadAthleteFeedback,
} from '../lib/trainingData';
import { loadAthleteProfile, saveAthleteProfile } from '../lib/portalData';
import { Card, EmptyState, PageHeading } from './DashboardLayout';
import { ConversationThread } from './ConversationThread';
import { AssessmentProgress } from './AssessmentProgress';
import { summarizeAssessmentResults } from './AssessmentProgress';
import { loadAthleteAssessmentResults } from '../lib/assessmentData';
import './athlete-dashboard.css';

const athleteNavItems = [
  { label: 'Overview', path: '/athlete', icon: LayoutDashboard },
  { label: 'My Workouts', path: '/athlete/workouts', icon: Dumbbell },
  { label: 'My Program', path: '/athlete/program', icon: ClipboardCheck },
  { label: 'Performance', path: '/athlete/performance', icon: Gauge },
  { label: 'Assessments', path: '/athlete/assessments', icon: Activity },
  { label: 'Video Review', path: '/athlete/videos', icon: FileVideo },
  { label: 'Calendar', path: '/athlete/calendar', icon: CalendarDays },
  { label: 'Messages', path: '/athlete/messages', icon: MessageSquare },
  { label: 'My Profile', path: '/athlete/profile', icon: User },
];

const emptyValues = {
  primary_position: '',
  secondary_position: '',
  school: '',
  graduation_year: '',
  competition_level: '',
  training_goals: '',
};

const departments = [
  ['pitching', 'Pitching Development'],
  ['hitting', 'Hitting Development'],
  ['athletic_performance', 'Athletic Performance'],
];

function displayError(error, fallback) {
  if (error?.code === '42501') return 'Your account does not have permission for this action.';
  if (error?.code === '23505') return 'This item has already been completed.';
  return error?.message || fallback;
}

function completedRecord(assignment) {
  return Array.isArray(assignment.completion)
    ? assignment.completion[0] || null
    : assignment.completion || null;
}

function displayDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function displayDateTime(value) {
  if (!value) return '';
  return new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function displayAssessmentValue(value, unit) {
  const maximumFractionDigits = unit === 'reps' ? 0 : 3;
  return `${Number(value).toLocaleString(undefined, { maximumFractionDigits })} ${unit}`;
}

function StateMessage({ error, success }) {
  if (error) return <div className="portal-alert error" role="alert">{error}</div>;
  if (success) return <div className="portal-alert success" role="status">{success}</div>;
  return null;
}

function TrainingUnavailable() {
  return (
    <EmptyState
      title="Training records are unavailable"
      copy="Workout assignments and training history could not be loaded. Please try again or contact your coach."
    />
  );
}

function WorkoutList({ assignments, onComplete, completingId, emptyTitle = 'No workouts assigned', emptyCopy = 'Your coach has not assigned a workout yet.' }) {
  if (assignments.length === 0) {
    return <EmptyState title={emptyTitle} copy={emptyCopy} />;
  }

  return (
    <div className="portal-record-list">
      {assignments.map((assignment) => {
        const workout = assignment.workout;
        const completion = completedRecord(assignment);
        const exercises = [...(workout?.workout_exercises || [])]
          .sort((left, right) => left.position - right.position);

        return (
          <article className="portal-record" key={assignment.id}>
            <div className="portal-record-heading">
              <div>
                <span className="portal-eyebrow">{workout?.department?.replaceAll('_', ' ') || 'Training'}</span>
                <h3>{workout?.title || 'Assigned workout'}</h3>
                {assignment.due_date && <small>Due {assignment.due_date}</small>}
              </div>
              {completion
                ? <span className="portal-status complete"><CheckCircle2 /> Completed</span>
                : <button
                    className="primary-action"
                    onClick={() => onComplete(assignment)}
                    disabled={completingId === assignment.id}
                  >
                    {completingId === assignment.id ? 'Saving…' : 'Mark complete'}
                  </button>}
            </div>
            {workout?.description && <p className="portal-record-copy">{workout.description}</p>}
            {exercises.length > 0 && (
              <ol className="portal-exercise-list">
                {exercises.map((item) => (
                  <li key={item.id}>
                    <strong>{item.exercise?.name || 'Exercise'}</strong>
                    <span>{[item.sets && `${item.sets} sets`, item.reps, item.load_text].filter(Boolean).join(' · ')}</span>
                    {item.exercise?.instructions && <small>{item.exercise.instructions}</small>}
                  </li>
                ))}
              </ol>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function AthleteWorkspace({ path, navigate }) {
  const { user, profile: authProfile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [messagingCoaches, setMessagingCoaches] = useState([]);
  const [messagingAvailable, setMessagingAvailable] = useState(true);
  const [messagingError, setMessagingError] = useState('');
  const [assessmentResults, setAssessmentResults] = useState([]);
  const [assessmentResultsLoading, setAssessmentResultsLoading] = useState(false);
  const [assessmentResultsError, setAssessmentResultsError] = useState('');
  const [selectedCoachId, setSelectedCoachId] = useState('');
  const [messageDraft, setMessageDraft] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [trainingAvailable, setTrainingAvailable] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [completingId, setCompletingId] = useState(null);
  const [values, setValues] = useState(emptyValues);
  const messageSendingLock = useRef(false);
  const athleteId = user?.id;

  useEffect(() => {
    if (!athleteId) return undefined;
    let active = true;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const [profileRecord, trainingResult] = await Promise.all([
          loadAthleteProfile(athleteId),
          loadAthleteAssignments(athleteId),
        ]);
        if (!active) return;
        setProfile(profileRecord);
        setValues({
          ...emptyValues,
          ...Object.fromEntries(
            Object.keys(emptyValues).map((field) => [field, profileRecord?.[field] ?? '']),
          ),
          graduation_year: profileRecord?.graduation_year?.toString() || '',
        });
        setAssignments(trainingResult.assignments);
        setTrainingAvailable(trainingResult.available);
        const needsMessaging = path === '/athlete' || path === '/athlete/messages';
        if (needsMessaging) {
          try {
            const [feedbackResult, coaches] = await Promise.all([
              loadAthleteFeedback(athleteId),
              loadAssignedMessagingCoaches(),
            ]);
            if (!active) return;
            setFeedback(feedbackResult.feedback);
            setMessagingCoaches(coaches);
            setMessagingAvailable(feedbackResult.available);
            setMessagingError('');
            setSelectedCoachId((current) => coaches.some((coach) => coach.coach_id === current)
              ? current
              : coaches[0]?.coach_id || '');
          } catch (messageLoadError) {
            if (active) {
              setMessagingAvailable(false);
              setMessagingError(displayError(messageLoadError, 'Coach messages could not be loaded.'));
            }
          }
        }
      } catch (loadError) {
        if (active) {
          setTrainingAvailable(false);
          setError(displayError(loadError, 'Your portal data could not be loaded. Please try again.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [athleteId, path]);

  useEffect(() => {
    if (!athleteId || !['/athlete', '/athlete/performance', '/athlete/assessments'].includes(path)) {
      setAssessmentResults([]);
      setAssessmentResultsLoading(false);
      return undefined;
    }
    let active = true;
    setAssessmentResultsLoading(true);
    setAssessmentResultsError('');
    loadAthleteAssessmentResults(athleteId)
      .then((results) => active && setAssessmentResults(results))
      .catch((loadError) => active && setAssessmentResultsError(displayError(loadError, 'Assessment history could not be loaded. Please try again.')))
      .finally(() => active && setAssessmentResultsLoading(false));
    return () => { active = false; };
  }, [athleteId, path]);

  async function sendConversationMessage(event) {
    event.preventDefault();
    if (messageSendingLock.current || !selectedCoachId || !messageDraft.trim()) return;
    messageSendingLock.current = true;
    setSendingMessage(true);
    setError('');
    setSuccess('');
    try {
      const created = await createCoachFeedback({
        athlete_id: athleteId,
        coach_id: selectedCoachId,
        sender_id: athleteId,
        assignment_id: null,
        message: messageDraft.trim(),
      });
      setFeedback((current) => [...current, created]);
      setMessageDraft('');
      setSuccess('Message sent to your coach.');
    } catch (sendError) {
      setError(displayError(sendError, 'Your message could not be sent. Please try again.'));
    } finally {
      messageSendingLock.current = false;
      setSendingMessage(false);
    }
  }

  const setField = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setSuccess('');
    setError('');
  };

  async function saveProfile(event) {
    event.preventDefault();
    if (!athleteId) return;
    setSaving(true);
    setError('');
    setSuccess('');

    const graduationYear = values.graduation_year.trim();
    const payload = {
      ...values,
      graduation_year: graduationYear ? Number(graduationYear) : null,
    };

    try {
      const saved = await saveAthleteProfile(athleteId, payload, profile);
      setProfile(saved);
      setValues((current) => ({
        ...current,
        graduation_year: saved.graduation_year?.toString() || '',
      }));
      setSuccess('Profile saved. Your changes are stored in your account.');
    } catch (saveError) {
      setError(displayError(saveError, 'Your profile could not be saved. Please try again.'));
    } finally {
      setSaving(false);
    }
  }

  async function markComplete(assignment) {
    setCompletingId(assignment.id);
    setError('');
    setSuccess('');
    try {
      const completion = await completeTrainingAssignment(assignment.id, athleteId, '');
      setAssignments((current) => current.map((item) => (
        item.id === assignment.id ? { ...item, completion: [completion] } : item
      )));
      setSuccess('Workout completion saved to your training history.');
    } catch (completionError) {
      setError(displayError(completionError, 'Workout completion could not be saved. Please try again.'));
    } finally {
      setCompletingId(null);
    }
  }

  const athleteName = authProfile?.display_name?.trim()
    || authProfile?.name
    || user?.email
    || 'Athlete';
  const completedCount = assignments.filter(completedRecord).length;
  const assignedCount = assignments.length;
  const completionPercentage = assignedCount > 0 ? Math.round((completedCount / assignedCount) * 100) : null;
  const pendingAssignments = assignments.filter((assignment) => !completedRecord(assignment));
  const trainingStatus = assignedCount === 0
    ? 'No active plan'
    : pendingAssignments.length === 0
      ? 'All assigned workouts complete'
      : 'Training in progress';
  const assessmentSummaries = summarizeAssessmentResults(assessmentResults);
  const recentAssessmentRecords = assessmentResults.map((result) => ({
    id: `assessment-${result.id}`,
    title: result.assessment?.name || 'Assessment recorded',
    detail: displayAssessmentValue(result.value, result.measurement_unit),
    date: result.assessed_at,
    timestamp: new Date(`${result.assessed_at}T12:00:00`).getTime(),
    type: 'Assessment',
  }));
  const recentWorkoutRecords = assignments.flatMap((assignment) => {
    const completion = completedRecord(assignment);
    if (!completion?.completed_at) return [];
    return [{
      id: `workout-${assignment.id}`,
      title: assignment.workout?.title || 'Assigned workout',
      detail: 'Workout completed',
      date: completion.completed_at,
      timestamp: new Date(completion.completed_at).getTime(),
      type: 'Workout',
    }];
  });
  const recentActivities = [...recentWorkoutRecords, ...recentAssessmentRecords]
    .sort((left, right) => right.timestamp - left.timestamp)
    .slice(0, 5);
  const latestActivity = recentActivities[0];
  const latestCoachMessages = feedback
    .filter((message) => message.sender_id !== athleteId)
    .slice(-3)
    .reverse();
  const assignedCoachNames = messagingCoaches.map((coach) => coach.coach_name).filter(Boolean);
  const newPersonalRecords = assessmentSummaries.filter(({ assessment, history, latest }) => {
    if (history.length < 2) return false;
    const previousBest = history.slice(0, -1).reduce((best, result) => (
      assessment.higher_is_better
        ? Number(result.value) > Number(best.value) ? result : best
        : Number(result.value) < Number(best.value) ? result : best
    ));
    return assessment.higher_is_better
      ? Number(latest.value) > Number(previousBest.value)
      : Number(latest.value) < Number(previousBest.value);
  });
  const assessmentsToBuild = assessmentSummaries.filter(({ latest, personalBest }) => (
    Number(latest.value) !== Number(personalBest.value)
  ));
  const assessmentsWithRetests = assessmentSummaries.filter(({ history }) => history.length > 1);
  const pageTitle = path === '/athlete'
    ? `Welcome, ${athleteName.split(' ')[0]}`
    : ({
      '/athlete/workouts': 'My Workouts',
      '/athlete/program': 'Training Plan',
      '/athlete/performance': 'Performance Dashboard',
      '/athlete/assessments': 'Assessments',
      '/athlete/videos': 'Video Review',
      '/athlete/calendar': 'Training Calendar',
      '/athlete/messages': 'Coach Feedback',
      '/athlete/profile': 'My Profile',
    }[path] || 'Athlete Portal');

  return (
    <div className="portal-workspace">
      <PageHeading eyebrow="ATHLETE PORTAL" title={pageTitle} demo={false} />
      <StateMessage error={error} success={success} />
      {loading ? (
        <div className="portal-loading" role="status">Loading your account data…</div>
      ) : (
        <>
          {path === '/athlete' && <>
            <div className="athlete-dashboard">
              <section className="athlete-dashboard-hero">
                <div className="athlete-dashboard-identity">
                  <p className="athlete-dashboard-kicker">Athlete development</p>
                  <h2>{athleteName}</h2>
                  <p>{[
                    [profile?.primary_position, profile?.secondary_position].filter(Boolean).join(' / '),
                    profile?.school,
                    profile?.graduation_year ? `Class of ${profile.graduation_year}` : '',
                  ].filter(Boolean).join(' · ') || 'Complete your profile to add positions, school, and graduation year.'}</p>
                </div>
                <div className="athlete-dashboard-coach">
                  <span>Assigned coach{assignedCoachNames.length === 1 ? '' : 'es'}</span>
                  <strong>{messagingError ? 'Unavailable' : assignedCoachNames.length ? assignedCoachNames.join(', ') : 'Not assigned'}</strong>
                  <button type="button" onClick={() => navigate('/athlete/messages')}>Open coach messages</button>
                </div>
              </section>

              <div className="athlete-dashboard-stats">
                <div className="athlete-dashboard-stat"><span>Training status</span><strong>{trainingAvailable ? trainingStatus : 'Unavailable'}</strong><small>Based on your current workout assignments</small></div>
                <div className="athlete-dashboard-stat"><span>Assigned workouts</span><strong>{trainingAvailable ? assignedCount : '—'}</strong><small>Current assignments</small></div>
                <div className="athlete-dashboard-stat"><span>Completed workouts</span><strong>{trainingAvailable ? `${completedCount} / ${assignedCount}` : '—'}</strong><small>{completionPercentage === null ? 'No assigned workouts yet' : `${completionPercentage}% completion`}</small>{completionPercentage !== null && <div className="athlete-dashboard-progress" aria-label={`${completionPercentage}% workout completion`}><span style={{ width: `${completionPercentage}%` }} /></div>}</div>
                <div className="athlete-dashboard-stat"><span>Most recent activity</span><strong>{latestActivity?.title || 'No activity yet'}</strong><small>{latestActivity ? `${latestActivity.type} · ${displayDate(latestActivity.date)}` : 'Completed workouts and assessments appear here'}</small></div>
              </div>

              <div className="athlete-dashboard-main-grid">
                <Card title="Current workouts" eyebrow="YOUR TRAINING PLAN" action={<button className="card-link" onClick={() => navigate('/athlete/workouts')}>All workouts</button>}>
                  {!trainingAvailable
                    ? <TrainingUnavailable />
                    : <div className="athlete-dashboard-workout-list"><WorkoutList assignments={pendingAssignments.slice(0, 3)} onComplete={markComplete} completingId={completingId} emptyTitle={assignedCount ? 'All caught up' : 'No workouts assigned'} emptyCopy={assignedCount ? 'You have completed every workout currently assigned to you.' : 'Your coach has not assigned a workout yet.'} /></div>}
                </Card>

                <Card title="Coach communication" eyebrow="LATEST MESSAGES" action={<button className="card-link" onClick={() => navigate('/athlete/messages')}>Open Messages</button>}>
                  {messagingError
                    ? <div className="portal-alert error" role="alert">{messagingError}</div>
                    : latestCoachMessages.length === 0
                      ? <p className="athlete-dashboard-empty">{messagingAvailable ? 'No coach messages yet. Conversation updates will appear here.' : 'Coach messages are unavailable right now.'}</p>
                      : latestCoachMessages.map((message) => <article className="athlete-dashboard-message" key={message.id}>
                        <div className="athlete-dashboard-message-head"><strong>{messagingCoaches.find((coach) => coach.coach_id === message.coach_id)?.coach_name || 'Assigned coach'}</strong><time dateTime={message.created_at}>{displayDateTime(message.created_at)}</time></div>
                        <p>{message.message}</p>
                      </article>)}
                </Card>

                <Card title="Performance progress" eyebrow="ASSESSMENTS BY CATEGORY" className="athlete-dashboard-full" action={<button className="card-link" onClick={() => navigate('/athlete/performance')}>Assessment dashboard</button>}>
                  <AssessmentProgress results={assessmentResults} loading={assessmentResultsLoading} error={assessmentResultsError} />
                </Card>

                <Card title="Development summary" eyebrow="RECORDED PROGRESS">
                  <div className="athlete-dashboard-insights">
                    <div className="athlete-dashboard-insight"><span>Personal records</span><strong>{newPersonalRecords.length ? `${newPersonalRecords.length} new best${newPersonalRecords.length === 1 ? '' : 's'} in the latest assessments` : assessmentsWithRetests.length ? 'No new personal best in the latest retests' : assessmentSummaries.length ? 'Retest to establish a progress trend' : 'No assessment results recorded yet'}</strong></div>
                    <div className="athlete-dashboard-insight"><span>Areas to keep building</span><strong>{assessmentsToBuild.length ? `${assessmentsToBuild.length} latest result${assessmentsToBuild.length === 1 ? '' : 's'} not at personal best` : assessmentsWithRetests.length ? 'Latest retests match current personal bests' : 'More than one result is needed to compare progress'}</strong></div>
                    <div className="athlete-dashboard-insight"><span>Training consistency</span><strong>{completionPercentage === null ? 'No assigned workouts to measure yet' : `${completedCount} of ${assignedCount} assigned workouts completed`}</strong></div>
                    <div className="athlete-dashboard-insight"><span>Assessment history</span><strong>{assessmentResults.length ? `${assessmentResults.length} coach-recorded result${assessmentResults.length === 1 ? '' : 's'} across ${assessmentSummaries.length} test${assessmentSummaries.length === 1 ? '' : 's'}` : 'Your first recorded result will begin the trend'} </strong></div>
                  </div>
                  <button className="card-link" onClick={() => navigate('/athlete/profile')}>Review athlete profile</button>
                </Card>

                <Card title="Recent activity" eyebrow="TRAINING AND ASSESSMENTS" action={<button className="card-link" onClick={() => navigate('/athlete/performance')}>View progress</button>}>
                  {recentActivities.length === 0
                    ? <p className="athlete-dashboard-empty">Completed workouts and recorded assessments will appear here.</p>
                    : <ul className="athlete-dashboard-activity">{recentActivities.map((activity) => <li key={activity.id}><i /><div><strong>{activity.title}</strong><small>{activity.type} · {activity.detail}</small></div><time>{displayDate(activity.date)}</time></li>)}</ul>}
                </Card>
              </div>
            </div>
          </>}

          {path === '/athlete/workouts' && (
            <Card title="Assigned workouts" eyebrow="TRAINING">
              {trainingAvailable
                ? <WorkoutList assignments={assignments} onComplete={markComplete} completingId={completingId} />
                : <TrainingUnavailable />}
            </Card>
          )}

          {path === '/athlete/program' && (
            <div className="dashboard-grid metric-grid">
              {departments.map(([key, label]) => {
                const count = assignments.filter((item) => item.workout?.department === key).length;
                return <Card key={key} title={label} eyebrow="DEPARTMENT"><div className="portal-stat"><strong>{trainingAvailable ? count : '—'}</strong><span>{trainingAvailable ? 'assigned sessions' : 'not connected'}</span></div></Card>;
              })}
              <Card title="Assigned sessions" eyebrow="YOUR PLAN">
                {trainingAvailable
                  ? <WorkoutList assignments={assignments} onComplete={markComplete} completingId={completingId} />
                  : <TrainingUnavailable />}
              </Card>
            </div>
          )}

          {path === '/athlete/performance' && (
            <>
              <Card title="Assessment progress" eyebrow="MEASURED PERFORMANCE">
                <AssessmentProgress results={assessmentResults} loading={assessmentResultsLoading} error={assessmentResultsError} />
              </Card>
              <div className="dashboard-grid metric-grid">
                <Card title="Completed workouts" eyebrow="TRAINING HISTORY"><div className="portal-stat"><strong>{trainingAvailable ? completedCount : '—'}</strong><span>verified completions</span></div></Card>
                <Card title="Assigned workouts" eyebrow="CURRENT PLAN"><div className="portal-stat"><strong>{trainingAvailable ? assignments.length : '—'}</strong><span>total assignments</span></div></Card>
                {trainingAvailable
                  ? <Card title="Workout history" eyebrow="COMPLETIONS"><WorkoutList assignments={assignments.filter(completedRecord)} onComplete={markComplete} completingId={completingId} /></Card>
                  : <Card title="Workout history" eyebrow="COMPLETIONS"><TrainingUnavailable /></Card>}
              </div>
            </>
          )}

          {path === '/athlete/assessments' && (
            <Card title="Assessment history" eyebrow="COACH-RECORDED RESULTS">
              <AssessmentProgress results={assessmentResults} loading={assessmentResultsLoading} error={assessmentResultsError} />
            </Card>
          )}

          {path === '/athlete/profile' && (
            <div className="profile-layout">
              <aside className="profile-summary">
                <div className="profile-avatar">{athleteName.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</div>
                <h2>{athleteName}</h2>
                <p>{[profile?.primary_position, profile?.secondary_position].filter(Boolean).join(' · ') || 'Positions not set'}</p>
                <span>{profile?.school || 'School not set'}</span>
                {profile?.graduation_year && <div className="profile-tags"><small>Class of {profile.graduation_year}</small></div>}
              </aside>
              <Card title="Athlete Information" eyebrow="SAVED TO YOUR ACCOUNT" className="profile-form-card">
                <form className="profile-form" onSubmit={saveProfile}>
                  <label>Primary position<input value={values.primary_position} onChange={(event) => setField('primary_position', event.target.value)} maxLength="80" /></label>
                  <label>Secondary position<input value={values.secondary_position} onChange={(event) => setField('secondary_position', event.target.value)} maxLength="80" /></label>
                  <label>School<input value={values.school} onChange={(event) => setField('school', event.target.value)} maxLength="160" /></label>
                  <label>Graduation year<input type="number" min="2000" max="2100" value={values.graduation_year} onChange={(event) => setField('graduation_year', event.target.value)} /></label>
                  <label className="wide">Competition level<input value={values.competition_level} onChange={(event) => setField('competition_level', event.target.value)} maxLength="100" placeholder="High school, travel, college…" /></label>
                  <label className="wide">Training goals<textarea value={values.training_goals} onChange={(event) => setField('training_goals', event.target.value)} rows="4" maxLength="2000" /></label>
                  <div className="portal-form-actions wide"><button className="primary-action" type="submit" disabled={saving}>{saving ? 'Saving…' : profile ? 'Save changes' : 'Create athlete profile'}</button><small>Your account role and timestamps are managed by the system.</small></div>
                </form>
              </Card>
            </div>
          )}

          {path === '/athlete/messages' && (
            <Card title="Messages" eyebrow="YOUR COACHING TEAM">
              {!trainingAvailable
                ? <TrainingUnavailable />
                : messagingError
                  ? <div className="portal-alert error" role="alert">{messagingError}</div>
                : messagingCoaches.length === 0
                  ? <EmptyState title="No assigned coach" copy="Messaging is available after a coach is assigned to your account." />
                  : <>
                    {messagingCoaches.length > 1 && <label className="conversation-contact">Coach<select value={selectedCoachId} onChange={(event) => setSelectedCoachId(event.target.value)}>{messagingCoaches.map((coach) => <option key={coach.coach_id} value={coach.coach_id}>{coach.coach_name}</option>)}</select></label>}
                    <ConversationThread
                      messages={feedback.filter((message) => message.coach_id === selectedCoachId)}
                      currentUserId={athleteId}
                      senderName={(message) => message.sender_id === athleteId
                        ? athleteName
                        : messagingCoaches.find((coach) => coach.coach_id === message.sender_id)?.coach_name || 'Coach'}
                      value={messageDraft}
                      onChange={setMessageDraft}
                      onSubmit={sendConversationMessage}
                      sending={sendingMessage}
                      disabled={!selectedCoachId}
                      emptyTitle="Start a conversation"
                      emptyCopy="Send a message to your assigned coach. Earlier messages will stay here."
                    />
                  </>}
            </Card>
          )}

          {['/athlete/assessments', '/athlete/videos', '/athlete/calendar'].includes(path) && (
            <Card
              title={path === '/athlete/assessments' ? 'Assessments' : path === '/athlete/videos' ? 'Video review' : 'Training calendar'}
              eyebrow="NOT CONNECTED"
            >
              <EmptyState title="No records available" copy="This data type is not part of the current Supabase schema yet. No demonstration records are shown as real account data." />
            </Card>
          )}

          {!athleteNavItems.some((item) => item.path === path) && (
            <Card title="Page not found" eyebrow="ATHLETE PORTAL">
              <EmptyState title="This athlete page does not exist" copy="Choose a destination from the athlete navigation." />
            </Card>
          )}
        </>
      )}
    </div>
  );
}

export { athleteNavItems };