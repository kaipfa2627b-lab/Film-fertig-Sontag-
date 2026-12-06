/**
 * Procedural Web Audio SFX Engine for the SHANKZZ short film.
 * Supports both live interactive playback and offline/MediaStream capture for video export.
 */

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = true;
  private lastTime = -1;
  private activeSprayNode: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private triggeredCueIds = new Set<string>();

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(this.ctx.destination);
      this.streamDest = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.streamDest);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public getExportAudioStream(): MediaStream | null {
    this.ensureContext();
    return this.streamDest ? this.streamDest.stream : null;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopSpray();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public reset(startTime = 0): void {
    this.stopSpray();
    this.triggeredCueIds.clear();
    this.lastTime = startTime - 0.01;
  }

  public stopAll(): void {
    this.stopSpray();
  }

  private stopSpray(): void {
    if (this.activeSprayNode) {
      try {
        this.activeSprayNode.src.stop();
        this.activeSprayNode.src.disconnect();
        this.activeSprayNode.gain.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
      this.activeSprayNode = null;
    }
  }

  public update(timeSec: number, isPlaying: boolean): void {
    if (!isPlaying || this.muted) {
      this.stopSpray();
      this.lastTime = timeSec;
      return;
    }

    const ctx = this.ensureContext();
    if (timeSec < this.lastTime - 0.15) {
      this.reset(timeSec);
    }

    // Continuous spray hiss during Act 1 (0.7s -> 4.4s)
    const isSpraying = timeSec >= 0.75 && timeSec <= 4.45;
    if (isSpraying) {
      this.ensureSprayHiss(ctx, timeSec);
    } else {
      this.stopSpray();
    }

    // Discrete timed cues
    this.cueAt('rattle-1', 0.18, timeSec, () => this.playCanRattle(ctx, 0.25));
    this.cueAt('rattle-2', 0.42, timeSec, () => this.playCanRattle(ctx, 0.2));
    this.cueAt('siren-1', 4.55, timeSec, () => this.playSirenSweep(ctx, 2.4));
    this.cueAt('shock', 4.95, timeSec, () => this.playShockSting(ctx));
    this.cueAt('can-drop-1', 7.42, timeSec, () => this.playCanBounce(ctx, 0.48, 1280));
    this.cueAt('can-drop-2', 7.68, timeSec, () => this.playCanBounce(ctx, 0.28, 1480));
    this.cueAt('can-roll', 7.92, timeSec, () => this.playCanBounce(ctx, 0.14, 1620));

    // SHANKZZ running steps
    [7.55, 7.82, 8.08, 8.35, 8.62, 8.9].forEach((t, idx) => {
      this.cueAt(`run-${idx}`, t, timeSec, () => this.playFootstep(ctx, Math.max(0.08, 0.34 - idx * 0.04), 190));
    });

    // Policeman heavy boots approaching
    [8.75, 9.12, 9.48, 9.85, 10.22].forEach((t, idx) => {
      this.cueAt(`cop-step-${idx}`, t, timeSec, () => this.playFootstep(ctx, 0.16 + idx * 0.05, 115));
    });

    // Policeman picks up spray can
    this.cueAt('pickup-grip', 11.75, timeSec, () => this.playCanBounce(ctx, 0.24, 980));
    this.cueAt('flashlight-click', 13.85, timeSec, () => this.playClick(ctx));

    // POV Graffiti Reveal chord
    this.cueAt('pov-reveal-swell', 14.1, timeSec, () => this.playRevealSwell(ctx));

    this.lastTime = timeSec;
  }

  private cueAt(id: string, targetSec: number, currentSec: number, fn: () => void): void {
    if (this.triggeredCueIds.has(id)) return;
    if (currentSec >= targetSec && currentSec <= targetSec + 0.35 && this.lastTime <= targetSec + 0.05) {
      this.triggeredCueIds.add(id);
      fn();
    }
  }

  private ensureSprayHiss(ctx: AudioContext, timeSec: number): void {
    if (!this.noiseBuffer || !this.masterGain) return;
    if (!this.activeSprayNode) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 3800;
      bandpass.Q.value = 1.1;

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 1600;

      const gain = ctx.createGain();
      gain.gain.value = 0.0;

      src.connect(bandpass);
      bandpass.connect(highpass);
      highpass.connect(gain);
      gain.connect(this.masterGain);
      src.start();

      this.activeSprayNode = { src, gain };
    }

    // Pulse hiss with sweeping strokes
    const stroke = 0.5 + 0.5 * Math.sin(timeSec * 8.5);
    const targetGain = 0.09 + stroke * 0.09;
    this.activeSprayNode.gain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.04);
  }

  private playCanRattle(ctx: AudioContext, volume: number): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1950 + i * 240, now + i * 0.07);
      gain.gain.setValueAtTime(0.001, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(volume, now + i * 0.07 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.055);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.06);
    }
  }

  private playSirenSweep(ctx: AudioContext, duration: number): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.linearRampToValueAtTime(790, now + duration * 0.35);
    osc.frequency.linearRampToValueAtTime(540, now + duration * 0.72);
    osc.frequency.linearRampToValueAtTime(740, now + duration);

    filter.type = 'lowpass';
    filter.frequency.value = 1100;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.3);
    gain.gain.setValueAtTime(0.085, now + duration - 0.5);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  private playShockSting(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.45);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  private playCanBounce(ctx: AudioContext, volume: number, baseFreq: number): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    [1, 1.52, 2.31].forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * ratio, now);
      gain.gain.setValueAtTime(volume / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18 - idx * 0.03);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.2);
    });
  }

  private playFootstep(ctx: AudioContext, volume: number, pitch: number): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  private playClick(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2200, now);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  private playRevealSwell(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    [65.41, 98.0, 155.56].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, now);
      filter.frequency.linearRampToValueAtTime(920, now + 1.4);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.24 : 0.075, now + 0.9);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 3.8);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 3.9);
    });
  }
}
