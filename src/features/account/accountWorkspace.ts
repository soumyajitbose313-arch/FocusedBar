import { createContext, useContext } from 'react';
import type { AccountSnapshot } from './accountRepository';
import type { Preferences, Task } from '../../types/shared';
import type { CreateTaskInput } from '../tasks/taskTypes';

export interface AccountWorkspace {
  scope: string;
  snapshot: AccountSnapshot | null;
  busy: boolean;
  error: string;
  refresh: () => Promise<void>;
  createTask: (input: CreateTaskInput) => Promise<Task | null>;
  setActiveTask: (id: string | null) => Promise<boolean>;
  toggleTask: (id: string) => Promise<boolean>;
  deleteTask: (id: string) => Promise<boolean>;
  savePreferences: (updates: Partial<Preferences>, expectedVersion?: number) => Promise<boolean>;
}

export const AccountWorkspaceContext = createContext<AccountWorkspace | null>(null);

export function useAccountWorkspace() {
  return useContext(AccountWorkspaceContext);
}

