// ============================================
// FocusedBar — Shared TypeScript Types
// ============================================

export type TimerPhase = 'focus' | 'shortBreak' | 'longBreak';
export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';

export interface TimerTask {
  id: string;
  title: string;
  tag: string | null;
}

export interface TimerState {
  accountPhase?: {
    id: string;
    historyVersion: number;
    startedAt: string;
    completedAt?: string;
    task: TimerTask | null;
  };
  phase: TimerPhase;
  status: TimerStatus;
  totalDuration: number;       // total phase duration in seconds
  remainingTime: number;       // seconds remaining
  endTimestamp: number | null;  // absolute end time (Date.now()-based) — no drift on background tabs
  pausedAt: number | null;     // remaining seconds snapshot when paused
  currentInterval: number;     // 1-based focus interval index
  cyclesBeforeLongBreak: number;
  completedCycles: number;     // total completed focus phases in this sequence
}

export interface FocusSession {
  id: string;
  startedAt: string;   // ISO-8601
  completedAt: string;  // ISO-8601
  duration: number;     // actual focus seconds
  phase: TimerPhase;
  taskId: string | null;
  taskTitle: string | null;
  taskTag?: string | null;
}

export interface Task {
  id: string;
  title: string;
  tag: string | null;
  dueTime: string | null;
  estimatedCycles: number;     // 1–4
  completedCycles: number;
  section: 'today' | 'backlog';
  status: 'pending' | 'active' | 'completed';
  createdAt: string;
  completedAt: string | null;
}

export interface Preferences {
  theme: string;
  focusDuration: number;       // minutes
  shortBreakDuration: number;  // minutes
  longBreakDuration: number;   // minutes
  cyclesBeforeLongBreak: number;
  autoStartNextPhase: boolean;
  breathingGuidance: boolean;
  continuousAmbience: boolean;
  reducedMotion: boolean;
  customAccent: string | null;
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'matcha-mist',
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  cyclesBeforeLongBreak: 4,
  autoStartNextPhase: false,
  breathingGuidance: false,
  continuousAmbience: false,
  reducedMotion: false,
  customAccent: null,
};

export const FOCUS_PRESETS = [15, 25, 45, 50] as const;
