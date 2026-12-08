import { useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { authClient } from './authClient';
import { AuthContext, type AuthState } from './authState';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>(
    authClient ? { status: 'restoring', userId: null, generation: 0 } : { status: 'unconfigured', userId: null, generation: 0 },
  );

  useEffect(() => {
    if (!authClient) return;
    const { data: { subscription } } = authClient.auth.onAuthStateChange((_event, session) => {
      setAuth((previous) => {
        const next = authState(session, previous.generation + 1);
        return previous.status === next.status && previous.userId === next.userId ? previous : next;
      });
    });
    return () => subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

function authState(session: Session | null, generation: number): AuthState {
  if (!session || session.user.is_anonymous) return { status: 'guest', userId: null, generation };
  return { status: 'authenticated', userId: session.user.id, generation };
}

