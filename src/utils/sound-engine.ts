/**
 * Procedural + Extensible Audio Engine for React Pathfinding
 *
 * Out of the box, this uses the browser's native Web Audio API to synthesize
 * soft, tactile, Mini Motorways-inspired marimba/kalimba plucks and chimes
 * without requiring external audio assets.
 *
 * If you want to use your own .mp3 / .wav files later, simply add their paths
 * to `CUSTOM_SOUND_FILES` below (e.g. '/sfx/explore.mp3').
 */

export type SoundEffectKey =
  | 'wallDraw'
  | 'wallErase'
  | 'nodeMove'
  | 'start'
  | 'pause'
  | 'reset'
  | 'openNode'
  | 'exploreNode'
  | 'pathNode'
  | 'finishSuccess'
  | 'finishFail';

/**
 * Optional custom sound file URLs (place files in `public/sfx/...` and set URLs here).
 * If left undefined for any key, the procedural Web Audio synthesizer is used.
 */
export const CUSTOM_SOUND_FILES: Partial<Record<SoundEffectKey, string>> = {
  // wallDraw: '/sfx/wall-draw.mp3',
  // wallErase: '/sfx/wall-erase.mp3',
  // start: '/sfx/start.mp3',
  // exploreNode: '/sfx/explore.mp3',
  // pathNode: '/sfx/path.mp3',
  // finishSuccess: '/sfx/finish-success.mp3',
};

// Pentatonic scale frequencies (C4 -> E6) for pleasant harmonic exploration & path chimes
const PENTATONIC_FREQS = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0, // G4
  440.0, // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
] as const;

