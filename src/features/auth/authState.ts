import { createContext, useContext } from 'react';

export type AuthState = { generation: number } & (
  | { status: 'restoring' | 'unconfigured' | 'guest'; userId: null }
  | { status: 'authenticated'; userId: string });

export const AuthContext = createContext<AuthState>({ status: 'unconfigured', userId: null, generation: 0 });

export function useAuth() {
  return useContext(AuthContext);
}

