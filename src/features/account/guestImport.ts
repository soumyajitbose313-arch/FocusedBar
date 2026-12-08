import type { Preferences, Task } from '../../types/shared';
import { normalizeThemeId } from '../settings/themePresets';
import { classifyExampleTask } from '../tasks/exampleTasks';
import type { AccountSnapshot } from './accountRepository';

const sourceKey = 'focusedbar-guest-source-id';
const draftKey = (scope: string) => 'focusedbar-' + scope + '-guest-import';

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function boundedText(value: unknown, max: number, allowEmpty = true): value is string {
  return typeof value === 'string' && (allowEmpty || value.trim().length > 0)
    && Array.from(value).length <= max && !value.includes(String.fromCharCode(0)) && !/[\uD800-\uDFFF]/u.test(value);
}

function optionalText(value: unknown, max: number): value is string | null | undefined {
  return value == null || boundedText(value, max);
}

function wholeNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function timestamp(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function readTask(value: unknown): Task | null {
  const task = object(value);
  if (!task) return null;
  const createdAt = timestamp(task.createdAt);
  const completedAt = timestamp(task.completedAt);
  if (!boundedText(task.id, 200, false) || !boundedText(task.title, 200, false)
    || !optionalText(task.tag, 50) || !optionalText(task.dueTime, 100)
    || !wholeNumber(task.estimatedCycles, 1, 4) || !wholeNumber(task.completedCycles, 0, 2147483647)
    || (task.section !== 'today' && task.section !== 'backlog')
    || (task.status !== 'pending' && task.status !== 'active' && task.status !== 'completed')
    || !createdAt || (task.completedAt != null && !completedAt)
    || (task.status === 'completed') !== Boolean(completedAt)) return null;

  return {
    id: task.id, title: task.title, tag: task.tag ?? null, dueTime: task.dueTime ?? null,
    estimatedCycles: task.estimatedCycles, completedCycles: task.completedCycles,
    section: task.section, status: task.status, createdAt, completedAt,
  };
}

function readSession(value: unknown) {
  const session = object(value);
  if (!session) return null;
  const startedAt = timestamp(session.startedAt);
  const completedAt = timestamp(session.completedAt);
  if (!boundedText(session.id, 200, false) || !optionalText(session.taskId, 200)
    || !optionalText(session.taskTitle, 200) || !wholeNumber(session.duration, 1, 86400)
    || (session.phase !== 'focus' && session.phase !== 'shortBreak' && session.phase !== 'longBreak')
    || !startedAt || !completedAt || Date.parse(completedAt) > Date.now() + 300_000
    || Date.parse(completedAt) - Date.parse(startedAt) < session.duration * 1000) return null;

  return {
    legacy_id: session.id, legacy_task_id: session.taskId ?? null, task_title: session.taskTitle ?? null,
    phase: session.phase, duration_seconds: session.duration, started_at: startedAt, completed_at: completedAt,
  };
}

function readPreferences(value: unknown): Preferences | null {
  const settings = object(value);
  if (!settings) return null;
  const theme = typeof settings.theme === 'string' ? normalizeThemeId(settings.theme) : undefined;
  if ((theme !== 'matcha' && theme !== 'sunrise' && theme !== 'nordic')
    || !wholeNumber(settings.focusDuration, 1, 120) || !wholeNumber(settings.shortBreakDuration, 1, 60)
    || !wholeNumber(settings.longBreakDuration, 1, 60) || !wholeNumber(settings.cyclesBeforeLongBreak, 1, 12)
    || typeof settings.autoStartNextPhase !== 'boolean' || typeof settings.breathingGuidance !== 'boolean'
    || typeof settings.continuousAmbience !== 'boolean' || typeof settings.reducedMotion !== 'boolean'
    || (settings.customAccent !== null
      && (typeof settings.customAccent !== 'string' || !/^#[\da-f]{6}$/i.test(settings.customAccent)))) return null;

  return {
    theme, focusDuration: settings.focusDuration, shortBreakDuration: settings.shortBreakDuration,
    longBreakDuration: settings.longBreakDuration, cyclesBeforeLongBreak: settings.cyclesBeforeLongBreak,
    autoStartNextPhase: settings.autoStartNextPhase, breathingGuidance: settings.breathingGuidance,
    continuousAmbience: settings.continuousAmbience, reducedMotion: settings.reducedMotion,
    customAccent: settings.customAccent,
  };
}

function readList<T>(input: string | null, read: (value: unknown) => T | null, key: (value: T) => string) {
  const decoded = parse(input);
  if (!Array.isArray(decoded)) return { rows: [], excluded: 0, unreadable: input !== null };

  const rows: T[] = [];
  const seen = new Set<string>();
  for (const item of decoded) {
    const row = read(item);
    if (!row || seen.has(key(row))) continue;
    seen.add(key(row));
    rows.push(row);
  }
  return { rows, excluded: decoded.length - rows.length, unreadable: false };
}

function parse(input: string | null): unknown {
  if (input === null) return null;
  try {
    return JSON.parse(input) as unknown;
  } catch {
    return null;
  }
}

export function readGuestArchiveValues() {
  return {
    tasks: localStorage.getItem('focusedbar-tasks'),
    sessions: localStorage.getItem('focusedbar-sessions'),
    preferences: localStorage.getItem('focusedbar-preferences'),
  };
}

export function readGuestArchive() {
  const { tasks, sessions, preferences } = readGuestArchiveValues();
  const taskList = readList(tasks, readTask, (row) => row.id);
  const sessionList = readList(sessions, readSession, (row) => row.legacy_id);
  const settings = readPreferences(parse(preferences));
  const examples = taskList.rows.map((task) => ({ task, kind: classifyExampleTask(task) }));
  return {
    raw: { tasks, sessions, preferences },
    personalTasks: examples.filter(({ kind }) => kind === 'personal').map(({ task }) => task),
    editedExamples: examples.filter(({ kind }) => kind === 'edited-example').map(({ task }) => task),
    untouchedExamples: examples.filter(({ kind }) => kind === 'unchanged-example').length,
    sessions: sessionList.rows,
    preferences: settings,
    excluded: taskList.excluded + sessionList.excluded,
    unreadable: [
      taskList.unreadable ? 'tasks' : '',
      sessionList.unreadable ? 'sessions' : '',
      preferences !== null && settings === null ? 'preferences' : '',
    ].filter(Boolean),
  };
}

export type GuestArchive = ReturnType<typeof readGuestArchive>;

function serializeTask(task: Task) {
  return {
    legacy_id: task.id, title: task.title.trim(), tag: task.tag?.trim() || null, due_time: task.dueTime,
    estimated_cycles: task.estimatedCycles, completed_cycles: task.completedCycles,
    section: task.section, status: task.status, created_at: task.createdAt, completed_at: task.completedAt,
  };
}

function serializePreferences(settings: Preferences) {
  return {
    theme: settings.theme, focus_duration: settings.focusDuration, short_break_duration: settings.shortBreakDuration,
    long_break_duration: settings.longBreakDuration, cycles_before_long_break: settings.cyclesBeforeLongBreak,
    auto_start_next_phase: settings.autoStartNextPhase, breathing_guidance: settings.breathingGuidance,
    continuous_ambience: settings.continuousAmbience, reduced_motion: settings.reducedMotion,
    custom_accent: settings.customAccent,
  };
}

export function selectGuestData(archive: GuestArchive, editedIds: Set<string>, includePreferences: boolean) {
  const selectedTasks = [...archive.personalTasks, ...archive.editedExamples.filter((task) => editedIds.has(task.id))];
  const preferences = includePreferences ? archive.preferences : null;
  return {
    tasks: selectedTasks.map(serializeTask),
    // The RPC maps links from the original ID and keeps the title if the task is absent.
    sessions: archive.sessions,
    preferences: preferences ? serializePreferences(preferences) : null,
  };
}

type Selection = ReturnType<typeof selectGuestData>;
type WithId<T> = T & { id: string };

export interface GuestImportRequest {
  request_id: string;
  source_archive_id: string;
  expected_history_version: number;
  expected_preference_version: number | null;
  tasks: WithId<Selection['tasks'][number]>[];
  sessions: WithId<Selection['sessions'][number]>[];
  preferences: Selection['preferences'];
}

export interface GuestImportReceipt {
  id: string;
  source_id: string;
  user_id: string;
  task_count: number;
  session_count: number;
  preferences_applied: boolean;
}

export function selectionTooLarge(selection: Selection): boolean {
  const { tasks, sessions, preferences } = selection;
  if (tasks.length > 500 || sessions.length > 5000) return true;

  const rows = [...tasks, ...sessions];
  // Postgres jsonb text adds spaces after separators. Count those and the UUIDs
  // before sending so an oversized archive can be backed up instead.
  const keyCount = rows.reduce((count, row) => count + Object.keys(row).length + 1, 0);
  const sizes = [tasks, sessions, preferences ?? {}].map((value) =>
    new TextEncoder().encode(JSON.stringify(value)).length);
  return sizes.reduce((total, size) => total + size, 0)
    + rows.length * 46 + keyCount * 2 + rows.length + 30 > 2 * 1024 * 1024;
}

export function guestSourceId() {
  return localStorage.getItem(sourceKey);
}

export function readImportDraft(scope: string): GuestImportRequest | null {
  const draft = object(parse(localStorage.getItem(draftKey(scope))));
  if (!draft || typeof draft.request_id !== 'string' || typeof draft.source_archive_id !== 'string'
    || !Array.isArray(draft.tasks) || !Array.isArray(draft.sessions)) return null;
  return draft as unknown as GuestImportRequest;
}

function writeImportDraft(scope: string, selection: Selection, snapshot: AccountSnapshot) {
  const existingSource = guestSourceId();
  const source = existingSource ?? crypto.randomUUID();
  if (!existingSource) localStorage.setItem(sourceKey, source);

  const request: GuestImportRequest = {
    request_id: crypto.randomUUID(),
    source_archive_id: source,
    expected_history_version: snapshot.historyVersion,
    expected_preference_version: selection.preferences ? snapshot.preferenceVersion : null,
    tasks: selection.tasks.map((task) => ({ ...task, id: crypto.randomUUID() })),
    sessions: selection.sessions.map((session) => ({ ...session, id: crypto.randomUUID() })),
    preferences: selection.preferences,
  };
  // Save the exact envelope before the first network request.
  localStorage.setItem(draftKey(scope), JSON.stringify(request));
  return request;
}

export async function prepareImportDraft(
  scope: string,
  selection: Selection,
  snapshot: AccountSnapshot,
  signal: AbortSignal,
) {
  const prepare = () => {
    signal.throwIfAborted();
    const existing = readImportDraft(scope);
    return existing ? { request: existing, alreadyPrepared: true }
      : { request: writeImportDraft(scope, selection, snapshot), alreadyPrepared: false };
  };
  // Serialize source allocation and draft creation across tabs when supported.
  if (navigator.locks) return navigator.locks.request(sourceKey, { signal }, prepare);
  return prepare();
}

export function removeImportDraft(scope: string, requestId: string) {
  if (readImportDraft(scope)?.request_id === requestId) localStorage.removeItem(draftKey(scope));
}
