import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, supabaseConfigured } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const loadProfile = useCallback(async (user) => {
    if (!supabase || !user) {
      setProfile(null);
      return null;
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      setAuthError('Unable to retrieve your account role. Please try again or contact an administrator.');
      setProfile(null);
      return null;
    }

    if (!data) {
      setAuthError('Your account has no profile record. Please contact an administrator.');
      setProfile(null);
      return null;
    }

    const nextProfile = {
      ...data,
      name: data.display_name || data.full_name || data.name || user.email || 'Account',
      role: data.role || null,
    };
    setProfile(nextProfile);
    setAuthError(null);
    return nextProfile;
  }, []);

  useEffect(() => {
    let mounted = true;

    if (!supabaseConfigured || !supabase) {
      setSession(null);
      setProfile(null);
      setLoading(false);
      return () => { mounted = false; };
    }

    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setAuthError(error.message);
      const nextSession = data?.session || null;
      setSession(nextSession);
      if (nextSession) loadProfile(nextSession.user).finally(() => mounted && setLoading(false));
      else setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession) {
        setLoading(true);
        loadProfile(nextSession.user).finally(() => mounted && setLoading(false));
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(async (email, password) => {
    setAuthError(null);
    if (!supabase) return { error: { message: 'Supabase is not configured.' } };

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError('Login failed. Check your email and password, then try again.');
      return { error };
    }

    const nextProfile = await loadProfile(data.user);
    return { data, profile: nextProfile, error: null };
  }, [loadProfile]);

  const signUpAthlete = useCallback(async (email, password, fullName) => {
    setAuthError(null);
    if (!supabase) return { error: { message: 'Supabase is not configured.' } };

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          display_name: fullName,
        },
      },
    });

    if (error) {
      setAuthError('Registration failed. Please verify the email address and try again.');
      return { error };
    }

    if (data.session) {
      await loadProfile(data.user);
    }

    return { data, error: null };
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    setAuthError(null);
    if (supabase) await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user) return null;
    setAuthError(null);
    return loadProfile(session.user);
  }, [session, loadProfile]);

  const value = useMemo(() => ({
    session,
    user: session?.user || null,
    profile,
    role: profile?.role || null,
    loading,
    authError,
    refreshProfile,
    signIn,
    signUpAthlete,
    signOut,
  }), [session, profile, loading, authError, refreshProfile, signIn, signUpAthlete, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
