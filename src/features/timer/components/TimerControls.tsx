// ─── TimerControls — Stitch Exact Sleek Tactile Controls (Reset, Play/Pause, Skip)

import React, { useState } from 'react';
import { Dialog } from '../../../components/ui/Dialog';
import { Button } from '../../../components/ui/Button';
import type { TimerStatus } from '../../../types/shared';

interface TimerControlsProps {
  status: TimerStatus;
  phase: string;
  disabled?: boolean;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
  onSkip: () => void;
}

export const TimerControls: React.FC<TimerControlsProps> = ({
  status,
  phase,
  disabled,
  onStart,
  onPause,
  onResume,
  onReset,
  onSkip,
}) => {
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const isRunning = status === 'running';

  const handlePlayPause = () => {
    if (status === 'idle') {
      onStart();
    } else if (status === 'running') {
      onPause();
    } else if (status === 'paused') {
      onResume();
    }
  };

  const handleResetClick = () => {
    if (status === 'running' || status === 'paused') {
      setShowResetConfirm(true);
    } else {
      onReset();
    }
  };

  const confirmReset = () => {
    setShowResetConfirm(false);
    onReset();
  };

  const isBreak = phase === 'shortBreak' || phase === 'longBreak';
  const buttonText = isRunning
    ? isBreak ? 'Pause Rest' : 'Pause Focus'
    : status === 'paused'
      ? isBreak ? 'Resume Rest' : 'Resume Focus'
      : isBreak ? 'Start Rest' : 'Start Focus';

  const buttonIcon = isRunning ? 'pause' : 'play_arrow';

  return (
    <>
      <div className="mt-5 sm:mt-7 flex items-center justify-center gap-3 sm:gap-4 z-20">
        {/* Reset Session Button */}
        <button
          id="reset-timer-btn"
          onClick={handleResetClick}
          disabled={disabled}
          className="w-11 h-11 shrink-0 sm:w-12 sm:h-12 rounded-2xl tactile-btn-glass text-muted flex items-center justify-center hover:text-heading transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-xs"
          title="Reset current interval"
          aria-label="Reset timer"
        >
          <span className="material-symbols-outlined text-[21px]">restart_alt</span>
        </button>

        {/* Primary Start / Pause Focus Button with Satin Sheen */}
        <button
          onClick={handlePlayPause}
          disabled={disabled}
          className="px-4 min-[360px]:px-6 sm:px-9 py-4 rounded-2xl text-primary-ink font-bold text-base whitespace-nowrap tactile-btn-primary flex items-center gap-3 transition-all duration-200 hover:scale-[1.03] active:scale-[0.98] cursor-pointer"
          id="play-pause-btn"
          aria-label={buttonText}
        >
          <span className="material-symbols-outlined text-[24px]" id="play-icon">
            {buttonIcon}
          </span>
          <span className="tracking-wide" id="play-text">
            {buttonText}
          </span>
        </button>

        {/* Skip / Fast forward to break Button */}
        <button
          onClick={onSkip}
          disabled={disabled}
          className="w-12 h-12 rounded-2xl tactile-btn-glass text-muted flex items-center justify-center hover:text-heading transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-xs"
          title="Skip to next session / break"
          aria-label="Skip session"
        >
          <span className="material-symbols-outlined text-[21px]">skip_next</span>
        </button>
      </div>

      {/* Reset Confirmation Dialog */}
      <Dialog
        isOpen={showResetConfirm}
        onClose={() => setShowResetConfirm(false)}
        title="Reset Interval?"
      >
        <p className="text-sm mb-5 text-muted">
          Resetting will restart the current timer block. Completed history remains safely saved.
        </p>
        <div className="flex gap-3 justify-end">
          <Button variant="ghost" size="sm" onClick={() => setShowResetConfirm(false)}>
            Cancel
          </Button>
          <Button variant="danger" size="sm" onClick={confirmReset} disabled={disabled}>
            Reset
          </Button>
        </div>
      </Dialog>
    </>
  );
};
