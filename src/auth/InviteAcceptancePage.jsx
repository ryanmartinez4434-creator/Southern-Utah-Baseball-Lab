import React, { useState } from 'react';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { useAuth } from './AuthContext';
import { supabase } from '../lib/supabase';
import './invite-acceptance.css';

export default function InviteAcceptancePage({ navigate }) {
  const { session, role, loading, refreshProfile } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function acceptInvitation(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (!session || role !== 'athlete') {
      setError('This invitation is not active for an athlete account. Open the latest invitation email or contact your coach.');
      return;
    }
    if (password.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    if (password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }
    if (!supabase) {
      setError('Account setup is temporarily unavailable. Please try again later.');
      return;
    }

    setSubmitting(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (updateError) {
      setError(updateError.message || 'Your password could not be saved. Reopen the invitation link and try again.');
      return;
    }
    setSuccess('Your password is set. Your athlete account is ready.');
    navigate('/athlete');
  }

  async function checkInvitation() {
    setChecking(true);
    setError('');
    try {
      await refreshProfile();
    } catch {
      setError('We could not verify your athlete profile yet. Try again shortly or contact your coach.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <main className="invite-accept-page">
      <section className="invite-accept-panel">
        <div className="login-icon"><LockKeyhole /></div>
        <p className="login-kicker">ATHLETE ACCOUNT SETUP</p>
        <h1>Accept your invitation</h1>
        <p className="login-copy">Set a password to finish creating your Southern Utah Baseball Lab athlete account.</p>
        {loading
          ? <div className="portal-loading" role="status">Verifying your invitation…</div>
          : !session
            ? <div className="login-error" role="alert">This invitation link is expired or has already been used. Sign in if your account is active, or ask your coach to send a new invitation.</div>
            : role !== 'athlete'
              ? <div className="invite-verify-state"><div className="login-error" role="alert">Your athlete profile is still being prepared, or this invitation is not associated with an athlete account.</div><button className="login-submit" type="button" onClick={checkInvitation} disabled={checking}>{checking ? 'Checking…' : 'Check invitation status'} <ArrowRight /></button>{error && <div className="login-error" role="alert">{error}</div>}</div>
              : <form onSubmit={acceptInvitation}>
                <label>Password<input type="password" autoComplete="new-password" minLength="8" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
                <label>Confirm password<input type="password" autoComplete="new-password" minLength="8" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></label>
                {error && <div className="login-error" role="alert">{error}</div>}
                {success && <div className="login-success" role="status">{success}</div>}
                <button className="login-submit" type="submit" disabled={submitting}>{submitting ? 'Setting password…' : 'Set password and continue'} {!submitting && <ArrowRight />}</button>
              </form>}
      </section>
    </main>
  );
}
