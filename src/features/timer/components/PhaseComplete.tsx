// ─── PhaseComplete — Calm completion overlay ─────────────────────────────────

import React from 'react';
import { Button } from '../../../components/ui/Button';
import { formatHumanDuration } from '../../../lib/formatDuration';
import type { TimerPhase } from '../../../types/shared';

interface PhaseCompleteProps {
  phase: TimerPhase;
  duration: number; // seconds
  taskTitle?: string | null;
  storageError?: string;
  onRetryStorage?: () => void;
  onStartBreak: () => void;
  onSkipBreak: () => void;
  onReturnToRoom: () => void;
  onStartNextFocus: () => void;
}

export const PhaseComplete: React.FC<PhaseCompleteProps> = ({
  phase,
  duration,
  taskTitle,
  storageError,
  onRetryStorage,
  onStartBreak,
  onSkipBreak,
  onReturnToRoom,
  onStartNextFocus,
}) => {
  const isFocusComplete = phase === 'focus';

  return (
    <div
      className="fixed inset-0 z-80 flex items-center justify-center p-4 backdrop-blur-md bg-scrim/40 animate-fade-in"
    >
      <div
        className="w-full max-w-sm rounded-2xl p-8 text-center shadow-lg animate-fade-in"
        style={{ backgroundColor: 'var(--color-panel-surface)' }}
        role="status"
        aria-live="polite"
      >
        {/* Completion icon */}
        <div
          className="mx-auto w-16 h-16 rounded-full flex items-center justify-center mb-4"
          style={{ backgroundColor: 'var(--color-primary-light, rgba(16,185,129,0.12))' }}
        >
          <svg
            width="32"
            height="32"
            viewBox="0 0 32 32"
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8 16l5 5 11-11" />
          </svg>
        </div>

        {/* Title */}
        <h2
          className="text-xl font-bold mb-2"
          style={{
            fontFamily: 'var(--font-heading)',
            color: 'var(--color-strong-text)',
          }}
        >
          {isFocusComplete
            ? 'Focus session complete'
            : 'Break complete — refreshed?'}
        </h2>

        {/* Duration & task info */}
        <p
          className="text-sm mb-1"
          style={{ color: 'var(--color-muted-text)' }}
        >
          {formatHumanDuration(duration)} of focused work
        </p>
        {taskTitle && (
          <p
            className="text-sm mb-6 font-medium"
            style={{ color: 'var(--color-body-text)' }}
          >
            {taskTitle}
          </p>
        )}
        {!taskTitle && <div className="mb-6" />}

        {storageError && (
          <div className="mb-4 text-sm text-muted">
            <p role="alert">{storageError}</p>
            <Button variant="ghost" size="sm" onClick={onRetryStorage}>Retry timer storage</Button>
          </div>
        )}
        {/* Actions */}
        <div className="flex flex-col gap-3">
          {isFocusComplete ? (
            <>
              <Button variant="primary" size="md" onClick={onStartBreak} disabled={Boolean(storageError)}>
                🌿 Start Break
              </Button>
              <Button variant="secondary" size="md" onClick={onSkipBreak} disabled={Boolean(storageError)}>
                Skip Break
              </Button>
              <Button variant="ghost" size="sm" onClick={onReturnToRoom} disabled={Boolean(storageError)}>
                Return to Room
              </Button>
            </>
          ) : (
            <>
              <Button variant="primary" size="md" onClick={onStartNextFocus} disabled={Boolean(storageError)}>
                🎯 Start Next Focus
              </Button>
              <Button variant="ghost" size="sm" onClick={onReturnToRoom} disabled={Boolean(storageError)}>
                Return to Room
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

