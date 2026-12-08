import { useCallback, useEffect, useRef, useState } from 'react';
import type { FocusSession, Preferences, Task } from '../../../types/shared';
import { accountRequests } from '../../account/accountRepository';
import { useAuth } from '../../auth/authState';
import { loadSessions } from '../../timer/timerStorage';
import { completionAcknowledgedEvent, completionQueuedEvent, listCompletions } from '../../timer/completionOutbox';

interface HistoryReport {
  version: number;
  sessions: FocusSession[];
  pending: number;
}

interface AccountExport {
  schemaVersion: 1;
  exportedAt: string;
  sessionsReceivedThrough: string;
  tasks: Task[];
  activeTaskId: string | null;
  preferences: Preferences;
  sessions: FocusSession[];
}

export interface CloudHistory {
  report: HistoryReport | null;
  error: string;
  busy: boolean;
  reload: () => Promise<void>;
  clear: (version: number) => Promise<boolean>;
  exportSessions: () => Promise<FocusSession[] | null>;
  exportAccount: () => Promise<AccountExport | null>;
  exportDeviceSessions: () => Promise<FocusSession[] | null>;
}

export function useAccountHistory(scope: string | undefined, knownVersion: number | undefined, panelOpen: boolean): CloudHistory | null {
  const { userId } = useAuth();
  const [report, setReport] = useState<HistoryReport | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const readNumber = useRef(0);
  const mutating = useRef(false);

  useEffect(() => {
    if (!scope || !userId) return;
    const current = new AbortController();
    controller.current = current;
    return () => {
      current.abort();
      controller.current = null;
    };
  }, [scope, userId]);

  const reload = useCallback(async (preserveError = false) => {
    const signal = controller.current?.signal;
    if (!signal || !scope || !userId || knownVersion === undefined || mutating.current) return;
    const sequence = ++readNumber.current;
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
    const until = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    if (!preserveError) setError('');
    try {
      const requests = await accountRequests(userId, signal);
      const version = await requests.readHistoryVersion();
      const [sessions, entries] = await Promise.all([
        requests.listHistory({ version, from: from.toISOString(), until: until.toISOString() }),
        // If durable storage is disabled, the cloud report still works.
        listCompletions(scope).catch(() => []),
      ]);
      if (await requests.readHistoryVersion() !== version) {
        throw new Error('The account history changed during the read.');
      }
      if (!signal.aborted && sequence === readNumber.current) {
        const pending = entries.filter((entry) => entry.status === 'pending'
          && entry.payload.expected_history_version === version
          && !sessions.some((session) => session.id === entry.id)).length;
        setReport({ sessions, version, pending });
      }
    } catch {
      if (!preserveError && !signal.aborted && sequence === readNumber.current) {
        setError('Account history could not refresh. Check your connection and retry.');
      }
    }
  }, [knownVersion, scope, userId]);

  useEffect(() => {
    if (!scope || !userId) return;
    const refresh = () => { void reload(); };
    const completionChanged = (event: Event) => {
      if ((event as CustomEvent<string>).detail === scope) refresh();
    };
    const timer = window.setTimeout(refresh, 0);
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener(completionQueuedEvent, completionChanged);
    window.addEventListener(completionAcknowledgedEvent, completionChanged);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener(completionQueuedEvent, completionChanged);
      window.removeEventListener(completionAcknowledgedEvent, completionChanged);
    };
  }, [panelOpen, reload, scope, userId]);

  async function clear(version: number) {
    const signal = controller.current?.signal;
    if (!signal || !userId || mutating.current) return false;
    mutating.current = true;
    ++readNumber.current;
    setBusy(true);
    setError('');
    let cleared = false;
    try {
      const requests = await accountRequests(userId, signal);
      const updatedVersion = await requests.clearHistory(version);
      signal.throwIfAborted();
      setReport({ sessions: [], version: updatedVersion, pending: 0 });
      cleared = true;
    } catch {
      if (!signal.aborted) setError('The server did not confirm the clear. Retry the same request.');
    } finally {
      mutating.current = false;
      if (!signal.aborted) setBusy(false);
    }
    if (cleared) void reload();
    return cleared;
  }

  async function readExport<T>(
    loadExtra: (requests: Awaited<ReturnType<typeof accountRequests>>) => Promise<T>,
    errorMessage: string,
  ) {
    const signal = controller.current?.signal;
    if (!signal || !userId || mutating.current) return null;
    mutating.current = true;
    ++readNumber.current;
    setBusy(true);
    setError('');
    try {
      const requests = await accountRequests(userId, signal);
      const boundary = await requests.beginHistoryExport();
      const [sessions, extra] = await Promise.all([
        requests.listHistory({ version: boundary.history_version, receivedThrough: boundary.received_through }),
        loadExtra(requests),
      ]);
      if (await requests.readHistoryVersion() !== boundary.history_version) {
        throw new Error('The account history was cleared during export.');
      }
      signal.throwIfAborted();
      return { sessions, extra, receivedThrough: boundary.received_through };
    } catch {
      if (!signal.aborted) setError(errorMessage);
      return null;
    } finally {
      mutating.current = false;
      if (!signal.aborted) setBusy(false);
      // Keep the export error visible while refreshing the report.
      void reload(true);
    }
  }

  async function exportSessions() {
    const result = await readExport(() => Promise.resolve(null), 'Account history could not be exported. Refresh and try again.');
    return result?.sessions ?? null;
  }

  async function exportAccount(): Promise<AccountExport | null> {
    const result = await readExport((requests) => requests.load(), 'Account data could not be exported. Refresh and try again.');
    if (!result) return null;
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      sessionsReceivedThrough: result.receivedThrough,
      tasks: result.extra.tasks.map(({ version: _version, ...task }) => task),
      activeTaskId: result.extra.activeTaskId,
      preferences: result.extra.preferences,
      sessions: result.sessions,
    };
  }

  async function exportDeviceSessions() {
    const signal = controller.current?.signal;
    if (!scope || !signal) return null;
    try {
      const entries = await listCompletions(scope);
      signal.throwIfAborted();
      const cloudIds = new Set(entries.filter((entry) => entry.status === 'saved').map((entry) => entry.id));
      const local = new Map(loadSessions(scope).filter((session) => !cloudIds.has(session.id)).map((session) => [session.id, session]));
      for (const entry of entries) {
        if (entry.status === 'saved') continue;
        const { payload } = entry;
        local.set(payload.completion_id, {
          id: payload.completion_id, startedAt: payload.started_at, completedAt: payload.completed_at,
          duration: payload.duration_seconds, phase: payload.phase, taskId: payload.task_id,
          taskTitle: payload.task_title, taskTag: payload.task_tag,
        });
      }
      if (!local.size) setError('There are no device-only sessions to export.');
      return [...local.values()];
    } catch {
      if (!signal.aborted) setError('Device history could not be read.');
      return null;
    }
  }

  if (!scope) return null;
  const currentReport = report && report.version >= (knownVersion ?? 0) ? report : null;
  return { report: currentReport, error, busy, reload, clear, exportSessions, exportAccount, exportDeviceSessions };
}

