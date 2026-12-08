// ─── AmbientMixerDock — Stitch Exact Bottom Floating Ambient Sound Mixer Dock ─

import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../audioEngine';

export type AmbientLevels = Record<'stream' | 'rain' | 'forest' | 'theta', number>;

interface AmbientMixerDockProps {
  isExpanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  isMasterPlaying: boolean;
  onToggleMaster: () => void;
  levels: AmbientLevels;
  onLevelChange: (layer: keyof AmbientLevels, value: number) => void;
}

export const AmbientMixerDock: React.FC<AmbientMixerDockProps> = ({
  isExpanded,
  onExpandedChange,
  isMasterPlaying,
  onToggleMaster,
  levels,
  onLevelChange,
}) => {
  const { stream: streamVol, rain: rainVol, forest: breezeVol, theta: thetaVol } = levels;
  const [customTrackUrl, setCustomTrackUrl] = useState<string | null>(null);
  const [customTrackName, setCustomTrackName] = useState('');
  const [customTrackVol, setCustomTrackVol] = useState(70);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (customTrackUrl) URL.revokeObjectURL(customTrackUrl);
    };
  }, [customTrackUrl]);

  const handleCustomTrackUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const url = URL.createObjectURL(file);
    setCustomTrackUrl(url);
    setCustomTrackName(file.name);

    if (isMasterPlaying) {
      audioEngine.playCustomTrack(url, customTrackVol / 100);
    }
  };

  const handleCustomTrackVolume = (value: number) => {
    setCustomTrackVol(value);
    if (isMasterPlaying) {
      audioEngine.setCustomTrackVolume(value / 100);
    }
  };

  const handleCustomTrackPlay = () => {
    if (!customTrackUrl) {
      fileInputRef.current?.click();
      return;
    }
    if (!isMasterPlaying) onToggleMaster();
    audioEngine.playCustomTrack(customTrackUrl, customTrackVol / 100);
  };

  const handleRemoveCustomTrack = () => {
    audioEngine.stopCustomTrack();
    setCustomTrackUrl(null);
    setCustomTrackName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const avgVol = Math.round((streamVol + rainVol + breezeVol + thetaVol) / 4);

  return (
    <div className="w-full flex justify-center pb-2 z-20">
      <div
        className="glass-dock rounded-3xl p-3 sm:px-5 border border-glass-edge/95 shadow-xl transition-all duration-300 max-w-xl w-full"
        id="ambient-sound-dock"
      >
        {/* Minimized Bar Header / Trigger */}
        <div
          className="flex items-center justify-between gap-2 cursor-pointer select-none"
          onClick={() => onExpandedChange(!isExpanded)}
        >
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <span
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-2xl shadow-2xs min-[380px]:flex"
              style={{ background: 'var(--accent-badge-bg)', color: 'var(--accent-deep)' }}
              aria-hidden="true"
            >
              <span className="material-symbols-outlined text-[19px]">waves</span>
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-xs font-bold text-heading">
                  Ambient Soundscapes
                </span>
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 bg-success-badge/90 text-success-ink rounded-full font-mono">
                  {isMasterPlaying ? 'Alpine Stream & Rain' : 'Ambient Off'}
                </span>
              </div>
              <p className="text-[11px] text-subtle">
                Alpine Stream, Soft Rain &amp; Pine Breeze · {isMasterPlaying ? `${avgVol}% Volume` : 'Paused'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            {/* Animated audio equalizer bars */}
            {isMasterPlaying && (
              <div aria-hidden="true"
                className="hidden items-center gap-1 bg-surface/80 px-2 py-1.5 rounded-lg border border-edge/50 sm:flex">
                <span
                  className="w-1 h-3.5 rounded-full animate-bounce"
                  style={{ background: 'var(--accent-primary)' }}
                />
                <span
                  className="w-1 h-5 rounded-full animate-bounce [animation-delay:0.15s]"
                  style={{ background: 'var(--accent-primary)' }}
                />
                <span
                  className="w-1 h-2.5 rounded-full animate-bounce [animation-delay:0.3s]"
                  style={{ background: 'var(--accent-primary)' }}
                />
                <span
                  className="w-1 h-4 rounded-full animate-bounce [animation-delay:0.45s]"
                  style={{ background: 'var(--accent-primary)' }}
                />
              </div>
            )}
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onToggleMaster();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl transition-colors hover:bg-surface-inset/80 cursor-pointer"
              style={{ backgroundColor: isMasterPlaying ? 'var(--accent-badge-bg)' : undefined, color: 'var(--accent-deep)' }}
              aria-label={isMasterPlaying ? 'Mute soundscape' : 'Unmute soundscape'}
              title={isMasterPlaying ? 'Mute soundscape' : 'Unmute soundscape'}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {isMasterPlaying ? 'volume_up' : 'volume_off'}
              </span>
            </button>
            <button
              type="button"
              className="w-7 h-7 rounded-xl bg-surface-muted/80 hover:bg-surface-inset text-muted flex items-center justify-center transition-all cursor-pointer"
              onClick={(event) => { event.stopPropagation(); onExpandedChange(!isExpanded); }}
              aria-expanded={isExpanded}
              id="mixer-chevron-btn"
              aria-label={isExpanded ? 'Collapse sound mixer' : 'Expand sound mixer'}
            >
              <span className="material-symbols-outlined text-[18px]" id="mixer-chevron-icon">
                {isExpanded ? 'expand_more' : 'expand_less'}
              </span>
            </button>
          </div>
        </div>

        {/* Expanded Multi-Track Soundboard Drawer */}
        {isExpanded && (
          <div
            className="pt-4 mt-3 border-t border-edge/60 space-y-3 animate-in fade-in duration-200"
            id="sound-mixer-expanded"
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-subtle">
              Sound Layers Mixer
            </div>

            {/* User custom audio track */}
            <div className="p-3 rounded-xl border border-edge-soft bg-surface/80 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-body block">Your Favorite Track</span>
                  <span className="text-[10px] text-subtle truncate block">
                    {customTrackName || 'Upload an MP3, WAV, or M4A file'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {customTrackUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveCustomTrack}
                      className="w-8 h-8 rounded-lg bg-surface-muted text-subtle hover:bg-surface-inset cursor-pointer"
                      title="Remove custom track"
                    >
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCustomTrackPlay}
                    className="px-2.5 h-8 rounded-lg text-[11px] font-bold bg-success-badge text-success-ink hover:bg-success-hover cursor-pointer"
                  >
                    {customTrackUrl ? 'Play' : 'Upload'}
                  </button>
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
                onChange={handleCustomTrackUpload}
                className="hidden"
              />
              {customTrackUrl && (
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[17px] text-success-ink">music_note</span>
                  <input
                    className="w-full h-1.5 bg-surface-inset rounded-lg cursor-pointer"
                    max="100"
                    min="0"
                    type="range"
                    value={customTrackVol}
                    onChange={(e) => handleCustomTrackVolume(parseInt(e.target.value) || 0)}
                    aria-label="Custom track volume"
                  />
                  <span className="text-xs font-mono text-subtle w-8 text-right">{customTrackVol}%</span>
                </div>
              )}
            </div>

            {/* Track 1: Mountain Stream */}
            <div className="flex items-center justify-between gap-4 bg-surface/80 p-2.5 rounded-xl border border-edge-soft">
              <div className="flex items-center gap-2.5 w-36">
                <span className="material-symbols-outlined text-[18px] text-success-ink">
                  water_drop
                </span>
                <span className="text-xs font-semibold text-body">Mountain Stream</span>
              </div>
              <input
                className="w-full h-1.5 bg-surface-inset rounded-lg cursor-pointer"
                max="100"
                min="0"
                type="range"
                value={streamVol}
                onChange={(e) => onLevelChange('stream', parseInt(e.target.value) || 0)}
              />
              <span className="text-xs font-mono text-subtle w-8 text-right">
                {streamVol > 0 ? `${streamVol}%` : 'Off'}
              </span>
            </div>

            {/* Track 2: Soft Rain */}
            <div className="flex items-center justify-between gap-4 bg-surface/80 p-2.5 rounded-xl border border-edge-soft">
              <div className="flex items-center gap-2.5 w-36">
                <span className="material-symbols-outlined text-[18px] text-info-ink">
                  rainy
                </span>
                <span className="text-xs font-semibold text-body">Gentle Rain</span>
              </div>
              <input
                className="w-full h-1.5 bg-surface-inset rounded-lg cursor-pointer"
                max="100"
                min="0"
                type="range"
                value={rainVol}
                onChange={(e) => onLevelChange('rain', parseInt(e.target.value) || 0)}
              />
              <span className="text-xs font-mono text-subtle w-8 text-right">
                {rainVol > 0 ? `${rainVol}%` : 'Off'}
              </span>
            </div>

            {/* Track 3: Pine Breeze */}
            <div className="flex items-center justify-between gap-4 bg-surface/80 p-2.5 rounded-xl border border-edge-soft">
              <div className="flex items-center gap-2.5 w-36">
                <span className="material-symbols-outlined text-[18px] text-teal-ink">
                  air
                </span>
                <span className="text-xs font-semibold text-body">Pine Breeze</span>
              </div>
              <input
                className="w-full h-1.5 bg-surface-inset rounded-lg cursor-pointer"
                max="100"
                min="0"
                type="range"
                value={breezeVol}
                onChange={(e) => onLevelChange('forest', parseInt(e.target.value) || 0)}
              />
              <span className="text-xs font-mono text-subtle w-8 text-right">
                {breezeVol > 0 ? `${breezeVol}%` : 'Off'}
              </span>
            </div>

            {/* Track 4: Deep Theta Drone */}
            <div className="flex items-center justify-between gap-4 bg-surface/80 p-2.5 rounded-xl border border-edge-soft">
              <div className="flex items-center gap-2.5 w-36">
                <span className="material-symbols-outlined text-[18px] text-warning-ink">
                  spa
                </span>
                <span className="text-xs font-semibold text-body">Deep Theta 432Hz</span>
              </div>
              <input
                className="w-full h-1.5 bg-surface-inset rounded-lg cursor-pointer"
                max="100"
                min="0"
                type="range"
                value={thetaVol}
                onChange={(e) => onLevelChange('theta', parseInt(e.target.value) || 0)}
              />
              <span className="text-xs font-mono text-subtle w-8 text-right">
                {thetaVol > 0 ? `${thetaVol}%` : 'Off'}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

