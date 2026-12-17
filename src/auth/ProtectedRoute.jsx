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
  if (!role) return null;
  if (allowedRoles && !allowedRoles.includes(role)) return null;
  return children;
}
