export type GemSoundTier = 'ruby' | 'sapphire' | 'diamond';

export type SoundCue =
  | 'flap'
  | 'fire'
  | 'emptyFire'
  | 'gem'
  | 'orb'
  | 'score'
  | 'burn'
  | 'crash'
  | 'unlock'
  | 'shield'
  | 'shieldBreak'
  | 'pause'
  | 'resume'
  | 'tab'
  | 'equip'
  | 'ui';

const STORAGE_MUTED_KEY = 'flappy_dragon_muted';
const STORAGE_VOLUME_KEY = 'flappy_dragon_sfx_volume';

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private volume = 0.8;
  private lastPlayedAt: Partial<Record<SoundCue, number>> = {};
  private unlockListenersBound = false;

  constructor() {
    try {
      const storedMute = localStorage.getItem(STORAGE_MUTED_KEY);
      if (storedMute === 'true') this.muted = true;

      const storedVol = localStorage.getItem(STORAGE_VOLUME_KEY);
      if (storedVol !== null) {
        const parsed = Number(storedVol);
        if (Number.isFinite(parsed)) {
          this.volume = Math.min(1, Math.max(0, parsed));
        }
      }
    } catch {
      // ignore storage errors
    }

    this.attachAutoUnlock();
  }

  private attachAutoUnlock(): void {
    if (this.unlockListenersBound || typeof window === 'undefined') return;
    this.unlockListenersBound = true;

    const handleFirstGesture = () => {
      if (!this.muted && this.volume > 0.001) {
        this.ensureGraph();
      }
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', handleFirstGesture);
        window.removeEventListener('touchstart', handleFirstGesture);
        window.removeEventListener('keydown', handleFirstGesture);
      }
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
  }

  private ensureGraph(): AudioContext | null {
    if (this.muted || this.volume <= 0.001) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.15, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime
      );

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 0.6);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.compressor ?? ctx.destination;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private canPlay(cue: SoundCue, minIntervalMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayedAt[cue] ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.lastPlayedAt[cue] = now;
    return true;
  }

  public unlock(): void {
    this.ensureGraph();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        mute ? 0 : this.volume,
        this.ctx.currentTime,
        0.015
      );
    }
    try {
      localStorage.setItem(STORAGE_MUTED_KEY, String(mute));
    } catch {
      // ignore storage errors
    }
  }

  public setVolume(nextVolume: number): void {
    const clamped = Math.min(1, Math.max(0, nextVolume));
    this.volume = clamped;
    if (clamped > 0 && this.muted) {
      this.muted = false;
      try {
        localStorage.setItem(STORAGE_MUTED_KEY, 'false');
      } catch {
        // ignore storage errors
      }
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : clamped,
        this.ctx.currentTime,
        0.015
      );
    }
    try {
      localStorage.setItem(STORAGE_VOLUME_KEY, clamped.toFixed(2));
    } catch {
      // ignore storage errors
    }
  }

  /** Jump / Wing Flap cue: crisp upward glide + subtle wing air snap */
  public playFlap(): void {
    if (!this.canPlay('flap', 35)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(430, now + 0.085);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.105);

    if (this.noiseBuffer) {
      const puff = ctx.createBufferSource();
      puff.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(620, now);
      filter.Q.value = 1.6;
      const puffGain = ctx.createGain();
      puffGain.gain.setValueAtTime(0.07, now);
      puffGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      puff.connect(filter);
      filter.connect(puffGain);
      puffGain.connect(out);
      puff.start(now);
      puff.stop(now + 0.07);
    }
  }

  /** Breathing Fire cue: low dragon growl + swept flame roar */
  public playFireBreath(): void {
    if (!this.canPlay('fire', 75)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.24);
      filter.Q.value = 1.25;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      noise.start(now);
      noise.stop(now + 0.26);
    }

    // Subtle fiery low-end sawtooth punch
    const growl = ctx.createOscillator();
    const growlGain = ctx.createGain();
    growl.type = 'sawtooth';
    growl.frequency.setValueAtTime(145, now);
    growl.frequency.exponentialRampToValueAtTime(68, now + 0.18);
    growlGain.gain.setValueAtTime(0.08, now);
    growlGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    growl.connect(growlGain);
    growlGain.connect(out);
    growl.start(now);
    growl.stop(now + 0.2);
  }

  /** Out-of-fuel Fire cue: crisp low fizzle click when energy is below 18% */
  public playEmptyFire(): void {
    if (!this.canPlay('emptyFire', 220)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.065);
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.075);

    if (this.noiseBuffer) {
      const hiss = ctx.createBufferSource();
      hiss.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2400, now);
      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(0.045, now);
      hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      hiss.connect(filter);
      filter.connect(hGain);
      hGain.connect(out);
      hiss.start(now);
      hiss.stop(now + 0.05);
    }
  }

  /** Collecting Gems cue: shimmering crystal arpeggio scaled by gem rarity */
  public playGemCollect(tier: GemSoundTier = 'ruby'): void {
    if (!this.canPlay('gem', 35)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const notes =
      tier === 'diamond'
        ? [1318.51, 1661.22, 1975.53, 2637.02]
        : tier === 'sapphire'
        ? [1174.66, 1479.98, 1760.0]
        : [1046.5, 1318.51, 1567.98];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'sine' : 'triangle';
      const t = now + idx * 0.038;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  /** Golden Ember Orb pickup: warm solar energy recharge chime */
  public playOrbCollect(): void {
    if (!this.canPlay('orb', 45)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const notes = [440, 659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.04;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  /** Tower Pass score cue */
  public playScore(): void {
    if (!this.canPlay('score', 40)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(659.25, now + 0.055);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Obstacle Destroyed cue: crisp shatter + rising burn chime scaled by burn streak */
  public playBurnTarget(streak = 1): void {
    if (!this.canPlay('burn', 45)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const pitchFactor = 1 + Math.min(3, Math.max(0, streak - 1)) * 0.12;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260 * pitchFactor, now);
    osc.frequency.exponentialRampToValueAtTime(680 * pitchFactor, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(920 * pitchFactor, now + 0.15);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.18);

    if (this.noiseBuffer) {
      const crunch = ctx.createBufferSource();
      crunch.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1400, now);
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.12, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      crunch.connect(filter);
      filter.connect(cGain);
      cGain.connect(out);
      crunch.start(now);
      crunch.stop(now + 0.11);
    }
  }

  /** Crashing cue: heavy thud + explosion noise + descending retro defeat notes */
  public playCrash(): void {
    if (!this.canPlay('crash', 120)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // 1. Sub-bass impact punch
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sawtooth';
    thud.frequency.setValueAtTime(165, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    thudGain.gain.setValueAtTime(0.24, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    thud.connect(thudGain);
    thudGain.connect(out);
    thud.start(now);
    thud.stop(now + 0.32);

    // 2. Explosion crunch
    if (this.noiseBuffer) {
      const burst = ctx.createBufferSource();
      burst.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.32);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.22, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      burst.connect(filter);
      filter.connect(bGain);
      bGain.connect(out);
      burst.start(now);
      burst.stop(now + 0.35);
    }

    // 3. Quick retro defeat cadence
    const defeatNotes = [330, 246.94, 174.61];
    defeatNotes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      const t = now + 0.08 + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  /** Unlock / Mission Reward / Trophy fanfare */
  public playUnlock(): void {
    if (!this.canPlay('unlock', 90)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'square';
      const t = now + idx * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(idx === notes.length - 1 ? 0.12 : 0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  /** Arcane Shield Pickup cue */
  public playShield(): void {
    if (!this.canPlay('shield', 80)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const freqs = [587.33, 880, 1174.66];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  /** Arcane Shield Shatter Save cue */
  public playShieldBreak(): void {
    if (!this.canPlay('shieldBreak', 100)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.22);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.25);

    if (this.noiseBuffer) {
      const glass = ctx.createBufferSource();
      glass.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2200, now);
      const gGain = ctx.createGain();
      gGain.gain.setValueAtTime(0.16, now);
      gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      glass.connect(filter);
      filter.connect(gGain);
      gGain.connect(out);
      glass.start(now);
      glass.stop(now + 0.17);
    }
  }

  /** Pause game cue */
  public playPause(): void {
    if (!this.canPlay('pause', 80)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    [523.25, 392.0].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  /** Resume game cue */
  public playResume(): void {
    if (!this.canPlay('resume', 80)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    [392.0, 587.33].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.05;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.095, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.11);
    });
  }

  /** Panel tab / mode switch tactile tick */
  public playTabSwitch(): void {
    if (!this.canPlay('tab', 40)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.04);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Equipping a dragon skin or custom dragon forge */
  public playEquipSkin(): void {
    if (!this.canPlay('equip', 70)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  /** Subtle UI feedback click */
  public playUiClick(): void {
    if (!this.canPlay('ui', 40)) return;
    const ctx = this.ensureGraph();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.035);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.05);
  }
}

export const soundEngine = new SoundManager();
