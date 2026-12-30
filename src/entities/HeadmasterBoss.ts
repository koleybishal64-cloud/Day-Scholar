import * as THREE from 'three';
import { disposeObject3D } from '../core/disposeUtils';
import type { BossHudState } from '../types';

interface SummonedFaculty {
  group: THREE.Group;
  pos: THREE.Vector3;
  hitCooldown: number;
}

interface FalseDevClone {
  group: THREE.Group;
  pos: THREE.Vector3;
  hitCooldown: number;
}

interface DistortionWave {
  ring: THREE.Mesh;
  origin: THREE.Vector3;
  radius: number;
  maxRadius: number;
  hitPlayer: boolean;
}

export interface HeadmasterContext {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  echoActive: boolean;
  resistActive: boolean;
  onPlayerHit: (damage: number, label: string) => void;
  onCameraAlarm: () => void;
  onLockdownTrigger: () => void;
  onRealityDistortion: () => void;
  onSpawnOverrides: () => void;
  onPhaseTwo: () => void;
  onPhaseThree: () => void;
}

export class HeadmasterBoss {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0, -14.1);
  public hp = 480;
  public readonly maxHp = 480;
  public phase: 1 | 2 | 3 = 1;
  public mode: 'waiting' | 'combat' | 'defeated' = 'waiting';

  private readonly scene: THREE.Scene;
  private readonly fxGroup = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly haloGroup = new THREE.Group();
  private readonly coatMat: THREE.MeshStandardMaterial;
  private readonly auraLight: THREE.PointLight;
  private readonly sweepBeam: THREE.Mesh;

  private exposedTimer = 0;
  private stunTimer = 0;
  private hitFlashTimer = 0;
  private attackTimer = 2.0;
  private patternIdx = 0;
  private beamActiveTimer = 0;
  private beamAngle = 0;
  private beamHitCooldown = 0;
  private defeatAnim = 0;

  private facultyEnemies: SummonedFaculty[] = [];
  private falseDevs: FalseDevClone[] = [];
  private waves: DistortionWave[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.coatMat = new THREE.MeshStandardMaterial({
      color: 0x1e181a,
      emissive: 0x7c4814,
      emissiveIntensity: 0.45,
      roughness: 0.45,
      metalness: 0.25
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xe6ad4c,
      emissive: 0xb87420,
      emissiveIntensity: 0.7,
      metalness: 0.8
    });

    // Imposing Executive Headmaster Figure
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.55, 0.48), this.coatMat);
    torso.position.y = 1.25;
    this.bodyPivot.add(torso);

    const shoulders = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.3, 0.52), this.coatMat);
    shoulders.position.y = 1.92;
    this.bodyPivot.add(shoulders);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.4, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xb4a494, roughness: 0.7 })
    );
    head.position.y = 2.3;
    this.bodyPivot.add(head);

    // Glowing amber brass spectacles
    const specs = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.08, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xffd066 })
    );
    specs.position.set(0, 2.34, 0.19);
    this.bodyPivot.add(specs);

    // Orbiting Brass Surveillance Ring & Floating Dossiers
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.055, 10, 32), brassMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 2.4;
    this.haloGroup.add(halo);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const dossier = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.38, 0.05),
        new THREE.MeshStandardMaterial({ color: 0xe6c88c, emissive: 0x6e4a18, emissiveIntensity: 0.4 })
      );
      dossier.position.set(Math.cos(a) * 1.45, 1.65 + Math.sin(i * 2) * 0.25, Math.sin(a) * 1.45);
      dossier.rotation.y = -a;
      this.haloGroup.add(dossier);
    }
    this.bodyPivot.add(this.haloGroup);

    // Sweeping Red Surveillance Laser Beam attached to Headmaster
    this.sweepBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.18, 16.0),
      new THREE.MeshBasicMaterial({ color: 0xff3248, transparent: true, opacity: 0.78 })
    );
    this.sweepBeam.position.set(0, 1.05, 8.0);
    this.sweepBeam.visible = false;
    this.bodyPivot.add(this.sweepBeam);

    this.auraLight = new THREE.PointLight(0xf0a642, 6.5, 18, 1.4);
    this.auraLight.position.set(0, 2.5, 0);
    this.bodyPivot.add(this.auraLight);

    this.group.add(this.bodyPivot);
    this.group.position.copy(this.position);
    scene.add(this.group);
    scene.add(this.fxGroup);
  }

  public startCombat(): void {
    this.mode = 'combat';
    this.hp = this.maxHp;
    this.phase = 1;
    this.position.set(0, 0.4, -7.2);
    this.group.position.copy(this.position);
    this.exposedTimer = 0;
    this.stunTimer = 0;
    this.beamActiveTimer = 0;
    this.sweepBeam.visible = false;
    this.attackTimer = 1.9;
    this.patternIdx = 0;
    this.clearFx();
  }

  public setAlreadyDefeated(): void {
    this.mode = 'defeated';
    this.group.visible = false;
  }

  public expose(duration: number): void {
    this.exposedTimer = Math.max(this.exposedTimer, duration);
  }

  public stun(duration: number): void {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.beamActiveTimer = 0;
    this.sweepBeam.visible = false;
  }

  public shatterFaculty(): number {
    const n = this.facultyEnemies.length;
    this.facultyEnemies.forEach((f) => {
      disposeObject3D(f.group);
      this.fxGroup.remove(f.group);
    });
    this.facultyEnemies = [];
    return n;
  }

  public shatterFalseDevs(): number {
    const n = this.falseDevs.length;
    this.falseDevs.forEach((d) => {
      disposeObject3D(d.group);
      this.fxGroup.remove(d.group);
    });
    this.falseDevs = [];
    return n;
  }

  public takeDamage(baseAmount: number, bypassExposure = false): {
    dealt: number;
    critical: boolean;
    justDefeated: boolean;
  } {
    if (this.mode !== 'combat') return { dealt: 0, critical: false, justDefeated: false };
    const critical = bypassExposure || this.exposedTimer > 0 || this.stunTimer > 0;
    const dealt = Math.round(critical ? baseAmount * 1.85 : baseAmount * 0.6);
    this.hp = Math.max(0, this.hp - dealt);
    this.hitFlashTimer = 0.16;

    if (this.hp <= 0) {
      this.mode = 'defeated';
      this.clearFx();
      return { dealt, critical, justDefeated: true };
    }
    return { dealt, critical, justDefeated: false };
  }

  public getHudState(): BossHudState {
    const titles: Record<1 | 2 | 3, string> = {
      1: 'Phase I — Administrative Oversight',
      2: 'Phase II — Total Lockdown',
      3: 'Phase III — Memory Overwrite'
    };
    return {
      visible: this.mode === 'combat',
      id: 'headmaster',
      name: 'The Headmaster',
      title: titles[this.phase],
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      exposed: this.exposedTimer > 0,
      stunned: this.stunTimer > 0,
      weaknessHint:
        this.falseDevs.length > 0
          ? 'FALSE DEVS ACTIVE! Shatter with [3] Mindflare II & hack Override Consoles [E]!'
          : this.facultyEnemies.length > 0
            ? 'FACULTY ENFORCERS! Blast with [2] Pulse Break II & expose with [1] Echo Sense II!'
            : 'Use [1] Echo Sense, [4] Memory Resist on Distortion, & hack Override Consoles [E]!',
      accentHex: this.phase === 3 ? '#ff4655' : this.phase === 2 ? '#e09a43' : '#d6a44e',
      index: 5,
      total: 7
    };
  }

  public update(ctx: HeadmasterContext): void {
    const {
      dt,
      elapsed,
      playerPos,
      echoActive,
      resistActive,
      onPlayerHit,
      onCameraAlarm,
      onLockdownTrigger,
      onRealityDistortion,
      onSpawnOverrides,
      onPhaseTwo,
      onPhaseThree
    } = ctx;

    this.haloGroup.rotation.y += dt * (this.phase === 3 ? 3.4 : this.phase === 2 ? 2.2 : 1.4);

    if (this.mode === 'defeated') {
      if (this.group.visible) {
        this.defeatAnim += dt;
        this.group.position.y = Math.max(-2.6, 0.4 - this.defeatAnim * 1.0);
        this.auraLight.intensity = Math.max(0, 9 * (1 - this.defeatAnim * 0.45));
        if (this.defeatAnim > 2.5) this.group.visible = false;
      }
      return;
    }

    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;

    if (this.mode === 'waiting') {
      // Calmly watching Dev from behind his North Executive Desk
      this.group.position.set(0, 0, -14.1);
      this.bodyPivot.rotation.y = Math.atan2(dx, dz);
      return;
    }

    // --- PHASE TRANSITIONS (3 PHASES!) ---
    if (this.phase === 1 && this.hp <= this.maxHp * 0.68) {
      this.phase = 2;
      onLockdownTrigger();
      this.spawnFalseDevs();
      onSpawnOverrides();
      onPhaseTwo();
    } else if (this.phase === 2 && this.hp <= this.maxHp * 0.34) {
      this.phase = 3;
      onRealityDistortion();
      this.spawnDistortionWave();
      this.spawnFalseDevs();
      this.spawnFaculty();
      onSpawnOverrides();
      onPhaseThree();
    }

    this.exposedTimer = Math.max(0, this.exposedTimer - dt);
    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    this.beamHitCooldown = Math.max(0, this.beamHitCooldown - dt);

    if (this.hitFlashTimer > 0) {
      this.coatMat.emissive.set(0xffffff);
      this.coatMat.emissiveIntensity = 0.95;
    } else if (this.exposedTimer > 0 || echoActive) {
      this.coatMat.emissive.set(0x5be3f0);
      this.coatMat.emissiveIntensity = 0.85;
    } else {
      this.coatMat.emissive.set(this.phase === 3 ? 0xb82432 : 0x7c4814);
      this.coatMat.emissiveIntensity = 0.55;
    }

    this.updateFaculty(dt, playerPos, onPlayerHit);
    this.updateFalseDevs(dt, playerPos, onPlayerHit);
    this.updateDistortionWaves(dt, playerPos, resistActive, onPlayerHit);

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.bodyPivot.rotation.z = Math.sin(elapsed * 24) * 0.14;
      return;
    }
    this.bodyPivot.rotation.z = 0;

    // Active Sweeping Laser Beam
    if (this.beamActiveTimer > 0) {
      this.beamActiveTimer -= dt;
      this.sweepBeam.visible = true;
      const rotSpd = this.phase === 3 ? 1.55 : 1.1;
      this.beamAngle += dt * rotSpd;
      this.bodyPivot.rotation.y = this.beamAngle;

      if (this.beamHitCooldown <= 0) {
        const dist = Math.hypot(dx, dz);
        if (dist < 15.8 && dist > 0.8) {
          const fx = Math.sin(this.beamAngle);
          const fz = Math.cos(this.beamAngle);
          const dot = (dx * fx + dz * fz) / dist;
          if (dot > 0.985) {
            this.beamHitCooldown = 1.4;
            onCameraAlarm();
            onPlayerHit(22, 'Burned by Headmaster’s Surveillance Laser! Jump or sprint around!');
          }
        }
      }
      if (this.beamActiveTimer <= 0) {
        this.sweepBeam.visible = false;
      }
      return;
    }

    // Hover commanding over the central office concourse
    const orbit = elapsed * (this.phase === 3 ? 0.65 : this.phase === 2 ? 0.48 : 0.34);
    this.position.x = THREE.MathUtils.lerp(this.position.x, Math.sin(orbit) * 7.8, dt * 1.35);
    this.position.z = THREE.MathUtils.lerp(this.position.z, -4.5 + Math.cos(orbit * 0.9) * 5.2, dt * 1.35);
    this.group.position.set(this.position.x, 0.55 + Math.sin(elapsed * 2.6) * 0.24, this.position.z);
    this.bodyPivot.rotation.y = Math.atan2(dx, dz);

    // Attack Cycle across all 3 phases
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.attackTimer = this.phase === 3 ? 2.15 : this.phase === 2 ? 2.55 : 3.0;
      const pat = this.patternIdx % 5;
      this.patternIdx += 1;

      if (pat === 0) {
        // Sweeping Surveillance Beam
        onCameraAlarm();
        this.beamAngle = Math.atan2(dx, dz) - 0.7;
        this.beamActiveTimer = this.phase === 3 ? 3.2 : 2.6;
      } else if (pat === 1) {
        // Reality Distortion Shockwave (Countered by [4] Memory Resist!)
        onRealityDistortion();
        this.spawnDistortionWave();
      } else if (pat === 2) {
        // Locked Combat Zones + Override Consoles
        onLockdownTrigger();
        onSpawnOverrides();
      } else if (pat === 3) {
        // Summoned Faculty Enforcers (Countered by [2] Pulse Break!)
        if (this.facultyEnemies.length < 2) {
          this.spawnFaculty();
        } else {
          this.spawnDistortionWave();
        }
      } else {
        // False Versions of Dev (Phase 2 & 3, Countered by [3] Mindflare!)
        if (this.phase >= 2 && this.falseDevs.length < 2) {
          this.spawnFalseDevs();
        } else {
          onRealityDistortion();
          this.spawnDistortionWave();
        }
      }
    }
  }

  public dispose(): void {
    this.clearFx();
    this.scene.remove(this.group);
    this.scene.remove(this.fxGroup);
    disposeObject3D(this.group);
    disposeObject3D(this.fxGroup);
  }

  private clearFx(): void {
    while (this.fxGroup.children.length > 0) {
      const c = this.fxGroup.children[0];
      disposeObject3D(c);
      this.fxGroup.remove(c);
    }
    this.facultyEnemies = [];
    this.falseDevs = [];
    this.waves = [];
    this.sweepBeam.visible = false;
  }

  private spawnFaculty(): void {
    [
      new THREE.Vector3(-9.5, 0, -2.5),
      new THREE.Vector3(9.5, 0, -2.5)
    ].forEach((sp) => {
      if (this.facultyEnemies.length >= 2) return;
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: 0x262024,
        emissive: 0xc24824,
        emissiveIntensity: 0.55
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.25, 0.3), mat);
      body.position.y = 0.95;
      g.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), mat);
      head.position.y = 1.75;
      g.add(head);
      g.position.copy(sp);
      this.fxGroup.add(g);
      this.facultyEnemies.push({ group: g, pos: sp.clone(), hitCooldown: 0.6 });
    });
  }

  private spawnFalseDevs(): void {
    this.shatterFalseDevs();
    [
      new THREE.Vector3(-6.8, 0, 5.2),
      new THREE.Vector3(6.8, 0, 5.2)
    ].forEach((sp) => {
      // Shadowy doppelgänger wearing Dev's navy hoodie & backpack!
      const g = new THREE.Group();
      const hoodieMat = new THREE.MeshStandardMaterial({
        color: 0x1d2b44,
        emissive: 0xd93848,
        emissiveIntensity: 0.58,
        transparent: true,
        opacity: 0.84
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.9, 0.28), hoodieMat);
      body.position.y = 1.05;
      g.add(body);
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.5, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x181b22 })
      );
      pack.position.set(0, 1.08, -0.2);
      g.add(pack);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), hoodieMat);
      head.position.y = 1.66;
      g.add(head);

      g.position.copy(sp);
      this.fxGroup.add(g);
      this.falseDevs.push({ group: g, pos: sp.clone(), hitCooldown: 0.7 });
    });
  }

  private spawnDistortionWave(): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.25, 42),
      new THREE.MeshBasicMaterial({
        color: 0xf2a03d,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(this.position.x, 0.22, this.position.z);
    this.fxGroup.add(ring);
    this.waves.push({
      ring,
      origin: this.position.clone(),
      radius: 1.0,
      maxRadius: 20.0,
      hitPlayer: false
    });
  }

  private updateFaculty(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void
  ): void {
    this.facultyEnemies.forEach((f) => {
      f.hitCooldown = Math.max(0, f.hitCooldown - dt);
      const dx = playerPos.x - f.pos.x;
      const dz = playerPos.z - f.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.95) {
        const spd = this.phase === 3 ? 3.5 : 3.0;
        f.pos.x += (dx / dist) * spd * dt;
        f.pos.z += (dz / dist) * spd * dt;
        f.group.position.copy(f.pos);
        f.group.rotation.y = Math.atan2(dx, dz);
      }
      if (dist < 1.3 && f.hitCooldown <= 0) {
        f.hitCooldown = 1.7;
        onPlayerHit(18, 'Struck by a Faculty Enforcer! Shatter them with [2] Pulse Break II!');
      }
    });
  }

  private updateFalseDevs(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void
  ): void {
    this.falseDevs.forEach((d) => {
      d.hitCooldown = Math.max(0, d.hitCooldown - dt);
      const dx = playerPos.x - d.pos.x;
      const dz = playerPos.z - d.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.95) {
        const spd = this.phase === 3 ? 4.1 : 3.55;
        d.pos.x += (dx / dist) * spd * dt;
        d.pos.z += (dz / dist) * spd * dt;
        d.group.position.copy(d.pos);
        d.group.rotation.y = Math.atan2(dx, dz);
      }
      if (dist < 1.25 && d.hitCooldown <= 0) {
        d.hitCooldown = 1.6;
        onPlayerHit(21, 'Attacked by a False Dev doppelgänger! Shatter with [3] Mindflare II!');
      }
    });
  }

  private updateDistortionWaves(
    dt: number,
    playerPos: THREE.Vector3,
    resistActive: boolean,
    onPlayerHit: (dmg: number, msg: string) => void
  ): void {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.radius += dt * (this.phase === 3 ? 11.2 : 8.8);
      w.ring.scale.set(w.radius, w.radius, 1);
      (w.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - w.radius / w.maxRadius);

      if (!w.hitPlayer) {
        const d = Math.hypot(playerPos.x - w.origin.x, playerPos.z - w.origin.z);
        if (Math.abs(d - w.radius) < 1.0 && playerPos.y < 0.72) {
          w.hitPlayer = true;
          if (!resistActive) {
            onPlayerHit(24, 'Reality Distortion hit you! Jump or cast [4] Memory Resist II!');
          }
        }
      }

      if (w.radius >= w.maxRadius) {
        this.fxGroup.remove(w.ring);
        w.ring.geometry.dispose();
        (w.ring.material as THREE.Material).dispose();
        this.waves.splice(i, 1);
      }
    }
  }
}
