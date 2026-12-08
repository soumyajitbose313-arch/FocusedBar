import { AccountControl } from '../../features/auth/AccountControl';
// ─── FocusRoomLayout — Stitch Exact Desktop Deep Work Sanctuary Layout ─────────

import React, { useState } from 'react';
import { BrandMark } from '../ui/BrandLoader';
import { ColorModeToggle } from '../ui/ColorModeToggle';
import { useTheme } from '../../app/appearanceContext';
import { FOCUS_PRESETS } from '../../types/shared';

interface FocusRoomLayoutProps {
  children: React.ReactNode;
  onOpenSettings: () => void;
  onOpenTasks: () => void;
  onOpenZen: () => void;
  onOpenMixer: () => void;
  isAudioPlaying?: boolean;
  onToggleAudio?: () => void;
  currentInterval?: number;
  cyclesBeforeLongBreak?: number;
  taskCount?: number;
  todayHours?: number;
  focusDuration: number;
  shortBreakDuration: number;
  onSelectFocusPreset?: (mins: number, label: string) => void;
}

export const FocusRoomLayout: React.FC<FocusRoomLayoutProps> = ({
  children,
  onOpenSettings,
  onOpenTasks,
  onOpenZen,
  onOpenMixer,
  isAudioPlaying = false,
  onToggleAudio,
  currentInterval = 1,
  cyclesBeforeLongBreak = 4,
  taskCount = 0,
  todayHours = 0,
  onSelectFocusPreset,
  focusDuration,
  shortBreakDuration,
}) => {
  const { theme } = useTheme();
  const [isModeOpen, setIsModeOpen] = useState(false);
  const currentModeText = `Focus · ${focusDuration}m`;
  const isAndroid = /Android/i.test(navigator.userAgent);
  const focusOptions = [...new Set([...FOCUS_PRESETS, focusDuration])].sort((left, right) => left - right);

  const themeDisplayNames: Record<string, string> = {
    matcha: 'Matcha Mist · Botanical Calm',
    sunrise: 'Sunrise Dew · Warm Daylight',
    nordic: 'Nordic Ice · Clean Tech Flow',
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <div
      className="min-h-screen text-heading font-sans antialiased overflow-x-hidden selection:bg-success-badge selection:text-success-ink transition-colors duration-500 relative flex flex-col justify-between"
      id="theme-root"
      style={{
        background:
          'linear-gradient(150deg, var(--bg-gradient-from) 0%, var(--bg-gradient-via) 45%, var(--bg-gradient-to) 100%)',
      }}
    >
      {/* ATMOSPHERIC BACKGROUND: Ethereal glow blooms & subtle dot matrix */}
      <div className="fixed inset-0 bg-dots pointer-events-none opacity-40 -z-10" />

      {/* Orb 1: Upper Matcha / Aura Bloom */}
      <div
        className="fixed top-[-100px] left-1/3 -translate-x-1/2 w-[720px] h-[640px] rounded-full blur-[150px] pointer-events-none -z-10 opacity-70 transition-all duration-700 animate-breath"
        style={{
          background:
            'radial-gradient(circle, var(--accent-glow) 0%, var(--accent-ambient-1) 50%, transparent 80%)',
        }}
      />

      {/* Orb 2: Lower Right Warm Atmosphere */}
      <div
        className="fixed bottom-[-60px] right-1/4 w-[620px] h-[580px] rounded-full blur-[140px] pointer-events-none -z-10 opacity-65 transition-all duration-700"
        style={{
          background:
            'radial-gradient(circle, var(--accent-ambient-1) 0%, var(--accent-ambient-2) 60%, transparent 80%)',
        }}
      />

      {/* Orb 3: Central Ethereal Halo */}
      <div
        className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[850px] h-[850px] rounded-full blur-[170px] pointer-events-none -z-10 opacity-35"
        style={{ background: 'var(--accent-glow)' }}
      />

      {/* Desktop App Container: 1440px max viewport layout */}
      <div className="relative w-full min-h-screen flex flex-col justify-between max-w-[1440px] mx-auto px-3 min-[360px]:px-4 sm:px-6 lg:px-10 py-4 sm:py-5 pb-24 md:pb-5">
        {/* 1. DESKTOP HEADER & TOP NAVIGATION */}
        <header className="focus-header w-full glass-surface rounded-2xl px-2 min-[360px]:px-2.5 sm:px-4 lg:px-6 py-3 sm:py-3.5 flex items-center justify-between gap-2 border border-glass-edge/85 shadow-xs z-30 transition-all">
          {/* Left: Brand mark + Tagline */}
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex min-w-0 items-center gap-1 min-[360px]:gap-1.5 sm:gap-3">
              <div
                data-brand-anchor
                className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-xl p-0.5 shadow-sm flex items-center justify-center transition-transform hover:scale-105"
                style={{
                  background:
                    'var(--brand-gradient)',
                }}
              >
                <div className="w-full h-full bg-surface rounded-[10px] flex items-center justify-center p-1" style={{ color: 'var(--accent-deep)' }}>
                  <BrandMark className="w-5 h-5" />
                </div>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-heading tracking-tight text-[13px] min-[360px]:text-sm sm:text-lg">
                    FocusedBar
                  </span>
                  <span className="hidden sm:inline text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-full bg-surface border border-edge/80 text-subtle shadow-2xs">
                    {isAndroid ? 'Android' : 'Desktop'}
                  </span>
                </div>
                <p className="text-[9px] sm:text-xs whitespace-nowrap text-subtle font-medium">
                  <span className="sm:hidden">{isAndroid ? 'Android' : 'One thing at a time'}</span>
                  <span className="hidden sm:inline">One thing at a time</span>
                </p>
              </div>
            </div>

            <div className="h-6 w-px bg-surface-inset/70 mx-1 hidden sm:block" />

            {/* Current Theme Live Capsule */}
            <button
              onClick={onOpenSettings}
              className="hidden min-[960px]:flex shrink-0 items-center gap-2 whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-medium border border-glass-edge/80 transition-all hover:shadow-xs group cursor-pointer"
              style={{
                background: 'var(--accent-badge-bg)',
                color: 'var(--accent-badge-text)',
              }}
              title="Click to customize themes & settings"
            >
              <span
                className="w-2 h-2 rounded-full animate-pulse"
                style={{ background: 'var(--accent-primary)' }}
              />
              <span className="font-semibold">
                {(themeDisplayNames[theme] || 'Matcha Mist · Botanical Calm').split(' · ')[0]}
              </span>
              <span className="material-symbols-outlined text-[14px] opacity-60 group-hover:translate-x-0.5 transition-transform">
                tune
              </span>
            </button>
          </div>

          {/* Center: Quick session cycle breadcrumb */}
          <div className="hidden min-[1400px]:flex shrink-0 items-center gap-2 whitespace-nowrap text-[11px] text-subtle font-medium bg-surface/70 px-3 py-1.5 rounded-full border border-edge/50">
            <span className="flex items-center gap-1.5 text-body font-semibold">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ background: 'var(--accent-primary)' }}
              />
              Interval {currentInterval} of {cyclesBeforeLongBreak}
            </span>
            <span className="text-decoration">•</span>
            <span>Goal: {cyclesBeforeLongBreak} {cyclesBeforeLongBreak === 1 ? 'Pomodoro' : 'Pomodoros'} ({focusDuration * cyclesBeforeLongBreak} min)</span>
            <span className="text-decoration">•</span>
            <span className="text-muted font-medium">Short break: {shortBreakDuration}m</span>
          </div>

          {/* Right: Desktop Utility Controls */}
          <div className="focus-header-actions flex shrink-0 items-center gap-1.5 min-[960px]:gap-2.5">
            <AccountControl />
            <div className="focus-header-tools flex shrink-0 items-center gap-1.5 min-[960px]:gap-2.5">
              {/* Quick Focus Mode Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setIsModeOpen(!isModeOpen)}
                  aria-expanded={isModeOpen} aria-haspopup="true"
                  className="flex items-center gap-1 sm:gap-2 px-2 min-[960px]:px-3.5 py-1.5 rounded-xl bg-surface border border-edge/90 text-xs font-semibold text-body shadow-xs hover:border-control hover:bg-surface-hover transition-all cursor-pointer"
                >
                  <span
                    className="material-symbols-outlined text-[16px] !hidden sm:!inline-block"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    nature_people
                  </span>
                  <span className="whitespace-nowrap">{currentModeText}</span>
                  <svg aria-hidden="true" className={`h-3 w-3 shrink-0 text-subtle transition-transform ${isModeOpen ? 'rotate-180' : ''}`} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m4 6 4 4 4-4" />
                  </svg>
                </button>

                {/* Mode Dropdown Menu */}
                {isModeOpen && (
                  <div className="focus-preset-menu absolute right-0 mt-2 w-52 bg-surface rounded-2xl border border-edge-soft shadow-xl p-2 z-50 text-xs animate-in fade-in zoom-in-95 duration-150">
                    <div className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-subtle">
                      Session Mode
                    </div>
                    <div className="mx-1 mb-2 rounded-xl px-3 py-2" style={{ background: 'var(--accent-badge-bg)', color: 'var(--accent-deep)' }}>
                      <div className="font-semibold">Current focus</div>
                      <div>{focusDuration} {focusDuration === 1 ? 'minute' : 'minutes'}</div>
                    </div>
                    <div className="px-3 py-1 text-subtle">Quick presets</div>
                    {focusOptions.map((minutes) => (
                      <button key={minutes} type="button" aria-pressed={focusDuration === minutes}
                        onClick={() => { onSelectFocusPreset?.(minutes, `Focus · ${minutes}m`); setIsModeOpen(false); }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-surface-hover flex items-center justify-between text-body font-medium cursor-pointer">
                        <span>{minutes} {minutes === 1 ? 'minute' : 'minutes'}</span><span>{focusDuration === minutes ? 'Selected' : `${minutes}:00`}</span>
                      </button>
                    ))}
                    <div className="border-t border-edge-soft mt-1 px-3 pt-2 text-subtle">Short break · {shortBreakDuration} min</div>
                  </div>
                )}
              </div>

              {/* Quick Audio Mute / Unmute */}
              <button
                onClick={onToggleAudio || onOpenMixer}
                className="w-9 h-9 rounded-xl bg-surface border border-edge/90 text-muted flex items-center justify-center hover:bg-surface-hover hover:text-heading transition-all shadow-xs relative cursor-pointer"
                type="button"
                aria-label={isAudioPlaying ? 'Mute soundscape' : 'Unmute soundscape'}
                title={isAudioPlaying ? 'Mute soundscape' : 'Unmute soundscape'}
                data-desktop-control
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {isAudioPlaying ? 'volume_up' : 'volume_off'}
                </span>
                {isAudioPlaying && (
                  <span
                    className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full animate-ping"
                    style={{ background: 'var(--accent-primary)' }}
                  />
                )}
              </button>

              {/* Fullscreen / Zen Toggle */}
              <button
                onClick={toggleFullscreen}
                className="w-9 h-9 rounded-xl bg-surface border border-edge/90 text-muted flex items-center justify-center hover:bg-surface-hover hover:text-heading transition-all shadow-xs cursor-pointer"
                title="Toggle Fullscreen" data-desktop-control
              >
                <span className="material-symbols-outlined text-[18px]">fullscreen</span>
              </button>

              {/* Settings Modal Trigger */}
              <button
                onClick={onOpenSettings}
                className="w-9 h-9 rounded-xl bg-surface border border-edge/90 text-muted flex items-center justify-center hover:bg-surface-hover hover:text-heading transition-all shadow-xs cursor-pointer"
                title="Customize Themes & Settings" data-desktop-control
              >
                <span className="material-symbols-outlined text-[18px]">settings</span>
              </button>
              <ColorModeToggle />
            </div>
          </div>
        </header>

        {/* 2. MAIN DESKTOP STAGE: CENTER TIMER ROOM + ELEVATED SIDE DOCKS */}
        <div className="relative w-full flex-1 flex items-center justify-center my-4 lg:my-7">
          {/* LEFT FLOATING TAB ANCHOR (TASKS CANVAS) */}
          <div className="fixed left-6 top-1/2 -translate-y-1/2 z-20 hidden md:block">
            <button
              onClick={onOpenTasks}
              className="glass-surface border border-glass-edge/95 shadow-xl hover:shadow-2xl px-3 py-4 rounded-3xl flex flex-col items-center gap-3 text-body hover:text-heading transition-all duration-300 hover:scale-105 group hover:border-success-hover/80 cursor-pointer"
              title="Open Tasks Canvas (T)"
            >
              {/* Icon with Badge */}
              <div
                className="relative w-10 h-10 rounded-2xl flex items-center justify-center shadow-xs transition-transform group-hover:scale-110"
                style={{
                  background: 'var(--accent-badge-bg)',
                  color: 'var(--accent-deep)',
                }}
              >
                <span className="material-symbols-outlined text-[21px]">checklist</span>
                {taskCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[9px] font-extrabold text-accent-ink flex items-center justify-center shadow-xs"
                    style={{ background: 'var(--accent-primary)' }}
                  >
                    {taskCount}
                  </span>
                )}
              </div>
              {/* Distinct vertical pill text */}
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted group-hover:text-heading [writing-mode:vertical-lr] rotate-180 py-1">
                Tasks Canvas
              </span>
              {/* Active Indicator Dot */}
              <div
                className="w-2 h-2 rounded-full ring-4 ring-emerald-500/20"
                style={{ background: 'var(--accent-primary)' }}
              />
              <span className="text-[9px] font-bold text-subtle group-hover:text-success-ink transition-colors uppercase">
                Open
              </span>
            </button>
          </div>

          {/* RIGHT FLOATING TAB ANCHOR (ZEN & STATS) */}
          <div className="fixed right-6 top-1/2 -translate-y-1/2 z-20 hidden md:block">
            <button
              onClick={onOpenZen}
              className="glass-surface border border-glass-edge/95 shadow-xl hover:shadow-2xl px-3 py-4 rounded-3xl flex flex-col items-center gap-3 text-body hover:text-heading transition-all duration-300 hover:scale-105 group hover:border-success-hover/80 cursor-pointer"
              title="Open Zen & Stats (Z)"
            >
              {/* Zen anchor icon */}
              <div
                className="relative w-10 h-10 rounded-2xl flex items-center justify-center shadow-xs transition-transform group-hover:scale-110"
                style={{
                  background: 'var(--accent-badge-bg)',
                  color: 'var(--accent-deep)',
                }}
              >
                <span className="material-symbols-outlined text-[21px]">spa</span>
               </div>
              {/* Vertical Label */}
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted group-hover:text-heading [writing-mode:vertical-lr] rotate-180 py-1">
                Zen &amp; Stats
              </span>
              {/* Mini live focus pill */}
              <div
                className="w-2 h-2 rounded-full ring-4 ring-emerald-500/20"
                style={{ background: 'var(--accent-primary)' }}
              />
              <span className="text-[9px] font-mono font-bold text-subtle group-hover:text-success-ink transition-colors">
                {todayHours.toFixed(1)}h
              </span>
            </button>
          </div>

          {/* CENTER WORKSPACE (THE MAIN TIMER ROOM) */}
          <main className="w-full max-w-2xl flex flex-col items-center justify-center py-2 z-10">
            {children}
          </main>
        </div>

        {/* 3. MOBILE BOTTOM NAVIGATION DOCK (< md viewport) */}
        <nav
          className="fixed bottom-3 left-4 right-4 z-30 md:hidden glass-dock rounded-2xl p-2 px-3 flex items-center justify-around border border-glass-edge/95 shadow-xl select-none"
          aria-label="Mobile Navigation"
        >
          <button
            onClick={onOpenTasks}
            className="flex flex-col items-center gap-1 py-1 px-3 text-muted hover:text-heading active:scale-95 transition-all cursor-pointer"
          >
            <div className="relative flex items-center justify-center">
              <span className="material-symbols-outlined text-[21px]">checklist</span>
              {taskCount > 0 && (
                <span
                  className="absolute -top-1 -right-2 w-3.5 h-3.5 rounded-full text-[8px] font-bold text-accent-ink flex items-center justify-center shadow-2xs"
                  style={{ background: 'var(--accent-primary)' }}
                >
                  {taskCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-bold tracking-tight">Tasks</span>
          </button>

          <button
            onClick={onOpenZen}
            className="flex flex-col items-center gap-1 py-1 px-3 text-muted hover:text-heading active:scale-95 transition-all cursor-pointer"
          >
            <div className="relative flex items-center justify-center">
              <span className="material-symbols-outlined text-[21px]">spa</span>
              <span
                className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full"
                style={{ background: 'var(--accent-primary)' }}
              />
            </div>
            <span className="text-[10px] font-bold tracking-tight">Zen</span>
          </button>

          <button
            onClick={onOpenMixer}
            className="flex flex-col items-center gap-1 py-1 px-3 text-muted hover:text-heading active:scale-95 transition-all cursor-pointer"
          >
            <div className="relative flex items-center justify-center">
              <span className="material-symbols-outlined text-[21px]">
                {isAudioPlaying ? 'volume_up' : 'volume_off'}
              </span>
              {isAudioPlaying && (
                <span
                  className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full animate-ping"
                  style={{ background: 'var(--accent-primary)' }}
                />
              )}
            </div>
            <span className="text-[10px] font-bold tracking-tight">Soundscape</span>
          </button>

          <button
            onClick={onOpenSettings}
            className="flex flex-col items-center gap-1 py-1 px-3 text-muted hover:text-heading active:scale-95 transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[21px]">settings</span>
            <span className="text-[10px] font-bold tracking-tight">Settings</span>
          </button>
        </nav>
      </div>
    </div>
  );
};
