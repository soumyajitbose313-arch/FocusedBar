import { useCallback, useEffect, useRef, useState } from 'react';
import type { Preferences, TimerState, TimerTask } from '../../../types/shared';
import {
  addFiveMinutes,
  advanceToNextPhase,
  createInitialTimerState,
  pauseTimer,
  phaseLabel,
  resetTimer,
  resumeTimer,
  skipPhase,
  startTimer,
  tickTimer,
} from '../timerMachine';
import { loadTimerState, recordSession, saveTimerState } from '../timerStorage';
import { useAccountTimer } from './useAccountTimer';
import { giveTimerFeedback, prepareTimerAudio } from '../timerFeedback';

const TICK_INTERVAL_MS = 1_000;

function restoreTimer(preferences: Preferences, saved: TimerState | undefined, scope?: string) {
  if (!saved) return createInitialTimerState(preferences);

  const durationMinutes = saved.phase === 'focus' ? preferences.focusDuration
    : saved.phase === 'shortBreak' ? preferences.shortBreakDuration : preferences.longBreakDuration;
  // Earlier builds sometimes stored the selected minutes as seconds.
  if (!saved.accountPhase && saved.totalDuration === durationMinutes) return resetTimer(saved, preferences);
  return !scope && saved.status === 'running' ? tickTimer(saved) : saved;
}

function startAccountPhase(
  state: TimerState,
  historyVersion: number | undefined,
  task?: TimerTask | null,
): TimerState {
  const running = startTimer(state);
  if (historyVersion === undefined || running === state || running.endTimestamp === null) return running;
  return {
    ...running,
    accountPhase: {
      id: crypto.randomUUID(),
      historyVersion,
      startedAt: new Date(running.endTimestamp - running.remainingTime * 1000).toISOString(),
      task: task ?? null,
    },
  };
}

function tickWithCompletion(state: TimerState, task?: TimerTask | null): TimerState {
  const next = tickTimer(state);
  if (state.status !== 'running' || next.status !== 'completed' || !state.accountPhase || state.endTimestamp === null) return next;
  return {
    ...next,
    accountPhase: {
      ...state.accountPhase,
      completedAt: new Date(state.endTimestamp).toISOString(),
      task: task === undefined ? state.accountPhase.task : task,
    },
  };
}

