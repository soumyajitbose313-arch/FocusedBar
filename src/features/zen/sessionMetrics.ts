// ─── Session Metrics Calculation ──────────────────────────────────────────────

import type { FocusSession, Task } from '../../types/shared';

export interface DayFocusSummary {
  dayName: string;    // e.g. "Mon"
  dateKey: string;    // e.g. "2026-11-16"
  seconds: number;
  hours: number;
  cycles: number;
}

export interface TagMetric {
  tag: string;
  seconds: number;
  cycles: number;
  percentage: number;
}

/**
 * Returns focus sessions completed today (local midnight to midnight).
 */
export function getTodaySessions(sessions: FocusSession[]): FocusSession[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  return sessions.filter((s) => {
    if (s.phase !== 'focus') return false;
    const completed = new Date(s.completedAt);
    return completed >= today && completed < tomorrow;
  });
}

/**
 * Total focus seconds completed today.
 */
export function getTodayFocusSeconds(sessions: FocusSession[]): number {
  return getTodaySessions(sessions).reduce((acc, s) => acc + s.duration, 0);
}

/**
 * Total completed focus cycles today.
 */
export function getTodayCycles(sessions: FocusSession[]): number {
  return getTodaySessions(sessions).length;
}

/**
 * 7-day focus wave: calculates daily total focus time for each of the last 7 days.
 */
export function getSevenDayWave(sessions: FocusSession[]): DayFocusSummary[] {
  const result: DayFocusSummary[] = [];
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    d.setHours(0, 0, 0, 0);

    const nextD = new Date(d);
    nextD.setDate(nextD.getDate() + 1);

    const daySessions = sessions.filter((s) => {
      if (s.phase !== 'focus') return false;
      const completed = new Date(s.completedAt);
      return completed >= d && completed < nextD;
    });

    const seconds = daySessions.reduce((acc, s) => acc + s.duration, 0);
    const dateKey = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((value) => String(value).padStart(2, '0')).join('-');

    result.push({
      dayName: dayNames[d.getDay()],
      dateKey,
      seconds,
      hours: Math.round((seconds / 3600) * 10) / 10,
      cycles: daySessions.length,
    });
  }

  return result;
}

/**
 * Distribution of focus time across linked tasks/tags.
 */
export function getTagMetrics(sessions: FocusSession[], tasks: Task[] = []): TagMetric[] {
  const tagMap = new Map<string, { label: string; seconds: number; cycles: number }>();
  let totalSeconds = 0;

  sessions.forEach((s) => {
    if (s.phase !== 'focus') return;
    totalSeconds += s.duration;

    const taskTag = s.taskTag === undefined ? tasks.find((task) => task.id === s.taskId)?.tag : s.taskTag;
    const label = taskTag?.trim() || (s.taskId ? 'Unassigned project' : 'General Focus');
    const key = label.toLowerCase();
    const existing = tagMap.get(key) ?? { label, seconds: 0, cycles: 0 };
    tagMap.set(key, {
      label: existing.label,
      seconds: existing.seconds + s.duration,
      cycles: existing.cycles + 1,
    });
  });

  if (totalSeconds === 0) return [];

  const categories = Array.from(tagMap.values()).sort((a, b) => b.seconds - a.seconds);
  if (categories.length > 5) {
    const rest = categories.splice(4);
    categories.push({
      label: 'Other',
      seconds: rest.reduce((sum, category) => sum + category.seconds, 0),
      cycles: rest.reduce((sum, category) => sum + category.cycles, 0),
    });
  }
  // Distribute rounding points to the largest remainders so the display totals 100%.
  const portions = categories.map((category, index) => {
    const exact = (category.seconds / totalSeconds) * 100;
    const whole = Math.floor(exact);
    return { index, whole, remainder: exact - whole };
  });
  const unallocated = 100 - portions.reduce((sum, portion) => sum + portion.whole, 0);
  const extraPoints = new Set([...portions].sort((a, b) => b.remainder - a.remainder)
    .slice(0, unallocated).map((portion) => portion.index));
  return categories.map((category, index) => ({
    tag: category.label, seconds: category.seconds, cycles: category.cycles,
    percentage: portions[index].whole + (extraPoints.has(index) ? 1 : 0),
  }));
}

/**
 * Mindful cairn stones count: gentle reflection of completed work.
 * 1 stone per 25-minute focus session completed (up to 7 stones stacked).
 */
export function getCairnStoneCount(sessions: FocusSession[]): number {
  const todayCount = getTodayCycles(sessions);
  return Math.min(7, todayCount);
}

