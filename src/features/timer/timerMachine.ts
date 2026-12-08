// ─── Pure timer state machine ─────────────────────────────────────────────────
//
// Every function is pure: (state, …args) → newState.
// Side effects (persistence, intervals, RAF) live in the React hook only.

import type { Preferences, TimerPhase, TimerState } from '../../types/shared';

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Duration in seconds for a given phase, read from preferences. */
function durationForPhase(phase: TimerPhase, prefs: Preferences): number {
  switch (phase) {
    case 'focus':
      return prefs.focusDuration * 60;
    case 'shortBreak':
      return prefs.shortBreakDuration * 60;
    case 'longBreak':
      return prefs.longBreakDuration * 60;
  }
}

/** Human-readable label for a timer phase. */
export function phaseLabel(phase: TimerPhase): string {
  switch (phase) {
    case 'focus':
      return 'Focus';
    case 'shortBreak':
      return 'Short Break';
    case 'longBreak':
      return 'Long Break';
  }
}

// ── State creators ───────────────────────────────────────────────────────────

/**
 * Build the initial idle timer state from user preferences.
 */
export function createInitialTimerState(prefs: Preferences): TimerState {
  const duration = durationForPhase('focus', prefs);
  return {
    phase: 'focus',
    status: 'idle',
    accountPhase: undefined,
    totalDuration: duration,
    remainingTime: duration,
    endTimestamp: null,
    pausedAt: null,
    currentInterval: 1,
    cyclesBeforeLongBreak: prefs.cyclesBeforeLongBreak,
    completedCycles: 0,
  };
}

// ── Transitions ──────────────────────────────────────────────────────────────

/**
 * Start (or restart) the timer. Sets an absolute end timestamp so that
 * background tabs cannot cause drift.
 */
export function startTimer(state: TimerState): TimerState {
  if (state.status === 'running') return state;

  const remaining = state.pausedAt ?? state.remainingTime;
  return {
    ...state,
    status: 'running',
    endTimestamp: Date.now() + remaining * 1000,
    pausedAt: null,
    remainingTime: remaining,
  };
}

/**
 * Pause the timer. Freezes `pausedAt` to the remaining seconds computed
 * from the absolute end timestamp.
 */
export function pauseTimer(state: TimerState): TimerState {
  if (state.status !== 'running' || state.endTimestamp === null) return state;

  const remaining = Math.max(
    0,
    Math.ceil((state.endTimestamp - Date.now()) / 1000),
  );
  return {
    ...state,
    status: 'paused',
    remainingTime: remaining,
    pausedAt: remaining,
    endTimestamp: null,
  };
}

/**
 * Resume from a paused state. Recomputes a fresh end timestamp from the
 * frozen `pausedAt` value.
 */
export function resumeTimer(state: TimerState): TimerState {
  if (state.status !== 'paused' || state.pausedAt === null) return state;

  return {
    ...state,
    status: 'running',
    endTimestamp: Date.now() + state.pausedAt * 1000,
    remainingTime: state.pausedAt,
    pausedAt: null,
  };
}

/**
 * Reset the timer back to idle with the full duration for the current phase.
 * Optionally accepts fresh preferences to pick up duration changes.
 */
export function resetTimer(
  state: TimerState,
  prefs: Preferences,
): TimerState {
  const duration = durationForPhase(state.phase, prefs);
  return {
    ...state,
    status: 'idle',
    accountPhase: undefined,
    totalDuration: duration,
    remainingTime: duration,
    endTimestamp: null,
    pausedAt: null,
    currentInterval: Math.min(state.currentInterval, prefs.cyclesBeforeLongBreak),
    cyclesBeforeLongBreak: prefs.cyclesBeforeLongBreak,
  };
}

/**
 * Determine the next phase given the current state.
 *
 * Transition rules:
 *  - focus → shortBreak  (unless enough cycles completed → longBreak)
 *  - shortBreak → focus  (next interval)
 *  - longBreak  → focus  (reset interval counter)
 */
