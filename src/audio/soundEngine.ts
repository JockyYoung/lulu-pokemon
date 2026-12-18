class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private bgmEnabled = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public setSettings(sfx: boolean, bgm: boolean) {
    this.sfxEnabled = sfx;
    if (bgm !== this.bgmEnabled) {
      this.bgmEnabled = bgm;
      if (bgm) {
        this.startBgm();
      } else {
        this.stopBgm();
      }
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.12,
    delay = 0,
    endFreq?: number
  ) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playTap() {
    this.playTone(680, 0.06, 'triangle', 0.08, 0, 820);
  }

  public playThrow() {
    this.playTone(260, 0.18, 'sine', 0.11, 0, 620);
  }

  public playAbsorb() {
    this.playTone(420, 0.16, 'triangle', 0.12, 0, 960);
    this.playTone(660, 0.18, 'sine', 0.09, 0.06, 1280);
  }

  public playBounce() {
    this.playTone(220, 0.09, 'sine', 0.12, 0, 110);
  }

  public playWobble() {
    this.playTone(300, 0.12, 'triangle', 0.1, 0, 390);
    this.playTone(360, 0.1, 'triangle', 0.07, 0.1, 280);
  }

  public playCatchSuccess() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === 3 ? 0.45 : 0.14, 'triangle', 0.14, idx * 0.11);
    });
  }

  public playBreakFree() {
    this.playTone(440, 0.12, 'sawtooth', 0.08, 0, 210);
    this.playTone(260, 0.16, 'triangle', 0.08, 0.08, 150);
  }

  public playPokestopSpin() {
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.1, 'sine', 0.1, i * 0.055);
    });
  }

  public playBerryFeed() {
    this.playTone(587.33, 0.1, 'sine', 0.11, 0, 783.99);
    this.playTone(880, 0.14, 'triangle', 0.1, 0.09, 1046.5);
  }

  public playShinySparkle() {
    const notes = [1046.5, 1318.5, 1567.98, 2093.0];
    notes.forEach((n, i) => {
      this.playTone(n, 0.18, 'sine', 0.09, i * 0.07);
    });
  }

  public playPetHeart() {
    this.playTone(659.25, 0.1, 'sine', 0.1, 0);
    this.playTone(880, 0.18, 'sine', 0.11, 0.08);
  }

  public playEvolve() {
    const seq = [392, 440, 493.88, 523.25, 587.33, 659.25, 783.99, 1046.5];
    seq.forEach((n, i) => {
      this.playTone(n, i === seq.length - 1 ? 0.55 : 0.13, 'triangle', 0.13, i * 0.1);
    });
  }

  private startBgm() {
    if (this.bgmTimer !== null || typeof window === 'undefined') return;
    // Gentle cozy pentatonic music-box melody
    const melody = [
      523.25, 659.25, 783.99, 659.25,
      587.33, 659.25, 523.25, 0,
      523.25, 659.25, 880.0, 783.99,
      659.25, 587.33, 523.25, 0,
    ];
    this.bgmStep = 0;
    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const freq = melody[this.bgmStep % melody.length];
      this.bgmStep++;
      if (freq <= 0) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.032, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);
    }, 460);
  }

  private stopBgm() {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
