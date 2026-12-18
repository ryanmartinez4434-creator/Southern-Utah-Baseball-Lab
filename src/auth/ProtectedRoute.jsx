import React, { useEffect } from 'react';
import { useAuth } from './AuthContext';

export function roleHome(role) {
  if (role === 'coach' || role === 'admin') return '/coach';
  if (role === 'athlete') return '/athlete';
  return null;
}

export function ProtectedRoute({ allowedRoles, navigate, children }) {
  const { session, role, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!session) {
      navigate('/login');
      return;
    }

    const home = roleHome(role);
    if (!role || (allowedRoles && !allowedRoles.includes(role))) {
      if (home) navigate(home);
    }
  }, [loading, session, role, allowedRoles, navigate]);

  if (loading) {
    return <div className="auth-loading"><div className="auth-loader" /><p>Loading secure account…</p></div>;
  }

  if (!session) return null;
  if (!role || (allowedRoles && !allowedRoles.includes(role))) {
    return (
      <main className="auth-access-denied">
        <p className="login-kicker">ACCOUNT ACCESS</p>
        <h1>This portal is not available for your account.</h1>
        <p>Your database role does not grant access to this section. Contact an administrator if you believe this is incorrect.</p>
        <button className="button primary" onClick={() => navigate('/login')}>Return to sign in</button>
      </main>
    );
  }
  return children;
}
