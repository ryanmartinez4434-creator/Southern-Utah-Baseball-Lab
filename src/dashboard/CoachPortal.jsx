import React, { useMemo, useState } from 'react';
import {
  Activity, CalendarDays, ClipboardCheck, Dumbbell, FileVideo, LayoutDashboard,
  Library, MessageSquare, Plus, Search, Settings, StickyNote, Users, Weight,
  ChevronRight, CheckCircle2
} from 'lucide-react';
import { Card, EmptyState, PageHeading } from './DashboardLayout';
import { demoAthlete, demoExercises, demoRoster } from './demoData';
import { supabaseConfigured } from '../lib/supabase';

export const coachNavItems = [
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

export function CoachOverview({ navigate }) {
  return <>
    <PageHeading eyebrow="COACH PORTAL" title="Daily Overview" action={<button className="primary-action" onClick={() => navigate('/coach/athletes')}><Users /> View roster</button>} />
    <div className="coach-stat-grid">
      <Card title="Active Athletes" eyebrow="ROSTER"><div className="stat-number"><strong>{demoRoster.length}</strong><span>Demonstration roster</span></div></Card>
      <Card title="Needing Attention" eyebrow="WATCH LIST"><div className="stat-number"><strong>{demoRoster.filter(a=>a.attention).length}</strong><span>Review indicated</span></div></Card>
      <Card title="Pending Videos" eyebrow="REVIEWS"><div className="stat-number"><strong>—</strong><span>No videos submitted</span></div></Card>
      <Card title="Upcoming Assessments" eyebrow="CALENDAR"><div className="stat-number"><strong>—</strong><span>No schedule data</span></div></Card>
    </div>
    <div className="dashboard-grid coach-grid-main">
      <Card title="Roster Activity" eyebrow="RECENT" className="wide-card"><div className="roster-mini-list">{demoRoster.map((athlete)=><button key={athlete.id} onClick={()=>navigate(`/coach/athletes/${athlete.id}`)}><div className="avatar small">{athlete.initials}</div><div><strong>{athlete.name}</strong><small>{athlete.program}</small></div><span className={athlete.attention?'status-pill amber':'status-pill green'}>{athlete.attention?'Review':'Active'}</span><ChevronRight /></button>)}</div></Card>
      <Card title="Needs Attention" eyebrow="WORKLOAD & RECOVERY"><EmptyState title="No live alerts" copy="Real athlete alerts will appear here after workload and check-in data are connected." /></Card>
      <Card title="Upcoming Assessments" eyebrow="CALENDAR"><EmptyState title="No assessments scheduled" copy="Add an assessment date from an athlete profile." /></Card>
      <Card title="Recent Notes & Messages" eyebrow="ACTIVITY"><EmptyState title="No recent activity" copy="Coach notes and athlete messages will appear here." /></Card>
    </div>
  </>;
}

export function CoachRoster({ navigate }) {
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => demoRoster.filter((a) => `${a.name} ${a.school} ${a.positions}`.toLowerCase().includes(search.toLowerCase())), [search]);
  return <><PageHeading eyebrow="ATHLETE ROSTER" title="Athletes" action={<button className="primary-action"><Plus /> Add athlete</button>} />
    <div className="roster-toolbar"><div className="input-with-icon"><Search /><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search athlete, school, or position" /></div><select aria-label="Filter training tier"><option>All training tiers</option><option>Foundation</option><option>Development</option><option>Elite</option></select></div>
    <Card title={`${filtered.length} athletes`} eyebrow="DEMONSTRATION ROSTER" className="roster-card"><div className="roster-table"><div className="roster-table-head"><span>Athlete</span><span>School / Grad</span><span>Position</span><span>Program</span><span>Status</span><span /></div>{filtered.map((athlete)=><button className="roster-table-row" key={athlete.id} onClick={()=>navigate(`/coach/athletes/${athlete.id}`)}><span><div className="avatar">{athlete.initials}</div><div><strong>{athlete.name}</strong><small>{athlete.tier} · Coach {athlete.coach}</small></div></span><span><strong>{athlete.school}</strong><small>Class of {athlete.graduationYear}</small></span><span>{athlete.positions}</span><span>{athlete.program}</span><span className={athlete.attention?'status-pill amber':'status-pill green'}>{athlete.status}</span><ChevronRight /></button>)}</div></Card>
  </>;
}

