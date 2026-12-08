import { authClient } from '../auth/authClient';
import type { FocusSession, Preferences, Task } from '../../types/shared';
import type { GuestImportReceipt, GuestImportRequest } from './guestImport';
import type { CompletionPayload } from '../timer/completionOutbox';
import type { CreateTaskInput } from '../tasks/taskTypes';

export interface AccountTask extends Task {
  version: number;
}

interface HistoryRow {
  id: string;
  started_at: string;
  completed_at: string;
  duration_seconds: number;
  phase: FocusSession['phase'];
  task_id: string | null;
  task_title: string | null;
  task_tag: string | null;
}

interface HistoryQuery {
  version: number;
  from?: string;
  until?: string;
  receivedThrough?: string;
}

interface TaskRow {
  id: string;
  title: string;
  tag: string | null;
  due_time: string | null;
  estimated_cycles: number;
  completed_cycles: number;
  section: Task['section'];
  status: Task['status'];
  created_at: string;
  completed_at: string | null;
  deleted_at: string | null;
  version: number;
}

const preferenceColumns = {
  theme: 'theme',
  focusDuration: 'focus_duration',
  shortBreakDuration: 'short_break_duration',
  longBreakDuration: 'long_break_duration',
  cyclesBeforeLongBreak: 'cycles_before_long_break',
  autoStartNextPhase: 'auto_start_next_phase',
  breathingGuidance: 'breathing_guidance',
  continuousAmbience: 'continuous_ambience',
  reducedMotion: 'reduced_motion',
  customAccent: 'custom_accent',
} as const satisfies Record<keyof Preferences, string>;

type PreferenceRow = { [Key in keyof Preferences as typeof preferenceColumns[Key]]: Preferences[Key] } & {
  version: number;
  history_version: number;
  active_task_id: string | null;
  active_task_version: number;
};

interface ActiveTaskRow {
  active_task_id: string | null;
  active_task_version: number;
}

export interface AccountSnapshot {
  tasks: AccountTask[];
  activeTaskId: string | null;
  activeTaskVersion: number;
  preferences: Preferences;
  preferenceVersion: number;
  historyVersion: number;
}

export class AccountConflict extends Error {}

function mapTask(row: TaskRow): AccountTask {
  return {
    id: row.id, title: row.title, tag: row.tag, dueTime: row.due_time,
    estimatedCycles: row.estimated_cycles, completedCycles: row.completed_cycles,
    section: row.section, status: row.status, createdAt: row.created_at,
    completedAt: row.completed_at, version: row.version,
  };
}

function mapPreferences(row: PreferenceRow) {
  const preferences: Preferences = {
    theme: row.theme,
    focusDuration: row.focus_duration,
    shortBreakDuration: row.short_break_duration,
    longBreakDuration: row.long_break_duration,
    cyclesBeforeLongBreak: row.cycles_before_long_break,
    autoStartNextPhase: row.auto_start_next_phase,
    breathingGuidance: row.breathing_guidance,
    continuousAmbience: row.continuous_ambience,
    reducedMotion: row.reduced_motion,
    customAccent: row.custom_accent,
  };
  return {
    preferences, preferenceVersion: row.version, historyVersion: row.history_version,
    activeTaskId: row.active_task_id ?? null, activeTaskVersion: row.active_task_version ?? 0,
  };
}

function activeTaskSelection(row: ActiveTaskRow | null) {
  if (!row || !Number.isSafeInteger(row.active_task_version) || row.active_task_version < 0
    || (row.active_task_id !== null && typeof row.active_task_id !== 'string')) {
    throw new Error('The server did not confirm the active task.');
  }
  return { activeTaskId: row.active_task_id, activeTaskVersion: row.active_task_version };
}

