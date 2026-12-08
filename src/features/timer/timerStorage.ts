import type { FocusSession, TimerPhase, TimerState } from '../../types/shared';

export const guestSessionsKey = 'focusedbar-sessions';
export const guestHistoryEvent = 'focusedbar-guest-history-changed';

function deviceKey(key: string, scope?: string) {
  return 'focusedbar-' + (scope ? scope + '-' : '') + key;
}

function readDeviceValue(key: string): unknown {
  try {
    const value = localStorage.getItem(key);
    return value === null ? undefined : JSON.parse(value);
  } catch {
    return undefined;
  }
}

function writeDeviceValue(key: string, value: TimerState | FocusSession[]) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The countdown can still run without a reloadable snapshot.
  }
}

export function saveTimerState(state: TimerState, scope?: string): void {
  writeDeviceValue(deviceKey('timer-state', scope), state);
}

export function loadTimerState(scope?: string): TimerState | undefined {
  const saved = readDeviceValue(deviceKey('timer-state', scope));
  return saved && typeof saved === 'object' ? saved as TimerState : undefined;
}

export function retireLegacyTimerState(scope: string) {
  try {
    localStorage.removeItem(deviceKey('timer-state', scope));
  } catch {
    // The IndexedDB migration is complete even if browser cleanup is unavailable.
  }
}

export function loadSessions(scope?: string): FocusSession[] {
  const saved = readDeviceValue(scope ? deviceKey('sessions', scope) : guestSessionsKey);
  return Array.isArray(saved) ? saved : [];
}

export function saveSessions(sessions: FocusSession[], scope?: string): void {
  writeDeviceValue(scope ? deviceKey('sessions', scope) : guestSessionsKey, sessions);
  if (!scope) window.dispatchEvent(new Event(guestHistoryEvent));
}

export function removeSyncedDeviceSessions(scope: string, confirmedIds: ReadonlySet<string>) {
  if (!confirmedIds.size) return;
  const sessions = loadSessions(scope);
  const deviceOnly = sessions.filter((session) => !confirmedIds.has(session.id));
  if (deviceOnly.length !== sessions.length) saveSessions(deviceOnly, scope);
}

export function recordSession(
  duration: number,
  phase: TimerPhase,
  taskId: string | null = null,
  taskTitle: string | null = null,
  scope?: string,
): FocusSession {
  const now = new Date();
  const session: FocusSession = {
    id: crypto.randomUUID?.() ?? 'session-' + Date.now() + '-' + Math.random().toString(36).slice(2),
    startedAt: new Date(now.getTime() - duration * 1_000).toISOString(),
    completedAt: now.toISOString(),
    duration,
    phase,
    taskId,
    taskTitle,
  };
  saveSessions([...loadSessions(scope), session], scope);
  return session;
}
