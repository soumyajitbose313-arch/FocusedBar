// ─── FocusRoomPage — Stitch Exact Desktop Deep Work Sanctuary Page ─────────────

import React, { useState, useCallback, useEffect } from 'react';
import { useAccountWorkspace } from '../features/account/accountWorkspace';
import { createExampleTasks } from '../features/tasks/exampleTasks';
import type { CreateTaskInput } from '../features/tasks/taskTypes';
import { usePreferences } from '../app/appearanceContext';
import { FocusRoomLayout } from '../components/layout/FocusRoomLayout';
import { PhaseComplete } from '../features/timer/components/PhaseComplete';
import { TimerControls } from '../features/timer/components/TimerControls';
import { TimerFace } from '../features/timer/components/TimerFace';
import { useCompletionSync } from '../features/timer/hooks/useCompletionSync';
import { useFocusTimer } from '../features/timer/hooks/useFocusTimer';
import { HeroIntentBar } from '../features/tasks/components/HeroIntentBar';
import { TaskCanvas } from '../features/tasks/components/TaskCanvas';
import { useAccountHistory } from '../features/zen/hooks/useAccountHistory';
import { ZenStatsPanel } from '../features/zen/components/ZenStatsPanel';
import { SettingsPanel } from '../features/settings/components/SettingsPanel';
import { AmbientMixerDock } from '../features/soundscape/components/AmbientMixerDock';
import type { AmbientLevels } from '../features/soundscape/components/AmbientMixerDock';
import { audioEngine } from '../features/soundscape/audioEngine';
import {
  loadTasks,
  loadActiveTaskId,
  saveActiveTaskId,
  createTask,
  deleteTask,
  toggleTaskComplete,
  incrementTaskCycle,
} from '../features/tasks/taskStorage';
import { guestHistoryEvent, guestSessionsKey, loadSessions } from '../features/timer/timerStorage';
import { getTodayFocusSeconds } from '../features/zen/sessionMetrics';
import type { Task } from '../features/tasks/taskTypes';

