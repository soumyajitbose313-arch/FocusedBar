// ─── TimerFace — Stitch Exact Hero Timer Zone with Halo & Orbital Rings ───────

import React from 'react';
import { formatTime } from '../../../lib/formatDuration';
import type { TimerState } from '../../../types/shared';

interface TimerFaceProps {
  state: TimerState;
  currentPhaseLabel: string;
  onAddFiveMinutes: () => void;
}

export const TimerFace: React.FC<TimerFaceProps> = ({
  state,
  currentPhaseLabel,
  onAddFiveMinutes,
}) => {
  const isBreak = state.phase === 'shortBreak' || state.phase === 'longBreak';

  // SVG circumference for r=42 is 2 * PI * 42 ~= 263.89 (~264)
  const circumference = 264;
  const progressRatio =
    state.totalDuration > 0
      ? (state.totalDuration - state.remainingTime) / state.totalDuration
      : 0;
  const dashOffset = Math.max(0, circumference - circumference * progressRatio);

  const phaseTagText = isBreak ? 'REST & RECHARGE' : 'DEEP FOCUS SANCTUARY';
  const badgeText = isBreak
    ? 'Refresh & Recharge'
    : currentPhaseLabel
      ? `${currentPhaseLabel} · Pomodoro`
      : 'Deep Session · Pomodoro';

  return (
    <div className="flex flex-col items-center">
      {/* Top Focus State Indicator Tag */}
      <div className="flex items-center gap-2 mb-5">
        <div
          className="glass-card px-3 sm:px-4 py-1.5 rounded-full flex items-center gap-1.5 sm:gap-2 whitespace-nowrap text-xs font-semibold tracking-wide border border-glass-edge/95 shadow-xs"
          style={{ color: 'var(--accent-deep)' }}
        >
          <span
            className="w-2.5 h-2.5 rounded-full animate-ping"
            style={{ background: 'var(--accent-primary)' }}
          />
          <span className="uppercase text-[9px] min-[360px]:text-[11px] tracking-widest font-extrabold">
            {phaseTagText}
          </span>
          <span className="text-decoration">|</span>
          <span className="text-subtle text-[10px] min-[360px]:text-xs font-medium">
            Session {state.currentInterval} of {state.cyclesBeforeLongBreak}
          </span>

        </div>
      </div>

      {/* HERO TIMER ZONE: Multi-layered frosted glass halo disc with orbit rings */}
      <div className="relative w-[min(320px,calc(100vw_-_56px))] aspect-square sm:w-[410px] flex items-center justify-center select-none group">
        {/* Outer Soft Ambient Light Halo Bloom */}
        <div
          className="absolute inset-0 rounded-full blur-3xl opacity-50 transition-all duration-700 animate-breath"
          style={{
            background:
              'radial-gradient(circle, var(--accent-glow) 0%, transparent 70%)',
          }}
        />

        {/* Decorative Concentric Orbit Ring 1 (Tick marks & orbit path) */}
        <div className="absolute inset-1 sm:inset-2 rounded-full border border-control/40 pointer-events-none" />
        <div className="absolute inset-[-10px] sm:inset-[-12px] rounded-full border border-dashed border-[var(--border-subtle)] pointer-events-none" />

        {/* Concentric Subtle Orbit Dots */}
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full shadow-xs"
          style={{ background: 'var(--accent-primary)' }}
        />
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-decoration" />
        <div className="absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-decoration" />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-decoration" />

        {/* Outer Frosted Halo Disc */}
        <div className="absolute inset-2 sm:inset-3 rounded-full bg-surface/40 backdrop-blur-md border border-glass-edge/80 shadow-lg pointer-events-none" />

        {/* SVG Progress Ring */}
        <svg
          className="w-full h-full -rotate-90 transform drop-shadow-sm relative z-10"
          viewBox="0 0 100 100"
        >
          {/* Background Static Track */}
          <circle
            className="transition-colors duration-500"
            cx="50"
            cy="50"
            fill="none"
            r="42"
            stroke="var(--ring-track)"
            strokeWidth="4.2"
          />
          {/* Active Dynamic Progress Segment */}
          <circle
            className="transition-all duration-500 ease-out"
            cx="50"
            cy="50"
            fill="none"
            id="timer-progress-circle"
            r="42"
            stroke="url(#dynamicGrad)"
            strokeDasharray="264"
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            strokeWidth="4.2"
          />
          <defs>
            <linearGradient id="dynamicGrad" x1="0%" x2="100%" y1="0%" y2="100%">
              <stop offset="0%" stopColor="var(--ring-stop-1)" />
              <stop offset="100%" stopColor="var(--ring-stop-2)" />
            </linearGradient>
          </defs>
        </svg>

        {/* Inner Frosted Core with Breath Guide & Tactile Typography */}
        <div className="absolute inset-8 sm:inset-9 rounded-full glass-surface timer-core border border-glass-edge/95 shadow-2xl flex flex-col items-center justify-center text-center p-5 z-20 transition-all duration-300 group-hover:scale-[1.015]">
          {/* Subtle Session Mode Tag */}
          <div className="flex items-center gap-1.5 mb-1 px-3 py-0.5 rounded-full bg-surface-muted/70 border border-edge/50">
            <span
              className="w-1.5 h-1.5 rounded-full animate-pulse"
              style={{ background: 'var(--accent-primary)' }}
            />
            <span
              className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest transition-colors"
              style={{ color: 'var(--accent-deep)' }}
            >
              {badgeText}
            </span>
          </div>

          {/* Dynamic Digits Display */}
          <div
            className="text-6xl sm:text-7xl font-extrabold text-heading font-mono tracking-tight my-1 drop-shadow-xs select-none tabular-nums"
            id="timer-display"
          >
            {formatTime(state.remainingTime)}
          </div>

          {/* Quick +5 Min Tactile Bump Pill */}
          <button
            onClick={onAddFiveMinutes}
            className="mt-1 px-3.5 py-1 rounded-full text-xs font-semibold text-muted hover:text-heading bg-surface/90 hover:bg-surface border border-edge/80 shadow-2xs flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95 group/btn cursor-pointer"
            title="Add 5 minutes to current session"
          >
            <span
              className="material-symbols-outlined text-[15px] group-hover/btn:rotate-90 transition-transform"
              style={{ color: 'var(--accent-primary)' }}
            >
              add_circle
            </span>
            <span className="font-bold">+5 min</span>
          </button>

        </div>
      </div>
    </div>
  );
};
