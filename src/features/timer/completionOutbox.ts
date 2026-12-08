import type { TimerPhase, TimerState, TimerTask } from '../../types/shared';

export interface CompletionPayload {
  completion_id: string;
  expected_history_version: number;
  phase: TimerPhase;
  duration_seconds: number;
  started_at: string;
  completed_at: string;
  task_id: string | null;
  task_title: string | null;
  task_tag: string | null;
}

interface CompletionKey {
  scope: string;
  id: string;
}

type CompletionEntry = CompletionKey & (
  | { status: 'saved' }
  | { status: 'pending'; payload: CompletionPayload }
  | { status: 'rejected'; payload: CompletionPayload }
  | { status: 'device'; payload: CompletionPayload }
);

export const completionQueuedEvent = 'focusedbar-completion-queued';
export const completionAcknowledgedEvent = 'focusedbar-completion-acknowledged';
const storeName = 'completions';
const timerStore = 'active-timers';

export interface AccountTimerRecord {
  scope: string;
  revision: number;
  state: TimerState;
}

function openOutbox(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('focusedbar-completion-outbox', 3);
    request.onupgradeneeded = (event) => {
      if (event.oldVersion < 3) request.result.createObjectStore(timerStore, { keyPath: 'scope' });
      if (event.oldVersion === 0) {
        const store = request.result.createObjectStore(storeName, { keyPath: ['scope', 'id'] });
        store.createIndex('scope', 'scope');
        return;
      }

      if (event.oldVersion >= 2) return;
      const entries = request.transaction!.objectStore(storeName).openCursor();
      entries.onsuccess = () => {
        const cursor = entries.result;
        if (!cursor) return;
        const entry = cursor.value as CompletionEntry;
        if (entry.status === 'saved') cursor.update({ scope: entry.scope, id: entry.id, status: 'saved' });
        cursor.continue();
      };
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, result: (value: T) => void, tx: IDBTransaction) => void,
  stores = [storeName],
): Promise<T> {
  const database = await openOutbox();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(stores, mode);
      let result: T;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error ?? new Error('Browser storage transaction aborted.'));
      run(transaction.objectStore(storeName), (value) => { result = value; }, transaction);
    });
  } finally {
    database.close();
  }
}

function saveCompletion(
  store: IDBObjectStore,
  scope: string,
  state: TimerState,
  endpoint?: number | null,
  localTask?: TimerTask | null,
) {
  if (state.status !== 'completed') return;
  const phase = state.accountPhase;
  if (!phase?.completedAt && endpoint == null) return;

  const id = phase?.id ?? crypto.randomUUID();
  const completedAt = phase?.completedAt ?? new Date(endpoint!).toISOString();
  const task = phase ? phase.task : localTask;
  const payload: CompletionPayload = {
    completion_id: id,
    expected_history_version: phase?.historyVersion ?? 0,
    phase: state.phase,
    duration_seconds: state.totalDuration,
    started_at: phase?.startedAt ?? new Date(Date.parse(completedAt) - state.totalDuration * 1000).toISOString(),
    completed_at: completedAt,
    task_id: task?.id ?? null,
    task_title: task?.title ?? null,
    task_tag: task?.tag ?? null,
  };
  const request = store.get([scope, id]);
  request.onsuccess = () => {
    if (!request.result) store.add({ scope, id, payload, status: phase ? 'pending' : 'device' } satisfies CompletionEntry);
  };
}

export function readAccountTimer(scope: string) {
  return transact<AccountTimerRecord | undefined>('readonly', (_store, result, tx) => {
    const read = tx.objectStore(timerStore).get(scope);
    read.onsuccess = () => result(read.result as AccountTimerRecord | undefined);
  }, [storeName, timerStore]);
}

export function initializeAccountTimer(scope: string, initialState: TimerState) {
  return transact<AccountTimerRecord>('readwrite', (store, result, tx) => {
    const timers = tx.objectStore(timerStore);
    const read = timers.get(scope);
    read.onsuccess = () => {
      const existing = read.result as AccountTimerRecord | undefined;
      if (existing) { result(existing); return; }
      const record = { scope, revision: 0, state: initialState };
      timers.add(record);
      // A pre-upgrade completion may still be awaiting its first queue write.
      saveCompletion(store, scope, initialState);
      result(record);
    };
  }, [storeName, timerStore]);
}

export function transitionAccountTimer(
  current: AccountTimerRecord,
  transition: (state: TimerState) => TimerState,
  signal: AbortSignal,
  localTask?: TimerTask | null,
) {
  return transact<{ record: AccountTimerRecord; changed: boolean }>('readwrite', (store, result, tx) => {
    const timers = tx.objectStore(timerStore);
    const read = timers.get(current.scope);
    read.onsuccess = () => {
      const latest = read.result as AccountTimerRecord;
      if (signal.aborted || latest.revision !== current.revision) {
        result({ record: latest, changed: false });
        return;
      }
      const state = transition(latest.state);
      if (state === latest.state) {
        result({ record: latest, changed: false });
        return;
      }
      const record = { ...latest, revision: latest.revision + 1, state };
      timers.put(record);
      if (latest.state.status !== 'completed') saveCompletion(store, current.scope, state, latest.state.endTimestamp, localTask);
      result({ record, changed: true });
    };
  }, [storeName, timerStore]);
}

export function listCompletions(scope: string) {
  return transact<CompletionEntry[]>('readonly', (store, result) => {
    const request = store.index('scope').getAll(scope);
    request.onsuccess = () => result(request.result as CompletionEntry[]);
  });
}

export async function acknowledgeCompletion(entry: CompletionEntry, status: 'saved' | 'rejected') {
  await transact<void>('readwrite', (store) => {
    const request = store.get([entry.scope, entry.id]);
    request.onsuccess = () => {
      const latest = request.result as CompletionEntry | undefined;
      if (!latest || latest.status === 'saved') return;
      if (status === 'saved') store.put({ scope: entry.scope, id: entry.id, status });
      else store.put({ ...latest, status });
    };
  });
  window.dispatchEvent(new CustomEvent(completionAcknowledgedEvent, { detail: entry.scope }));
}