export const FocusRoomPage: React.FC = () => {
  const { preferences, updatePreferences } = usePreferences();

  const account = useAccountWorkspace();
  const scope = account?.scope;
  const completionSync = useCompletionSync(scope, account?.refresh);
  // Release private playback whenever a workspace is left.
  useEffect(() => () => audioEngine.stop(), []);

  // Panels state
  const [isTasksOpen, setIsTasksOpen] = useState(false);
  const [isZenOpen, setIsZenOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMixerExpanded, setIsMixerExpanded] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [ambientLevels, setAmbientLevels] = useState<AmbientLevels>({ stream: 65, rain: 40, forest: 25, theta: 0 });
  const [timerSounds, setTimerSounds] = useState(true);
  const cloudHistory = useAccountHistory(scope, account?.snapshot?.historyVersion, isZenOpen);

  // Panel handlers with mutual exclusion
  const handleOpenTasks = useCallback(() => {
    setIsZenOpen(false);
    setIsSettingsOpen(false);
    setIsTasksOpen(true);
  }, []);

  const handleOpenZen = useCallback(() => {
    setIsTasksOpen(false);
    setIsSettingsOpen(false);
    setIsZenOpen(true);
  }, []);

  const handleOpenSettings = useCallback(() => {
    setIsTasksOpen(false);
    setIsZenOpen(false);
    setIsSettingsOpen(true);
  }, []);

  const handleCloseAll = useCallback(() => {
    setIsTasksOpen(false);
    setIsZenOpen(false);
    setIsSettingsOpen(false);
  }, []);
  const [guestTasks, setTasks] = useState<Task[]>(() => {
    if (scope) return [];
    const loaded = loadTasks();
    return loaded.length ? loaded : createExampleTasks();
  });

  const tasks = account ? account.snapshot?.tasks ?? [] : guestTasks;

  const [guestActiveTaskId, setGuestActiveTaskId] = useState<string | null>(() =>
    scope ? null : loadActiveTaskId() ?? 'task-1');
  const activeTaskId = account ? account.snapshot?.activeTaskId ?? null : guestActiveTaskId;

  const [guestSessions, setGuestSessions] = useState(() => scope ? [] : loadSessions());
  useEffect(() => {
    if (scope) return;
    const refresh = () => setGuestSessions(loadSessions());
    const onStorage = (event: StorageEvent) => {
      if (event.key === guestSessionsKey || event.key === null) refresh();
    };
    window.addEventListener(guestHistoryEvent, refresh);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(guestHistoryEvent, refresh);
      window.removeEventListener('storage', onStorage);
    };
  }, [scope]);

  const sessions = scope ? cloudHistory?.report?.sessions ?? [] : guestSessions;
  const todayHours = Math.round((getTodayFocusSeconds(sessions) / 3600) * 10) / 10;

  // Active hero task
  const activeTask = tasks.find((t) => t.id === activeTaskId) ?? tasks[0] ?? null;

  // Callback when a focus session completes: increment cycle on active task
  const handleFocusPhaseComplete = useCallback(() => {
    if (!scope && activeTask) {
      const updated = incrementTaskCycle(activeTask.id);
      if (updated.length) setTasks(updated);
    }
  }, [activeTask, scope]);

  // Timer hook with active task linkage
  const timer = useFocusTimer(
    preferences,
    account && !account.snapshot ? undefined : activeTask,
    handleFocusPhaseComplete,
    scope,
    cloudHistory?.report?.version ?? account?.snapshot?.historyVersion,
    timerSounds,
  );

  // Task Actions
  const handleSetHero = (id: string | null) => {
    if (account) {
      void account.setActiveTask(id);
      return;
    }
    setGuestActiveTaskId(id);
    saveActiveTaskId(id);
  };

  const handleToggleComplete = (id: string) => {
    if (account) { void account.toggleTask(id); return; }
    const { tasks: updatedTasks } = toggleTaskComplete(id);
    setTasks(updatedTasks);
  };

  const handleDeleteTask = async (id: string) => {
    if (account) return account.deleteTask(id);
    const { tasks: updatedTasks, wasActive } = deleteTask(id);
    setTasks(updatedTasks);
    if (wasActive) {
      setGuestActiveTaskId(updatedTasks[0]?.id ?? null);
    }
    return true;
  };

  const handleCreateTask = async (input: CreateTaskInput) => {
    if (account) {
      const task = await account.createTask(input);
      if (!task) return false;
      if (!activeTaskId) handleSetHero(task.id);
      return true;
    }
    const { task, tasks: updatedTasks } = createTask(input);
    setTasks(updatedTasks);
    if (!activeTaskId) handleSetHero(task.id);
    return true;
  };

  // Soundscape toggle
  const handleToggleSoundscape = () => {
    if (isAudioPlaying) {
      audioEngine.mute();
      setIsAudioPlaying(false);
    } else {
      audioEngine.play({
        stream: ambientLevels.stream / 100,
        rain: ambientLevels.rain / 100,
        forest: ambientLevels.forest / 100,
        theta: ambientLevels.theta / 100,
      }, 0.7);
      setIsAudioPlaying(true);
    }
  };

  const handleAmbientLevel = (layer: keyof AmbientLevels, value: number) => {
    setAmbientLevels((levels) => ({ ...levels, [layer]: value }));
    if (isAudioPlaying) audioEngine.setLayerVolume(layer, value / 100);
  };

  const handleSelectPreset = (mins: number) => {
    void updatePreferences({ focusDuration: mins });
    if (!account && timer.state.status === 'idle') timer.reset(mins);
  };

  // ── Global Keyboard Shortcuts ──────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        !timer.ready || timer.error ||
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.tagName === 'BUTTON' ||
        target.closest('[role="dialog"]') !== null ||
        isTasksOpen || isZenOpen || isSettingsOpen || timer.isCompleted ||
        target.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (timer.state.status === 'idle') timer.start();
        else if (timer.state.status === 'running') timer.pause();
        else if (timer.state.status === 'paused') timer.resume();
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        timer.skip();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        document.getElementById('reset-timer-btn')?.click();
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        setIsTasksOpen((prev) => {
          if (!prev) {
            setIsZenOpen(false);
            setIsSettingsOpen(false);
          }
          return !prev;
        });
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        setIsZenOpen((prev) => {
          if (!prev) {
            setIsTasksOpen(false);
            setIsSettingsOpen(false);
          }
          return !prev;
        });
      } else if (e.key === 'Escape') {
        handleCloseAll();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [timer, handleCloseAll, isTasksOpen, isZenOpen, isSettingsOpen]);

  return (
    <>
      <FocusRoomLayout
        onOpenSettings={handleOpenSettings}
        onOpenTasks={handleOpenTasks}
        onOpenZen={handleOpenZen}
        onOpenMixer={() => { setIsMixerExpanded(true); document.getElementById('ambient-sound-dock')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }}
        isAudioPlaying={isAudioPlaying}
        onToggleAudio={handleToggleSoundscape}
        currentInterval={timer.state.currentInterval}
        cyclesBeforeLongBreak={timer.state.cyclesBeforeLongBreak}
        taskCount={tasks.filter((t) => t.status !== 'completed').length}
        todayHours={todayHours}
        focusDuration={preferences.focusDuration}
        shortBreakDuration={preferences.shortBreakDuration}
        onSelectFocusPreset={handleSelectPreset}
      >
        {account && account.error && !isTasksOpen && !isSettingsOpen && (
          <div role="alert" className="mb-4 max-w-sm text-center text-sm text-body">
            {account.error}{' '}
            <button className="underline" onClick={() => void account.refresh()}>Refresh workspace</button>
          </div>
        )}
        {account && !account.snapshot && account.busy && (
          <p role="status" className="mb-3 text-sm text-muted">Loading account workspace…</p>
        )}
        {completionSync.notice && (
          <p role="status" className="mb-3 max-w-sm text-center text-sm text-muted">
            {completionSync.notice}{' '}
            <button className="underline" onClick={completionSync.retry}>Check sync</button>
          </p>
        )}
        {timer.error && !timer.isCompleted ? (
          <p role="alert" className="mb-3 text-center text-sm text-body">
            {timer.error}{' '}
            <button className="underline" onClick={timer.retry}>Retry timer storage</button>
          </p>
        ) : !timer.ready && <p role="status" className="mb-3 text-sm text-muted">Restoring timer…</p>}
        {/* Timer Display */}
        <TimerFace
          state={timer.state}
          currentPhaseLabel={timer.currentPhaseLabel}
          onAddFiveMinutes={timer.addFiveMinutes}
        />

        {/* Sleek Tactile Timer Controls */}
        <TimerControls
          status={timer.state.status}
          phase={timer.state.phase}
          disabled={!timer.ready || Boolean(timer.error)}
          onStart={timer.start}
          onPause={timer.pause}
          onResume={timer.resume}
          onReset={timer.reset}
          onSkip={timer.skip}
        />

        {/* Hero Task Card */}
        <HeroIntentBar
          activeTask={activeTask}
          onOpenCanvas={handleOpenTasks}
          onToggleComplete={() => {
            if (activeTask) handleToggleComplete(activeTask.id);
          }}
        />

        {/* Bottom Floating Ambient Sound Mixer Dock */}
        <div className="w-full mt-7">
          <AmbientMixerDock
            isExpanded={isMixerExpanded}
            onExpandedChange={setIsMixerExpanded}
            isMasterPlaying={isAudioPlaying}
            onToggleMaster={handleToggleSoundscape}
            levels={ambientLevels}
            onLevelChange={handleAmbientLevel}
          />
        </div>
      </FocusRoomLayout>

      {/* Flyout Drawers & Modals (Rendered at Root Viewport Level with proper z-index elevation) */}
      {/* Left Flyout Drawer: Tasks Canvas */}
      <TaskCanvas
        isOpen={isTasksOpen}
        onClose={() => setIsTasksOpen(false)}
        tasks={tasks}
        focusDuration={preferences.focusDuration}
        activeTaskId={activeTaskId}
        onSetHero={handleSetHero}
        onToggleComplete={handleToggleComplete}
        onDelete={handleDeleteTask}
        onCreateTask={handleCreateTask}
        accountUnavailable={Boolean(account && (!account.snapshot || account.busy))}
        accountError={account?.error}
        onRefreshAccount={account?.refresh}
      />

      {/* Right Flyout Drawer: Zen & Stats */}
      <ZenStatsPanel
        key={scope && isZenOpen ? "account-zen-open" : "zen-closed"}
        isOpen={isZenOpen}
        guestSessions={guestSessions}
        cloudHistory={cloudHistory}
        tasks={tasks}
        onClose={() => setIsZenOpen(false)}
      />

      {/* App Theme & Preferences Modal */}
      <SettingsPanel
        key={isSettingsOpen ? 'open-' + Boolean(account?.snapshot) : 'closed'}
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        timerSounds={timerSounds}
        onTimerSoundsChange={setTimerSounds}
      />

      {/* Completion Overlay */}
      {timer.isCompleted && timer.completedPhase && (
        <PhaseComplete
          phase={timer.completedPhase}
          duration={timer.completedDuration}
          taskTitle={timer.state.accountPhase ? timer.state.accountPhase.task?.title : activeTask?.title}
          storageError={timer.error}
          onRetryStorage={timer.retry}
          onStartBreak={timer.startBreak}
          onSkipBreak={timer.skipBreak}
          onReturnToRoom={timer.returnToRoom}
          onStartNextFocus={timer.startBreak}
        />
      )}
    </>
  );
};
