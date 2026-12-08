import { useAccountWorkspace } from '../../account/accountWorkspace';
// ─── SettingsPanel — Stitch Exact App Theme & Preferences Modal ───────────────

import { usePanelFocus } from '../../../hooks/usePanelFocus';
import React, { useState, useEffect } from 'react';
import { usePreferences, useTheme } from '../../../app/appearanceContext';
import { THEME_PRESETS } from '../themePresets';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  timerSounds: boolean;
  onTimerSoundsChange: (enabled: boolean) => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({ isOpen, onClose, timerSounds, onTimerSoundsChange }) => {
  const { preferences, updatePreferences } = usePreferences();
  const { theme, colorMode, setTheme } = useTheme();
  const account = useAccountWorkspace();
  const [originalDurations, setOriginalDurations] = useState([
    preferences.focusDuration, preferences.shortBreakDuration, preferences.longBreakDuration,
  ]);
  const [saveFailed, setSaveFailed] = useState(false);

  const [focusDur, setFocusDur] = useState(preferences.focusDuration);
  const [shortBreakDur, setShortBreakDur] = useState(preferences.shortBreakDuration);
  const [longBreakDur, setLongBreakDur] = useState(preferences.longBreakDuration);
  const [playTimerSounds, setPlayTimerSounds] = useState(timerSounds);
  const [reducedMotion, setReducedMotion] = useState(preferences.reducedMotion);

  usePanelFocus(isOpen, 'settings-modal');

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

  const handleSave = async () => {
    const currentDurations = [preferences.focusDuration, preferences.shortBreakDuration, preferences.longBreakDuration];
    if (!saveFailed && account?.snapshot && currentDurations.some((value, index) => value !== originalDurations[index])) {
      setOriginalDurations(currentDurations);
      setSaveFailed(true);
      return;
    }
    setSaveFailed(false);
    const saved = await updatePreferences({
      focusDuration: focusDur,
      shortBreakDuration: shortBreakDur,
      longBreakDuration: longBreakDur,
      reducedMotion,
    }, account?.snapshot?.preferenceVersion);
    if (saved) {
      onTimerSoundsChange(playTimerSounds);
      onClose();
    } else {
      setSaveFailed(true);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-scrim/40 backdrop-blur-md z-70 flex items-center justify-center p-4 animate-in fade-in duration-200"
      id="settings-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="App Theme & Settings"
    >
      <div className="bg-surface rounded-3xl max-w-xl w-full max-h-[calc(100dvh-2rem)] border border-edge-soft shadow-2xl overflow-y-auto p-6 sm:p-7 space-y-6 animate-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-edge-soft pb-4">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shadow-xs"
              style={{
                background: 'var(--accent-badge-bg)',
                color: 'var(--accent-deep)',
              }}
            >
              <span className="material-symbols-outlined text-[22px]">palette</span>
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-heading">
                App Theme &amp; Preferences
              </h2>
              <p className="text-xs text-subtle">
                Choose your palette and timer intervals
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-surface-muted hover:bg-surface-inset text-muted flex items-center justify-center transition-all cursor-pointer"
            aria-label="Close settings"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* THEME SELECTOR SECTION */}
        <div>
          <label className="text-xs font-bold uppercase tracking-wider text-subtle block mb-3">
            Color Mood Theme
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {THEME_PRESETS.map((preset) => {
              const isSelected = theme === preset.id;
              const dots = colorMode === 'dark' ? preset.darkDots : preset.dots;

              return (
                <button
                  type="button"
                  key={preset.id}
                  onClick={() => setTheme(preset.id)}
                  aria-pressed={isSelected}
                  className={`p-3.5 rounded-2xl border-2 cursor-pointer text-left transition-colors ${
                    isSelected
                      ? 'border-[var(--accent-deep)] bg-[var(--accent-badge-bg)]'
                      : 'border-edge bg-surface hover:border-control hover:bg-surface-hover'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-heading">
                      {preset.name}
                    </span>
                    {isSelected && <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-deep)]" aria-hidden="true" />}
                  </div>
                  <p className="text-[11px] text-subtle leading-tight mb-2.5">
                    {preset.subtitle}
                  </p>
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {dots.map((color) => (
                      <span key={color} className="h-3.5 w-3.5 rounded-full border border-control" style={{ background: color }} />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* TIMER DURATION CALIBRATION */}
        <div className="space-y-3 pt-2 border-t border-edge-soft">
          <label className="text-xs font-bold uppercase tracking-wider text-subtle block">
            Session Durations
          </label>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-surface-hover p-3 rounded-xl border border-edge/80">
              <span className="text-[11px] font-semibold text-muted block mb-1">
                Focus Block
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="120"
                  aria-label="Focus duration in minutes"
                  value={focusDur}
                  onChange={(e) => setFocusDur(Math.max(1, parseInt(e.target.value) || 25))}
                  className="w-14 px-2 py-1 text-xs font-bold font-mono rounded-lg border border-control bg-surface"
                />
                <span className="text-xs text-subtle">mins</span>
              </div>
            </div>
            <div className="bg-surface-hover p-3 rounded-xl border border-edge/80">
              <span className="text-[11px] font-semibold text-muted block mb-1">
                Short Break
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="60"
                  aria-label="Short break duration in minutes"
                  value={shortBreakDur}
                  onChange={(e) =>
                    setShortBreakDur(Math.max(1, parseInt(e.target.value) || 5))
                  }
                  className="w-14 px-2 py-1 text-xs font-bold font-mono rounded-lg border border-edge bg-surface"
                />
                <span className="text-xs text-subtle">mins</span>
              </div>
            </div>
            <div className="bg-surface-hover p-3 rounded-xl border border-edge/80">
              <span className="text-[11px] font-semibold text-muted block mb-1">
                Long Break
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="60"
                  aria-label="Long break duration in minutes"
                  value={longBreakDur}
                  onChange={(e) =>
                    setLongBreakDur(Math.max(1, parseInt(e.target.value) || 15))
                  }
                  className="w-14 px-2 py-1 text-xs font-bold font-mono rounded-lg border border-edge bg-surface"
                />
                <span className="text-xs text-subtle">mins</span>
              </div>
            </div>
          </div>
        </div>

        {/* Sound and motion */}
        <div className="space-y-2.5 pt-2 border-t border-edge-soft">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-heading block">
                Timer sounds
              </span>
              <span className="text-[11px] text-subtle">
                Play soft chimes when sessions start, stop, or finish during this visit
              </span>
            </div>
            <input
              type="checkbox"
              aria-label="Timer sounds"
              checked={playTimerSounds}
              onChange={(e) => setPlayTimerSounds(e.target.checked)}
              className="w-4 h-4 rounded cursor-pointer"
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-heading block">
                Reduce motion
              </span>
              <span className="text-[11px] text-subtle">
                Use shorter transitions and fewer animations
              </span>
            </div>
            <input
              type="checkbox"
              aria-label="Reduce motion"
              checked={reducedMotion}
              onChange={(e) => setReducedMotion(e.target.checked)}
              className="w-4 h-4 rounded text-success-ink focus:ring-emerald-500 cursor-pointer"
            />
          </div>
        </div>

        {account?.error && (
          <p role="alert" className="text-xs text-body">
            {account.error}{' '}
            <button type="button" className="underline" onClick={() => void account.refresh()}>Refresh workspace</button>
          </p>
        )}
        {saveFailed && account?.snapshot && (
          <p className="text-xs text-muted">
            Saved durations are {account.snapshot.preferences.focusDuration},
            {' '}{account.snapshot.preferences.shortBreakDuration}, and
            {' '}{account.snapshot.preferences.longBreakDuration} minutes. Save again to apply your draft.
          </p>
        )}
        {/* Modal Footer */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-edge-soft">
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl border border-edge text-xs font-bold text-muted hover:bg-surface-hover cursor-pointer"
          >
            Close
          </button>
          <button
            disabled={Boolean(account && (account.busy || !account.snapshot))}
            onClick={handleSave}
            className="px-5 py-2.5 rounded-xl text-accent-ink text-xs font-bold shadow-md hover:opacity-95 cursor-pointer"
            style={{ background: 'var(--accent-primary)' }}
          >
            Save Preferences
          </button>
        </div>
      </div>
    </div>
  );
};
