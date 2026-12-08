import { useCallback, useLayoutEffect, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/authState';
import { authUrl } from '../auth/authClient';
import { accountRequests, AccountConflict, type AccountSnapshot } from './accountRepository';
import { readLegacyActiveTask, retireLegacyActiveTask } from './legacyActiveTask';
import { AccountWorkspaceContext } from './accountWorkspace';

interface ScopeState {
  ownerId: string;
  key: string;
  generation: number;
  controller: AbortController;
  snapshot: AccountSnapshot | null;
  busy: boolean;
  draftIds: Map<string, string>;
}

export function AccountWorkspaceProvider({ children }: { children: ReactNode }) {
  const { userId, generation } = useAuth();
  const [view, setView] = useState<{
    scope: ScopeState; snapshot: AccountSnapshot | null; busy: boolean; error: string;
  } | null>(null);

  const run = useCallback(async (
    scope: ScopeState,
    operation: (requests: Awaited<ReturnType<typeof accountRequests>>) => Promise<void>,
  ): Promise<boolean> => {
    const { signal } = scope.controller;
    if (signal.aborted || scope.busy) return false;
    scope.busy = true;
    let message = '';
    setView({ scope, snapshot: scope.snapshot, busy: true, error: '' });
    try {
      const requests = await accountRequests(scope.ownerId, signal);
      await operation(requests);
      return !signal.aborted;
    } catch (error) {
      if (signal.aborted) return false;
      if (error instanceof AccountConflict) {
        message = 'This workspace changed on another device. Review the latest data and try again.';
        try {
          const requests = await accountRequests(scope.ownerId, signal);
          scope.snapshot = await requests.load();
        } catch {
          message = 'This workspace changed on another device. Refresh before trying again.';
        }
      } else {
        message = scope.snapshot ? 'The account change could not be saved. Try again.' : 'Account data could not be loaded. Try again.';
      }
      return false;
    } finally {
      scope.busy = false;
      if (!signal.aborted) setView({ scope, snapshot: scope.snapshot, busy: false, error: message });
    }
  }, []);

  const refresh = useCallback(async (scope: ScopeState) => {
    await run(scope, async (requests) => {
      const snapshot = await requests.load();
      scope.controller.signal.throwIfAborted();
      scope.snapshot = snapshot;
      const previousPin = readLegacyActiveTask(scope.key);
      if (!previousPin) return;

      if (snapshot.activeTaskVersion === 0 && snapshot.tasks.some((task) => task.id === previousPin)) {
        const selection = await requests.setActiveTask(previousPin, 0);
        scope.controller.signal.throwIfAborted();
        scope.snapshot = { ...snapshot, ...selection };
      }

      retireLegacyActiveTask(scope.key, previousPin);
    });
  }, [run]);

  const scopeKey = 'account-' + encodeURIComponent(authUrl ?? '') + '-' + userId;

  useLayoutEffect(() => {
    if (!userId) return;
    const scope: ScopeState = {
      ownerId: userId, key: scopeKey, generation, controller: new AbortController(), snapshot: null, busy: false, draftIds: new Map(),
    };
    queueMicrotask(() => { void refresh(scope); });
    const refreshOnFocus = () => { void refresh(scope); };
    window.addEventListener('focus', refreshOnFocus);
    return () => {
      scope.controller.abort();
      window.removeEventListener('focus', refreshOnFocus);
    };
  }, [refresh, scopeKey, userId, generation]);

  if (!userId) return <AccountWorkspaceContext.Provider value={null}>{children}</AccountWorkspaceContext.Provider>;

  // Views from a former account are hidden as soon as the auth identity changes.
  const current = view?.scope.ownerId === userId && view.scope.generation === generation ? view : null;
  return (
    <AccountWorkspaceContext.Provider value={{
      scope: scopeKey,
      snapshot: current?.snapshot ?? null,
      busy: current?.busy ?? true,
      error: current?.error ?? '',
      refresh: async () => { if (current) await refresh(current.scope); },
      createTask: async (input) => {
        if (!current?.snapshot) return null;
        const scope = current.scope;
        const fingerprint = JSON.stringify(input);
        const id = scope.draftIds.get(fingerprint) ?? crypto.randomUUID();
        scope.draftIds.set(fingerprint, id);
        let task = null as AccountSnapshot['tasks'][number] | null;
        const saved = await run(scope, async (requests) => {
          task = await requests.createTask(input, id);
          const snapshot = scope.snapshot!;
          scope.snapshot = { ...snapshot, tasks: [task, ...snapshot.tasks.filter((row) => row.id !== id)] };
          scope.draftIds.delete(fingerprint);
        });
        return saved ? task : null;
      },
      setActiveTask: async (id) => {
        if (!current?.snapshot) return false;
        return run(current.scope, async (requests) => {
          const snapshot = current.scope.snapshot!;
          const selection = await requests.setActiveTask(id, snapshot.activeTaskVersion);
          current.scope.snapshot = { ...snapshot, ...selection };
        });
      },
      toggleTask: async (id) => {
        const task = current?.snapshot?.tasks.find((row) => row.id === id);
        if (!current || !task) return false;
        return run(current.scope, async (requests) => {
          const updated = await requests.setTaskStatus(task);
          const snapshot = current.scope.snapshot!;
          current.scope.snapshot = { ...snapshot, tasks: snapshot.tasks.map((row) => row.id === id ? updated : row) };
        });
      },
      deleteTask: async (id) => {
        const task = current?.snapshot?.tasks.find((row) => row.id === id);
        if (!current || !task) return false;
        return run(current.scope, async (requests) => {
          const selection = await requests.deleteTask(task);
          const snapshot = current.scope.snapshot!;
          current.scope.snapshot = { ...snapshot, ...selection, tasks: snapshot.tasks.filter((row) => row.id !== id) };
        });
      },
      savePreferences: async (updates, expectedVersion) => {
        if (!current?.snapshot) return false;
        return run(current.scope, async (requests) => {
          const snapshot = current.scope.snapshot!;
          const saved = await requests.savePreferences(updates, expectedVersion ?? snapshot.preferenceVersion);
          current.scope.snapshot = { ...snapshot, ...saved };
        });
      },
    }}>
      {children}
    </AccountWorkspaceContext.Provider>
  );
}

