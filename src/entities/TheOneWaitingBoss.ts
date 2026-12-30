import * as THREE from 'three';
import { disposeObject3D } from '../core/disposeUtils';
import type { AbilityId, BossHudState } from '../types';

interface MirrorShockwave {
  ring: THREE.Mesh;
  origin: THREE.Vector3;
  radius: number;
  maxRadius: number;
  hitPlayer: boolean;
}

interface BossEchoMinion {
  group: THREE.Group;
  pos: THREE.Vector3;
  speed: number;
  label: string;
  hitCooldown: number;
}

interface VoidCrack {
  group: THREE.Group;
  fill: THREE.Mesh;
  pos: THREE.Vector3;
  age: number;
  duration: number;
  detonated: boolean;
}

export interface TheOneWaitingContext {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  echoActive: boolean;
  resistActive: boolean;
  truthPuzzleSolved: boolean;
  onPlayerHit: (damage: number, label: string) => void;
  onMirrorSfx: () => void;
  onPhaseTwo: () => void;
  onPhaseThree: () => void;
  onPhaseFourChoice: () => void;
}

export class TheOneWaitingBoss {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0, -14.2);
  public hp = 620;
  public readonly maxHp = 620;
  public phase: 1 | 2 | 3 | 4 = 1;
  public mode: 'waiting' | 'combat' | 'choice' | 'defeated' = 'waiting';

  private readonly scene: THREE.Scene;
  private readonly fxGroup = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly shardHalo = new THREE.Group();
  private readonly hoodieMat: THREE.MeshStandardMaterial;
  private readonly auraLight: THREE.PointLight;
  private readonly laserBeam: THREE.Mesh;

  private exposedTimer = 0;
  private stunTimer = 0;
  private hitFlashTimer = 0;
  private attackTimer = 1.9;
  private patternIdx = 0;
  private beamTimer = 0;
  private beamAngle = 0;
  private beamHitCd = 0;

  private waves: MirrorShockwave[] = [];
  private echoes: BossEchoMinion[] = [];
  private cracks: VoidCrack[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // A haunting mirror reflection of Dev himself — navy hoodie, backpack, cracked glowing face!
    this.hoodieMat = new THREE.MeshStandardMaterial({
      color: 0x162238,
      emissive: 0xd42c44,
      emissiveIntensity: 0.52,
      roughness: 0.4
    });
    const jeansMat = new THREE.MeshStandardMaterial({ color: 0x121620, roughness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xeaf4ff,
      emissive: 0xff4c62,
      emissiveIntensity: 0.75,
      metalness: 0.85,
      roughness: 0.1
    });

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.82, 0.26), jeansMat);
    legs.position.y = 0.41;
    this.bodyPivot.add(legs);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.82, 0.3), this.hoodieMat);
    torso.position.y = 1.22;
    this.bodyPivot.add(torso);

    const backpack = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.56, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x11131a })
    );
    backpack.position.set(0, 1.22, -0.22);
    this.bodyPivot.add(backpack);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.3), glassMat);
    head.position.y = 1.84;
    this.bodyPivot.add(head);

    [-0.075, 0.075].forEach((ex) => {
      const eye = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.03, 0.04),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      eye.position.set(ex, 1.87, 0.15);
      this.bodyPivot.add(eye);
    });

    // Orbiting fractured mirror shards
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glassMat);
      shard.position.set(Math.cos(a) * 1.35, 1.45 + Math.sin(i * 2) * 0.3, Math.sin(a) * 1.35);
      this.shardHalo.add(shard);
    }
    this.bodyPivot.add(this.shardHalo);

    this.laserBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 17.5),
      new THREE.MeshBasicMaterial({ color: 0xff324e, transparent: true, opacity: 0.82 })
    );
    this.laserBeam.position.set(0, 1.05, 8.75);
    this.laserBeam.visible = false;
    this.bodyPivot.add(this.laserBeam);

    this.auraLight = new THREE.PointLight(0xff3c58, 7.5, 20, 1.4);
    this.auraLight.position.set(0, 2.2, 0);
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
    this.position.set(0, 0, -9.0);
    this.group.position.copy(this.position);
    this.bodyPivot.rotation.set(0, 0, 0);
    this.exposedTimer = 0;
    this.stunTimer = 0;
    this.beamTimer = 0;
    this.laserBeam.visible = false;
    this.attackTimer = 1.7;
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
    this.beamTimer = 0;
    this.laserBeam.visible = false;
  }

  /** Phase 1 signature: copies Dev's cast ability back as a dark reflection! */
  public reactToPlayerAbility(id: AbilityId, playerPos: THREE.Vector3): void {
    if (this.mode !== 'combat' || this.phase !== 1 || this.stunTimer > 0) return;
    if (id === 'pulse_break' || id === 'mindflare') {
      this.spawnMirrorWave(0xff425c);
    } else if (id === 'echo_sense') {
      this.spawnVoidCrack(playerPos);
    }
  }

  public shatterEchoes(): number {
    const n = this.echoes.length;
    this.echoes.forEach((e) => {
      disposeObject3D(e.group);
      this.fxGroup.remove(e.group);
    });
    this.echoes = [];
    return n;
  }

  public enterChoiceClimax(): void {
    this.phase = 4;
    this.mode = 'choice';
    this.hp = Math.max(1, Math.round(this.maxHp * 0.05));
    this.clearFx();
    this.position.set(0, 0, -4.5);
    this.group.position.copy(this.position);
    this.bodyPivot.position.y = -0.35; // Drops to one knee
  }

  public takeDamage(baseAmount: number, bypassExposure = false, truthSolved = false): {
    dealt: number;
    critical: boolean;
    readyForChoice: boolean;
  } {
    if (this.mode !== 'combat') return { dealt: 0, critical: false, readyForChoice: false };
    const critical = bypassExposure || this.exposedTimer > 0 || this.stunTimer > 0;
    const dealt = Math.round(critical ? baseAmount * 1.85 : baseAmount * 0.65);

    // In Phase 3, HP holds at 10% until Dev aligns the 3 Truth Seals & solves the Final Truth!
    const floorHp = this.phase === 3 && !truthSolved ? Math.round(this.maxHp * 0.1) : 1;
    this.hp = Math.max(floorHp, this.hp - dealt);
    this.hitFlashTimer = 0.15;

    if (truthSolved && this.hp <= Math.round(this.maxHp * 0.12)) {
      this.enterChoiceClimax();
      return { dealt, critical, readyForChoice: true };
    }
    return { dealt, critical, readyForChoice: false };
  }

  public getHudState(): BossHudState {
    const titles: Record<1 | 2 | 3 | 4, string> = {
      1: 'Phase I — The Reflection',
      2: 'Phase II — The Forgotten',
      3: 'Phase III — The Truth',
      4: 'Phase IV — The Choice'
    };
    const hints: Record<1 | 2 | 3 | 4, string> = {
      1: 'He mirrors your movement & abilities! Expose with [1] Echo Sense III & jump dark waves!',
      2: 'Echoes of earlier bosses returned! Shatter them with [2] Pulse Break III & [3] Mindflare III!',
      3: 'Arena fracturing! Stay on central cross-bridges & align all 3 Truth Seals [E]!',
      4: 'The cycle pauses. Make your final choice.'
    };
    return {
      visible: this.mode === 'combat' || this.mode === 'choice',
      id: 'the_one_waiting',
      name: 'The One Who Was Waiting',
      title: titles[this.phase],
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      exposed: this.exposedTimer > 0,
      stunned: this.stunTimer > 0,
      weaknessHint: hints[this.phase],
      accentHex: this.phase === 4 ? '#ffffff' : this.phase === 3 ? '#5be3f0' : '#ff3c58',
      index: 6,
      total: 7
    };
  }

  public update(ctx: TheOneWaitingContext): void {
    const {
      dt,
      elapsed,
      playerPos,
      echoActive,
      resistActive,
      truthPuzzleSolved,
      onPlayerHit,
      onMirrorSfx,
      onPhaseTwo,
      onPhaseThree,
      onPhaseFourChoice
    } = ctx;

    this.shardHalo.rotation.y += dt * (this.phase >= 3 ? 3.8 : 2.0);

    if (this.mode === 'defeated' || this.mode === 'choice') {
      return;
    }

    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;

    if (this.mode === 'waiting') {
      // Motionless figure looking just like Dev at the north end of the corridor
      this.group.position.set(0, 0, -14.2);
      this.bodyPivot.rotation.y = Math.atan2(dx, dz);
      return;
    }

    // --- PHASE TRANSITIONS (4 PHASES!) ---
    if (this.phase === 1 && this.hp <= this.maxHp * 0.75) {
      this.phase = 2;
      this.spawnForgottenEchoes();
      onPhaseTwo();
    } else if (this.phase === 2 && this.hp <= this.maxHp * 0.45) {
      this.phase = 3;
      this.shatterEchoes();
      this.spawnMirrorWave(0x5be3f0);
      onPhaseThree();
    } else if (this.phase === 3 && truthPuzzleSolved && this.hp <= this.maxHp * 0.14) {
      this.enterChoiceClimax();
      onPhaseFourChoice();
      return;
    }

    this.exposedTimer = Math.max(0, this.exposedTimer - dt);
    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    this.beamHitCd = Math.max(0, this.beamHitCd - dt);

    if (this.hitFlashTimer > 0) {
      this.hoodieMat.emissive.set(0xffffff);
      this.hoodieMat.emissiveIntensity = 1.0;
    } else if (this.exposedTimer > 0 || echoActive) {
      this.hoodieMat.emissive.set(0x5be3f0);
      this.hoodieMat.emissiveIntensity = 0.9;
    } else {
      this.hoodieMat.emissive.set(0xd42c44);
      this.hoodieMat.emissiveIntensity = 0.55;
    }

    this.updateWaves(dt, playerPos, resistActive, onPlayerHit);
    this.updateEchoes(dt, playerPos, onPlayerHit);
    this.updateCracks(dt, playerPos, onPlayerHit, onMirrorSfx);

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.bodyPivot.rotation.z = Math.sin(elapsed * 24) * 0.14;
      return;
    }
    this.bodyPivot.rotation.z = 0;

    // Headmaster Echo Sweeping Laser
    if (this.beamTimer > 0) {
      this.beamTimer -= dt;
      this.laserBeam.visible = true;
      this.beamAngle += dt * (this.phase === 3 ? 1.65 : 1.25);
      this.bodyPivot.rotation.y = this.beamAngle;

      if (this.beamHitCd <= 0) {
        const dist = Math.hypot(dx, dz);
        if (dist < 17.0 && dist > 0.8) {
          const fx = Math.sin(this.beamAngle);
          const fz = Math.cos(this.beamAngle);
          if ((dx * fx + dz * fz) / dist > 0.985) {
            this.beamHitCd = 1.3;
            onMirrorSfx();
            onPlayerHit(24, 'Sliced by a mirrored surveillance beam! Sprint around it!');
          }
        }
      }
      if (this.beamTimer <= 0) this.laserBeam.visible = false;
      return;
    }

    // MOVEMENT BEHAVIOUR BY PHASE:
    if (this.phase === 1) {
      // Phase I — THE REFLECTION: Directly mirrors Dev's X & inverted Z across the pond!
      const mirrorX = THREE.MathUtils.clamp(-playerPos.x, -4.6, 4.6);
      const mirrorZ = THREE.MathUtils.clamp(-playerPos.z, -12.0, 12.0);
      this.position.x = THREE.MathUtils.lerp(this.position.x, mirrorX, dt * 2.4);
      this.position.z = THREE.MathUtils.lerp(this.position.z, mirrorZ, dt * 2.4);
    } else {
      // Phase II & III: Aggressive high-speed glide along safe cross-corridor
      const orbit = elapsed * (this.phase === 3 ? 0.72 : 0.52);
      this.position.x = THREE.MathUtils.lerp(this.position.x, Math.sin(orbit) * 4.5, dt * 1.8);
      this.position.z = THREE.MathUtils.lerp(this.position.z, Math.cos(orbit * 0.9) * 8.5, dt * 1.8);
    }
    this.group.position.set(this.position.x, 0.25 + Math.sin(elapsed * 3.0) * 0.18, this.position.z);
    this.bodyPivot.rotation.y = Math.atan2(dx, dz);

    // Attack cadence (10/10 intensity!)
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.attackTimer = this.phase === 3 ? 1.85 : this.phase === 2 ? 2.15 : 2.35;
      const pat = this.patternIdx % 4;
      this.patternIdx += 1;

      if (pat === 0) {
        onMirrorSfx();
        this.spawnMirrorWave(this.phase === 3 ? 0x5be3f0 : 0xff3c58);
      } else if (pat === 1) {
        onMirrorSfx();
        this.spawnVoidCrack(playerPos);
        if (this.phase >= 2) {
          this.spawnVoidCrack(new THREE.Vector3(playerPos.x + 2.5, 0, playerPos.z - 2.2));
        }
      } else if (pat === 2) {
        if (this.phase >= 2) {
          this.beamAngle = Math.atan2(dx, dz) - 0.65;
          this.beamTimer = this.phase === 3 ? 2.8 : 2.2;
        } else {
          this.spawnMirrorWave(0xff9e4f);
        }
      } else {
        if (this.phase === 2 && this.echoes.length < 2) {
          this.spawnForgottenEchoes();
        } else {
          onMirrorSfx();
          this.spawnMirrorWave(0xd49eff);
          this.spawnVoidCrack(playerPos);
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
    this.waves = [];
    this.echoes = [];
    this.cracks = [];
    this.laserBeam.visible = false;
  }

  private spawnMirrorWave(color: number): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.25, 42),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(this.position.x, 0.24, this.position.z);
    this.fxGroup.add(ring);
    this.waves.push({
      ring,
      origin: this.position.clone(),
      radius: 1.0,
      maxRadius: 21.0,
      hitPlayer: false
    });
  }

  private spawnVoidCrack(target: THREE.Vector3): void {
    const pos = new THREE.Vector3(
      THREE.MathUtils.clamp(target.x, -11, 11),
      0.08,
      THREE.MathUtils.clamp(target.z, -11, 11)
    );
    const g = new THREE.Group();
    g.position.copy(pos);
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.4, 28),
      new THREE.MeshBasicMaterial({ color: 0xff3c58, side: THREE.DoubleSide })
    );
    rim.rotation.x = -Math.PI / 2;
    g.add(rim);
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 28),
      new THREE.MeshBasicMaterial({ color: 0x090208, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.scale.set(0.05, 0.05, 1);
    g.add(fill);
    this.fxGroup.add(g);
    this.cracks.push({ group: g, fill, pos, age: 0, duration: 1.05, detonated: false });
  }

  private spawnForgottenEchoes(): void {
    this.shatterEchoes();
    [
      { x: -6.5, z: -3.5, color: 0xd8b46e, speed: 3.7, label: 'Echo of The Last Student & Warden' },
      { x: 6.5, z: -3.5, color: 0x4ea7c9, speed: 3.9, label: 'Echo of Drowned Professor & Puppet Master' }
    ].forEach((cfg) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 0.72,
        transparent: true,
        opacity: 0.8
      });
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.65, 8), mat);
      body.position.y = 0.95;
      g.add(body);
      const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mat);
      head.position.y = 1.9;
      g.add(head);
      const pos = new THREE.Vector3(cfg.x, 0, cfg.z);
      g.position.copy(pos);
      this.fxGroup.add(g);
      this.echoes.push({ group: g, pos, speed: cfg.speed, label: cfg.label, hitCooldown: 0.7 });
    });
  }

  private updateWaves(
    dt: number,
    playerPos: THREE.Vector3,
    resistActive: boolean,
    onPlayerHit: (dmg: number, msg: string) => void
  ): void {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.radius += dt * (this.phase === 3 ? 11.8 : 9.4);
      w.ring.scale.set(w.radius, w.radius, 1);
      (w.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - w.radius / w.maxRadius);

      if (!w.hitPlayer) {
        const d = Math.hypot(playerPos.x - w.origin.x, playerPos.z - w.origin.z);
        if (Math.abs(d - w.radius) < 1.0 && playerPos.y < 0.74) {
          w.hitPlayer = true;
          if (!resistActive) {
            onPlayerHit(24, 'Hit by mirrored shockwave! Jump [Space] or cast [4] Memory Resist III!');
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

  private updateEchoes(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void
  ): void {
    this.echoes.forEach((e) => {
      e.hitCooldown = Math.max(0, e.hitCooldown - dt);
      const dx = playerPos.x - e.pos.x;
      const dz = playerPos.z - e.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.95) {
        e.pos.x += (dx / dist) * e.speed * dt;
        e.pos.z += (dz / dist) * e.speed * dt;
        e.group.position.copy(e.pos);
        e.group.rotation.y = Math.atan2(dx, dz);
      }
      if (dist < 1.3 && e.hitCooldown <= 0) {
        e.hitCooldown = 1.6;
        onPlayerHit(22, `Struck by ${e.label}! Shatter with [2]/[3]!`);
      }
    });
  }

  private updateCracks(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void,
    onSfx: () => void
  ): void {
    for (let i = this.cracks.length - 1; i >= 0; i--) {
      const c = this.cracks[i];
      c.age += dt;
      const t = Math.min(1, c.age / c.duration);
      c.fill.scale.set(t, t, 1);
      if (c.age >= c.duration && !c.detonated) {
        c.detonated = true;
        onSfx();
        if (Math.hypot(playerPos.x - c.pos.x, playerPos.z - c.pos.z) <= 2.35) {
          onPlayerHit(24, 'Caught in a fractured mirror rift! Keep sprinting!');
        }
        disposeObject3D(c.group);
        this.fxGroup.remove(c.group);
        this.cracks.splice(i, 1);
      }
    }
  }
}
