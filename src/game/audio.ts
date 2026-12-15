class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private radioEnabled = false;
  private radioTimer: number | null = null;
  private radioStep = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setEnabled(v: boolean): void {
    this.enabled = v;
    if (!v) this.setRadio(false);
  }

  public setRadio(on: boolean): void {
    this.radioEnabled = on;
    if (this.radioTimer !== null) {
      window.clearInterval(this.radioTimer);
      this.radioTimer = null;
    }
    if (!on || !this.enabled) return;
    this.unlock();
    const notes = [261.63, 329.63, 392.0, 493.88, 440.0, 392.0, 329.63, 293.66];
    this.radioTimer = window.setInterval(() => {
      if (!this.radioEnabled || !this.enabled) return;
      const freq = notes[this.radioStep % notes.length];
      this.radioStep++;
      this.tone(freq, 0.24, 'triangle', 0.045);
      if (this.radioStep % 2 === 0) {
        this.tone(freq * 0.5, 0.28, 'sine', 0.04);
      }
    }, 340);
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.1,
    freqEnd?: number,
    delay = 0
  ): void {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick(): void {
    this.tone(540, 0.06, 'sine', 0.06, 680);
  }

  public playCast(): void {
    this.tone(360, 0.18, 'sine', 0.08, 720);
  }

  public playSplash(): void {
    this.tone(240, 0.18, 'triangle', 0.1, 95);
    this.tone(420, 0.12, 'sine', 0.06, 180, 0.05);
  }

  public playBite(): void {
    this.tone(660, 0.09, 'square', 0.07);
    this.tone(880, 0.12, 'square', 0.07, undefined, 0.1);
  }

  public playCatch(): void {
    this.tone(523.25, 0.12, 'triangle', 0.1);
    this.tone(659.25, 0.12, 'triangle', 0.1, undefined, 0.11);
    this.tone(783.99, 0.16, 'triangle', 0.11, undefined, 0.22);
    this.tone(1046.5, 0.25, 'triangle', 0.12, undefined, 0.34);
  }

  public playCash(): void {
    this.tone(987.77, 0.08, 'sine', 0.1);
    this.tone(1318.51, 0.22, 'sine', 0.12, undefined, 0.07);
  }

  public playIceCreamHorn(): void {
    const melody = [523.25, 659.25, 783.99, 659.25, 587.33, 523.25];
    melody.forEach((f, idx) => {
      this.tone(f, 0.14, 'square', 0.055, undefined, idx * 0.13);
    });
  }

  public playHoopSwish(): void {
    this.tone(440, 0.1, 'sine', 0.09, 620);
    this.tone(784, 0.2, 'triangle', 0.1, 1046, 0.12);
  }

  public playPew(): void {
    this.tone(860, 0.14, 'sawtooth', 0.08, 190);
  }

  public playPop(): void {
    this.tone(240, 0.16, 'square', 0.09, 75);
  }

  public playHit(): void {
    this.tone(130, 0.18, 'sawtooth', 0.11, 55);
  }

  public playWastedBoom(): void {
    this.tone(140, 0.9, 'sawtooth', 0.16, 42);
    this.tone(92, 1.1, 'sine', 0.2, 34, 0.05);
  }
}

export const sound = new SoundManager();
