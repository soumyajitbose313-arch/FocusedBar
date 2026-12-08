import React, { useEffect, useState } from 'react';
import { authClient, authRedirect, isOAuthProviderEnabled } from './authClient';
import type { OAuthProvider } from './authClient';
import { finishAuthRedirect, updateRecoveredPassword } from './authRedirectFlow';
import { useAuth } from './authState';
import { navigate } from './navigation';
import { BrandLoader, BrandMark } from '../../components/ui/BrandLoader';
import { ColorModeToggle } from '../../components/ui/ColorModeToggle';

type Page = 'login' | 'signup' | 'forgot' | 'update-password' | 'callback';
const providerNames: Record<OAuthProvider, string> = { google: 'Google', facebook: 'Facebook', github: 'GitHub' };
const PASSWORD_MINIMUM = 12;
type Recovery = Extract<Awaited<ReturnType<typeof finishAuthRedirect>>, { status: 'recovery' }>;

export const AuthPage: React.FC<{ page: Page }> = ({ page }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [visible, setVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { userId } = useAuth();
  const [recovery, setRecovery] = useState<Recovery | null>(null);
  const [redirectPending, setRedirectPending] = useState(
    Boolean(authClient) && (page === 'callback' || page === 'update-password'),
  );
  const recoveryReady = recovery !== null && userId === recovery.userId;

  useEffect(() => {
    if (!authClient || (page !== 'callback' && page !== 'update-password')) return;
    let active = true;

    void finishAuthRedirect(page).then((result) => {
      if (!active) return;
      setRedirectPending(false);
      if (result.status === 'signed-in') navigate('/');
      else if (result.status === 'recovery') setRecovery(result);
      else setError(result.message);
    });

    return () => { active = false; };
  }, [page]);

  const title = { login: 'Welcome back', signup: 'Make space to focus', forgot: 'Reset your password', 'update-password': 'Choose a new password', callback: 'Completing sign in' }[page];
  const description = { login: 'Settle in. Your next moment of focus is waiting.', signup: 'A quieter place for the work that matters.', forgot: 'We will send you a link to reset your password.', 'update-password': 'Create a password for your account.', callback: 'Preparing your workspace.' }[page];

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || (page === 'update-password' && !recoveryReady)) return;
    setError('');
    setMessage('');
    if ((page === 'signup' || page === 'update-password') && password.length < PASSWORD_MINIMUM) { setError('Use at least 12 characters for your password.'); return; }
    if ((page === 'signup' || page === 'update-password') && password !== confirmation) { setError('Passwords do not match.'); return; }
    if (!authClient) { setError('Sign in is not configured yet. You can continue as a guest.'); return; }
    setBusy(true);
    try {
      if (page === 'login') {
        const { error } = await authClient.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate('/');
      } else if (page === 'signup') {
        const { data, error } = await authClient.auth.signUp({ email, password, options: { emailRedirectTo: authRedirect('/auth/callback') } });
        if (error) throw error;
        if (data.session) navigate('/');
        else setMessage('Check your email for a confirmation link to finish creating your account.');
      } else if (page === 'forgot') {
        const { error } = await authClient.auth.resetPasswordForEmail(email, { redirectTo: authRedirect('/update-password') });
        if (error) throw error;
        setMessage('If an account exists for this email, a reset link will be sent.');
      } else if (page === 'update-password' && recovery) {
        const result = await updateRecoveredPassword(recovery, password);
        setRecovery(null);
        setPassword('');
        setConfirmation('');
        setMessage(result.otherSessionsRevoked
          ? 'Your password has been updated. You can sign in with your new password.'
          : 'Your password has been updated. Other sessions could not be signed out.');
      }
    } catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  };

  const oauth = async (provider: OAuthProvider) => {
    if (busy) return;
    setError('');
    if (!authClient) { setError('Sign in is not configured yet. You can continue as a guest.'); return; }
    setBusy(true);
    try {
      if (!await isOAuthProviderEnabled(provider)) {
        setError(providerNames[provider] + ' sign-in is unavailable. You can sign in with your email.');
        setBusy(false);
        return;
      }
      const { error } = await authClient.auth.signInWithOAuth({ provider, options: { redirectTo: authRedirect('/auth/callback') } });
      if (error) throw error;
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to start sign in.'); setBusy(false); }
  };

  const link = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => { event.preventDefault(); navigate(path); };
  const showPassword = page === 'login' || page === 'signup' || page === 'update-password';
  const showConfirm = page === 'signup' || page === 'update-password';
  return <main className="auth-page min-h-screen flex items-center justify-center px-4 py-10" style={{ background: 'linear-gradient(150deg, var(--bg-gradient-from), var(--bg-gradient-via), var(--bg-gradient-to))' }}>
    <div className="auth-glow" aria-hidden="true" />
    <section className="auth-card glass-surface relative w-full max-w-md rounded-[28px] p-7 sm:p-10" aria-labelledby="auth-title">
      <ColorModeToggle className="absolute right-4 top-4 sm:right-5 sm:top-5" />
      <a href="/" onClick={(e) => link(e, '/')} className="inline-flex items-center gap-2.5 mb-9 font-bold text-lg tracking-tight" style={{ color: 'var(--accent-deep)' }}>
        <span data-brand-anchor className="auth-brand-icon"><BrandMark className="w-7 h-7" /></span> FocusedBar
      </a>
      <p className="auth-eyebrow">ONE THING AT A TIME</p>
      <h1 id="auth-title" className="mt-2 text-3xl font-semibold tracking-tight" style={{ color: 'var(--color-body-text)' }}>{title}</h1>
      <p className="mt-2 mb-7 text-sm leading-relaxed" style={{ color: 'var(--color-muted-text)' }}>{description}</p>
      {!authClient && <p className="auth-notice mb-5" role="status">Account sign-in is not configured yet. Guest access is available.</p>}
      {error && <p className="auth-error mb-5" role="alert">{error}</p>}
      {message && <p className="auth-notice mb-5" role="status">{message}</p>}
      {page === 'update-password' && redirectPending && <BrandLoader label="Checking recovery link" />}
      {page === 'update-password' && error && !recoveryReady && <a href="/forgot-password" onClick={(event) => link(event, '/forgot-password')} className="auth-link">Request a new link</a>}
      {page === 'callback' ? <div className="flex items-center gap-3 py-3">{redirectPending && <BrandLoader label="Completing sign in" size="page" />}<a href="/login" onClick={(e) => link(e, '/login')} className="auth-link">Return to sign in</a></div> : <>
        <form onSubmit={handleSubmit} className="space-y-4">
          {page !== 'update-password' && <div><label className="auth-label" htmlFor="email">Email address</label><input className="auth-input" id="email" type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>}
          {showPassword && <div><div className="flex items-center justify-between"><label className="auth-label" htmlFor="password">{page === 'update-password' ? 'New password' : 'Password'}</label>{page === 'login' && <a href="/forgot-password" onClick={(e) => link(e, '/forgot-password')} className="auth-link text-xs">Forgot password?</a>}</div><div className="auth-input-wrap"><input className="auth-input pr-16" id="password" type={visible ? 'text' : 'password'} autoComplete={page === 'login' ? 'current-password' : 'new-password'} required value={password} onChange={(e) => setPassword(e.target.value)} /><button type="button" onClick={() => setVisible(!visible)} className="auth-reveal" aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? 'Hide' : 'Show'}</button></div></div>}
          {showConfirm && <div><label className="auth-label" htmlFor="confirm-password">Confirm password</label><div className="auth-input-wrap"><input className="auth-input pr-16" id="confirm-password" type={confirmVisible ? 'text' : 'password'} autoComplete="new-password" required value={confirmation} onChange={(e) => setConfirmation(e.target.value)} /><button type="button" onClick={() => setConfirmVisible(!confirmVisible)} className="auth-reveal" aria-label={confirmVisible ? 'Hide confirmation password' : 'Show confirmation password'}>{confirmVisible ? 'Hide' : 'Show'}</button></div></div>}
          <button className="auth-primary" disabled={busy || (page === 'update-password' && !recoveryReady)} type="submit">{busy ? <BrandLoader label="Please wait" /> : ({ login: 'Sign in', signup: 'Create account', forgot: 'Send reset link', 'update-password': 'Update password', callback: '' }[page])}</button>
        </form>
        {(page === 'login' || page === 'signup') && <><div className="auth-divider"><span>or continue with</span></div><div className="grid grid-cols-3 gap-2">{(['google', 'facebook', 'github'] as OAuthProvider[]).map((provider) => <button key={provider} type="button" disabled={busy} onClick={() => void oauth(provider)} className="auth-social"><span className="auth-social-mark" aria-hidden="true">{provider === 'google' ? 'G' : provider === 'facebook' ? 'f' : '◉'}</span>{providerNames[provider]}</button>)}</div></>}
        <p className="mt-7 text-center text-sm" style={{ color: 'var(--color-muted-text)' }}>{page === 'login' ? <>New to FocusedBar? <a href="/signup" onClick={(e) => link(e, '/signup')} className="auth-link">Create an account</a></> : <>Already have an account? <a href="/login" onClick={(e) => link(e, '/login')} className="auth-link">Sign in</a></>}</p>
      </>}
      <div className="mt-6 border-t border-edge/70 pt-5 text-center"><a href="/" onClick={(e) => link(e, '/')} className="auth-link text-xs">Continue to focus room as a guest</a></div>
    </section>
  </main>;
};
