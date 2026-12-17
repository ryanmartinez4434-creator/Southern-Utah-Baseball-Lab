import React, { useState } from 'react';
import { Bell, ChevronDown, LogOut, Menu, Search, X } from 'lucide-react';

export function DashboardLayout({ role, navItems, activePath, navigate, user, onLogout, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const go = (path) => { navigate(path); setMenuOpen(false); window.scrollTo({ top: 0 }); };

  return (
    <div className="dashboard-app">
      <aside className={menuOpen ? 'dashboard-sidebar open' : 'dashboard-sidebar'}>
        <button className="dashboard-brand" onClick={() => go(`/${role}`)} aria-label={`${role} dashboard home`}>
          <img src="/su-baseball-lab-logo-dark.svg" alt="Southern Utah Baseball Lab" />
        </button>
        <button className="sidebar-close" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X /></button>
        <nav className="dashboard-nav" aria-label={`${role} navigation`}>
          {navItems.map(({ label, path, icon: Icon }) => {
            const isActive = activePath === path || (path !== `/${role}` && activePath.startsWith(`${path}/`));
            return (
              <button key={path} className={isActive ? 'active' : ''} onClick={() => go(path)}>
                <Icon /><span>{label}</span>
              </button>
            );
          })}
        </nav>
        <div className="sidebar-user">
          <div className="avatar">{user.initials}</div>
          <div><strong>{user.name}</strong><small>{role === 'coach' ? 'Coach account' : 'Athlete account'}</small></div>
          <button className="sidebar-signout" onClick={onLogout} aria-label="Sign out">
            <LogOut />
          </button>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <button className="mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu /></button>
          <div className="dashboard-search"><Search /><input aria-label="Search" placeholder={role === 'coach' ? 'Search athletes, programs, videos...' : 'Search your dashboard...'} /></div>
          <button className="portal-switch" onClick={() => navigate(role === 'coach' ? '/athlete' : '/coach')}>
            {role === 'coach' ? 'Athlete view' : 'Coach view'} <ChevronDown />
          </button>
          <button className="notification-button" aria-label="Notifications"><Bell /><span /></button>
        </header>
        <main className="dashboard-content">{children}</main>
      </div>
      {menuOpen && <button className="sidebar-backdrop" onClick={() => setMenuOpen(false)} aria-label="Close navigation overlay" />}
    </div>
  );
}

export function PageHeading({ eyebrow, title, action, demo = true }) {
  return (
    <div className="page-heading">
      <div>{eyebrow && <p>{eyebrow}</p>}<h1>{title}</h1></div>
      <div className="page-heading-actions">{demo && <span className="demo-label">Demonstration data</span>}{action}</div>
    </div>
  );
}

export function Card({ title, eyebrow, action, children, className = '' }) {
  return <section className={`dashboard-card ${className}`}><div className="card-heading">{eyebrow && <p>{eyebrow}</p>}<h2>{title}</h2>{action}</div>{children}</section>;
}

export function EmptyState({ title, copy, action }) {
  return <div className="empty-state"><strong>{title}</strong><p>{copy}</p>{action}</div>;
}