export function AthleteProfile({ athleteId, navigate }) {
  const athlete = demoRoster.find((item)=>item.id===Number(athleteId)) || demoRoster[0];
  const [tab, setTab] = useState('Overview');
  const tabs = ['Overview','Personal','Goals','Program','Workouts','Performance','Assessments','Throwing','Hitting','Videos','Notes','Messages'];
  return <>
    <PageHeading eyebrow="ATHLETE PROFILE" title={athlete.name} action={<><button className="secondary-action" onClick={()=>navigate('/coach/athletes')}>Back to roster</button><button className="primary-action">Assign program</button></>} />
    <div className="athlete-profile-header"><div className="profile-avatar large">{athlete.initials}</div><div><h2>{athlete.name}</h2><p>{athlete.positions} · Class of {athlete.graduationYear}</p><small>{athlete.school}</small></div><div className="profile-header-meta"><div><span>Tier</span><strong>{athlete.tier}</strong></div><div><span>Coach</span><strong>{athlete.coach}</strong></div><div><span>Status</span><strong>{athlete.status}</strong></div></div></div>
    <div className="profile-tabs">{tabs.map((item)=><button key={item} className={tab===item?'active':''} onClick={()=>setTab(item)}>{item}</button>)}</div>
    {tab === 'Overview' ? <div className="dashboard-grid athlete-detail-grid"><Card title="Current Program" eyebrow="ASSIGNED"><strong className="detail-main">{athlete.program}</strong><p>{athlete.attention?'Requires coach review':'Development status appears here'}</p></Card><Card title="Recent Workouts" eyebrow="TRAINING"><EmptyState title="No recorded workout history" copy="Actual completed sessions and set logs will appear here." /></Card><Card title="Performance" eyebrow="MEASUREMENTS"><EmptyState title="No metrics recorded" copy="Coach assessments and athlete measurements will appear here." /></Card><Card title="Coach Notes" eyebrow="PRIVATE"><EmptyState title="No coach notes" copy="Create notes from this athlete profile." /></Card></div> : <Card title={tab} eyebrow="ATHLETE DETAIL"><EmptyState title={`${tab} data is not available`} copy="This section is ready for Supabase records once the athlete database is connected." /></Card>}
  </>;
}

export function CoachPrograms() {
  const [programName,setProgramName]=useState('');
  return <><PageHeading eyebrow="PROGRAM MANAGEMENT" title="Training Programs" action={<button className="primary-action"><Plus /> New program</button>} />
    <div className="program-builder-grid"><Card title="Program Library" eyebrow="ACTIVE"><div className="program-library"><button><span>01</span><div><strong>High School Edition</strong><small>12 weeks · 5 training days</small></div><ChevronRight /></button><button><span>02</span><div><strong>Pitching Development</strong><small>Individual throwing plan</small></div><ChevronRight /></button></div></Card><Card title="Create Program" eyebrow="QUICK SETUP"><div className="builder-form"><label>Program name<input value={programName} onChange={(e)=>setProgramName(e.target.value)} placeholder="e.g. 12-Week Development" /></label><label>Training phase<select><option>Foundation</option><option>Development</option><option>Performance</option></select></label><label>Duration<select><option>12 weeks</option><option>8 weeks</option><option>4 weeks</option></select></label><button className="primary-action">Create structure</button></div></Card></div>
  </>;
}

export function WorkoutBuilder() {
  const [sets,setSets]=useState(3);
  const [selected,setSelected]=useState(demoExercises[0]);
  return <><PageHeading eyebrow="WORKOUT BUILDER" title="Build Training Session" action={<><button className="secondary-action">Save draft</button><button className="primary-action">Publish workout</button></>} />
    <div className="workout-builder-layout"><Card title="Workout Details" eyebrow="MONDAY"><div className="builder-form"><label>Workout title<input defaultValue="Acceleration + Lower-Body Strength" /></label><label>Training phase<select><option>Foundation</option><option>Development</option><option>Performance</option></select></label><label>Estimated duration<select><option>60–75 minutes</option><option>45–60 minutes</option><option>30–45 minutes</option></select></label></div></Card><Card title="Exercise Sequence" eyebrow="SELECTED EXERCISES" className="exercise-sequence"><div className="sequence-row"><span>01</span><strong>{selected.name}</strong><small>{selected.prescription}</small><button>Remove</button></div><button className="add-exercise-button"><Plus /> Add exercise from library</button></Card><Card title="Prescription" eyebrow={selected.category.toUpperCase()}><div className="prescription-grid"><label>Sets<input type="number" value={sets} onChange={(e)=>setSets(e.target.value)} /></label><label>Reps<input defaultValue="8" /></label><label>Rest<input defaultValue="90 sec" /></label><label className="wide">Instructions<textarea defaultValue={selected.detail ? 'Controlled tempo. Stop with at least 2–3 quality repetitions remaining.' : ''} rows="4" /></label></div></Card></div>
  </>;
}

