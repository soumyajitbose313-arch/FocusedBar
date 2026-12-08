import { useState } from 'react';
import { authClient } from './authClient';
import { useAuth } from './authState';

function CompactSignOutIcon() {
  return (
    <svg className="min-[380px]:hidden" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4H5v16h7m3-12 4 4-4 4m4-4H9" />
    </svg>
  );
}

const actionClass = 'inline-flex min-h-9 items-center justify-center whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold transition-[background-color,border-color,box-shadow,transform] duration-150 active:translate-y-px lg:px-3';
const surfaceAction = 'border-edge/90 bg-surface text-body hover:border-control hover:bg-surface-hover';

export function AccountControl() {
  const { status } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  if (status !== 'authenticated') {
    return (
      <div className="guest-auth flex shrink-0 items-center gap-1 sm:gap-1.5" role="group" aria-label="Account access">
        <a href="/login" className={`${actionClass} tactile-btn-primary text-primary-ink`}>Sign in</a>
        <a href="/signup" className={`${actionClass} ${surfaceAction}`}>Sign up</a>
      </div>
    );
  }

  async function signOut() {
    if (!authClient || pending) return;
    setPending(true);
    setError(false);
    try {
      const { error } = await authClient.auth.signOut({ scope: 'local' });
      if (error) setError(true);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="relative">
      <button type="button" className={`${actionClass} ${surfaceAction}`} disabled={pending} aria-label={pending ? 'Signing out…' : 'Sign out'} onClick={() => void signOut()}>
        <CompactSignOutIcon />
        <span className="hidden min-[380px]:inline">{pending ? 'Signing out…' : 'Sign out'}</span>
      </button>
      {error && <p role="alert" className="absolute right-0 top-full mt-2 w-48 rounded-lg bg-surface p-2 text-xs shadow">
        Sign-out failed. Try again.
      </p>}
    </div>
  );
}