export async function accountRequests(userId: string, signal: AbortSignal) {
  const client = authClient;
  if (!client) throw new Error('Account services are unavailable.');
  const { data: { session }, error } = await client.auth.getSession();
  signal.throwIfAborted();
  if (error || session?.user.id !== userId) throw new Error('Sign in again to access this workspace.');
  // PostgREST must send this operation with the token of the account that requested it.
  const bearer = 'Bearer ' + session.access_token;
  const authorizationHeader = 'Authorization';
  const taskRows = () => client.from('tasks').select('*')
    .eq('user_id', userId).setHeader(authorizationHeader, bearer).abortSignal(signal);
  const preferenceRows = () => client.from('user_preferences').select('*')
    .eq('user_id', userId).setHeader(authorizationHeader, bearer).abortSignal(signal);

  return {
    async load(): Promise<AccountSnapshot> {
      async function loadTasks() {
        const tasks: AccountTask[] = [];
        let cursor: { created_at: string; id: string } | undefined;
        for (;;) {
          let query = taskRows().is('deleted_at', null)
            .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(100);
          if (cursor) {
            query = query.or('created_at.lt.' + cursor.created_at
              + ',and(created_at.eq.' + cursor.created_at + ',id.lt.' + cursor.id + ')');
          }
          const { data, error } = await query;
          if (error) throw error;
          signal.throwIfAborted();
          const rows = data as TaskRow[];
          tasks.push(...rows.map(mapTask));
          if (rows.length < 100) return tasks;
          cursor = rows[rows.length - 1];
        }
      }
      async function loadPreferences() {
        let { data, error } = await preferenceRows().maybeSingle();
        if (error) throw error;
        if (!data) {
          signal.throwIfAborted();
          const bootstrap = await client!.from('user_preferences')
            .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
            .setHeader(authorizationHeader, bearer).abortSignal(signal);
          if (bootstrap.error) throw bootstrap.error;
          const result = await preferenceRows().single();
          data = result.data;
          error = result.error;
        }
        if (error || !data) throw error ?? new Error('Account preferences could not be loaded.');
        return mapPreferences(data as PreferenceRow);
      }
      const [tasks, saved] = await Promise.all([loadTasks(), loadPreferences()]);
      return { tasks, ...saved };
    },

    async readHistoryVersion(): Promise<number> {
      const { data, error } = await client.from('user_preferences').select('history_version')
        .eq('user_id', userId).setHeader(authorizationHeader, bearer).abortSignal(signal).single();
      if (error) throw error;
      if (!Number.isSafeInteger(data?.history_version) || data.history_version < 0) {
        throw new Error('The history version was not available.');
      }
      return data.history_version;
    },

    async listHistory({ version, from, until, receivedThrough }: HistoryQuery): Promise<FocusSession[]> {
      const sessions: FocusSession[] = [];
      let cursor: HistoryRow | undefined;
      for (;;) {
        signal.throwIfAborted();
        let query = client.from('focus_sessions')
          .select('id,started_at,completed_at,duration_seconds,phase,task_id,task_title,task_tag')
          .eq('user_id', userId).eq('history_version', version)
          .order('completed_at', { ascending: false }).order('id', { ascending: false }).limit(100)
          .setHeader(authorizationHeader, bearer).abortSignal(signal);
        if (from) query = query.gte('completed_at', from);
        if (until) query = query.lt('completed_at', until);
        if (receivedThrough) query = query.lte('received_at', receivedThrough);
        if (cursor) {
          query = query.or('completed_at.lt.' + cursor.completed_at
            + ',and(completed_at.eq.' + cursor.completed_at + ',id.lt.' + cursor.id + ')');
        }
        const { data, error } = await query;
        if (error) throw error;
        const rows = data as HistoryRow[];
        sessions.push(...rows.map((row) => ({
          id: row.id, startedAt: row.started_at, completedAt: row.completed_at,
          duration: row.duration_seconds, phase: row.phase, taskId: row.task_id,
          taskTitle: row.task_title, taskTag: row.task_tag,
        })));
        if (rows.length < 100) return sessions;
        cursor = rows[rows.length - 1];
      }
    },

    async clearHistory(version: number): Promise<number> {
      signal.throwIfAborted();
      const { data, error } = await client.rpc('clear_session_history', { expected_history_version: version })
        .setHeader(authorizationHeader, bearer).abortSignal(signal);
      if (error) throw error;
      if ((data?.status !== 'cleared' && data?.status !== 'already_cleared')
        || !Number.isSafeInteger(data.history_version) || data.history_version <= version) {
        throw new Error('The server did not confirm the history clear.');
      }
      return data.history_version;
    },

    async beginHistoryExport(): Promise<{ history_version: number; received_through: string }> {
      signal.throwIfAborted();
      const { data, error } = await client.rpc('begin_session_export')
        .setHeader(authorizationHeader, bearer).abortSignal(signal);
      if (error) throw error;
      if (!Number.isSafeInteger(data?.history_version) || typeof data?.received_through !== 'string') {
        throw new Error('The server did not confirm the export boundary.');
      }
      return data;
    },

    async readGuestImportReceipt(sourceId: string): Promise<GuestImportReceipt | null> {
      signal.throwIfAborted();
      const { data, error } = await client.from('guest_imports')
        .select('id,user_id,source_id,task_count,session_count,preferences_applied')
        .eq('user_id', userId).eq('source_id', sourceId)
        .setHeader(authorizationHeader, bearer).abortSignal(signal).maybeSingle();
      if (error) throw error;
      signal.throwIfAborted();
      if (data && (data.user_id !== userId || data.source_id !== sourceId)) {
        throw new Error('The import receipt did not match this account and source.');
      }
      return data;
    },

    async importGuestData(request: GuestImportRequest): Promise<GuestImportReceipt> {
      signal.throwIfAborted();
      const { data, error } = await client.rpc('import_guest_data', request)
        .setHeader(authorizationHeader, bearer).abortSignal(signal);
      if (error) throw error;
      signal.throwIfAborted();
      const receipt = data?.receipt;
      if ((data?.status !== 'imported' && data?.status !== 'already_imported')
        || receipt?.user_id !== userId
        || (data.status === 'imported' && (receipt.id !== request.request_id || receipt.source_id !== request.source_archive_id))
        || receipt.task_count !== request.tasks.length || receipt.session_count !== request.sessions.length
        || receipt.preferences_applied !== Boolean(request.preferences)) {
        throw new Error('The server did not confirm this import.');
      }
      return receipt;
    },

    async recordCompletion(payload: CompletionPayload) {
      signal.throwIfAborted();
      const { data, error } = await client.rpc('record_session_completion', payload)
        .setHeader(authorizationHeader, bearer).abortSignal(signal);
      if (error) {
        if (error.message === 'HISTORY_CLEARED' || error.message === 'IDEMPOTENCY_CONFLICT'
          || error.code === 'PT404' || error.code === '22023') return 'rejected';
        throw error;
      }
      if (data?.status !== 'inserted' && data?.status !== 'already_recorded') {
        throw new Error('The server did not confirm the session.');
      }
      return 'saved';
    },

    async createTask(input: CreateTaskInput, id: string): Promise<AccountTask> {
      const values = {
        id, user_id: userId, title: input.title.trim(), tag: input.tag?.trim() || null,
        due_time: input.dueTime?.trim() || null, section: input.section ?? 'today',
        estimated_cycles: input.estimatedCycles ?? 1,
      };
      signal.throwIfAborted();
      const { data, error } = await client.from('tasks').insert(values).select()
        .setHeader(authorizationHeader, bearer).abortSignal(signal).single();
      if (!error && data) return mapTask(data as TaskRow);
      if (error?.code !== '23505') throw error ?? new Error('Task could not be saved.');
      signal.throwIfAborted();
      const existing = await taskRows().eq('id', id).maybeSingle();
      if (existing.error) throw existing.error;
      const row = existing.data as TaskRow | null;
      if (row && row.deleted_at === null && row.title === values.title && row.tag === values.tag
        && row.due_time === values.due_time && row.section === values.section
        && row.estimated_cycles === values.estimated_cycles) return mapTask(row);
      throw new AccountConflict();
    },

    async setTaskStatus(task: AccountTask): Promise<AccountTask> {
      signal.throwIfAborted();
      const { data, error } = await client.from('tasks')
        .update({ status: task.status === 'completed' ? 'pending' : 'completed' })
        .eq('user_id', userId).eq('id', task.id).eq('version', task.version).is('deleted_at', null)
        .select().setHeader(authorizationHeader, bearer).abortSignal(signal).maybeSingle();
      if (error) throw error;
      if (!data) throw new AccountConflict();
      return mapTask(data as TaskRow);
    },

    async setActiveTask(id: string | null, expectedVersion: number) {
      signal.throwIfAborted();
      const { data, error } = await client.rpc('set_active_task', {
        task_id: id, expected_active_task_version: expectedVersion,
      }).setHeader(authorizationHeader, bearer).abortSignal(signal);
      if (error?.code === 'PT409' || error?.code === 'PT404') throw new AccountConflict();
      if (error) throw error;
      return activeTaskSelection(data);
    },

    async deleteTask(task: AccountTask) {
      signal.throwIfAborted();
      const { data, error } = await client.rpc('delete_task', { task_id: task.id, expected_version: task.version })
        .setHeader(authorizationHeader, bearer).abortSignal(signal);
      if (error?.code === 'PT409' || error?.code === 'PT404') throw new AccountConflict();
      if (error) throw error;
      return activeTaskSelection(data);
    },

    async savePreferences(updates: Partial<Preferences>, expectedVersion: number) {
      const values = Object.fromEntries(
        (Object.keys(preferenceColumns) as (keyof Preferences)[])
          .filter((key) => updates[key] !== undefined)
          .map((key) => [preferenceColumns[key], updates[key]]),
      );
      signal.throwIfAborted();
      const { data, error } = await client.from('user_preferences').update(values)
        .eq('user_id', userId).eq('version', expectedVersion)
        .select().setHeader(authorizationHeader, bearer).abortSignal(signal).maybeSingle();
      if (error) throw error;
      if (!data) throw new AccountConflict();
      return mapPreferences(data as PreferenceRow);
    },
  };
}

