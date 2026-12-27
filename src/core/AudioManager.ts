import type { AtmosphereMode, SceneId, SurfaceType } from '../types';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dayGain: GainNode | null = null;
  private horrorGain: GainNode | null = null;
  private roomGain: GainNode | null = null;
  private busGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.7;
  private muted = false;
  private atmosphere: AtmosphereMode = 'day';
  private sceneId: SceneId = 'campus';
  private initialized = false;
  private birdTimer: number | null = null;
  private heartbeatTimer = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.5);
      this.buildAmbience();
      this.initialized = true;
      this.setAtmosphere(this.atmosphere);
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  public setAtmosphere(mode: AtmosphereMode): void {
    this.atmosphere = mode;
    this.syncAmbienceMix();
  }

  public setScene(sceneId: SceneId): void {
    this.sceneId = sceneId;
    this.syncAmbienceMix();
  }

  private syncAmbienceMix(): void {
    if (!this.ctx || !this.dayGain || !this.horrorGain || !this.roomGain || !this.busGain) return;
    const now = this.ctx.currentTime;
    if (this.sceneId === 'bedroom') {
      this.roomGain.gain.setTargetAtTime(0.11, now, 0.5);
      this.dayGain.gain.setTargetAtTime(0.03, now, 0.5);
      this.busGain.gain.setTargetAtTime(0, now, 0.4);
      this.horrorGain.gain.setTargetAtTime(0, now, 0.5);
      return;
    }
    if (this.sceneId === 'bus_ride') {
      this.roomGain.gain.setTargetAtTime(0, now, 0.4);
      this.dayGain.gain.setTargetAtTime(0.04, now, 0.4);
      this.busGain.gain.setTargetAtTime(0.24, now, 0.5);
      this.horrorGain.gain.setTargetAtTime(0, now, 0.5);
      return;
    }
    if (this.sceneId === 'bus_stop') {
      this.roomGain.gain.setTargetAtTime(0, now, 0.4);
      this.dayGain.gain.setTargetAtTime(0.15, now, 0.5);
      this.busGain.gain.setTargetAtTime(0.08, now, 0.5);
      this.horrorGain.gain.setTargetAtTime(0, now, 0.5);
      return;
    }
    if (this.sceneId === 'auditorium') {
      this.roomGain.gain.setTargetAtTime(0, now, 0.4);
      this.dayGain.gain.setTargetAtTime(0, now, 0.4);
      this.busGain.gain.setTargetAtTime(0, now, 0.4);
      this.horrorGain.gain.setTargetAtTime(0.32, now, 0.6);
      return;
    }
    if (this.sceneId === 'dimension') {
      this.roomGain.gain.setTargetAtTime(0, now, 0.4);
      this.dayGain.gain.setTargetAtTime(0, now, 0.4);
      this.busGain.gain.setTargetAtTime(0, now, 0.4);
      this.horrorGain.gain.setTargetAtTime(0.28, now, 0.7);
      return;
    }
    if (this.sceneId === 'hospital') {
      this.roomGain.gain.setTargetAtTime(0.08, now, 0.5);
      this.dayGain.gain.setTargetAtTime(0.02, now, 0.5);
      this.busGain.gain.setTargetAtTime(0, now, 0.4);
      this.horrorGain.gain.setTargetAtTime(0, now, 0.5);
      return;
    }

    // Campus ambience driven by atmosphere
    this.roomGain.gain.setTargetAtTime(0, now, 0.5);
    this.busGain.gain.setTargetAtTime(0, now, 0.6);
    if (this.atmosphere === 'day') {
      this.dayGain.gain.setTargetAtTime(0.14, now, 0.8);
      this.horrorGain.gain.setTargetAtTime(0.0, now, 0.8);
    } else if (this.atmosphere === 'dusk') {
      this.dayGain.gain.setTargetAtTime(0.06, now, 0.8);
      this.horrorGain.gain.setTargetAtTime(0.09, now, 0.8);
    } else {
      this.dayGain.gain.setTargetAtTime(0.0, now, 0.9);
      this.horrorGain.gain.setTargetAtTime(0.24, now, 0.9);
    }
  }

  public update(dt: number, stress: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (stress > 35 || this.atmosphere === 'horror') {
      const intensity = Math.max(this.atmosphere === 'horror' ? 0.35 : 0, (stress - 30) / 70);
      const interval = Math.max(0.45, 1.35 - intensity * 0.72);
      this.heartbeatTimer += dt;
      if (this.heartbeatTimer >= interval) {
        this.heartbeatTimer = 0;
        this.playHeartbeat(intensity * 0.26);
      }
    } else {
      this.heartbeatTimer = 0;
    }
  }

  public playFootstep(surface: SurfaceType, running: boolean, crouching: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = surface === 'grass' ? 'bandpass' : 'lowpass';
    const baseFreq =
      surface === 'grass' ? 900 : surface === 'wood' ? 520 : surface === 'tile' ? 1400 : 760;
    filter.frequency.value = baseFreq + (Math.random() - 0.5) * 180;
    filter.Q.value = surface === 'grass' ? 1.4 : 0.9;

    const gain = this.ctx.createGain();
    const peak = crouching ? 0.05 : running ? 0.17 : 0.1;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (surface === 'grass' ? 0.14 : 0.095));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now, Math.random() * 1.5, 0.18);
  }

  public playJump(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.12);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playLand(surface: SurfaceType): void {
    this.playFootstep(surface, true, false);
  }

  public playInteract(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.11);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playDoorCreak(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(98, now + 0.22);
    osc.frequency.linearRampToValueAtTime(124, now + 0.48);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  public playHorrorSting(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const freqs = [110, 116.5, 233];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 2 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 2.2);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = idx === 2 ? 900 : 300;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(idx === 2 ? 0.09 : 0.14, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 2.7);
    });
  }

  public playUiClick(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.055);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playFlashlightClick(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1600, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.03);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public playItemPickup(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + i * 0.08);
      gain.gain.linearRampToValueAtTime(0.08, now + i * 0.08 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.2);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.22);
    });
  }

  public playBusHorn(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [320, 400].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.04);
      gain.gain.setValueAtTime(0.06, now + 0.28);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.45);
    });
  }

  public playBellRing(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [587, 1174, 1761].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.09 / (i + 1), now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8 / (i * 0.5 + 1));
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.9);
    });
  }

  public playGateSlam(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.5);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.75);

    const clang = this.ctx.createBufferSource();
    clang.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 4;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.16, now);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    clang.connect(filter);
    filter.connect(cg);
    cg.connect(this.masterGain);
    clang.start(now, 0, 0.38);
  }

  public playDamageHit(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.38);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  public playHideToggle(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, 0.2, 0.26);
  }

  public playEnemyAlert(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [164, 174].forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 1.4, now + 0.38);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 720;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.55);
    });
  }

  public playKeyUnlock(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [660, 880, 1046].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + idx * 0.09);
      g.gain.linearRampToValueAtTime(0.09, now + idx * 0.09 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.3);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.32);
    });
  }

  public playEchoSense(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1040, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  public playPulseBreak(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.5);

    const blast = this.ctx.createBufferSource();
    blast.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.4);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.18, now);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    blast.connect(filter);
    filter.connect(bg);
    bg.connect(this.masterGain);
    blast.start(now, 0, 0.45);
  }

  public playMindflare(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [1320, 1760, 2240].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.35);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.08 / (i + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.4);
    });
  }

  public playMemoryResist(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [293.66, 440, 587.33].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.075, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.5);
    });
  }

  public playRitualChime(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [220, 277.18, 329.63, 440, 659.25].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.12);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + idx * 0.12);
      g.gain.linearRampToValueAtTime(0.09, now + idx * 0.12 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 2.0);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 2.1);
    });
  }

  public playBossIntro(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [55, 82.4, 116.5].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 1.8);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.16 : 0.1, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.1);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 2.2);
    });
  }

  public playBossHit(critical = false): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = critical ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(critical ? 420 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(critical ? 140 : 95, now + 0.18);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = critical ? 1600 : 750;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(critical ? 0.14 : 0.1, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playBossAttack(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.34);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playBossDefeat(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [220, 277.18, 329.63, 440, 554.37, 659.25].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + idx * 0.08);
      g.gain.linearRampToValueAtTime(0.1, now + idx * 0.08 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 1.8);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 1.9);
    });
  }

  public playOrbCollect(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [660, 990].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.06);
      g.gain.linearRampToValueAtTime(0.09, now + i * 0.06 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + 0.25);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.28);
    });
  }

  public playHospitalBeep(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playEndingChord(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [130.81, 196.0, 261.63, 311.13].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = i === 3 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(i === 3 ? freq * 0.94 : freq, now + 3.2);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = i === 3 ? 620 : 900;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(i === 3 ? 0.045 : 0.09, now + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 3.6);
    });
  }

  public dispose(): void {
    if (this.birdTimer !== null) {
      window.clearInterval(this.birdTimer);
      this.birdTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private playHeartbeat(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [0, 0.19].forEach((offset, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 58 : 48, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.16);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(i === 0 ? volume : volume * 0.72, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.24);
    });
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private buildAmbience(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    // Daytime warm campus breeze
    this.dayGain = this.ctx.createGain();
    this.dayGain.gain.value = 0;
    this.dayGain.connect(this.masterGain);

    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.7;
    wind.connect(windFilter);
    windFilter.connect(this.dayGain);
    wind.start();

    // Gentle distant birds during daytime
    this.birdTimer = window.setInterval(() => {
      if (this.atmosphere !== 'day' || !this.ctx || !this.dayGain || this.ctx.state !== 'running') {
        return;
      }
      if (Math.random() > 0.55) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const f0 = 2400 + Math.random() * 900;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.18, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.92, now + 0.16);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.04, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(g);
      g.connect(this.dayGain);
      osc.start(now);
      osc.stop(now + 0.2);
    }, 3400);

    // Horror night psychological drone
    this.horrorGain = this.ctx.createGain();
    this.horrorGain.gain.value = 0;
    this.horrorGain.connect(this.masterGain);

    const sub = this.ctx.createOscillator();
    sub.type = 'sawtooth';
    sub.frequency.value = 44;
    const subFilter = this.ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 110;
    sub.connect(subFilter);
    subFilter.connect(this.horrorGain);
    sub.start();

    const eerie = this.ctx.createOscillator();
    eerie.type = 'triangle';
    eerie.frequency.value = 117.5;
    const eerieGain = this.ctx.createGain();
    eerieGain.gain.value = 0.14;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.18;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 4;
    lfo.connect(lfoGain);
    lfoGain.connect(eerie.frequency);
    eerie.connect(eerieGain);
    eerieGain.connect(this.horrorGain);
    eerie.start();
    lfo.start();

    const nightWind = this.ctx.createBufferSource();
    nightWind.buffer = this.noiseBuffer;
    nightWind.loop = true;
    const nwFilter = this.ctx.createBiquadFilter();
    nwFilter.type = 'bandpass';
    nwFilter.frequency.value = 260;
    nwFilter.Q.value = 1.8;
    const nwGain = this.ctx.createGain();
    nwGain.gain.value = 0.35;
    nightWind.connect(nwFilter);
    nwFilter.connect(nwGain);
    nwGain.connect(this.horrorGain);
    nightWind.start();

    // Soft ceiling-fan hum for Dev's bedroom
    this.roomGain = this.ctx.createGain();
    this.roomGain.gain.value = 0;
    this.roomGain.connect(this.masterGain);
    const fanOsc = this.ctx.createOscillator();
    fanOsc.type = 'sine';
    fanOsc.frequency.value = 92;
    const fanFilter = this.ctx.createBiquadFilter();
    fanFilter.type = 'lowpass';
    fanFilter.frequency.value = 180;
    fanOsc.connect(fanFilter);
    fanFilter.connect(this.roomGain);
    fanOsc.start();

    // Diesel bus engine rumble for bus stop / crowded bus ride
    this.busGain = this.ctx.createGain();
    this.busGain.gain.value = 0;
    this.busGain.connect(this.masterGain);
    const busOsc = this.ctx.createOscillator();
    busOsc.type = 'sawtooth';
    busOsc.frequency.value = 54;
    const busLfo = this.ctx.createOscillator();
    busLfo.frequency.value = 6.5;
    const busLfoGain = this.ctx.createGain();
    busLfoGain.gain.value = 3.5;
    busLfo.connect(busLfoGain);
    busLfoGain.connect(busOsc.frequency);
    const busFilter = this.ctx.createBiquadFilter();
    busFilter.type = 'lowpass';
    busFilter.frequency.value = 140;
    busOsc.connect(busFilter);
    busFilter.connect(this.busGain);
    busOsc.start();
    busLfo.start();
  }
}
