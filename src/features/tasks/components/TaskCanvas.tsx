// ─── TaskCanvas — Stitch Exact Tasks Canvas & Backlog Flyout Drawer ───────────

import { usePanelFocus } from '../../../hooks/usePanelFocus';
import React, { useState, useMemo, useEffect } from 'react';
import type { CreateTaskInput, Task } from '../taskTypes';

interface TaskCanvasProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: Task[];
  focusDuration: number;
  activeTaskId: string | null;
  onSetHero: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onDelete: (id: string) => Promise<boolean>;
  onCreateTask: (input: CreateTaskInput) => Promise<boolean>;
  accountUnavailable?: boolean;
  accountError?: string;
  onRefreshAccount?: () => Promise<void>;
}

export const TaskCanvas: React.FC<TaskCanvasProps> = ({
  isOpen,
  onClose,
  tasks,
  focusDuration,
  activeTaskId,
  onSetHero,
  onToggleComplete,
  onDelete,
  onCreateTask,
  accountUnavailable,
  accountError,
  onRefreshAccount,
}) => {
  const [newTitle, setNewTitle] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('all');

  // Extract unique tags
  const tags = useMemo(() => {
    const set = new Set<string>();
    tasks.forEach((t) => {
      if (t.tag) set.add(t.tag);
    });
    return Array.from(set);
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    if (selectedTag === 'all') return tasks;
    return tasks.filter((t) => t.tag?.toLowerCase() === selectedTag.toLowerCase());
  }, [tasks, selectedTag]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || accountUnavailable) return;

    // Check if user included a #tag in the title e.g. "Draft proposal #Design"
    let title = newTitle.trim();
    let tag: string | null = null;
    const match = title.match(/#(\w+)/);
    if (match) {
      tag = match[1];
      title = title.replace(match[0], '').trim();
    }

    if (!title) return;
    const saved = await onCreateTask({
      title,
      tag,
      estimatedCycles: 2,
      section: 'today',
    });

    if (saved) setNewTitle((current) => current === newTitle ? '' : current);
  };

  const handleClearCompleted = async () => {
    if (accountUnavailable) return;
    for (const task of tasks.filter((row) => row.status === 'completed')) {
      if (!(await onDelete(task.id))) break;
    }
  };

  usePanelFocus(isOpen, 'drawer-left');

  // Lock body scroll and handle Escape key
  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const totalMinutes = tasks.reduce(
    (acc, t) => acc + (t.status !== 'completed' ? t.estimatedCycles * focusDuration : 0),
    0,
  );
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const plannedTimeStr = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop — High z-index (z-50) so Header, Side Anchors, and Timer are blurred behind */}
      <div
        className="fixed inset-0 bg-scrim/35 backdrop-blur-md z-50 transition-all duration-300 animate-in fade-in"
        id="drawer-left-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel — Top elevation (z-60) */}
      <aside
        className="fixed top-0 left-0 h-full w-[430px] max-w-[92vw] glass-surface border-r border-glass-edge/95 shadow-2xl z-60 flex flex-col justify-between drawer-panel drawer-left-open p-6"
        id="drawer-left"
        role="dialog"
        aria-modal="true"
        aria-label="Tasks Canvas & Backlog"
      >
        <div>
          {/* Drawer Top Bar */}
          <div className="flex items-center justify-between pb-4 border-b border-edge/60">
            <div className="flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center shadow-2xs"
                style={{
                  background: 'var(--accent-badge-bg)',
                  color: 'var(--accent-deep)',
                }}
              >
                <span className="material-symbols-outlined text-[19px]">fact_check</span>
              </div>
              <div>
                <h3 className="text-base font-bold text-heading leading-tight">
                  Task Canvas &amp; Backlog
                </h3>
                <p className="text-xs text-subtle">Select what to focus on right now</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-surface-muted hover:bg-surface-inset text-subtle flex items-center justify-center transition-all cursor-pointer"
              aria-label="Close task canvas"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          {/* Add New Quick Task Input */}
          <form onSubmit={handleAddSubmit} className="mt-5">
            <div className="relative flex items-center">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Type a task and hit enter... (use #tag for tags)"
                className="w-full pl-3.5 pr-20 py-2.5 rounded-xl bg-surface border border-control text-xs font-medium focus:ring-2 focus:ring-[var(--accent-deep)] focus:outline-none placeholder:text-subtle shadow-2xs"
                id="new-task-input"
                autoFocus
              />
              <button
                type="submit"
                disabled={accountUnavailable}
                className="absolute right-1.5 px-3 py-1.5 rounded-lg text-accent-ink font-semibold text-xs shadow-xs transition-all hover:opacity-95 cursor-pointer"
                style={{ background: 'var(--accent-primary)' }}
              >
                Add
              </button>
            </div>
          </form>

          {accountError && (
            <p role="alert" className="mt-2 text-xs text-body">
              {accountError}{' '}
              <button type="button" className="underline" onClick={() => void onRefreshAccount?.()}>Refresh workspace</button>
            </p>
          )}

          {/* Project Tag Filters */}
          <div className="flex items-center gap-1.5 mt-3 overflow-x-auto pb-1 text-[11px] font-semibold">
            <button
              onClick={() => setSelectedTag('all')}
              className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                selectedTag === 'all'
                  ? 'bg-heading text-surface'
                  : 'bg-surface-muted text-muted hover:bg-surface-inset'
              }`}
            >
              All Tasks ({tasks.length})
            </button>
            {tags.map((t) => (
              <button
                key={t}
                onClick={() => setSelectedTag(selectedTag === t ? 'all' : t)}
                className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                  selectedTag === t
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-success-tint text-success-ink border-emerald-200 hover:bg-success-badge'
                }`}
              >
                #{t}
              </button>
            ))}
          </div>

          {/* Task Item List */}
          <div className="mt-4 space-y-2.5 max-h-[calc(100vh-270px)] overflow-y-auto pr-1">
            {filteredTasks.length === 0 ? (
              <div className="py-8 text-center text-xs text-subtle italic">
                No tasks found. Type a title above and press Add!
              </div>
            ) : (
              filteredTasks.map((task) => {
                const isHero = task.id === activeTaskId;
                const isCompleted = task.status === 'completed';

                if (isHero) {
                  return (
                    <div
                      key={task.id}
                      className="p-3.5 rounded-2xl bg-surface border-2 border-emerald-500 shadow-xs flex items-center justify-between group cursor-pointer transition-all"
                    >
                      <div className="flex items-start gap-3 overflow-hidden flex-1">
                        <button
                          disabled={accountUnavailable}
                          onClick={() => onToggleComplete(task.id)}
                          className="w-5 h-5 mt-0.5 rounded-md border-2 border-emerald-600 flex items-center justify-center shrink-0 bg-success-tint cursor-pointer"
                        >
                          <div className="w-2 h-2 bg-emerald-600 rounded-xs" />
                        </button>
                        <div className="truncate flex-1">
                          <span
                            className={`text-xs font-bold text-heading block truncate ${
                              isCompleted ? 'line-through text-subtle' : ''
                            }`}
                          >
                            {task.title}
                          </span>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] font-medium text-success-ink bg-success-tint px-1.5 py-0.5 rounded">
                              Active Focus
                            </span>
                            <span className="text-[10px] text-subtle">
                              {task.estimatedCycles} Pomodoros ({task.estimatedCycles * focusDuration}m)
                            </span>
                          </div>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-success-ink px-2 py-0.5 bg-success-tint rounded-full">
                        Now
                      </span>
                    </div>
                  );
                }

                return (
                  <div
                    key={task.id}
                    onClick={() => { if (!accountUnavailable) onSetHero(task.id); }}
                    className="p-3.5 rounded-2xl bg-surface/80 border border-edge hover:border-control hover:bg-surface shadow-2xs flex items-center justify-between group cursor-pointer transition-all"
                  >
                    <div className="flex items-start gap-3 overflow-hidden flex-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!accountUnavailable) onToggleComplete(task.id);
                        }}
                        className={`w-5 h-5 mt-0.5 rounded-md border flex items-center justify-center shrink-0 group-hover:border-emerald-500 cursor-pointer ${
                          isCompleted ? 'bg-emerald-600 border-emerald-600' : 'border-control'
                        }`}
                      >
                        {isCompleted && (
                          <span className="material-symbols-outlined text-[13px] text-white">
                            check
                          </span>
                        )}
                      </button>
                      <div className="truncate flex-1">
                        <span
                          className={`text-xs font-bold text-heading block truncate ${
                            isCompleted ? 'line-through text-subtle' : ''
                          }`}
                        >
                          {task.title}
                        </span>
                        <div className="flex items-center gap-2 mt-1">
                          {task.tag && (
                            <span className="text-[10px] font-medium text-info-ink bg-info-tint px-1.5 py-0.5 rounded">
                              #{task.tag}
                            </span>
                          )}
                          <span className="text-[10px] text-subtle">
                            {task.estimatedCycles} Pomodoro{task.estimatedCycles > 1 ? 's' : ''} ({task.estimatedCycles * focusDuration}m)
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetHero(task.id);
                        }}
                        disabled={accountUnavailable}
                        className="opacity-0 group-hover:opacity-100 text-[10px] font-bold text-success-ink hover:underline cursor-pointer"
                      >
                        Set Active
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!accountUnavailable) void onDelete(task.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 text-subtle hover:text-danger-ink cursor-pointer"
                        title="Delete task"
                      >
                        <span className="material-symbols-outlined text-[14px]">delete</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Drawer Footer summary */}
        <div className="pt-4 border-t border-edge/60 flex items-center justify-between text-xs text-subtle">
          <div className="flex items-center gap-1.5 font-semibold text-body">
            <span className="material-symbols-outlined text-[16px] text-success-ink">
              timer
            </span>
            <span>Today's Total: {plannedTimeStr} planned</span>
          </div>
          <button
            disabled={accountUnavailable}
            onClick={handleClearCompleted}
            className="text-[11px] text-subtle hover:text-body cursor-pointer"
          >
            Clear Done
          </button>
        </div>
      </aside>
    </>
  );
};