const MIN_GRAIN_INTERVAL_MS = 38;
const MIN_WALL_INTERVAL_MS = 28;
const DEFAULT_MASTER_VOLUME = 0.35;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = DEFAULT_MASTER_VOLUME;
  private lastExploreSoundTime = 0;
  private lastOpenSoundTime = 0;
  private lastWallSoundTime = 0;
  private audioCache = new Map<string, HTMLAudioElement>();

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tryPlayCustomFile(key: SoundEffectKey, playbackRate = 1): boolean {
    if (this.muted) return true;
    const url = CUSTOM_SOUND_FILES[key];
    if (!url) return false;

    try {
      let baseAudio = this.audioCache.get(url);
      if (!baseAudio) {
        baseAudio = new Audio(url);
        this.audioCache.set(url, baseAudio);
      }
      const clone = baseAudio.cloneNode() as HTMLAudioElement;
      clone.volume = this.volume;
      clone.playbackRate = playbackRate;
      void clone.play();
      return true;
    } catch {
      return false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  /**
   * Tactile wooden pop when drawing a wall block
   */
  public playWallDraw(variation = 0): void {
    const now = performance.now();
    if (now - this.lastWallSoundTime < MIN_WALL_INTERVAL_MS) return;
    this.lastWallSoundTime = now;

    if (this.tryPlayCustomFile('wallDraw')) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    const baseFreq = 190 + (variation % 6) * 14;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, t + 0.065);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(this.volume * 0.45, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  /**
   * Soft downward brush tap when erasing a wall
   */
  public playWallErase(): void {
    const now = performance.now();
    if (now - this.lastWallSoundTime < MIN_WALL_INTERVAL_MS) return;
    this.lastWallSoundTime = now;

    if (this.tryPlayCustomFile('wallErase')) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(115, t + 0.06);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(this.volume * 0.32, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  /**
   * Subtle click when relocating Start or Target pin
   */
  public playNodeMove(isStart: boolean): void {
    const now = performance.now();
    if (now - this.lastWallSoundTime < MIN_WALL_INTERVAL_MS) return;
    this.lastWallSoundTime = now;

    if (this.tryPlayCustomFile('nodeMove')) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const freq = isStart ? 440 : 523.25;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.15, t + 0.05);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(this.volume * 0.3, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  /**
   * Upbeat 2-note chime when pathfinding starts
   */
  public playStart(): void {
    if (this.tryPlayCustomFile('start')) return;
    const ctx = this.getContext();
    if (!ctx) return;

    this.playNote(ctx, 523.25, 0, 0.14, 'triangle', 0.42); // C5
    this.playNote(ctx, 659.25, 0.07, 0.2, 'triangle', 0.48); // E5
  }

  /**
   * Gentle 2-note descending chime when paused/stopped
   */
  public playPause(): void {
    if (this.tryPlayCustomFile('pause')) return;
    const ctx = this.getContext();
    if (!ctx) return;

    this.playNote(ctx, 523.25, 0, 0.1, 'sine', 0.35);
    this.playNote(ctx, 392.0, 0.06, 0.15, 'sine', 0.35);
  }

  /**
   * Clean reset tap
   */
  public playReset(): void {
    if (this.tryPlayCustomFile('reset')) return;
    const ctx = this.getContext();
    if (!ctx) return;

    this.playNote(ctx, 329.63, 0, 0.08, 'sine', 0.28);
    this.playNote(ctx, 392.0, 0.045, 0.11, 'sine', 0.3);
  }

  /**
   * Subtle crystalline tick when frontier (open) nodes are queued
   */
  public playOpenNode(progressRatio = 0.5): void {
    const now = performance.now();
    if (now - this.lastOpenSoundTime < MIN_GRAIN_INTERVAL_MS * 1.4) return;
    this.lastOpenSoundTime = now;

    if (this.tryPlayCustomFile('openNode')) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const clamped = Math.max(0, Math.min(1, progressRatio));
    const idx = Math.min(
      PENTATONIC_FREQS.length - 1,
      Math.floor(clamped * 7) + 4,
    );
    const freq = PENTATONIC_FREQS[idx];
    this.playNote(ctx, freq, 0, 0.055, 'sine', 0.12);
  }

  /**
   * Soft marimba/kalimba pluck as nodes are explored
   */
  public playExploreNode(progressRatio = 0.5): void {
    const now = performance.now();
    if (now - this.lastExploreSoundTime < MIN_GRAIN_INTERVAL_MS) return;
    this.lastExploreSoundTime = now;

    if (this.tryPlayCustomFile('exploreNode', 0.85 + progressRatio * 0.4)) {
      return;
    }
    const ctx = this.getContext();
    if (!ctx) return;

    const clamped = Math.max(0, Math.min(1, progressRatio));
    const idx = Math.min(
      PENTATONIC_FREQS.length - 1,
      Math.floor(clamped * 9),
    );
    const freq = PENTATONIC_FREQS[idx];
    this.playNote(ctx, freq, 0, 0.085, 'sine', 0.22);
  }

  /**
   * Ascending musical scale chime as the final shortest path tracks from Start -> End
   */
  public playPathNode(stepIndex: number, totalSteps: number): void {
    const ratio = totalSteps > 1 ? stepIndex / (totalSteps - 1) : 1;
    if (this.tryPlayCustomFile('pathNode', 0.9 + ratio * 0.5)) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const scaleIndex = Math.min(
      PENTATONIC_FREQS.length - 1,
      Math.floor(ratio * (PENTATONIC_FREQS.length - 3)) + 2,
    );
    const freq = PENTATONIC_FREQS[scaleIndex];
    this.playNote(ctx, freq, 0, 0.16, 'triangle', 0.36);
  }

  /**
   * Sparkling pickup chime when a sequential Checkpoint (CP 1, CP 2...) is reached
   */
  public playCheckpointReached(cpOrder = 1): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const shift = Math.min(4, Math.max(0, cpOrder - 1));
    const f1 = PENTATONIC_FREQS[5 + shift]; // C5..
    const f2 = PENTATONIC_FREQS[8 + shift]; // G5..
    this.playNote(ctx, f1, 0, 0.09, 'sine', 0.36);
    this.playNote(ctx, f2, 0.055, 0.22, 'triangle', 0.42);
  }

  /**
   * Final chord on algorithm completion (warm major chord if path found, muted low tone if blocked)
   */
  public playFinished(foundPath: boolean): void {
    if (foundPath) {
      if (this.tryPlayCustomFile('finishSuccess')) return;
      const ctx = this.getContext();
      if (!ctx) return;
      // Sparkling "Coin Collected" jump ding (B5 -> E6) + Warm Major9 celebration shimmer
      this.playNote(ctx, 987.77, 0, 0.11, 'sine', 0.42); // B5 coin pickup
      this.playNote(ctx, 1318.51, 0.065, 0.38, 'sine', 0.48); // E6 coin ring
      this.playNote(ctx, 523.25, 0.12, 0.35, 'triangle', 0.32); // C5
      this.playNote(ctx, 659.25, 0.17, 0.35, 'triangle', 0.32); // E5
      this.playNote(ctx, 783.99, 0.22, 0.38, 'triangle', 0.35); // G5
      this.playNote(ctx, 1046.5, 0.27, 0.5, 'sine', 0.4); // C6
    } else {
      if (this.tryPlayCustomFile('finishFail')) return;
      const ctx = this.getContext();
      if (!ctx) return;
      // Soft muted "blocked" double tone
      this.playNote(ctx, 246.94, 0, 0.18, 'triangle', 0.35); // B3
      this.playNote(ctx, 220.0, 0.12, 0.28, 'triangle', 0.35); // A3
    }
  }

  private playNote(
    ctx: AudioContext,
    freq: number,
    delaySec: number,
    durationSec: number,
    type: OscillatorType,
    gainScale: number,
  ): void {
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    const peak = Math.max(0.002, this.volume * gainScale);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.01);
  }
}

export const soundEngine = new SoundEngine();
