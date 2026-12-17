import React, { useEffect, useState } from 'react';
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { useAuth } from './AuthContext';
import { roleHome } from './ProtectedRoute';
import { getMissingSupabaseConfig } from '../lib/supabase';

export default function LoginPage({ navigate }) {
  const { signIn, signUpAthlete, session, role, loading, authError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [success, setSuccess] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const missingConfig = getMissingSupabaseConfig();

  useEffect(() => {
    if (!loading && session && role) {
      const home = roleHome(role);
      if (home) navigate(home);
    }
  }, [loading, session, role, navigate]);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    if (missingConfig) {
      setError(missingConfig);
      return;
    }
    setSubmitting(true);
    let result;
    if (mode === 'login') {
      result = await signIn(email.trim(), password);
      if (result.error) setError('Login failed. Check your email and password, then try again.');
    } else {
      result = await signUpAthlete(email.trim(), password, fullName.trim());
      if (result.error) setError('Registration failed. Please check your details and try again.');
      else if (result.data?.session) setSuccess('Registration successful. Your athlete account is ready.');
      else setSuccess('Registration submitted. Check your email to confirm your account, then sign in.');
    }
    setSubmitting(false);
  };

  return (
    <main className="login-page">
      <div className="login-brand-panel">
        <div className="login-brand">
          <img src="/su-baseball-lab-logo-dark.svg" alt="Southern Utah Baseball Lab" />
          <p>BUILT OVER TIME.</p>
        </div>
      </div>
      <section className="login-form-panel">
        <button className="login-back" onClick={() => navigate('/')}>← Back to website</button>
        <div className="login-form-wrap">
          <div className="login-icon"><LockKeyhole /></div>
          <p className="login-kicker">SECURE ACCOUNT ACCESS</p>
          <h1>{mode === 'login' ? 'Sign in' : 'Sign up'}</h1>
          <p className="login-copy">{mode === 'login' ? 'Access the Southern Utah Baseball Lab platform.' : 'Create an account to get started.'}</p>

          {missingConfig && <div className="login-notice"><strong>Authentication setup needed</strong><span>{missingConfig}</span></div>}
          {(error || authError) && <div className="login-error" role="alert">{error || authError}</div>}
          {success && <div className="login-success" role="alert">{success}</div>}

          <form onSubmit={submit}>
            {mode === 'signup' && (
              <label>
                Full Name
                <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} required disabled={Boolean(missingConfig)} />
              </label>
            )}
            <label>
              Email address
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required disabled={Boolean(missingConfig)} />
            </label>
            <label>
              Password
              <div className="password-field">
                <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required disabled={Boolean(missingConfig)} />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
            <button className="login-submit" type="submit" disabled={submitting || Boolean(missingConfig)}>
              {submitting ? 'Signing in…' : mode === 'login' ? 'Sign in' : 'Sign up'} {!submitting && <ArrowRight />}
            </button>
          </form>
          <p className="login-toggle">
            {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}
            <button type="button" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
              {mode === 'login' ? 'Sign up' : 'Sign in'}
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}
