// ─── HeroIntentBar — Stitch Exact Hero Task Card Aesthetic ─────────────────────

import React from 'react';
import type { Task } from '../taskTypes';

interface HeroIntentBarProps {
  activeTask: Task | null;
  onOpenCanvas: () => void;
  onToggleComplete?: () => void;
}

export const HeroIntentBar: React.FC<HeroIntentBarProps> = ({
  activeTask,
  onOpenCanvas,
  onToggleComplete,
}) => {
  if (!activeTask) {
    return (
      <div className="mt-7 w-full max-w-lg z-20">
        <div
          onClick={onOpenCanvas}
          className="glass-card rounded-2xl p-4 sm:p-4.5 border border-dashed border-success-hover/80 shadow-md flex items-center justify-between group transition-all duration-300 hover:shadow-xl cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div
              className="w-7 h-7 rounded-xl border-2 flex items-center justify-center shrink-0"
              style={{
                borderColor: 'var(--accent-primary)',
                background: 'rgba(16, 185, 129, 0.08)',
              }}
            >
              <span
                className="material-symbols-outlined text-[18px]"
                style={{ color: 'var(--accent-primary)' }}
              >
                add
              </span>
            </div>
            <div>
              <span className="text-sm font-bold text-heading block">
                Set an Intentional Focus Task
              </span>
              <span className="text-xs text-subtle">
                Choose one thing to work on during this interval
              </span>
            </div>
          </div>
          <button
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-body bg-surface/80 border border-edge/70 shadow-2xs flex items-center gap-1 group-hover:bg-surface"
          >
            <span>Open Tasks</span>
            <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
          </button>
        </div>
      </div>
    );
  }

  const isCompleted = activeTask.status === 'completed';
  const progressPercent = Math.min(
    100,
    Math.round(
      (activeTask.completedCycles / Math.max(1, activeTask.estimatedCycles)) * 100,
    ),
  );
  const remainingCycles = Math.max(
    0,
    activeTask.estimatedCycles - activeTask.completedCycles,
  );

  return (
    <div className="mt-7 w-full max-w-lg z-20">
      <div className="glass-card rounded-2xl p-4 sm:p-4.5 border border-glass-edge/95 shadow-md flex items-center justify-between group transition-all duration-300 hover:border-success-hover/80 hover:shadow-xl">
        <div className="flex items-center gap-3.5 overflow-hidden flex-1">
          {/* Task Checkbox / Completion action */}
          <button
            onClick={onToggleComplete}
            className="w-7 h-7 rounded-xl border-2 flex items-center justify-center shrink-0 transition-all duration-200 hover:scale-110 cursor-pointer"
            id="hero-checkbox"
            style={{
              borderColor: 'var(--accent-primary)',
              background: isCompleted
                ? 'var(--accent-primary)'
                : 'rgba(16, 185, 129, 0.08)',
            }}
            title={isCompleted ? 'Mark incomplete' : 'Mark complete'}
          >
            <span
              className={`material-symbols-outlined text-[18px] text-accent-ink transition-opacity ${
                isCompleted ? 'opacity-100' : 'opacity-0'
              }`}
              id="hero-check-mark"
            >
              check
            </span>
          </button>

          <div className="truncate flex-1">
            <div className="flex items-center gap-2">
              <span
                className={`text-sm sm:text-base font-bold text-heading truncate transition-colors ${
                  isCompleted ? 'line-through text-subtle' : ''
                }`}
                id="hero-task-title"
              >
                {activeTask.title}
              </span>
              {activeTask.tag && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-success-badge/80 text-success-ink shrink-0">
                  #{activeTask.tag}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 mt-1 text-xs text-subtle">
              <span className="font-medium" style={{ color: 'var(--accent-deep)' }}>
                Target: {activeTask.estimatedCycles} Pomodoros · {remainingCycles} Left
              </span>
              {activeTask.dueTime && (
                <>
                  <span className="text-decoration">•</span>
                  <span className="text-subtle">Due {activeTask.dueTime}</span>
                </>
              )}
            </div>

            {/* Mini Task Progress Bar */}
            <div className="w-full bg-surface-muted h-1.5 rounded-full overflow-hidden mt-2 max-w-[240px]">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${isCompleted ? 100 : Math.max(10, progressPercent)}%`,
                  background: 'var(--accent-primary)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Quick Action: Switch / Open Canvas */}
        <div className="flex items-center gap-1.5 ml-3">
          <button
            onClick={onOpenCanvas}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-muted hover:text-heading bg-surface/70 hover:bg-surface transition-all border border-edge/70 hover:border-control shadow-2xs flex items-center gap-1 cursor-pointer"
            title="View full task backlog"
          >
            <span>Switch</span>
            <span className="material-symbols-outlined text-[16px]">swap_horiz</span>
          </button>
        </div>
      </div>
    </div>
  );
};