export function ExerciseLibrary() {
  const [query,setQuery]=useState('');
  const [category,setCategory]=useState('All');
  const exercises=demoExercises.filter((e)=>(category==='All'||e.category===category)&&e.name.toLowerCase().includes(query.toLowerCase()));
  return <><PageHeading eyebrow="EXERCISE LIBRARY" title="Exercises" action={<button className="primary-action"><Plus /> Add exercise</button>} />
    <div className="roster-toolbar"><div className="input-with-icon"><Search /><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Search exercise library" /></div><select value={category} onChange={(e)=>setCategory(e.target.value)}><option>All</option>{['Strength','Speed','Power','Mobility','Arm Care','Baseball Movement','Recovery'].map(c=><option key={c}>{c}</option>)}</select></div>
    <div className="exercise-library-grid">{exercises.map((exercise)=><Card key={exercise.id} title={exercise.name} eyebrow={exercise.category.toUpperCase()}><div className="library-detail"><span>{exercise.equipment}</span><strong>{exercise.detail}</strong></div><button className="card-link">Select exercise <ChevronRight /></button></Card>)}</div>
  </>;
}

export function CoachAssessments() {
  return <><PageHeading eyebrow="PERFORMANCE & ASSESSMENTS" title="Athlete Development" action={<button className="primary-action"><Plus /> Record assessment</button>} />
    <div className="assessment-summary"><Card title="Throwing Velocity" eyebrow="PITCHING"><EmptyState title="No recorded results" copy="Velocity records will appear after assessments are entered." /></Card><Card title="Mobility & Movement" eyebrow="ASSESSMENTS"><EmptyState title="No assessments recorded" copy="Create athlete assessments and compare results over time." /></Card><Card title="Strength & Power" eyebrow="PERFORMANCE"><EmptyState title="No measurements" copy="Record strength, sprint, or jump measurements when they occur." /></Card></div>
  </>;
}

export function CoachVideos() {
  return <><PageHeading eyebrow="VIDEO REVIEWS" title="Pending Video Reviews" />
    <Card title="Submission Queue" eyebrow="COACH REVIEW"><EmptyState title="No pending videos" copy="Athlete pitching, hitting, and movement submissions will appear here." /></Card>
  </>;
}

export function CoachWorkload() {
  return <><PageHeading eyebrow="WORKLOAD MONITORING" title="Athlete Workload" />
    <Card title="Current Workload" eyebrow="REQUIRES DATABASE DATA"><EmptyState title="No workload data" copy="Throwing counts, sessions, soreness, and baseball activity will appear when check-in and workload records are connected." /></Card>
  </>;
}

export function CoachMessages() {
  return <><PageHeading eyebrow="MESSAGES" title="Athlete Communication" />
    <Card title="Inbox" eyebrow="ASSIGNED ATHLETES"><EmptyState title="No conversations" copy="Secure athlete messaging requires authentication and database configuration." /></Card>
  </>;
}

export function CoachNotes() {
  const [note,setNote] = useState('');
  return <><PageHeading eyebrow="COACH NOTES" title="Private Notes" />
    <Card title="Add Athlete Note" eyebrow="PRIVATE"><div className="builder-form"><label>Athlete<select><option>{demoAthlete.name}</option>{demoRoster.slice(1).map(a=><option key={a.id}>{a.name}</option>)}</select></label><label>Note<textarea value={note} onChange={(e)=>setNote(e.target.value)} rows="5" placeholder="Record a private coaching observation" /></label><button className="primary-action" disabled={!note}>Save note</button></div></Card>
  </>;
}

export function CoachSettings() {
  return <><PageHeading eyebrow="SETTINGS" title="Coach Preferences" />
    <Card title="Account & Workspace" eyebrow="CONFIGURATION"><div className="settings-list"><div><strong>Role</strong><span>Coach</span></div><div><strong>Supabase</strong><span>{supabaseConfigured ? 'Connected' : 'Not configured'}</span></div><div><strong>Notification preferences</strong><span>Not configured</span></div></div></Card>
  </>;
}
