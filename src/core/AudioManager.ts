import type { AtmosphereMode, SceneId, SurfaceType } from '../types';

/**
 * DAY SCHOLAR — Studio-Grade Procedural Survival-Horror Audio Engine (Web Audio API)
 *
 * Architecture:
 * - Master Bus: DynamicsCompressor (glue & punch) -> Master Gain -> Destination
 * - Acoustic Space: Real Stereo Convolution Reverb (synthesized concrete corridor/hall IR)
 *   with dynamic per-scene wet send (dry outdoors, cavernous indoors/subterranean!)
 * - Layered Dynamic Ambience:
 *   * Morning breeze + natural multi-note birdsong
 *   * Bedroom warm ceiling-fan hum
 *   * Route 14B heavy diesel bus engine + chassis rattle
 *   * Horror Night: Stereo Rainfall + random raindrop patters + distant rolling thunder
 *   * 50Hz Fluorescent Tube Buzz (Indian college corridors / hostel / admin tower)
 *   * Subterranean dark sub-drone + echoing water drips + stereo vocal-formant whispers
 * - Layered Tactile Foley:
 *   * 3-layer Footsteps (heel sub-thump + surface grit/wet-splash + cloth rustle + L/R stereo pan)
 *   * Two-stage mechanical Flashlight spring click-clack
 *   * Stick-slip groaning wood/iron Door Creak + latch click
 *   * Authentic inharmonic Indian brass School Bell
 *   * Cinematic horror brass braaams, bowed-metal stingers, ragged breathing & lub-dub heartbeat
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;

  // Ambient stem gains
  private dayGain: GainNode | null = null;
  private horrorGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private roomGain: GainNode | null = null;
  private busGain: GainNode | null = null;

  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;
  private volume = 0.75;
  private muted = false;
  private atmosphere: AtmosphereMode = 'day';
  private sceneId: SceneId = 'campus';
  private initialized = false;

  private birdTimer: number | null = null;
  private ambientEventTimer: number | null = null;
  private heartbeatTimer = 0;
  private breathTimer = 0;
  private footSide = -1;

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

      // Master dynamics bus (adds cinema punch and prevents harsh distortion during boss fights)
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4.5;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.dryBus = this.ctx.createGain();
      this.dryBus.gain.value = 1.0;

      // Procedural Stereo Concrete Hall / Corridor Convolution Reverb
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createHallImpulseResponse(this.ctx, 2.35, 2.8);

      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.28;

      this.dryBus.connect(this.compressor);
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.whiteNoise = this.createWhiteNoiseBuffer(this.ctx, 3.0);
      this.pinkNoise = this.createPinkNoiseBuffer(this.ctx, 4.0);

      this.buildAmbience();
      this.initialized = true;
      this.syncAmbienceMix();
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public setVolume(v: number): void {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.06);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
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

  private routeOutput(node: AudioNode, reverbAmt = 0.25, pan = 0): void {
    if (!this.ctx || !this.dryBus || !this.reverbSend) return;
    let out: AudioNode = node;
    if (Math.abs(pan) > 0.01 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      out = panner;
    }
    out.connect(this.dryBus);
    if (reverbAmt > 0.01) {
      const send = this.ctx.createGain();
      send.gain.value = reverbAmt;
      out.connect(send);
      send.connect(this.reverbSend);
    }
  }

  private isWetSurfaceActive(): boolean {
    return (
      this.sceneId === 'flooded_lab' ||
      (this.sceneId === 'campus' && this.atmosphere === 'horror') ||
      this.sceneId === 'hostel_block'
    );
  }

  private isIndoorHall(): boolean {
    return (
      this.sceneId !== 'bus_stop' &&
      this.sceneId !== 'bus_ride' &&
      !(this.sceneId === 'campus' && this.atmosphere === 'day')
    );
  }

  private syncAmbienceMix(): void {
    if (
      !this.ctx ||
      !this.dayGain ||
      !this.horrorGain ||
      !this.rainGain ||
      !this.humGain ||
      !this.roomGain ||
      !this.busGain ||
      !this.reverbSend
    ) {
      return;
    }
    const now = this.ctx.currentTime;

    // Reset defaults
    let day = 0;
    let horror = 0;
    let rain = 0;
    let hum = 0;
    let room = 0;
    let bus = 0;
    let rev = 0.22;

    if (this.sceneId === 'bedroom') {
      room = 0.12;
      day = 0.03;
      rev = 0.14;
    } else if (this.sceneId === 'bus_ride') {
      day = 0.04;
      bus = 0.26;
      rev = 0.12;
    } else if (this.sceneId === 'bus_stop') {
      day = 0.16;
      bus = 0.09;
      rev = 0.14;
    } else if (this.sceneId === 'hospital') {
      room = 0.07;
      hum = 0.03;
      day = 0.02;
      rev = 0.22;
    } else if (this.sceneId === 'auditorium' || this.sceneId === 'dimension' || this.sceneId === 'final_nightmare') {
      horror = 0.34;
      rain = 0.08;
      rev = 0.62;
    } else if (this.sceneId === 'flooded_lab') {
      horror = 0.26;
      hum = 0.09;
      rain = 0.12; // water sloshing/dripping floor bed
      rev = 0.58;
    } else if (this.sceneId === 'hostel_block' || this.sceneId === 'admin_tower' || this.sceneId === 'exam_block') {
      horror = 0.27;
      hum = 0.11; // 50Hz eerie fluorescent fixture buzz
      rev = 0.52;
    } else if (
      this.sceneId === 'nightmare_hub' ||
      this.sceneId === 'theatre_workshop' ||
      this.sceneId === 'infinite_library' ||
      this.sceneId === 'library'
    ) {
      horror = 0.28;
      hum = 0.05;
      rev = 0.56;
    } else {
      // College Campus
      if (this.atmosphere === 'day') {
        day = 0.15;
        rev = 0.16;
      } else if (this.atmosphere === 'dusk') {
        day = 0.06;
        horror = 0.1;
        hum = 0.04;
        rev = 0.26;
      } else {
        // Horror Night: realistic rain-drenched storm + moody sub-drone + verandah fluorescent hum!
        horror = 0.24;
        rain = 0.24;
        hum = 0.06;
        rev = 0.42;
      }
    }

    this.dayGain.gain.setTargetAtTime(day, now, 0.7);
    this.horrorGain.gain.setTargetAtTime(horror, now, 0.8);
    this.rainGain.gain.setTargetAtTime(rain, now, 0.8);
    this.humGain.gain.setTargetAtTime(hum, now, 0.6);
    this.roomGain.gain.setTargetAtTime(room, now, 0.6);
    this.busGain.gain.setTargetAtTime(bus, now, 0.6);
    this.reverbSend.gain.setTargetAtTime(rev, now, 0.5);
  }

  public update(dt: number, stress: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (stress > 38 || this.atmosphere === 'horror') {
      const intensity = Math.max(this.atmosphere === 'horror' ? 0.32 : 0, (stress - 32) / 68);
      const interval = Math.max(0.46, 1.32 - intensity * 0.72);
      this.heartbeatTimer += dt;
      if (this.heartbeatTimer >= interval) {
        this.heartbeatTimer = 0;
        this.playHeartbeat(intensity * 0.32);
      }

      // Subtle anxious shaky breath when stress is very high
      if (stress > 68) {
        this.breathTimer += dt;
        if (this.breathTimer >= 2.6 - intensity * 0.7) {
          this.breathTimer = 0;
          this.playAnxiousBreath(intensity * 0.065);
        }
      }
    } else {
      this.heartbeatTimer = 0;
      this.breathTimer = 0;
    }
  }

  /**
   * 3-Layer Realistic Footstep Synthesis:
   * Layer 1: Low-end physical heel impact thump
   * Layer 2: Surface-matched grit/tile-tap/grass-crunch/wood-knock (+ rain-puddle splash when wet!)
   * Layer 3: Subtle trouser/backpack cloth rustle + alternating L/R stereo micro-pan + corridor echo
   */
  public playFootstep(surface: SurfaceType, running: boolean, crouching: boolean): void {
    if (!this.ctx || !this.whiteNoise || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.footSide *= -1;
    const pan = this.footSide * 0.14;
    const volScale = crouching ? 0.42 : running ? 1.28 : 0.82;
    const pitchVar = 0.88 + Math.random() * 0.24;
    const wet = this.isWetSurfaceActive() && surface !== 'grass';

    // Layer 1: Heel weight thump (sub-body impact)
    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    const thumpBase = surface === 'wood' ? 112 : surface === 'tile' ? 135 : 88;
    thump.frequency.setValueAtTime(thumpBase * pitchVar, now);
    thump.frequency.exponentialRampToValueAtTime(34, now + 0.065);
    const thumpG = this.ctx.createGain();
    thumpG.gain.setValueAtTime(0.0001, now);
    thumpG.gain.linearRampToValueAtTime(0.11 * volScale, now + 0.006);
    thumpG.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    thump.connect(thumpG);
    this.routeOutput(thumpG, this.isIndoorHall() ? 0.28 : 0.08, pan);
    thump.start(now);
    thump.stop(now + 0.085);

    // Layer 2: Surface transient (tile tap / concrete grit / grass rustle / hollow wood)
    const grit = this.ctx.createBufferSource();
    grit.buffer = surface === 'grass' ? this.pinkNoise : this.whiteNoise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = surface === 'grass' ? 'bandpass' : surface === 'tile' ? 'bandpass' : 'lowpass';
    const baseFreq =
      surface === 'grass' ? 1150 : surface === 'wood' ? 460 : surface === 'tile' ? 1950 : 880;
    filter.frequency.value = baseFreq * pitchVar;
    filter.Q.value = surface === 'tile' ? 2.1 : surface === 'grass' ? 1.1 : 0.85;

    const gritG = this.ctx.createGain();
    gritG.gain.setValueAtTime(0.0001, now);
    gritG.gain.exponentialRampToValueAtTime(0.12 * volScale, now + 0.012);
    gritG.gain.exponentialRampToValueAtTime(0.0001, now + (surface === 'grass' ? 0.14 : 0.085));
    grit.connect(filter);
    filter.connect(gritG);
    this.routeOutput(gritG, this.isIndoorHall() ? 0.36 : 0.1, pan);
    grit.start(now, Math.random() * 1.8, 0.16);

    // Layer 2b: Wet puddle splash layer in Rainy Campus / Flooded Lab / Wet Hostel!
    if (wet) {
      const splash = this.ctx.createBufferSource();
      splash.buffer = this.whiteNoise;
      const spFilter = this.ctx.createBiquadFilter();
      spFilter.type = 'bandpass';
      spFilter.frequency.setValueAtTime(3400 * pitchVar, now + 0.01);
      spFilter.frequency.exponentialRampToValueAtTime(1150, now + 0.13);
      spFilter.Q.value = 1.6;
      const spG = this.ctx.createGain();
      spG.gain.setValueAtTime(0.0001, now + 0.008);
      spG.gain.linearRampToValueAtTime((this.sceneId === 'flooded_lab' ? 0.16 : 0.095) * volScale, now + 0.025);
      spG.gain.exponentialRampToValueAtTime(0.0001, now + (this.sceneId === 'flooded_lab' ? 0.22 : 0.14));
      splash.connect(spFilter);
      spFilter.connect(spG);
      this.routeOutput(spG, 0.42, pan);
      splash.start(now + 0.006, Math.random() * 1.8, 0.24);
    }

    // Layer 3: Subtle clothing/backpack rustle when running
    if (running) {
      const cloth = this.ctx.createBufferSource();
      cloth.buffer = this.pinkNoise;
      const cf = this.ctx.createBiquadFilter();
      cf.type = 'bandpass';
      cf.frequency.value = 1500;
      cf.Q.value = 0.7;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now);
      cg.gain.linearRampToValueAtTime(0.032, now + 0.03);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      cloth.connect(cf);
      cf.connect(cg);
      this.routeOutput(cg, 0.05, -pan * 0.5);
      cloth.start(now, Math.random() * 2.0, 0.14);
    }
  }

  public playJump(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Cloth/shoe push-off whoosh instead of a cartoon beep!
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(360, now);
    f.frequency.exponentialRampToValueAtTime(980, now + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    src.connect(f);
    f.connect(g);
    this.routeOutput(g, 0.12);
    src.start(now, Math.random() * 2.0, 0.16);
  }

  public playLand(surface: SurfaceType): void {
    this.playFootstep(surface, true, false);
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(78, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    sub.connect(g);
    this.routeOutput(g, 0.2);
    sub.start(now);
    sub.stop(now + 0.15);
  }

  public playInteract(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Tactile subtle paper/wooden confirmation tap + soft warm chime
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g);
    this.routeOutput(g, 0.22);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Realistic Stick-Slip Wooden/Iron Door Creak + Latch Click + Corridor Reverb
   */
  public playDoorCreak(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Metallic latch click
    const latch = this.ctx.createBufferSource();
    latch.buffer = this.whiteNoise;
    const lf = this.ctx.createBiquadFilter();
    lf.type = 'bandpass';
    lf.frequency.value = 2600;
    lf.Q.value = 4.0;
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0.12, now);
    lg.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    latch.connect(lf);
    lf.connect(lg);
    this.routeOutput(lg, 0.35);
    latch.start(now, 0.1, 0.04);

    // 2. FM-modulated rusty hinge stick-slip groan
    const carrier = this.ctx.createOscillator();
    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(185, now + 0.04);
    carrier.frequency.linearRampToValueAtTime(128, now + 0.28);
    carrier.frequency.linearRampToValueAtTime(210, now + 0.52);
    carrier.frequency.linearRampToValueAtTime(146, now + 0.72);

    const mod = this.ctx.createOscillator();
    mod.frequency.setValueAtTime(22, now + 0.04);
    mod.frequency.linearRampToValueAtTime(11, now + 0.65);
    const modGain = this.ctx.createGain();
    modGain.gain.value = 42;
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const bp1 = this.ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.value = 540;
    bp1.Q.value = 5.5;

    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now + 0.04);
    cg.gain.linearRampToValueAtTime(0.095, now + 0.14);
    cg.gain.setValueAtTime(0.075, now + 0.48);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

    carrier.connect(bp1);
    bp1.connect(cg);
    this.routeOutput(cg, 0.55);
    carrier.start(now + 0.04);
    mod.start(now + 0.04);
    carrier.stop(now + 0.8);
    mod.stop(now + 0.8);
  }

  /**
   * Cinematic Survival-Horror Stinger: Bowed-metal screech + dissonant dark brass swell + sub boom
   */
  public playHorrorSting(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Deep sub-drop boom
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(72, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 1.8);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(0.28, now + 0.06);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
    sub.connect(sg);
    this.routeOutput(sg, 0.45);
    sub.start(now);
    sub.stop(now + 2.3);

    // Dissonant horror strings / bowed metal cluster
    [110, 116.54, 233.08, 466.16, 493.88].forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx >= 3 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * (idx % 2 === 0 ? 0.92 : 1.05), now + 2.6);

      const filter = this.ctx.createBiquadFilter();
      filter.type = idx >= 3 ? 'bandpass' : 'lowpass';
      filter.frequency.setValueAtTime(idx >= 3 ? 1650 : 480, now);
      filter.frequency.exponentialRampToValueAtTime(idx >= 3 ? 620 : 180, now + 2.5);
      filter.Q.value = idx >= 3 ? 6.0 : 1.5;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(idx >= 3 ? 0.045 : 0.1, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);

      osc.connect(filter);
      filter.connect(g);
      this.routeOutput(g, 0.72, (idx - 2) * 0.25);
      osc.start(now);
      osc.stop(now + 2.9);
    });
  }

  public playUiClick(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.04);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.038, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    osc.connect(g);
    this.routeOutput(g, 0.08);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /**
   * Realistic 2-stage mechanical flashlight spring switch ("click-clack"!)
   */
  public playFlashlightClick(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [0, 0.024].forEach((offset, i) => {
      if (!this.ctx || !this.whiteNoise) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoise;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = i === 0 ? 3400 : 2400;
      f.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(i === 0 ? 0.14 : 0.11, now + offset);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.022);
      src.connect(f);
      f.connect(g);
      this.routeOutput(g, 0.15, 0.18);
      src.start(now + offset, Math.random(), 0.03);
    });
  }

  public playItemPickup(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Paper / zipper bag rustle + subtle dark chord accent
    const rustle = this.ctx.createBufferSource();
    rustle.buffer = this.pinkNoise;
    const rf = this.ctx.createBiquadFilter();
    rf.type = 'bandpass';
    rf.frequency.value = 1850;
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.0001, now);
    rg.gain.linearRampToValueAtTime(0.09, now + 0.025);
    rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    rustle.connect(rf);
    rf.connect(rg);
    this.routeOutput(rg, 0.18);
    rustle.start(now, Math.random() * 1.5, 0.18);

    [440, 659.25].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + 0.04 + i * 0.07);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + 0.04 + i * 0.07);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.055 + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28 + i * 0.07);
      osc.connect(gain);
      this.routeOutput(gain, 0.35);
      osc.start(now + 0.04 + i * 0.07);
      osc.stop(now + 0.32 + i * 0.07);
    });
  }

  public playBusHorn(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Dual-tone Indian transit air-horn with slight pitch sag & outdoor echo
    [294, 370].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 0.96, now);
      osc.frequency.linearRampToValueAtTime(freq, now + 0.05);
      osc.frequency.setValueAtTime(freq, now + 0.34);
      osc.frequency.linearRampToValueAtTime(freq * 0.94, now + 0.48);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 920;
      filter.Q.value = 1.6;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.04);
      gain.gain.setValueAtTime(0.08, now + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);

      osc.connect(filter);
      filter.connect(gain);
      this.routeOutput(gain, 0.42, idx === 0 ? -0.15 : 0.15);
      osc.start(now);
      osc.stop(now + 0.55);
    });
  }

  /**
   * Authentic Inharmonic Indian College Brass Bell (hammer clank + rich metallic partials + long echo)
   */
  public playBellRing(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Iron clapper impact click
    const strike = this.ctx.createBufferSource();
    strike.buffer = this.whiteNoise;
    const sf = this.ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.value = 3200;
    sf.Q.value = 3.5;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.16, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    strike.connect(sf);
    sf.connect(sg);
    this.routeOutput(sg, 0.5);
    strike.start(now, 0, 0.04);

    // Real metallic bell partial ratios
    const fundamental = 520;
    const partials = [
      { ratio: 1.0, amp: 0.12, dur: 2.8 },
      { ratio: 2.0, amp: 0.085, dur: 2.1 },
      { ratio: 2.42, amp: 0.065, dur: 1.75 },
      { ratio: 2.96, amp: 0.045, dur: 1.3 },
      { ratio: 4.18, amp: 0.03, dur: 0.9 }
    ];
    partials.forEach((p) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(fundamental * p.ratio, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(p.amp, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + p.dur);
      osc.connect(gain);
      this.routeOutput(gain, 0.65);
      osc.start(now);
      osc.stop(now + p.dur + 0.05);
    });
  }

  public playGateSlam(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Heavy iron impact thud
    const sub = this.ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(105, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.55);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.32, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    sub.connect(sg);
    this.routeOutput(sg, 0.55);
    sub.start(now);
    sub.stop(now + 0.76);

    // Metallic chain rattle & clang
    [0, 0.07, 0.16].forEach((delay, idx) => {
      if (!this.ctx || !this.whiteNoise) return;
      const clang = this.ctx.createBufferSource();
      clang.buffer = this.whiteNoise;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1150 + idx * 520;
      filter.Q.value = 5.5;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.18 / (idx + 1), now + delay);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.36);
      clang.connect(filter);
      filter.connect(cg);
      this.routeOutput(cg, 0.62);
      clang.start(now + delay, idx * 0.2, 0.38);
    });
  }

  public playDamageHit(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Visceral body impact thump
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.34);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.34, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    osc.connect(lp);
    lp.connect(g);
    this.routeOutput(g, 0.28);
    osc.start(now);
    osc.stop(now + 0.45);

    // Impact slap transient
    const slap = this.ctx.createBufferSource();
    slap.buffer = this.pinkNoise;
    const sf = this.ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.value = 720;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.24, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    slap.connect(sf);
    sf.connect(sg);
    this.routeOutput(sg, 0.22);
    slap.start(now, 0, 0.18);

    // Subtle ear-ringing shock tinnitus
    const ring = this.ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(3950, now);
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.0001, now);
    rg.gain.linearRampToValueAtTime(0.022, now + 0.05);
    rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    ring.connect(rg);
    this.routeOutput(rg, 0.05);
    ring.start(now);
    ring.stop(now + 0.95);
  }

  public playHideToggle(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1100, now + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    src.connect(filter);
    filter.connect(g);
    this.routeOutput(g, 0.18);
    src.start(now, Math.random() * 1.5, 0.28);
  }

  public playEnemyAlert(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Sharp horror violin screech + low gut warning
    [138.6, 146.8, 587.3, 622.25].forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * (idx >= 2 ? 1.18 : 0.88), now + 0.45);
      const filter = this.ctx.createBiquadFilter();
      filter.type = idx >= 2 ? 'bandpass' : 'lowpass';
      filter.frequency.value = idx >= 2 ? 1500 : 420;
      filter.Q.value = idx >= 2 ? 4.0 : 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(idx >= 2 ? 0.055 : 0.11, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      osc.connect(filter);
      filter.connect(g);
      this.routeOutput(g, 0.65, idx % 2 === 0 ? -0.3 : 0.3);
      osc.start(now);
      osc.stop(now + 0.66);
    });
  }

  public playKeyUnlock(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Realistic tumbling brass lock pins + deadbolt clunk!
    [0, 0.065, 0.14].forEach((off, idx) => {
      if (!this.ctx || !this.whiteNoise) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoise;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = idx === 2 ? 1100 : 3200 + idx * 600;
      f.Q.value = 6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(idx === 2 ? 0.18 : 0.11, now + off);
      g.gain.exponentialRampToValueAtTime(0.0001, now + off + (idx === 2 ? 0.09 : 0.035));
      src.connect(f);
      f.connect(g);
      this.routeOutput(g, 0.4);
      src.start(now + off, idx * 0.3, 0.1);
    });
  }

  public playEchoSense(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Deep psychic sonar ping with shimmering harmonic tail in reverb
    [620, 930, 1240].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.52, now + 1.15);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11 / (i + 1), now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
      osc.connect(g);
      this.routeOutput(g, 0.85, (i - 1) * 0.35);
      osc.start(now);
      osc.stop(now + 1.3);
    });
  }

  public playPulseBreak(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Heavy kinetic bass cannon + air-pressure shockwave
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(190, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 0.45);
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.35, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    sub.connect(sg);
    this.routeOutput(sg, 0.52);
    sub.start(now);
    sub.stop(now + 0.55);

    const blast = this.ctx.createBufferSource();
    blast.buffer = this.pinkNoise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.46);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.24, now);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    blast.connect(filter);
    filter.connect(bg);
    this.routeOutput(bg, 0.6);
    blast.start(now, 0, 0.5);
  }

  public playMindflare(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Crystalline flashbang psychic crack + airy shimmer
    const flash = this.ctx.createBufferSource();
    flash.buffer = this.whiteNoise;
    const ff = this.ctx.createBiquadFilter();
    ff.type = 'highpass';
    ff.frequency.value = 1800;
    const fg = this.ctx.createGain();
    fg.gain.setValueAtTime(0.2, now);
    fg.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    flash.connect(ff);
    ff.connect(fg);
    this.routeOutput(fg, 0.72);
    flash.start(now, 0, 0.36);

    [1046, 1568, 2093].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.78, now + 0.45);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.075 / (i + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      osc.connect(g);
      this.routeOutput(g, 0.82, (i - 1) * 0.4);
      osc.start(now);
      osc.stop(now + 0.5);
    });
  }

  public playMemoryResist(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Warm resonant harmonic shield hum
    [220, 329.63, 440, 659.25].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.065 / (1 + i * 0.25), now + 0.16);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);
      osc.connect(g);
      this.routeOutput(g, 0.78, (i - 1.5) * 0.22);
      osc.start(now);
      osc.stop(now + 1.7);
    });
  }

  public playRitualChime(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [220, 277.18, 329.63, 440, 659.25].forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + idx * 0.11);
      g.gain.linearRampToValueAtTime(0.085, now + idx * 0.11 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 2.2);
      osc.connect(g);
      this.routeOutput(g, 0.85, (idx - 2) * 0.2);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 2.3);
    });
  }

  /**
   * Cinematic Horror Brass Braaam for Boss Introductions
   */
  public playBossIntro(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [41.2, 55.0, 55.35, 82.4, 110.0, 116.54].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + 2.2);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(140, now);
      filter.frequency.exponentialRampToValueAtTime(780, now + 0.32);
      filter.frequency.exponentialRampToValueAtTime(220, now + 2.3);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.22 : 0.085, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
      osc.connect(filter);
      filter.connect(g);
      this.routeOutput(g, 0.78, (i - 2.5) * 0.18);
      osc.start(now);
      osc.stop(now + 2.6);
    });
  }

  public playBossHit(critical = false): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = critical ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(critical ? 360 : 220, now);
    osc.frequency.exponentialRampToValueAtTime(critical ? 68 : 74, now + 0.22);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = critical ? 1900 : 820;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(critical ? 0.2 : 0.13, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(filter);
    filter.connect(g);
    this.routeOutput(g, 0.45);
    osc.start(now);
    osc.stop(now + 0.28);

    if (critical) {
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.whiteNoise;
      const cf = this.ctx.createBiquadFilter();
      cf.type = 'bandpass';
      cf.frequency.value = 2200;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.18, now);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      crack.connect(cf);
      cf.connect(cg);
      this.routeOutput(cg, 0.55);
      crack.start(now, 0, 0.16);
    }
  }

  public playBossAttack(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(980, now);
    f.frequency.exponentialRampToValueAtTime(220, now + 0.34);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    src.connect(f);
    f.connect(g);
    this.routeOutput(g, 0.5);
    src.start(now, 0.2, 0.4);
  }

  public playBossDefeat(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [110, 220, 277.18, 329.63, 440, 554.37, 659.25].forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.075);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + idx * 0.075);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.18 : 0.085, now + idx * 0.075 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.075 + 2.2);
      osc.connect(g);
      this.routeOutput(g, 0.85, (idx - 3) * 0.16);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 2.3);
    });
  }

  public playOrbCollect(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.05);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.05);
      g.gain.linearRampToValueAtTime(0.075, now + i * 0.05 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.05 + 0.35);
      osc.connect(g);
      this.routeOutput(g, 0.65);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.38);
    });
  }

  public playHospitalBeep(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.048, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(g);
    this.routeOutput(g, 0.25, 0.25);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playEndingChord(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [65.41, 130.81, 196.0, 261.63, 311.13].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = i === 4 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(i === 4 ? freq * 0.93 : freq, now + 3.6);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = i === 4 ? 540 : 950;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(i === 4 ? 0.042 : 0.088, now + 0.28);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);
      osc.connect(filter);
      filter.connect(g);
      this.routeOutput(g, 0.85, (i - 2) * 0.2);
      osc.start(now);
      osc.stop(now + 4.0);
    });
  }

  public playPenScratch(distanceScale = 1.0): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const vol = Math.min(0.13, Math.max(0.018, 0.095 * distanceScale));
    const now = this.ctx.currentTime;
    // Crisp dual-stroke ballpoint/nib scratch on exam sheet
    [0, 0.055].forEach((off, idx) => {
      if (!this.ctx || !this.whiteNoise) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoise;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2800 + Math.random() * 1100, now + off);
      filter.Q.value = 5.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + off);
      g.gain.linearRampToValueAtTime(vol * (idx === 0 ? 1 : 0.72), now + off + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.08);
      src.connect(filter);
      filter.connect(g);
      this.routeOutput(g, 0.45);
      src.start(now + off, Math.random() * 1.5, 0.09);
    });
  }

  public playClockTick(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Mechanical brass escapement tick
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2400;
    f.Q.value = 8.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
    src.connect(f);
    f.connect(g);
    this.routeOutput(g, 0.32);
    src.start(now, Math.random(), 0.032);
  }

  public playPaperStorm(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, now);
    filter.frequency.exponentialRampToValueAtTime(3100, now + 0.35);
    filter.frequency.exponentialRampToValueAtTime(720, now + 0.95);
    filter.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
    src.connect(filter);
    filter.connect(g);
    this.routeOutput(g, 0.6);
    src.start(now, 0, 1.05);
  }

  public playWoodCrash(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(g);
    this.routeOutput(g, 0.55);
    osc.start(now);
    osc.stop(now + 0.36);

    [0, 0.045, 0.11].forEach((d, idx) => {
      if (!this.ctx || !this.whiteNoise) return;
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.whiteNoise;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 900 + idx * 420;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.2 / (idx + 1), now + d);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + d + 0.18);
      crack.connect(filter);
      filter.connect(cg);
      this.routeOutput(cg, 0.55);
      crack.start(now + d, idx * 0.2, 0.2);
    });
  }

  public playIntercomStatic(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Megaphone/PA chime + crunchy analog radio hiss
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.setValueAtTime(880, now + 0.14);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.065, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    osc.connect(og);
    this.routeOutput(og, 0.72);
    osc.start(now);
    osc.stop(now + 0.38);

    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 2.8;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.11, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
    src.connect(filter);
    filter.connect(ng);
    this.routeOutput(ng, 0.68);
    src.start(now, Math.random(), 0.48);
  }

  public playWardenWhistle(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Real pea-whistle trill echoing down hostel wing
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2280, now);
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 38;
    const lg = this.ctx.createGain();
    lg.gain.value = 135;
    lfo.connect(lg);
    lg.connect(osc.frequency);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.1, now + 0.035);
    g.gain.setValueAtTime(0.095, now + 0.38);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
    osc.connect(g);
    this.routeOutput(g, 0.78);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.58);
    lfo.stop(now + 0.58);
  }

  public playPowerSwitch(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Heavy breaker clunk + electrical transformer spin-up
    const clunk = this.ctx.createBufferSource();
    clunk.buffer = this.whiteNoise;
    const cf = this.ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.value = 680;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.22, now);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    clunk.connect(cf);
    cf.connect(cg);
    this.routeOutput(cg, 0.45);
    clunk.start(now, 0, 0.09);

    const hum = this.ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(50, now + 0.04);
    hum.frequency.exponentialRampToValueAtTime(150, now + 0.6);
    const lf = this.ctx.createBiquadFilter();
    lf.type = 'lowpass';
    lf.frequency.value = 380;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);
    hum.connect(lf);
    lf.connect(g);
    this.routeOutput(g, 0.5);
    hum.start(now + 0.04);
    hum.stop(now + 0.7);
  }

  public playWaterSurge(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(1180, now + 0.45);
    filter.frequency.exponentialRampToValueAtTime(220, now + 1.15);
    filter.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.2);
    src.connect(filter);
    filter.connect(g);
    this.routeOutput(g, 0.72);
    src.start(now, 0, 1.25);
  }

  public playElectricZap(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // High-voltage arc crackle + 100Hz buzz
    const arc = this.ctx.createBufferSource();
    arc.buffer = this.whiteNoise;
    const af = this.ctx.createBiquadFilter();
    af.type = 'bandpass';
    af.frequency.setValueAtTime(3800, now);
    af.frequency.exponentialRampToValueAtTime(950, now + 0.24);
    const ag = this.ctx.createGain();
    ag.gain.setValueAtTime(0.22, now);
    ag.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    arc.connect(af);
    af.connect(ag);
    this.routeOutput(ag, 0.55);
    arc.start(now, 0, 0.3);

    const buzz = this.ctx.createOscillator();
    buzz.type = 'sawtooth';
    buzz.frequency.setValueAtTime(120, now);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.11, now);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    buzz.connect(bg);
    this.routeOutput(bg, 0.4);
    buzz.start(now);
    buzz.stop(now + 0.24);
  }

  public playGlassShatter(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Heavy glass break + cascading high-pitched crystalline shards
    const crash = this.ctx.createBufferSource();
    crash.buffer = this.whiteNoise;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    crash.connect(hp);
    hp.connect(g);
    this.routeOutput(g, 0.72);
    crash.start(now, 0, 0.58);

    // Individual falling glass shard tinkles
    [0.06, 0.14, 0.21, 0.31, 0.42].forEach((d, idx) => {
      if (!this.ctx) return;
      const tinkle = this.ctx.createOscillator();
      tinkle.type = 'sine';
      tinkle.frequency.setValueAtTime(3400 + idx * 620 + Math.random() * 400, now + d);
      const tg = this.ctx.createGain();
      tg.gain.setValueAtTime(0.045, now + d);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + d + 0.085);
      tinkle.connect(tg);
      this.routeOutput(tg, 0.68, (idx - 2) * 0.35);
      tinkle.start(now + d);
      tinkle.stop(now + d + 0.09);
    });
  }

  public playStringSnap(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Realistic plucked/snapped cello string twang!
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.34);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(1400, now);
    f.frequency.exponentialRampToValueAtTime(380, now + 0.32);
    f.Q.value = 4.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    osc.connect(f);
    f.connect(g);
    this.routeOutput(g, 0.65);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playPuppetClatter(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Hollow wooden marionette joint knocks
    [0, 0.055, 0.12].forEach((d, i) => {
      if (!this.ctx || !this.whiteNoise) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoise;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 620 + i * 240;
      f.Q.value = 7.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, now + d);
      g.gain.exponentialRampToValueAtTime(0.0001, now + d + 0.05);
      src.connect(f);
      f.connect(g);
      this.routeOutput(g, 0.55, (i - 1) * 0.3);
      src.start(now + d, i * 0.2, 0.06);
    });
  }

  public playShelfShift(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const rumble = this.ctx.createBufferSource();
    rumble.buffer = this.pinkNoise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(220, now);
    f.frequency.linearRampToValueAtTime(110, now + 1.0);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
    rumble.connect(f);
    f.connect(g);
    this.routeOutput(g, 0.72);
    rumble.start(now, 0, 1.15);
  }

  public playMemoryGlitch(): void {
    if (!this.ctx || !this.whiteNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Analog VHS tape warp + glitch bursts
    [760, 380, 1120, 290].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.075, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.08);
      osc.connect(bp);
      bp.connect(g);
      this.routeOutput(g, 0.62, (i - 1.5) * 0.35);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.09);
    });
  }

  public playCameraAlarm(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [1380, 980, 1380].forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + i * 0.085);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.065, now + i * 0.085);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.085 + 0.072);
      osc.connect(lp);
      lp.connect(g);
      this.routeOutput(g, 0.55);
      osc.start(now + i * 0.085);
      osc.stop(now + i * 0.085 + 0.08);
    });
  }

  public playLaserLockdown(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.58);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 390;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.64);
    osc.connect(filter);
    filter.connect(g);
    this.routeOutput(g, 0.62);
    osc.start(now);
    osc.stop(now + 0.68);
  }

  public playRealityWarp(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [68, 102, 136].forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 2 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 2.1, now + 0.45);
      osc.frequency.exponentialRampToValueAtTime(f * 0.62, now + 1.25);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.12 / (idx + 1), now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
      osc.connect(g);
      this.routeOutput(g, 0.78);
      osc.start(now);
      osc.stop(now + 1.35);
    });
  }

  public playMirrorShatter(): void {
    this.playGlassShatter();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const boom = this.ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(105, now);
    boom.frequency.exponentialRampToValueAtTime(26, now + 0.95);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.3, now);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
    boom.connect(bg);
    this.routeOutput(bg, 0.65);
    boom.start(now);
    boom.stop(now + 1.05);
  }

  public playAttendanceStamp(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Cinema-grade haunting dark brass & sub slam for "ATTENDANCE MARKED."
    [41.2, 55, 82.4, 110, 116.54].forEach((f, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx >= 3 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.93, now + 3.8);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = idx >= 3 ? 520 : 280;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(idx <= 1 ? 0.24 : 0.11, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 4.0);
      osc.connect(filter);
      filter.connect(g);
      this.routeOutput(g, 0.88, (idx - 2) * 0.2);
      osc.start(now);
      osc.stop(now + 4.1);
    });
  }

  public dispose(): void {
    if (this.birdTimer !== null) {
      window.clearInterval(this.birdTimer);
      this.birdTimer = null;
    }
    if (this.ambientEventTimer !== null) {
      window.clearInterval(this.ambientEventTimer);
      this.ambientEventTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private playHeartbeat(volume: number): void {
    if (!this.ctx || !this.dryBus) return;
    const now = this.ctx.currentTime;
    // Realistic low-pass filtered lub-dub heartbeat
    [0, 0.185].forEach((offset, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 64 : 52, now + offset);
      osc.frequency.exponentialRampToValueAtTime(26, now + offset + 0.15);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(i === 0 ? volume : volume * 0.72, now + offset + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.21);
      osc.connect(gain);
      this.routeOutput(gain, 0.06);
      osc.start(now + offset);
      osc.stop(now + offset + 0.23);
    });
  }

  private playAnxiousBreath(vol: number): void {
    if (!this.ctx || !this.pinkNoise) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(750, now);
    f.frequency.linearRampToValueAtTime(520, now + 0.55);
    f.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    src.connect(f);
    f.connect(g);
    this.routeOutput(g, 0.05);
    src.start(now, Math.random() * 1.5, 0.65);
  }

  private playDistantThunder(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const pan = (Math.random() - 0.5) * 1.1;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoise;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, now);
    lp.frequency.exponentialRampToValueAtTime(68, now + 3.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.35);
    g.gain.linearRampToValueAtTime(0.14, now + 1.2);
    g.gain.linearRampToValueAtTime(0.19, now + 1.65); // secondary thunder roll!
    g.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);
    src.connect(lp);
    lp.connect(g);
    this.routeOutput(g, 0.85, pan);
    src.start(now, 0, 3.8);
  }

  private playWaterDrip(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const pan = (Math.random() - 0.5) * 1.3;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const f0 = 1100 + Math.random() * 750;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.65, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(g);
    this.routeOutput(g, 0.88, pan);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  private playEerieWhisper(): void {
    if (!this.ctx || !this.pinkNoise || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const pan = (Math.random() - 0.5) * 1.4;
    // Vocal-formant bandpass pair shaping breathy whispered syllables
    [950, 2150].forEach((formant, idx) => {
      if (!this.ctx || !this.pinkNoise) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkNoise;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(formant, now);
      f.frequency.linearRampToValueAtTime(formant * (idx === 0 ? 0.78 : 1.15), now + 1.1);
      f.Q.value = 6.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.045, now + 0.25);
      g.gain.linearRampToValueAtTime(0.015, now + 0.55);
      g.gain.linearRampToValueAtTime(0.05, now + 0.85);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
      src.connect(f);
      f.connect(g);
      this.routeOutput(g, 0.88, pan);
      src.start(now, Math.random() * 1.5, 1.5);
    });
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Paul Kellet's warm realistic Pink Noise (natural rain, wind, thunder, cloth, whispers!) */
  private createPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  /** Synthesizes a realistic stereo concrete hall/corridor Impulse Response for Convolution Reverb! */
  private createHallImpulseResponse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const ir = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        const sample = (Math.random() * 2 - 1) * env;
        // Progressive high-frequency air absorption so reverb tail sounds dark & realistic, not metallic!
        lp = lp * (0.45 + t * 0.42) + sample * (0.55 - t * 0.42);
        data[i] = lp * 0.55;
      }
    }
    return ir;
  }

  private buildAmbience(): void {
    if (!this.ctx || !this.dryBus || !this.pinkNoise || !this.whiteNoise) return;

    // 1. Daytime warm campus breeze
    this.dayGain = this.ctx.createGain();
    this.dayGain.gain.value = 0;
    this.dayGain.connect(this.dryBus);

    const wind = this.ctx.createBufferSource();
    wind.buffer = this.pinkNoise;
    wind.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.65;
    wind.connect(windFilter);
    windFilter.connect(this.dayGain);
    wind.start();

    // Gentle morning birdsong
    this.birdTimer = window.setInterval(() => {
      if (this.atmosphere !== 'day' || this.sceneId !== 'campus' || !this.ctx || !this.dayGain || this.ctx.state !== 'running') {
        return;
      }
      if (Math.random() > 0.52) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const f0 = 2300 + Math.random() * 950;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.22, now + 0.07);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.9, now + 0.16);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.036, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      osc.connect(g);
      this.routeOutput(g, 0.25, (Math.random() - 0.5) * 1.1);
      osc.start(now);
      osc.stop(now + 0.21);
    }, 3200);

    // 2. Horror dark psychological sub-drone & eerie hollow wind
    this.horrorGain = this.ctx.createGain();
    this.horrorGain.gain.value = 0;
    this.horrorGain.connect(this.dryBus);

    const sub = this.ctx.createOscillator();
    sub.type = 'sawtooth';
    sub.frequency.value = 41.2;
    const subFilter = this.ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 96;
    sub.connect(subFilter);
    subFilter.connect(this.horrorGain);
    sub.start();

    const eerie = this.ctx.createOscillator();
    eerie.type = 'triangle';
    eerie.frequency.value = 116.5;
    const eerieGain = this.ctx.createGain();
    eerieGain.gain.value = 0.11;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 3.5;
    lfo.connect(lfoGain);
    lfoGain.connect(eerie.frequency);
    eerie.connect(eerieGain);
    eerieGain.connect(this.horrorGain);
    eerie.start();
    lfo.start();

    const nightWind = this.ctx.createBufferSource();
    nightWind.buffer = this.pinkNoise;
    nightWind.loop = true;
    const nwFilter = this.ctx.createBiquadFilter();
    nwFilter.type = 'bandpass';
    nwFilter.frequency.value = 220;
    nwFilter.Q.value = 1.6;
    const nwGain = this.ctx.createGain();
    nwGain.gain.value = 0.42;
    nightWind.connect(nwFilter);
    nwFilter.connect(nwGain);
    nwGain.connect(this.horrorGain);
    nightWind.start();

    // 3. Realistic Stereo Rain / Water Ambience (Pink noise low-wash + crisp raindrop hiss!)
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    this.rainGain.connect(this.dryBus);

    const rainBody = this.ctx.createBufferSource();
    rainBody.buffer = this.pinkNoise;
    rainBody.loop = true;
    const rbFilter = this.ctx.createBiquadFilter();
    rbFilter.type = 'bandpass';
    rbFilter.frequency.value = 1450;
    rbFilter.Q.value = 0.45;
    rainBody.connect(rbFilter);
    rbFilter.connect(this.rainGain);
    rainBody.start();

    const rainSprinkle = this.ctx.createBufferSource();
    rainSprinkle.buffer = this.whiteNoise;
    rainSprinkle.loop = true;
    const rsFilter = this.ctx.createBiquadFilter();
    rsFilter.type = 'highpass';
    rsFilter.frequency.value = 4800;
    const rsGain = this.ctx.createGain();
    rsGain.gain.value = 0.14;
    rainSprinkle.connect(rsFilter);
    rsFilter.connect(rsGain);
    rsGain.connect(this.rainGain);
    rainSprinkle.start();

    // 4. 50Hz Indian College Fluorescent Tube Hum/Buzz
    this.humGain = this.ctx.createGain();
    this.humGain.gain.value = 0;
    this.humGain.connect(this.dryBus);
    [50, 100, 150].forEach((freq, idx) => {
      if (!this.ctx || !this.humGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 2 ? 'sawtooth' : 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.value = 0.14 / (idx + 1);
      osc.connect(g);
      g.connect(this.humGain);
      osc.start();
    });

    // 5. Soft ceiling-fan hum for Dev's bedroom / clinic
    this.roomGain = this.ctx.createGain();
    this.roomGain.gain.value = 0;
    this.roomGain.connect(this.dryBus);
    const fanOsc = this.ctx.createOscillator();
    fanOsc.type = 'sine';
    fanOsc.frequency.value = 88;
    const fanFilter = this.ctx.createBiquadFilter();
    fanFilter.type = 'lowpass';
    fanFilter.frequency.value = 160;
    fanOsc.connect(fanFilter);
    fanFilter.connect(this.roomGain);
    fanOsc.start();

    // 6. Diesel bus engine rumble
    this.busGain = this.ctx.createGain();
    this.busGain.gain.value = 0;
    this.busGain.connect(this.dryBus);
    const busOsc = this.ctx.createOscillator();
    busOsc.type = 'sawtooth';
    busOsc.frequency.value = 52;
    const busLfo = this.ctx.createOscillator();
    busLfo.frequency.value = 6.8;
    const busLfoGain = this.ctx.createGain();
    busLfoGain.gain.value = 3.5;
    busLfo.connect(busLfoGain);
    busLfoGain.connect(busOsc.frequency);
    const busFilter = this.ctx.createBiquadFilter();
    busFilter.type = 'lowpass';
    busFilter.frequency.value = 135;
    busOsc.connect(busFilter);
    busFilter.connect(this.busGain);
    busOsc.start();
    busLfo.start();

    // 7. Organic Spaced Horror Ambient Events (Distant Thunder, Water Drips & Stereo Whispers!)
    this.ambientEventTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (this.sceneId === 'campus' && this.atmosphere === 'horror') {
        if (Math.random() < 0.34) this.playDistantThunder();
        else if (Math.random() < 0.25) this.playEerieWhisper();
      } else if (this.sceneId === 'flooded_lab' || this.sceneId === 'nightmare_hub') {
        if (Math.random() < 0.65) this.playWaterDrip();
        else if (Math.random() < 0.25) this.playEerieWhisper();
      } else if (
        this.sceneId === 'exam_block' ||
        this.sceneId === 'hostel_block' ||
        this.sceneId === 'theatre_workshop' ||
        this.sceneId === 'infinite_library' ||
        this.sceneId === 'admin_tower' ||
        this.sceneId === 'final_nightmare'
      ) {
        const r = Math.random();
        if (r < 0.32) this.playEerieWhisper();
        else if (r < 0.58) this.playWaterDrip();
      }
    }, 5200);
  }
}
