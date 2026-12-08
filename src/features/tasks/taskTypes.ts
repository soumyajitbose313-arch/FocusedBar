// ─── Task data types ──────────────────────────────────────────────────────────

import type { Task } from '../../types/shared';

export type { Task };

export type TaskSection = 'today' | 'backlog';

export interface CreateTaskInput {
  title: string;
  tag?: string | null;
  dueTime?: string | null;
  estimatedCycles?: number;
  section?: TaskSection;
}

export type TaskFilter = 'all' | string;