export function getNextPhase(state: TimerState): TimerPhase {
  switch (state.phase) {
    case 'focus': {
      // After completing `cyclesBeforeLongBreak` focus intervals → long break
      const completedAfterThis = state.completedCycles + (state.status === 'completed' ? 0 : 1);
      if (completedAfterThis >= state.cyclesBeforeLongBreak) {
        return 'longBreak';
      }
      return 'shortBreak';
    }
    case 'shortBreak':
      return 'focus';
    case 'longBreak':
      return 'focus';
  }
}

/**
 * Skip to the next phase without waiting for the current one to finish.
 */
export function skipPhase(
  state: TimerState,
  prefs: Preferences,
): TimerState {
  if (state.status === 'completed') return advanceToNextPhase(state, prefs);
  const nextPhase = getNextPhase(state);
  const duration = durationForPhase(nextPhase, prefs);

  // Update cycles & interval tracking
  let { completedCycles, currentInterval } = state;

  if (state.phase === 'focus') {
    completedCycles += 1;
  }

  if (nextPhase === 'focus') {
    // After a long break, reset the cycle counter and interval
    if (state.phase === 'longBreak') {
      completedCycles = 0;
      currentInterval = 1;
    } else {
      currentInterval += 1;
    }
  }

  return {
    ...state,
    phase: nextPhase,
    status: 'idle',
    accountPhase: undefined,
    totalDuration: duration,
    remainingTime: duration,
    endTimestamp: null,
    pausedAt: null,
    currentInterval,
    completedCycles,
    cyclesBeforeLongBreak: prefs.cyclesBeforeLongBreak,
  };
}

/**
 * Add 5 minutes (300 s) to the timer. Only allowed while running or paused.
 */
export function addFiveMinutes(state: TimerState): TimerState {
  const EXTRA = 300;

  if (state.status === 'running' && state.endTimestamp !== null) {
    return {
      ...state,
      totalDuration: state.totalDuration + EXTRA,
      endTimestamp: state.endTimestamp + EXTRA * 1000,
      remainingTime: state.remainingTime + EXTRA,
    };
  }

  if (state.status === 'paused' && state.pausedAt !== null) {
    return {
      ...state,
      totalDuration: state.totalDuration + EXTRA,
      remainingTime: state.remainingTime + EXTRA,
      pausedAt: state.pausedAt + EXTRA,
    };
  }

  return state;
}

/**
 * Recalculate `remainingTime` from the absolute `endTimestamp`.
 *
 * Returns the state unchanged when not running. When the countdown reaches
 * zero the status transitions to `completed`.
 */
export function tickTimer(state: TimerState): TimerState {
  if (state.status !== 'running' || state.endTimestamp === null) return state;

  const remaining = Math.max(
    0,
    Math.ceil((state.endTimestamp - Date.now()) / 1000),
  );

  if (remaining <= 0) {
    // Update completed cycles when a focus phase finishes
    const completedCycles =
      state.phase === 'focus'
        ? state.completedCycles + 1
        : state.completedCycles;

    return {
      ...state,
      status: 'completed',
      remainingTime: 0,
      endTimestamp: null,
      pausedAt: null,
      completedCycles,
    };
  }

  return {
    ...state,
    remainingTime: remaining,
  };
}

/**
 * Advance from a `completed` state into the next phase (idle).
 * Use this after the completion event has been handled (session recorded, etc.).
 */
export function advanceToNextPhase(
  state: TimerState,
  prefs: Preferences,
): TimerState {
  if (state.status !== 'completed') return state;

  const nextPhase = getNextPhase(state);

  const duration = durationForPhase(nextPhase, prefs);

  let { currentInterval, completedCycles } = state;

  if (nextPhase === 'focus') {
    if (state.phase === 'longBreak') {
      completedCycles = 0;
      currentInterval = 1;
    } else {
      currentInterval += 1;
    }
  }

  return {
    ...state,
    phase: nextPhase,
    status: 'idle',
    accountPhase: undefined,
    totalDuration: duration,
    remainingTime: duration,
    endTimestamp: null,
    pausedAt: null,
    currentInterval,
    completedCycles,
    cyclesBeforeLongBreak: prefs.cyclesBeforeLongBreak,
  };
}