export function useFocusTimer(
  preferences: Preferences,
  activeTask?: TimerTask | null,
  onFocusPhaseComplete?: () => void,
  scope?: string,
  historyVersion?: number,
  soundEnabled = true,
) {
  const [legacy] = useState(() => loadTimerState(scope));
  const [initial] = useState(() => restoreTimer(preferences, legacy, scope));
  const [guestState, setGuestState] = useState(initial);
  const account = useAccountTimer(scope, initial);
  const { state: sharedState, transition: transitionAccount } = account;
  const ready = !scope || Boolean(sharedState);
  const persisted = scope ? sharedState ?? initial : guestState;
  const [now, setNow] = useState(Date.now);
  const state = scope && persisted.status === 'running' && persisted.endTimestamp !== null
    ? { ...persisted, remainingTime: Math.max(0, Math.min(persisted.remainingTime,
      Math.ceil((persisted.endTimestamp - now) / 1000))) }
    : persisted;

  const notifyFeedback = useCallback((previous: TimerState, next: TimerState) => {
    giveTimerFeedback(previous, next, soundEnabled);
  }, [soundEnabled]);

  const update = useCallback((transition: (state: TimerState) => TimerState) => {
    if (scope) void transitionAccount(transition, activeTask, onFocusPhaseComplete, notifyFeedback);
    else setGuestState(transition);
  }, [scope, transitionAccount, activeTask, onFocusPhaseComplete, notifyFeedback]);

  const runTimerAction = (transition: (state: TimerState) => TimerState) => {
    if (!ready || account.error) return;
    if (soundEnabled) prepareTimerAudio();
    update(transition);
  };

  // Apply saved settings to the next idle interval. A running timer keeps its endpoint.
  useEffect(() => {
    if (!ready || (scope && historyVersion === undefined) || persisted.status !== 'idle') return;
    const configured = resetTimer(persisted, preferences);
    if (configured.totalDuration === persisted.totalDuration
      && configured.cyclesBeforeLongBreak === persisted.cyclesBeforeLongBreak) return;
    queueMicrotask(() => update((timer) => timer.status === 'idle' ? resetTimer(timer, preferences) : timer));
  }, [historyVersion, persisted, preferences, ready, scope, update]);

  // Guest persistence stays independent from the signed-in timer and its queue.
  const previousGuestState = useRef(initial);
  const guestCompletionHandled = useRef(legacy?.status === 'completed');
  useEffect(() => {
    if (scope) return;
    const previous = previousGuestState.current;
    previousGuestState.current = guestState;
    if (previous.status !== guestState.status) notifyFeedback(previous, guestState);
    saveTimerState(guestState);
    if (guestState.status !== 'completed') {
      guestCompletionHandled.current = false;
      return;
    }
    if (guestCompletionHandled.current) return;
    guestCompletionHandled.current = true;
    recordSession(guestState.totalDuration, guestState.phase, activeTask?.id ?? null, activeTask?.title ?? null);
    if (guestState.phase === 'focus') onFocusPhaseComplete?.();
  }, [activeTask, guestState, onFocusPhaseComplete, notifyFeedback, scope]);

  // A restored running timer can unlock its completion cue on the next interaction.
  useEffect(() => {
    if (!ready || persisted.status !== 'running' || !soundEnabled) return;
    const listeners = new AbortController();
    const unlock = () => {
      prepareTimerAudio();
      listeners.abort();
    };
    window.addEventListener('click', unlock, { signal: listeners.signal });
    window.addEventListener('keydown', unlock, { signal: listeners.signal });
    return () => listeners.abort();
  }, [persisted.status, ready, soundEnabled]);

  useEffect(() => {
    if (!ready || persisted.status !== 'running') return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (!scope || time >= (persisted.endTimestamp ?? Infinity)) {
        update((timer) => tickWithCompletion(timer, activeTask));
      }
    };
    const interval = window.setInterval(tick, TICK_INTERVAL_MS);
    const onVisibility = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', onVisibility);
    tick();
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeTask, persisted.endTimestamp, persisted.status, ready, scope, update]);

  const isCompleted = ready && persisted.status === 'completed';
  return {
    state,
    ready,
    error: account.error,
    retry: account.retry,
    start: () => runTimerAction((timer) => startAccountPhase(timer, historyVersion, activeTask)),
    pause: () => runTimerAction((timer) => pauseTimer(tickWithCompletion(timer, activeTask))),
    resume: () => runTimerAction(resumeTimer),
    reset: (focusMinutes?: number) => runTimerAction((timer) => resetTimer(timer,
      focusMinutes && timer.phase === 'focus' ? { ...preferences, focusDuration: focusMinutes } : preferences)),
    skip: () => runTimerAction((timer) => skipPhase(timer, preferences)),
    addFiveMinutes: () => update(addFiveMinutes),
    startBreak: () => runTimerAction((timer) =>
      startAccountPhase(advanceToNextPhase(timer, preferences), historyVersion, activeTask)),
    skipBreak: () => update((timer) => {
      if (timer.status !== 'completed' || timer.phase !== 'focus') return timer;
      return skipPhase(advanceToNextPhase(timer, preferences), preferences);
    }),
    returnToRoom: () => update((timer) => advanceToNextPhase(timer, preferences)),
    currentPhaseLabel: phaseLabel(state.phase),
    isCompleted,
    completedPhase: isCompleted ? persisted.phase : null,
    completedDuration: isCompleted ? persisted.totalDuration : 0,
  };
}
