import React, { useState } from 'react';
import {
  Activity, CalendarDays, CheckCircle2, ChevronRight, ClipboardCheck, Dumbbell,
  FileVideo, Gauge, LayoutDashboard, MessageSquare, Play, Plus, Target, Trophy, Upload, User
} from 'lucide-react';
import { Card, EmptyState, PageHeading } from './DashboardLayout';
import { DEMO_LABEL, demoAthlete, demoWorkout } from './demoData';

export const athleteNavItems = [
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

const schedule = [
  ['MON', 'Acceleration + Lower-Body', 'Today'], ['TUE', 'Upper-Body + Rotational Power', 'Tomorrow'],
  ['WED', 'Recovery + Mobility', 'Wednesday'], ['THU', 'Speed + Lower-Body Power', 'Thursday'],
  ['FRI', 'Baseball Movement + Upper-Body', 'Friday'],
];

export function AthleteOverview({ navigate }) {
  return <>
    <PageHeading eyebrow="ATHLETE PORTAL" title={`Welcome back, ${demoAthlete.name.split(' ')[0]}`} />
    <div className="athlete-welcome-strip">
      <div><p>Current program</p><strong>{demoAthlete.program}</strong><span>{demoAthlete.phase} · {demoAthlete.week}</span></div>
      <div><p>Assigned coach</p><strong>{demoAthlete.coach}</strong><span>Development pathway</span></div>
      <div><p>Next assessment</p><strong>Not scheduled</strong><span>Coach will add the date</span></div>
    </div>

    <div className="dashboard-grid athlete-grid-main">
      <Card title="Today's Workout" eyebrow="MONDAY · ACCELERATION" className="today-card" action={<span className="status-pill blue">Today</span>}>
        <div className="workout-title-row"><div className="workout-icon"><Dumbbell /></div><div><h3>{demoWorkout.title}</h3><p>{demoWorkout.duration} · {demoWorkout.exercises.length} exercises</p></div></div>
        <div className="exercise-preview">{demoWorkout.exercises.map((exercise, i) => <div key={exercise.id}><span>{i + 1}</span><div><strong>{exercise.name}</strong><small>{exercise.prescription}</small></div><ChevronRight /></div>)}</div>
        <button className="primary-action" onClick={() => navigate('/athlete/workouts')}><Play /> Start workout</button>
      </Card>

      <Card title="Weekly Progress" eyebrow="THIS WEEK">
        <div className="compliance-ring" style={{ '--progress': '75%' }}><div><strong>75%</strong><span>compliance</span></div></div>
        <div className="progress-stats"><div><strong>3</strong><span>Completed</span></div><div><strong>1</strong><span>Remaining</span></div><div><strong>1</strong><span>Recovery</span></div></div>
      </Card>

      <Card title="Arm Care" eyebrow="DAILY TRACKING">
        <div className="arm-care-status"><div><strong>Not complete</strong><span>Today's arm-care routine</span></div><button onClick={() => navigate('/athlete/workouts')}>Open</button></div>
        <div className="streak-row"><span>Current streak</span><strong>—</strong></div>
      </Card>

      <Card title="Performance" eyebrow="AVAILABLE METRICS">
        <div className="metric-list">
          <div><span>Throwing velocity</span><strong>—</strong><small>No recorded result</small></div>
          <div><span>Mobility</span><strong>—</strong><small>Assessment not scheduled</small></div>
          <div><span>Sprint</span><strong>—</strong><small>No recorded result</small></div>
        </div>
        <button className="card-link" onClick={() => navigate('/athlete/performance')}>View performance <ChevronRight /></button>
      </Card>

      <Card title="Upcoming" eyebrow="NEXT 7 DAYS" className="schedule-card">
        {schedule.map(([day, title, timing]) => <div className="schedule-row" key={day}><span>{day}</span><div><strong>{title}</strong><small>{timing}</small></div></div>)}
      </Card>

      <Card title="Coach Feedback" eyebrow="LATEST">
        <EmptyState title="No feedback yet" copy="Coach feedback and outstanding reviews will appear here after you submit work or videos." />
      </Card>
    </div>
  </>;
}

export function AthleteWorkouts({ navigate }) {
  const [active, setActive] = useState(0);
  const [completed, setCompleted] = useState([]);
  const [saved, setSaved] = useState(false);
  const exercise = demoWorkout.exercises[active];
  const toggleComplete = (id) => setCompleted((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id]);

  return <>
    <PageHeading eyebrow="MY WORKOUTS" title="Assigned Workout" action={<button className="secondary-action" onClick={() => navigate('/athlete/program')}>View full program</button>} />
    <div className="workout-layout">
      <aside className="workout-exercise-nav">
        <p>WORKOUT EXERCISES</p>
        {demoWorkout.exercises.map((item, i) => <button key={item.id} className={active === i ? 'active' : ''} onClick={() => setActive(i)}><span>{i + 1}</span><div><strong>{item.name}</strong><small>{item.prescription}</small></div>{completed.includes(item.id) && <CheckCircle2 />}</button>)}
      </aside>
      <section className="workout-player">
        <div className="workout-player-top"><span>{exercise.category}</span><strong>{active + 1} / {demoWorkout.exercises.length}</strong></div>
        <div className="exercise-hero"><div><p>EXERCISE</p><h2>{exercise.name}</h2><span>{exercise.prescription}</span></div><div className="exercise-media"><Dumbbell /><small>Demonstration video not uploaded</small></div></div>
        <div className="coaching-cues"><strong>COACHING CUE</strong><p>{exercise.cue}</p><div><span>Rest</span><strong>{exercise.rest}</strong></div></div>
        <div className="set-log">
          <div className="set-log-heading"><strong>Set log</strong><button onClick={() => toggleComplete(exercise.id)} className={completed.includes(exercise.id) ? 'complete-button done' : 'complete-button'}><CheckCircle2 /> {completed.includes(exercise.id) ? 'Completed' : 'Mark complete'}</button></div>
          {[1, 2, 3].map((set) => <div className="set-row" key={set}><span>Set {set}</span><label>Weight<input type="number" min="0" placeholder="—" /></label><label>Reps<input type="number" min="0" placeholder="—" /></label><label>RPE<select defaultValue=""><option value="" disabled>—</option>{[6,7,8,9,10].map((rpe)=><option key={rpe}>{rpe}</option>)}</select></label></div>)}
        </div>
        <label className="workout-note">Exercise notes<textarea rows="3" placeholder="Add a short note for your coach" /></label>
        <div className="workout-player-actions"><button className="secondary-action" disabled={active === 0} onClick={() => setActive(active - 1)}>Previous</button>{active < demoWorkout.exercises.length - 1 ? <button className="primary-action" onClick={() => setActive(active + 1)}>Next exercise <ChevronRight /></button> : <button className="primary-action" onClick={() => setSaved(true)}>Finish workout</button>}</div>
        {saved && <div className="save-confirmation"><CheckCircle2 /> Workout completion is ready to save. Database persistence is not connected.</div>}
      </section>
    </div>
  </>;
}

export function AthleteProgram() {
  const days = [
    ['MON', 'Acceleration + Lower-Body', 'Completed'], ['TUE', 'Upper-Body + Rotational Power', 'Upcoming'],
    ['WED', 'Recovery + Mobility', 'Upcoming'], ['THU', 'Speed + Lower-Body Power', 'Upcoming'],
    ['FRI', 'Baseball Movement + Upper-Body', 'Upcoming'], ['SAT', 'Optional Recovery', 'Optional'], ['SUN', 'Rest', 'Rest'],
  ];
  return <><PageHeading eyebrow="MY PROGRAM" title="High School Edition" action={<button className="secondary-action">Week 3 of 12</button>} />
    <div className="phase-track"><div className="active"><strong>1</strong><span>Foundation</span><small>Weeks 1–4</small></div><div><strong>2</strong><span>Development</span><small>Weeks 5–8</small></div><div><strong>3</strong><span>Performance</span><small>Weeks 9–12</small></div></div>
    <Card title="Weekly Schedule" eyebrow="WEEK 3 · FOUNDATION"><div className="program-week">{days.map(([day,title,status])=> <div key={day} className={status === 'Completed' ? 'complete' : ''}><span>{day}</span><strong>{title}</strong><small>{status}</small></div>)}</div></Card>
  </>;
}

export function AthletePerformance() {
  return <><PageHeading eyebrow="PERFORMANCE" title="My Performance" />
    <div className="dashboard-grid metric-grid">
      {[['Throwing Velocity','Fastball','—','No result recorded'],['Exit Velocity','Hitting','—','No result recorded'],['Bat Speed','Hitting','—','No result recorded'],['10-Yard Sprint','Speed','—','No result recorded'],['Jump','Power','—','No result recorded'],['Strength','Lower Body','—','No result recorded']].map(([title,focus,value,copy])=><Card key={title} title={title} eyebrow={focus.toUpperCase()}><div className="metric-value"><strong>{value}</strong><span>{copy}</span></div></Card>)}
    </div>
    <Card title="Progress History" eyebrow="ASSESSMENT RECORDS"><EmptyState title="No performance history" copy="Completed assessments and recorded baseball measurements will appear here." /></Card>
  </>;
}

export function AthleteAssessments() {
  return <><PageHeading eyebrow="ASSESSMENTS" title="Athlete Assessments" />
    <div className="assessment-summary"><Card title="Upcoming" eyebrow="SCHEDULE"><EmptyState title="No assessment scheduled" copy="Your coach will assign assessments or mobility checks when appropriate." /></Card><Card title="Completed" eyebrow="HISTORY"><EmptyState title="No assessments recorded" copy="Assessment results and progress comparisons require a coach to record or review them." /></Card></div>
  </>;
}

export function AthleteVideos() {
  const [submitted, setSubmitted] = useState(false);
  return <><PageHeading eyebrow="VIDEO REVIEW" title="Video Submissions" action={<button className="primary-action" onClick={() => setSubmitted(true)}><Upload /> Submit video</button>} />
    {submitted && <div className="save-confirmation"><FileVideo /> Submission interface is ready. Upload storage is not connected.</div>}
    <Card title="My Submissions" eyebrow="COACH REVIEW"><EmptyState title="No videos submitted" copy="Submit pitching, hitting, or movement video for a coach to review." action={<button className="secondary-action" onClick={() => setSubmitted(true)}>Choose video</button>} /></Card>
  </>;
}

export function AthleteCalendar() {
  return <><PageHeading eyebrow="CALENDAR" title="Training Calendar" />
    <Card title="December" eyebrow="DEMO CALENDAR"><div className="calendar-list">{schedule.map(([day,title,timing])=> <div key={day}><span>{day}</span><strong>{title}</strong><small>{timing}</small></div>)}</div></Card>
  </>;
}

export function AthleteMessages() {
  return <><PageHeading eyebrow="MESSAGES" title="Coach Communication" />
    <Card title="Conversation" eyebrow="ASSIGNED COACH"><EmptyState title="No messages yet" copy="Communication with your assigned coach will appear here when messaging is connected." /></Card>
  </>;
}

export function AthleteProfile() {
  return <><PageHeading eyebrow="MY PROFILE" title="Athlete Profile" action={<button className="primary-action">Save changes</button>} />
    <div className="profile-layout"><aside className="profile-summary"><div className="profile-avatar">NM</div><h2>{demoAthlete.name}</h2><p>{demoAthlete.positions.join(' · ')}</p><span>{demoAthlete.school}</span><div className="profile-tags"><small>Class of {demoAthlete.graduationYear}</small><small>{demoAthlete.tier}</small></div></aside>
      <Card title="Personal Information" eyebrow="PROFILE DETAILS" className="profile-form-card"><div className="profile-form"><label>Full name<input defaultValue={demoAthlete.name} /></label><label>School<input defaultValue={demoAthlete.school} /></label><label>Graduation year<input defaultValue={demoAthlete.graduationYear} /></label><label>Primary position<select defaultValue="Pitcher"><option>Pitcher</option><option>Catcher</option><option>Infield</option><option>Outfield</option></select></label><label className="wide">Training goals<textarea defaultValue={demoAthlete.goals} rows="4" /></label><label className="wide">Training focus<textarea placeholder="Pitching, hitting, strength, or movement focus" rows="3" /></label></div></Card>
    </div>
  </>;
}
