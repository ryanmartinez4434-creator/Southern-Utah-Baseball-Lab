import React, { useEffect, useState } from 'react';
import { ArrowRight, ChevronRight, Dumbbell, Gauge, Menu, ShieldCheck, Target, X } from 'lucide-react';
import { DashboardLayout } from './dashboard/DashboardLayout';
import { athleteNavItems, AthleteAssessments, AthleteCalendar, AthleteMessages, AthleteOverview, AthletePerformance, AthleteProgram, AthleteProfile, AthleteVideos, AthleteWorkouts } from './dashboard/AthletePortal';
import { CoachAssessments, CoachMessages, CoachNotes, CoachOverview, CoachPrograms, CoachRoster, CoachSettings, CoachVideos, CoachWorkload, ExerciseLibrary, WorkoutBuilder, AthleteProfile as CoachAthleteProfile, coachNavItems } from './dashboard/CoachPortal';
import LoginPage from './auth/LoginPage';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { useAuth } from './auth/AuthContext';

const navItems = [
  { label: 'About', path: '/about' },
  { label: 'Programs', path: '/programs' },
  { label: 'Pricing', path: '/pricing' },
  { label: 'Application', path: '/apply' },
  { label: 'Contact', path: '/contact' },
];

function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const navigate = (next) => {
    window.history.pushState({}, '', next);
    setPath(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  return [path, navigate];
}

function Header({ navigate, path }) {
  const [open, setOpen] = useState(false);
  const go = (next) => { setOpen(false); navigate(next); };
  return (
    <header className="site-header">
      <button className="brand" onClick={() => go('/')} aria-label="Southern Utah Baseball Lab home">
        <img className="brand-logo" src="/su-baseball-lab-logo-dark.svg" alt="Southern Utah Baseball Lab" />
      </button>
      <nav className={open ? 'nav open' : 'nav'} aria-label="Primary navigation">
        {navItems.map((item) => <button key={item.path} className={path === item.path ? 'active' : ''} onClick={() => go(item.path)}>{item.label}</button>)}
        <button className="nav-login" onClick={() => go('/login')}>Login</button>
      </nav>
      <button className="menu-button" onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'}>{open ? <X /> : <Menu />}</button>
    </header>
  );
}

function Footer({ navigate }) {
  return (
    <footer>
      <div className="footer-grid">
        <div>
          <div className="brand brand-footer"><img className="brand-logo footer-logo" src="/su-baseball-lab-logo-dark.svg" alt="Southern Utah Baseball Lab" /></div>
          <p>Individualized baseball development built with purpose, accountability, and time.</p>
        </div>
        <div><p className="footer-label">Explore</p>{navItems.slice(0, 4).map((item) => <button key={item.path} onClick={() => navigate(item.path)}>{item.label}</button>)}</div>
        <div><p className="footer-label">Contact</p><button onClick={() => navigate('/contact')}>Send a message</button><button onClick={() => navigate('/apply')}>Athlete application</button></div>
        <div><p className="footer-label">Tagline</p><strong className="footer-tagline">BUILT OVER TIME.</strong></div>
      </div>
      <div className="footer-bottom"><span>© {new Date().getFullYear()} Southern Utah Baseball Lab</span><span>Southern Utah, USA</span></div>
    </footer>
  );
}

const pillars = [
  { icon: Dumbbell, number: '01', title: 'Athletic Development', copy: 'Build strength, speed, movement quality, and durability through progressive, measurable training.' },
  { icon: Target, number: '02', title: 'Pitching Development', copy: 'Individualized throwing plans that respect workload, mechanics, recovery, and long-term arm health.' },
  { icon: Gauge, number: '03', title: 'Hitting Development', copy: 'Develop movement, swing decisions, bat control, and repeatable intent through intentional practice.' },
];

function Home({ navigate }) {
  return <>
    <section className="hero">
      <div className="hero-grid" />
      <div className="hero-content">
        <p className="eyebrow"><span />Southern Utah Baseball Lab</p>
        <h1>THE WORK<br /><em>BEFORE THE</em><br />RESULT.</h1>
        <p className="hero-lede">High school athletes develop strength, skill, and confidence through a complete system built for the demands of baseball.</p>
        <div className="hero-actions"><button className="button primary" onClick={() => navigate('/apply')}>Apply for training <ArrowRight /></button><button className="button text" onClick={() => navigate('/programs')}>Explore programs <ChevronRight /></button></div>
      </div>
      <div className="hero-statement"><span>BUILT</span><strong>OVER</strong><span>TIME.</span></div>
    </section>

    <section className="intro section">
      <div><p className="section-kicker">THE STANDARD</p><h2>One athlete.<br />One standard.<br /><em>One process.</em></h2></div>
      <div className="intro-copy"><p>Southern Utah Baseball Lab develops the complete baseball athlete—not just one skill at isolated workouts.</p><p>Strength, movement, pitching, hitting, recovery, and preparation are connected into a system that athletes and coaches can follow with clarity.</p><button className="button text dark" onClick={() => navigate('/about')}>Our approach <ChevronRight /></button></div>
    </section>

    <section className="pillars section">
      <p className="section-kicker light">WHAT WE DEVELOP</p>
      <div className="pillar-grid">{pillars.map(({ icon: Icon, number, title, copy }) => <article key={title}><div className="pillar-top"><Icon /><span>{number}</span></div><h3>{title}</h3><p>{copy}</p><button onClick={() => navigate('/programs')} aria-label={`View ${title}`}>Learn more <ArrowRight /></button></article>)}</div>
    </section>

    <section className="program-feature section">
      <div className="feature-panel"><div className="feature-lines" /><span>12-WEEK</span><strong>HIGH SCHOOL<br />EDITION</strong><small>Foundation · Development · Performance</small></div>
      <div className="feature-copy"><p className="section-kicker">THE FOUNDATION</p><h2>A complete 12-week<br />development plan.</h2><p>Five structured training days, progressive blocks, and adaptable coaching instructions—designed to support the athlete both in and out of season.</p><ul><li>Acceleration and lower-body strength</li><li>Upper-body strength and rotational power</li><li>Speed exposure and lower-body power</li><li>Baseball movement and recovery</li></ul><button className="button dark-button" onClick={() => navigate('/pricing')}>View membership options <ArrowRight /></button></div>
    </section>

    <section className="philosophy">
      <div><p className="section-kicker light">COACHING PHILOSOPHY</p><h2>Earn the right<br />to progress.</h2></div>
      <div className="philosophy-copy"><ShieldCheck /><p>Movement competency comes before progression. Training volume respects baseball workload. Coaches adjust the plan rather than forcing athletes through it.</p><button className="button text light-button" onClick={() => navigate('/about')}>Read our philosophy <ChevronRight /></button></div>
    </section>

    <section className="cta section"><p className="section-kicker">START THE PROCESS</p><h2>READY TO BUILD?</h2><p>Tell us about the athlete, goals, training history, and preferred coaching format.</p><button className="button primary" onClick={() => navigate('/apply')}>Apply for training <ArrowRight /></button></section>
  </>;
}

function PageHeader({ kicker, title, copy }) {
  return <section className="page-header"><p className="section-kicker light">{kicker}</p><h1>{title}</h1>{copy && <p>{copy}</p>}</section>;
}

function About() {
  return <>
    <PageHeader kicker="ABOUT THE LAB" title="Development is a process." copy="Built in Southern Utah for athletes who are willing to invest in the work." />
    <section className="split-section section"><div><p className="section-kicker">OUR MISSION</p><h2>Develop complete,<br /><em>durable athletes.</em></h2></div><div className="long-copy"><p>Southern Utah Baseball Lab exists to give athletes a clear, coach-led path to improve at the speed their body and baseball workload allow.</p><p>We combine strength and conditioning, movement development, pitching or hitting work, and weekly accountability into a system that is serious about progress but realistic about the demands of being a high school athlete.</p></div></section>
    <section className="values"><div><span>01</span><h3>Competency first</h3><p>Progress is earned through quality movement, technical control, and consistent execution.</p></div><div><span>02</span><h3>Individualize the plan</h3><p>Age, experience, practice load, equipment, and readiness determine how each athlete trains.</p></div><div><span>03</span><h3>Build for the season</h3><p>Training supports baseball rather than replacing it. Coaches monitor throwing, games, and recovery.</p></div></section>
  </>;
}

function Programs({ navigate }) {
  const programs = [
    { title: 'Athletic performance', copy: 'Strength, speed, acceleration, jumping, mobility, and trunk stability for complete baseball readiness.' },
    { title: 'Pitching development', copy: 'Individual throwing plans, workload tracking, bullpen records, mobility work, and coach video review.' },
    { title: 'Hitting development', copy: 'Assessment-led training for movement, swing decisions, bat control, practice tracking, and coach feedback.' },
    { title: 'Online coaching', copy: 'Remote program delivery with workout tracking, weekly check-ins, coach communication, and individualized adjustments.' },
  ];
  return <><PageHeader kicker="PROGRAMS" title="Training built around baseball." />
    <section className="program-list section">{programs.map((program, i) => <article key={program.title}><span>0{i + 1}</span><h2>{program.title}</h2><p>{program.copy}</p><button onClick={() => navigate('/apply')}>Enquire <ArrowRight /></button></article>)}</section>
  </>;
}

function Pricing({ navigate }) {
  const tiers = [
    { name: 'Foundation', price: '$69', detail: 'Structure and consistency', features: ['Monthly training program', 'Workout tracking', 'Weekly check-in', 'Coach-supported progress'] },
    { name: 'Development', price: '$129', detail: 'Guided athlete development', features: ['Everything in Foundation', 'Individualized modifications', 'Assessment and progress review', 'Baseball workload monitoring'] },
    { name: 'Elite', price: '$199', detail: 'High-touch individual coaching', features: ['Everything in Development', 'Highest coach involvement', 'Individualized pitching or hitting focus', 'Enhanced video and feedback workflow'] },
  ];
  return <><PageHeader kicker="MEMBERSHIP" title="Choose your level of support." />
    <section className="pricing section"><div className="pricing-grid">{tiers.map((tier, i) => <article className={i === 1 ? 'featured' : ''} key={tier.name}><p className="plan-name">{tier.name}</p><p className="plan-detail">{tier.detail}</p><div className="price"><strong>{tier.price}</strong><span>/ month</span></div><ul>{tier.features.map((feature) => <li key={feature}>{feature}</li>)}</ul><button className="button" onClick={() => navigate('/apply')}>Apply for {tier.name}</button></article>)}</div>
      <article className="digital-product"><div><p className="section-kicker">DIGITAL PRODUCT</p><h2>12-Week Baseball<br />Athlete Development</h2></div><div><strong>$49</strong><span>one-time purchase</span><button className="button text dark" onClick={() => navigate('/contact')}>Request information <ChevronRight /></button></div></article>
    </section>
  </>;
}

function Application() {
  const [status, setStatus] = useState('idle');
  const submit = (event) => {
    event.preventDefault();
    setStatus('configured');
  };
  return <><PageHeader kicker="ATHLETE APPLICATION" title="Begin the process." copy="Applications help us understand the athlete and whether the right coaching environment is available." />
    <section className="form-section section"><form onSubmit={submit}>
      <fieldset><legend>ATHLETE</legend><div className="form-grid"><label>Full name<input name="athleteName" required /></label><label>Age<input name="age" type="number" min="10" max="23" required /></label><label>Graduation year<input name="graduationYear" type="number" min="2026" max="2035" required /></label><label>Position<select name="position" required><option value="">Select position</option><option>Pitcher</option><option>Position player</option><option>Two-way player</option><option>Catcher</option></select></label></div></fieldset>
      <fieldset><legend>GUARDIAN / CONTACT</legend><div className="form-grid"><label>Parent or guardian name<input name="guardianName" /></label><label>Parent or guardian email<input name="guardianEmail" type="email" /></label><label>Phone number<input name="phone" type="tel" /></label><label>Current baseball level<select name="level"><option>High school</option><option>Travel / club</option><option>College</option><option>Youth</option><option>Other</option></select></label></div></fieldset>
      <fieldset><legend>TRAINING CONTEXT</legend><div className="form-grid"><label className="wide">Primary training goals<textarea name="goals" rows="4" required /></label><label className="wide">Training history<textarea name="history" rows="4" /></label><label>Equipment access<select name="equipment"><option>Gym and baseball facility</option><option>Basic gym</option><option>Home equipment</option><option>Not sure</option></select></label><label>Preferred format<select name="format"><option>Online coaching</option><option>In-person training</option><option>Combination</option><option>Not sure</option></select></label><label className="wide">Relevant notes<textarea name="notes" rows="3" /></label></div></fieldset>
      {status === 'configured' && <div className="form-notice" role="status">This form is ready for Supabase. It has not been sent to a server yet—connect database credentials before accepting live applications.</div>}<button className="button primary" type="submit">Submit application <ArrowRight /></button>
    </form></section>
  </>;
}

function Contact() {
  const [status, setStatus] = useState('idle');
  return <><PageHeader kicker="CONTACT" title="Start a conversation." />
    <section className="contact section"><div><p className="section-kicker">SOUTHERN UTAH</p><h2>Questions about<br />training or enrollment?</h2><p>Email: <a href="mailto:hello@southernutahbaseballlab.com">hello@southernutahbaseballlab.com</a></p><p>Social links and business contact settings can be added in the future configuration.</p></div><form onSubmit={(e) => { e.preventDefault(); setStatus('configured'); }}><label>Name<input name="name" required /></label><label>Email<input name="email" type="email" required /></label><label>Message<textarea name="message" rows="6" required /></label>{status === 'configured' && <div className="form-notice">This form is ready for Supabase and has not been sent to a server yet.</div>}<button className="button primary">Send message <ArrowRight /></button></form></section>
  </>;
}

export default function App() {
  const [path, navigate] = usePath();
  const { profile, signOut } = useAuth();
  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  if (path === '/login') return <LoginPage navigate={navigate} />;

  if (path.startsWith('/athlete')) {
    let page = <AthleteOverview navigate={navigate} />;
    if (path === '/athlete/workouts') page = <AthleteWorkouts navigate={navigate} />;
    else if (path === '/athlete/program') page = <AthleteProgram />;
    else if (path === '/athlete/performance') page = <AthletePerformance />;
    else if (path === '/athlete/assessments') page = <AthleteAssessments />;
    else if (path === '/athlete/videos') page = <AthleteVideos />;
    else if (path === '/athlete/calendar') page = <AthleteCalendar />;
    else if (path === '/athlete/messages') page = <AthleteMessages />;
    else if (path === '/athlete/profile') page = <AthleteProfile />;

    const athleteName = profile?.name || 'Athlete';
    const athleteInitials = athleteName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
    return (
      <ProtectedRoute allowedRoles={['athlete']} navigate={navigate}>
        <DashboardLayout role="athlete" navItems={athleteNavItems} activePath={path} navigate={navigate} onLogout={handleLogout} user={{ name: athleteName, initials: athleteInitials }}>{page}</DashboardLayout>
      </ProtectedRoute>
    );
  }

  if (path.startsWith('/coach')) {
    let page = <CoachOverview navigate={navigate} />;
    if (path === '/coach/athletes') page = <CoachRoster navigate={navigate} />;
    else if (path.startsWith('/coach/athletes/')) {
      const athleteId = path.split('/').pop();
      page = <CoachAthleteProfile athleteId={athleteId} navigate={navigate} />;
    } else if (path === '/coach/programs') page = <CoachPrograms />;
    else if (path === '/coach/workout-builder') page = <WorkoutBuilder />;
    else if (path === '/coach/exercises') page = <ExerciseLibrary />;
    else if (path === '/coach/assessments') page = <CoachAssessments />;
    else if (path === '/coach/videos') page = <CoachVideos />;
    else if (path === '/coach/workload') page = <CoachWorkload />;
    else if (path === '/coach/messages') page = <CoachMessages />;
    else if (path === '/coach/notes') page = <CoachNotes />;
    else if (path === '/coach/settings') page = <CoachSettings />;

    const coachName = profile?.name || 'Coach';
    const coachInitials = coachName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
    return (
      <ProtectedRoute allowedRoles={['coach', 'admin']} navigate={navigate}>
        <DashboardLayout role="coach" navItems={coachNavItems} activePath={path} navigate={navigate} onLogout={handleLogout} user={{ name: coachName, initials: coachInitials }}>{page}</DashboardLayout>
      </ProtectedRoute>
    );
  }

  let content;
  if (path === '/about') content = <About />;
  else if (path === '/programs') content = <Programs navigate={navigate} />;
  else if (path === '/pricing') content = <Pricing navigate={navigate} />;
  else if (path === '/apply') content = <Application />;
  else if (path === '/contact') content = <Contact />;
  else content = <Home navigate={navigate} />;
  return <><Header navigate={navigate} path={path} /><main>{content}</main><Footer navigate={navigate} /></>;
}
