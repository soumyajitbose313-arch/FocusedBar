// ─── ZenStatsPanel — Stitch Exact Analytics & Zen Garden Flyout Drawer ────────

import { usePanelFocus } from '../../../hooks/usePanelFocus';
import React, { useState, useEffect, useCallback } from 'react';
import { saveSessions } from '../../timer/timerStorage';
import {
  getTodaySessions,
  getTodayFocusSeconds,
  getTodayCycles,
  getSevenDayWave,
  getTagMetrics,
} from '../sessionMetrics';
import { Dialog } from '../../../components/ui/Dialog';
import { Button } from '../../../components/ui/Button';
import { GuestImportDialog } from '../../account/GuestImportDialog';
import { useAccountWorkspace } from '../../account/accountWorkspace';
import { downloadJson } from '../../../lib/downloadJson';
import { downloadSessionCsv } from '../sessionCsv';
import type { CloudHistory } from '../hooks/useAccountHistory';
import type { FocusSession, Task } from '../../../types/shared';

interface ZenStatsPanelProps {
  guestSessions: FocusSession[];
  cloudHistory?: CloudHistory | null;
  tasks: Task[];
  isOpen: boolean;
  onClose: () => void;
}

export const ZenStatsPanel: React.FC<ZenStatsPanelProps> = ({ isOpen, onClose, tasks, guestSessions, cloudHistory }) => {
  const account = useAccountWorkspace();
  const [importOpen, setImportOpen] = useState(false);
  const closeImport = useCallback(() => setImportOpen(false), []);
  function refreshAfterImport() {
    void account?.refresh();
    void cloudHistory?.reload();
  }
  const [clearConfirmation, setClearConfirmation] = useState<{ version: number | null } | null>(null);
  const sessions = cloudHistory ? cloudHistory.report?.sessions ?? [] : guestSessions;
  const pending = cloudHistory?.report?.pending ?? 0;
  const ready = !cloudHistory || cloudHistory.report !== null;

  const todaySeconds = getTodayFocusSeconds(sessions);
  const todayHours = Math.round((todaySeconds / 3600) * 10) / 10;
  const todayCycles = getTodayCycles(sessions);
  const sevenDayWave = getSevenDayWave(sessions);
  const tagMetrics = getTagMetrics(getTodaySessions(sessions), tasks);

  const totalWeeklySeconds = sevenDayWave.reduce((acc, d) => acc + d.seconds, 0);
  const totalWeeklyHours = Math.round((totalWeeklySeconds / 3600) * 10) / 10;

  const maxWaveSeconds = Math.max(1, ...sevenDayWave.map((day) => day.seconds));
  const stoneCount = Math.min(5, todayCycles);

  const handleClearHistory = async () => {
    if (!clearConfirmation) return;
    if (cloudHistory) {
      if (clearConfirmation.version !== null && await cloudHistory.clear(clearConfirmation.version)) {
        setClearConfirmation(null);
      }
      return;
    }
    saveSessions([]);
    setClearConfirmation(null);
  };

  const handleExportCSV = async () => {
    const rows = cloudHistory ? await cloudHistory.exportSessions() : sessions;
    if (rows) downloadSessionCsv(rows, cloudHistory ? 'account' : 'device');
  };

  usePanelFocus(isOpen, 'drawer-right');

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

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop — High z-index (z-50) so Header, Side Anchors, and Timer are blurred behind */}
      <div
        className="fixed inset-0 bg-scrim/35 backdrop-blur-md z-50 transition-all duration-300 animate-in fade-in"
        id="drawer-right-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel — Top elevation (z-60) */}
      <aside
        className="fixed top-0 right-0 h-full w-[440px] max-w-[92vw] glass-surface border-l border-glass-edge/95 shadow-2xl z-60 flex flex-col justify-between drawer-panel drawer-right-open p-6"
        id="drawer-right"
        role="dialog"
        aria-modal="true"
        aria-label="Analytics & Zen Garden"
      >
        <div className="space-y-5 overflow-y-auto pr-1">
          {/* Drawer Header */}
          <div className="flex items-center justify-between pb-3 border-b border-edge/60">
            <div className="flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center shadow-2xs"
                style={{
                  background: 'var(--accent-badge-bg)',
                  color: 'var(--accent-deep)',
                }}
              >
                <span className="material-symbols-outlined text-[19px]">spa</span>
              </div>
              <div>
                <h3 className="text-base font-bold text-heading leading-tight">
                  Analytics &amp; Zen Garden
                </h3>
                <p className="text-xs text-subtle">{cloudHistory ? 'Across your devices' : 'Mindfulness metrics & weekly wave'}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-surface-muted hover:bg-surface-inset text-subtle flex items-center justify-center transition-all cursor-pointer"
              aria-label="Close analytics drawer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          {cloudHistory && !ready && !cloudHistory.error && (
            <p role="status" className="text-xs text-body">Loading account history...</p>
          )}
          {cloudHistory?.error && !clearConfirmation && (
            <p role="alert" className="text-xs text-body">
              {cloudHistory.error}{' '}
              <button className="underline" onClick={() => void cloudHistory.reload()}>Retry history</button>
            </p>
          )}
          {pending > 0 && (
            <p role="status" className="text-xs text-body">
              {pending} {pending === 1 ? 'session awaits' : 'sessions await'} sync.
            </p>
          )}
          {/* Zen Milestones: Stacked Stones Garden Graphic */}
          <div className="bg-gradient-to-b from-surface/90 to-success-tint/40 rounded-2xl p-4 border border-success-badge shadow-2xs text-center relative overflow-hidden">
            <div className="flex items-center justify-between text-xs font-semibold text-muted mb-2">
              <span>Zen Stone Balance</span>
              <span className="text-success-ink font-mono font-bold">
                {todayHours > 0 ? `${todayHours}h · ` : ''}{stoneCount} {stoneCount === 1 ? 'Stone' : 'Stones'} Stacked
              </span>
            </div>

            {/* Zen Garden Illustration */}
            <div className="py-3 flex flex-col items-center justify-center gap-1.5 select-none">
              {/* Stone 5 (Top smallest) */}
              <div
                className={`w-10 h-4 rounded-full shadow-xs border border-glass-edge transition-opacity ${stoneCount >= 5 ? 'bg-slate-400 opacity-100' : 'bg-surface-inset opacity-30'
                  }`}
              />
              {/* Stone 4 */}
              <div
                className={`w-16 h-5 rounded-full shadow-xs border border-glass-edge transition-opacity ${stoneCount >= 4 ? 'bg-slate-500 opacity-100' : 'bg-surface-inset opacity-30'
                  }`}
              />
              {/* Stone 3 */}
              <div
                className={`w-24 h-6 rounded-full shadow-sm border border-emerald-400 transition-opacity ${stoneCount >= 3 ? 'bg-emerald-600 opacity-100' : 'bg-surface-inset opacity-30'
                  }`}
              />
              {/* Stone 2 */}
              <div
                className={`w-32 h-7 rounded-full shadow-xs border border-glass-edge transition-opacity ${stoneCount >= 2 ? 'bg-slate-600 opacity-100' : 'bg-surface-inset opacity-30'
                  }`}
              />
              {/* Stone 1 (Base largest) */}
              <div className={`w-40 h-8 rounded-full border transition-opacity ${stoneCount
                ? 'bg-slate-700 shadow-md border-slate-500' : 'bg-surface-inset border-glass-edge opacity-30'}`} />
              {/* Sand Ripple Base */}
              <div className="w-48 h-1.5 rounded-full bg-success-hover/70 mt-1" />
            </div>

            <p className="text-[11px] text-subtle mt-2">
              Each completed focus interval adds a stone, up to five per day.
            </p>
          </div>

          {/* Weekly Focus Wave Mini Chart */}
          <div className="bg-surface rounded-2xl p-4 border border-edge/80 shadow-2xs">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-bold text-heading">Weekly Focus Waves</h4>
              <span className="text-[11px] font-mono text-success-ink font-bold">
                {totalWeeklyHours > 0 ? `${totalWeeklyHours} hrs total` : `${Math.round(totalWeeklySeconds / 60)} min total`}
              </span>
            </div>

            {/* Bar chart bars */}
            <div className="h-28 flex items-end justify-between gap-2 pt-4 px-1 border-b border-edge-soft pb-2">
              {sevenDayWave.map((day, idx) => {
                const isToday = idx === sevenDayWave.length - 1;
                const heightPercent = day.seconds ? Math.max(4, (day.seconds / maxWaveSeconds) * 85) : 0;

                return (
                  <div key={day.dateKey} className="h-full min-w-0 flex-1 flex flex-col items-center justify-end gap-1.5">
                    <div
                      className={`w-full rounded-t-md transition-all cursor-pointer ${isToday
                          ? 'shadow-xs'
                          : 'bg-emerald-300 hover:bg-emerald-400'
                        }`}
                      style={{
                        height: `${heightPercent}%`,
                        background: isToday ? 'var(--accent-primary)' : undefined,
                      }}
                      title={`${day.dayName}: ${Math.round(day.seconds / 60)} min`}
                    />
                    <span
                      className={`text-[10px] font-medium ${isToday ? 'font-bold text-heading' : 'text-subtle'
                        }`}
                    >
                      {day.dayName.charAt(0)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Project Category Allocation */}
          <div className="bg-surface rounded-2xl p-4 border border-edge/80 shadow-2xs space-y-3">
            <h4 className="text-xs font-bold text-heading">Project Allocation Today</h4>

            {tagMetrics.length > 0 ? (
              tagMetrics.map((item, idx) => {
                const color =
                  idx === 0
                    ? 'var(--accent-primary)'
                    : idx === 1
                      ? 'var(--chart-secondary)'
                      : 'var(--chart-tertiary)';
                return (
                  <div key={item.tag}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-body font-medium truncate max-w-[240px]">
                        {item.tag}
                      </span>
                      <span className="font-mono text-subtle font-bold">
                        {item.percentage}%
                      </span>
                    </div>
                    <div className="w-full bg-surface-muted h-2 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${item.percentage}%`, background: color }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-subtle">Complete a focus session linked to a task to see project allocation.</p>
            )}
          </div>
        </div>

        {cloudHistory && (
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 pb-3 text-xs font-semibold" style={{ color: 'var(--color-strong-text)' }}>
            <button className="cursor-pointer hover:underline" disabled={cloudHistory.busy} onClick={() => setImportOpen(true)}>
              Import guest data
            </button>
            <button
              className="cursor-pointer hover:underline"
              disabled={cloudHistory.busy}
              onClick={async () => {
                const data = await cloudHistory.exportAccount();
                if (data) downloadJson(data, 'focusedbar-account.json');
              }}
            >
              Export account JSON
            </button>
          </div>
        )}

        {/* Drawer Footer */}
        <div className="pt-4 border-t border-edge/60 flex items-center justify-between text-xs text-subtle">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {cloudHistory ? 'Account history' : 'This device'}
          </span>
          <div className="flex flex-wrap justify-end items-center gap-3">
            {cloudHistory && (
              <button
                disabled={cloudHistory.busy}
                onClick={async () => {
                  const rows = await cloudHistory.exportDeviceSessions();
                  if (rows?.length) downloadSessionCsv(rows, 'device');
                }}
                className="text-muted font-semibold hover:underline cursor-pointer"
              >
                Device CSV
              </button>
            )}
            <button
              disabled={!ready || cloudHistory?.busy}
              onClick={() => setClearConfirmation({ version: cloudHistory?.report?.version ?? null })}
              className="text-subtle hover:text-danger-ink cursor-pointer"
            >
              Clear
            </button>
            <button
              disabled={!ready || cloudHistory?.busy}
              onClick={handleExportCSV}
              className="text-success-ink font-semibold hover:underline cursor-pointer"
            >
              Export CSV
            </button>
          </div>
        </div>
      </aside>

      {importOpen && <GuestImportDialog onClose={closeImport} onImported={refreshAfterImport} />}

      {/* Confirmation Dialog */}
      <Dialog
        isOpen={clearConfirmation !== null}
        onClose={() => { if (!cloudHistory?.busy) setClearConfirmation(null); }}
        title="Clear History Records?"
      >
        <p className="text-sm mb-5 text-muted">
          {cloudHistory
            ? 'This clears account history across devices. Earlier pending sessions and the current interval will stay on this device.'
            : 'This will wipe local session records and chart history.'}
        </p>
        {clearConfirmation && cloudHistory?.error && (
          <p role="alert" className="text-sm mb-4 text-body">{cloudHistory.error}</p>
        )}
        <div className="flex gap-3 justify-end">
          <Button variant="ghost" size="sm" disabled={cloudHistory?.busy} onClick={() => setClearConfirmation(null)}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" disabled={cloudHistory?.busy} onClick={handleClearHistory}>
            {cloudHistory?.busy ? "Clearing..." : "Clear History"}
          </Button>
        </div>
      </Dialog>
    </>
  );
};
