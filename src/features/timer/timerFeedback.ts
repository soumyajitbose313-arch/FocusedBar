import type { TimerPhase, TimerState } from '../../types/shared';

const phaseNotes: Record<TimerPhase, readonly number[]> = {
  focus: [392, 523.25],
  shortBreak: [440, 587.33],
  longBreak: [293.66, 392, 493.88],
};

type Feedback = 'start' | 'stop' | 'complete';

const vibrations: Record<Feedback, number | number[]> = {
  start: 22,
  stop: 34,
  complete: [38, 50, 28],
};

let context: AudioContext | undefined;
let resuming: Promise<void> | undefined;
let latestCue = 0;

// Call from a timer control gesture so browsers can enable audio before a completion.
export function prepareTimerAudio() {
  const Audio = window.AudioContext
    || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Audio) return;

  try {
    if (!context || context.state === 'closed') context = new Audio();
    if (context.state !== 'running') resuming = context.resume().catch(() => {});
  } catch {
    // The timer also works when audio is unavailable.
  }
}

function playCue(audio: AudioContext, phase: TimerPhase, feedback: Feedback) {
  const notes = feedback === 'start' ? phaseNotes[phase] : [...phaseNotes[phase]].reverse();
  const spacing = feedback === 'complete' ? 0.135 : 0.085;
  const start = audio.currentTime + 0.01;

  notes.forEach((pitch, index) => {
    const tone = audio.createOscillator();
    const envelope = audio.createGain();
    const onset = start + index * spacing;
    const decay = index === notes.length - 1 && feedback === 'complete' ? 0.56 : 0.24;

    tone.type = 'triangle';
    tone.frequency.value = pitch;
    envelope.gain.setValueAtTime(0.0001, onset);
    envelope.gain.exponentialRampToValueAtTime(0.065, onset + 0.025);
    envelope.gain.exponentialRampToValueAtTime(0.0001, onset + decay);
    tone.connect(envelope);
    envelope.connect(audio.destination);
    tone.onended = () => {
      tone.disconnect();
      envelope.disconnect();
    };
    tone.start(onset);
    tone.stop(onset + decay);
  });
}

export function giveTimerFeedback(previous: TimerState, next: TimerState, soundEnabled: boolean) {
  const started = previous.status !== 'running' && next.status === 'running';
  const stopped = (previous.status === 'running' && next.status !== 'running')
    || (previous.status === 'paused' && next.status === 'idle');

  if (!started && !stopped) return;

  const feedback = started ? 'start' : next.status === 'completed' ? 'complete' : 'stop';
  navigator.vibrate?.(vibrations[feedback]);

  const cue = ++latestCue;
  if (!soundEnabled || !context) return;

  const audio = context;
  const phase = started ? next.phase : previous.phase;
  const requestedAt = performance.now();
  const playIfReady = () => {
    if (cue === latestCue && audio.state === 'running' && performance.now() - requestedAt < 500) {
      try {
        playCue(audio, phase, feedback);
      } catch {
        // Audio output can become unavailable between scheduling and playback.
      }
    }
  };

  if (audio.state === 'running') playIfReady();
  else void resuming?.then(playIfReady);
}
