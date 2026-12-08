// ─── Task Storage Adapter ─────────────────────────────────────────────────────

import type { Task } from '../../types/shared';
import type { CreateTaskInput } from './taskTypes';

const TASKS_KEY = 'focusedbar-tasks';
const ACTIVE_TASK_KEY = 'focusedbar-active-task-id';

function readGuestValue(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'task-' + Date.now() + '-' + Math.random().toString(36).substring(2, 9);
}

/**
 * Load all stored tasks from localStorage.
 */
export function loadTasks(): Task[] {
  const saved = readGuestValue(TASKS_KEY);
  return Array.isArray(saved) ? saved : [];
}

/**
 * Save tasks list to localStorage.
 */
function saveTasks(tasks: Task[]): void {
  try {
    localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // Keep guest actions usable when browser persistence is unavailable.
  }
}

/**
 * Load currently pinned Hero Intent task ID.
 */
export function loadActiveTaskId(): string | null {
  const id = readGuestValue(ACTIVE_TASK_KEY);
  return typeof id === 'string' ? id : null;
}

/**
 * Set or clear the pinned Hero Intent task ID.
 */
export function saveActiveTaskId(id: string | null): void {
  try {
    if (id === null) localStorage.removeItem(ACTIVE_TASK_KEY);
    else localStorage.setItem(ACTIVE_TASK_KEY, JSON.stringify(id));
  } catch {
    // The selection remains available for the current guest page.
  }
}

/**
 * Create and persist a new task.
 */
export function createTask(input: CreateTaskInput): { task: Task; tasks: Task[] } {
  const newTask: Task = {
    id: generateId(),
    title: input.title.trim(),
    tag: input.tag?.trim() || null,
    dueTime: input.dueTime?.trim() || null,
    estimatedCycles: Math.min(4, Math.max(1, input.estimatedCycles ?? 1)),
    completedCycles: 0,
    section: input.section ?? 'today',
    status: 'pending',
    createdAt: new Date().toISOString(),
    completedAt: null,
  };

  const tasks = loadTasks();
  const updatedTasks = [newTask, ...tasks];
  saveTasks(updatedTasks);

  return { task: newTask, tasks: updatedTasks };
}

/**
 * Update an existing task.
 */
export function updateTask(id: string, updates: Partial<Task>): Task[] {
  const tasks = loadTasks();
  const updatedTasks = tasks.map((t) => (t.id === id ? { ...t, ...updates } : t));
  saveTasks(updatedTasks);
  return updatedTasks;
}

/**
 * Delete a task. If it was active, active task is cleared.
 */
export function deleteTask(id: string): { tasks: Task[]; wasActive: boolean } {
  const activeId = loadActiveTaskId();
  const tasks = loadTasks().filter((t) => t.id !== id);
  saveTasks(tasks);

  const wasActive = activeId === id;
  if (wasActive) {
    saveActiveTaskId(null);
  }

  return { tasks, wasActive };
}

/**
 * Toggle task completion status.
 */
export function toggleTaskComplete(id: string): { tasks: Task[]; completed: boolean } {
  const tasks = loadTasks();
  let completed = false;

  const updatedTasks = tasks.map((t) => {
    if (t.id !== id) return t;
    const isNowComplete = t.status !== 'completed';
    completed = isNowComplete;
    return {
      ...t,
      status: isNowComplete ? ('completed' as const) : ('pending' as const),
      completedAt: isNowComplete ? new Date().toISOString() : null,
    };
  });

  saveTasks(updatedTasks);

  // If active task was completed, we can keep it pinned or let user unpin/switch
  return { tasks: updatedTasks, completed };
}

/**
 * Promote or demote task between 'today' and 'backlog'.
 */
export function moveTaskSection(id: string, section: 'today' | 'backlog'): Task[] {
  return updateTask(id, { section });
}

/**
 * Increment completed cycles on a task when a focus session ends.
 */
export function incrementTaskCycle(id: string): Task[] {
  const tasks = loadTasks();
  const updated = tasks.map((t) => {
    if (t.id !== id) return t;
    const nextCompleted = t.completedCycles + 1;
    return {
      ...t,
      completedCycles: nextCompleted,
      // If completed all estimated cycles, optionally keep as active or allow user to mark done
    };
  });
  saveTasks(updated);
  return updated;
}

