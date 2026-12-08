// ─── Ambient Web Audio Procedural Engine ──────────────────────────────────────
//
// 100% offline, zero external asset dependencies, zero licensing liability.
// Synthesizes natural calming sound layers using Web Audio API nodes.
// Fails silently if Web Audio is unsupported so the timer is never interrupted.

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private layerGains: Map<string, GainNode> = new Map();
  private customAudio: HTMLAudioElement | null = null;
  private customSource: MediaElementAudioSourceNode | null = null;
  private customGain: GainNode | null = null;
  private isInitialized = false;
  private isPlaying = false;

  private init() {
    if (this.isInitialized && this.ctx) return;

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.7, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      this.isInitialized = true;
    } catch (e) {
      console.warn('[FocusedBar] Web Audio not supported in this environment', e);
    }
  }

  // Generate 5-second seamless pink noise buffer
  private createPinkNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    const bufferSize = this.ctx.sampleRate * 5;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = buffer.getChannelData(0);

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  // Setup sound synthesis node chain for a specific layer type
  private createLayerSource(type: string, gainNode: GainNode) {
    if (!this.ctx) return;

    if (type === 'rain') {
      const buffer = this.createPinkNoiseBuffer();
      if (!buffer) return;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100, this.ctx.currentTime);

      noise.connect(filter);
      filter.connect(gainNode);
      noise.start();
    } else if (type === 'forest') {
      const buffer = this.createPinkNoiseBuffer();
      if (!buffer) return;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(450, this.ctx.currentTime);
      filter.Q.setValueAtTime(1.2, this.ctx.currentTime);

      noise.connect(filter);
      filter.connect(gainNode);
      noise.start();
    } else if (type === 'stream') {
      const buffer = this.createPinkNoiseBuffer();
      if (!buffer) return;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(800, this.ctx.currentTime);

      noise.connect(filter);
      filter.connect(gainNode);
      noise.start();
    } else if (type === 'theta') {
      // 432 Hz carrier + 436 Hz companion creates gentle 4 Hz theta wave pulsing
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(432, this.ctx.currentTime);
      osc2.frequency.setValueAtTime(436, this.ctx.currentTime);

      const toneGain = this.ctx.createGain();
      toneGain.gain.setValueAtTime(0.18, this.ctx.currentTime);

      osc1.connect(toneGain);
      osc2.connect(toneGain);
      toneGain.connect(gainNode);

      osc1.start();
      osc2.start();
    } else if (type === 'waves') {
      const buffer = this.createPinkNoiseBuffer();
      if (!buffer) return;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(500, this.ctx.currentTime);

      noise.connect(filter);
      filter.connect(gainNode);
      noise.start();
    }
  }

  /**
   * Start or resume ambient playback with requested layers and volumes.
   */
  public play(layerVolumes: Record<string, number>, masterVolume = 0.7) {
    this.init();
    if (!this.ctx || !this.masterGain) return;

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    this.masterGain.gain.setValueAtTime(masterVolume, this.ctx.currentTime);

    // Update or create gain nodes for each requested layer
    Object.entries(layerVolumes).forEach(([layerId, vol]) => {
      let gain = this.layerGains.get(layerId);
      if (!gain) {
        gain = this.ctx!.createGain();
        gain.connect(this.masterGain!);
        this.layerGains.set(layerId, gain);
        this.createLayerSource(layerId, gain);
      }
      gain.gain.setTargetAtTime(vol, this.ctx!.currentTime, 0.1);
    });

    this.isPlaying = true;
    this.resumeCustomTrack();
  }

  /**
   * Adjust layer volume in real-time.
   */
  public setLayerVolume(layerId: string, volume: number) {
    if (!this.ctx) return;
    const gain = this.layerGains.get(layerId);
    if (gain) {
      gain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
    }
  }

  /**
   * Adjust master volume in real-time.
   */
  public setMasterVolume(volume: number) {
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
  }

  /** Load a locally selected audio file as a looping custom ambience track. */
  public playCustomTrack(url: string, volume = 0.7) {
    this.init();
    if (!this.ctx || !this.masterGain) return;

    if (!this.customAudio) {
      this.customAudio = new Audio();
      this.customAudio.loop = true;
      this.customAudio.preload = 'auto';
      this.customSource = this.ctx.createMediaElementSource(this.customAudio);
      this.customGain = this.ctx.createGain();
      this.customSource.connect(this.customGain);
      this.customGain.connect(this.masterGain);
    }

    if (this.customAudio.src !== url) {
      this.customAudio.src = url;
    }
    this.customGain!.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
    this.resumeCustomTrack();
  }

  private resumeCustomTrack() {
    const audio = this.customAudio;
    if (!audio?.getAttribute('src') || !audio.paused) return;
    void audio.play().catch((error: DOMException) => {
      if (error.name !== 'AbortError') {
        console.warn('[FocusedBar] Could not play custom audio', error);
      }
    });
  }

  public setCustomTrackVolume(volume: number) {
    if (!this.ctx || !this.customGain) return;
    this.customGain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
  }

  public stopCustomTrack() {
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio.removeAttribute('src');
      this.customAudio.load();
    }
  }

  /** Mute the soundscape while retaining its mix and custom playback position. */
  public mute() {
    this.customAudio?.pause();
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
      setTimeout(() => {
        if (!this.isPlaying && this.ctx && this.ctx.state === 'running') {
          this.ctx.suspend();
        }
      }, 150);
    }
    this.isPlaying = false;
  }

  public stop() {
    this.mute();
    this.stopCustomTrack();
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }
}

export const audioEngine = new AmbientAudioEngine();

