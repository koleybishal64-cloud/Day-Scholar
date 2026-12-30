import * as THREE from 'three';
import { disposeObject3D } from '../core/disposeUtils';
import type { BossHudState, DetectionLevel } from '../types';

interface VoidHole {
  group: THREE.Group;
  fill: THREE.Mesh;
  pos: THREE.Vector3;
  age: number;
  duration: number;
  detonated: boolean;
}

interface CharacterCopy {
  group: THREE.Group;
  pos: THREE.Vector3;
  hitCooldown: number;
}

export interface MemoryEaterContext {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  echoActive: boolean;
  onPlayerHit: (damage: number, label: string) => void;
  onGlitchSfx: () => void;
  onShiftShelves: () => void;
  onEraseObjective: (erased: boolean) => void;
  onSpawnBeacons: () => void;
  onPhaseTwo: () => void;
}

export class MemoryEaterBoss {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0.6, -10.0);
  public hp = 365;
  public readonly maxHp = 365;
  public phase: 1 | 2 = 1;
  public mode: 'stalking' | 'combat' | 'defeated' = 'stalking';
  public detection: DetectionLevel = 'unseen';

  private readonly scene: THREE.Scene;
  private readonly fxGroup = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly pagesOrbit = new THREE.Group();
  private readonly bodyMat: THREE.MeshStandardMaterial;
  private readonly auraLight: THREE.PointLight;

  private patrolAngle = 0;
  private stalkHitCooldown = 0;
  private exposedTimer = 0;
  private stunTimer = 0;
  private hitFlashTimer = 0;
  private attackTimer = 1.9;
  private patternIdx = 0;
  private hidingInMemoryTimer = 0;
  private defeatAnim = 0;

  private holes: VoidHole[] = [];
  private copies: CharacterCopy[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0x221638,
      emissive: 0x6236a8,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.2,
      roughness: 0.4
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe6c4ff });

    // Gaunt hovering memory wraith surrounded by torn orbiting pages
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.3, 10), this.bodyMat);
    robe.position.y = 1.35;
    this.bodyPivot.add(robe);

    const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), this.bodyMat);
    head.position.set(0, 2.65, 0);
    this.bodyPivot.add(head);

    [-0.1, 0.1].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.03), eyeMat);
      eye.position.set(ex, 2.68, 0.3);
      this.bodyPivot.add(eye);
    });

    const pageMat = new THREE.MeshBasicMaterial({ color: 0xe6d4ff, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const page = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.48), pageMat);
      page.position.set(Math.cos(a) * 1.4, 1.55 + Math.sin(i * 2) * 0.4, Math.sin(a) * 1.4);
      page.rotation.y = -a;
      this.pagesOrbit.add(page);
    }
    this.bodyPivot.add(this.pagesOrbit);

    this.auraLight = new THREE.PointLight(0x9d74e6, 4.5, 16, 1.4);
    this.auraLight.position.set(0, 2.1, 0);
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
    this.position.set(0, 0.6, -8.5);
    this.group.position.copy(this.position);
    this.exposedTimer = 0;
    this.stunTimer = 0;
    this.hidingInMemoryTimer = 0;
    this.attackTimer = 1.8;
    this.patternIdx = 0;
    this.bodyMat.opacity = 0.92;
  }

  public setAlreadyDefeated(): void {
    this.mode = 'defeated';
    this.group.visible = false;
  }

  public expose(duration: number): void {
    this.exposedTimer = Math.max(this.exposedTimer, duration);
    this.hidingInMemoryTimer = 0;
  }

  public stun(duration: number): void {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.hidingInMemoryTimer = 0;
  }

  public shatterCopies(): number {
    const n = this.copies.length;
    this.copies.forEach((c) => {
      disposeObject3D(c.group);
      this.fxGroup.remove(c.group);
    });
    this.copies = [];
    return n;
  }

  public takeDamage(baseAmount: number, bypassExposure = false): {
    dealt: number;
    critical: boolean;
    justDefeated: boolean;
  } {
    if (this.mode !== 'combat') return { dealt: 0, critical: false, justDefeated: false };
    const critical = bypassExposure || this.exposedTimer > 0 || this.stunTimer > 0;
    const reduced = this.hidingInMemoryTimer > 0 && !critical ? 0.35 : 0.75;
    const dealt = Math.round(critical ? baseAmount * 1.9 : baseAmount * reduced);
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
    return {
      visible: this.mode === 'combat',
      id: 'memory_eater',
      name: 'The Memory Eater',
      title: this.phase === 2 ? 'Total Amnesia' : 'Infinite Library of Memories',
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      exposed: this.exposedTimer > 0,
      stunned: this.stunTimer > 0,
      weaknessHint:
        this.hidingInMemoryTimer > 0
          ? 'HIDING IN MEMORY! Cast [1] Echo Sense II to expose it!'
          : 'Ignite True Memory Beacons [E] & use [3] Mindflare II on copies!',
      accentHex: this.phase === 2 ? '#c47cff' : '#9d74e6',
      index: 4,
      total: 7
    };
  }

  public update(ctx: MemoryEaterContext): void {
    const {
      dt,
      elapsed,
      playerPos,
      echoActive,
      onPlayerHit,
      onGlitchSfx,
      onShiftShelves,
      onEraseObjective,
      onSpawnBeacons,
      onPhaseTwo
    } = ctx;

    this.pagesOrbit.rotation.y += dt * (this.phase === 2 ? 3.2 : 1.7);

    if (this.mode === 'defeated') {
      if (this.group.visible) {
        this.defeatAnim += dt;
        this.group.position.y = Math.max(-2.5, 0.6 - this.defeatAnim * 1.0);
        this.auraLight.intensity = Math.max(0, 8 * (1 - this.defeatAnim * 0.5));
        if (this.defeatAnim > 2.4) this.group.visible = false;
      }
      return;
    }

    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    // --- PRE-FIGHT INVISIBLE PHASING STALKER ---
    if (this.mode === 'stalking') {
      this.stalkHitCooldown = Math.max(0, this.stalkHitCooldown - dt);
      this.patrolAngle += dt * 0.38;
      this.position.set(Math.cos(this.patrolAngle) * 10.5, 0.5, Math.sin(this.patrolAngle) * 10.5);
      this.group.position.copy(this.position);
      this.bodyPivot.rotation.y = Math.atan2(dx, dz);

      // Nearly invisible unless Echo Sense II is active!
      this.bodyMat.opacity = echoActive ? 0.94 : 0.14;
      this.bodyMat.emissive.set(echoActive ? 0x5be3f0 : 0x6236a8);
      this.auraLight.intensity = echoActive ? 11 : 1.5;
      this.detection = dist < 7.5 ? 'caution' : 'unseen';

      if (dist < 1.85 && this.stalkHitCooldown <= 0) {
        this.stalkHitCooldown = 2.4;
        onGlitchSfx();
        onPlayerHit(22, 'The Memory Eater brushed past you! Track it with [1] Echo Sense II!');
      }
      return;
    }

    // --- ACTIVE BOSS COMBAT ---
    if (this.phase === 1 && this.hp <= this.maxHp * 0.55) {
      this.phase = 2;
      onShiftShelves();
      onSpawnBeacons();
      this.spawnCharacterCopies();
      onPhaseTwo();
    }

    this.exposedTimer = Math.max(0, this.exposedTimer - dt);
    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    this.hidingInMemoryTimer = Math.max(0, this.hidingInMemoryTimer - dt);

    const hiddenNow = this.hidingInMemoryTimer > 0 && !echoActive && this.exposedTimer <= 0;
    this.bodyMat.opacity = hiddenNow ? 0.16 : 0.94;

    if (this.hitFlashTimer > 0) {
      this.bodyMat.emissive.set(0xffffff);
      this.bodyMat.emissiveIntensity = 0.9;
    } else if (this.exposedTimer > 0 || echoActive) {
      this.bodyMat.emissive.set(0x5be3f0);
      this.bodyMat.emissiveIntensity = 0.85;
    } else {
      this.bodyMat.emissive.set(0x6236a8);
      this.bodyMat.emissiveIntensity = 0.65;
    }

    this.updateHoles(dt, playerPos, onPlayerHit, onGlitchSfx);
    this.updateCopies(dt, playerPos, onPlayerHit, onGlitchSfx);

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.bodyPivot.rotation.z = Math.sin(elapsed * 24) * 0.14;
      return;
    }
    this.bodyPivot.rotation.z = 0;

    // Glide eerily around arena
    const orbit = elapsed * (this.phase === 2 ? 0.62 : 0.4);
    this.position.x = THREE.MathUtils.lerp(this.position.x, Math.sin(orbit) * 8.5, dt * 1.4);
    this.position.z = THREE.MathUtils.lerp(this.position.z, Math.cos(orbit * 0.85) * 8.5, dt * 1.4);
    this.group.position.set(this.position.x, 0.7 + Math.sin(elapsed * 2.5) * 0.25, this.position.z);
    this.bodyPivot.rotation.y = Math.atan2(dx, dz);

    // Attack Cycle: Void Holes -> Erase Objective + Hide -> Shift Shelves -> Character Copies
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.attackTimer = this.phase === 2 ? 2.2 : 2.9;
      const pat = this.patternIdx % 4;
      this.patternIdx += 1;

      if (pat === 0) {
        onGlitchSfx();
        this.spawnVoidHole(playerPos);
        if (this.phase === 2) {
          this.spawnVoidHole(new THREE.Vector3(playerPos.x + 2.8, 0, playerPos.z - 2.0));
        }
      } else if (pat === 1) {
        onGlitchSfx();
        this.hidingInMemoryTimer = 4.8;
        onEraseObjective(true);
      } else if (pat === 2) {
        onShiftShelves();
        onSpawnBeacons();
        this.spawnVoidHole(playerPos);
      } else {
        if (this.copies.length === 0) {
          onGlitchSfx();
          this.spawnCharacterCopies();
        } else {
          this.spawnVoidHole(playerPos);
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
    this.holes = [];
    this.copies = [];
  }

  private spawnVoidHole(target: THREE.Vector3): void {
    const pos = new THREE.Vector3(
      THREE.MathUtils.clamp(target.x, -12.5, 12.5),
      0.08,
      THREE.MathUtils.clamp(target.z, -12.5, 12.5)
    );
    const g = new THREE.Group();
    g.position.copy(pos);
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(2.3, 2.6, 30),
      new THREE.MeshBasicMaterial({ color: 0xb87cff, side: THREE.DoubleSide })
    );
    rim.rotation.x = -Math.PI / 2;
    g.add(rim);
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(2.4, 30),
      new THREE.MeshBasicMaterial({ color: 0x05020a, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.scale.set(0.05, 0.05, 1);
    g.add(fill);
    this.fxGroup.add(g);
    this.holes.push({ group: g, fill, pos, age: 0, duration: 1.15, detonated: false });
  }

  private spawnCharacterCopies(): void {
    this.shatterCopies();
    [
      { x: -7.5, z: -3.0, color: 0x3b4d6e }, // Phantom Aria
      { x: 7.5, z: -3.0, color: 0x8f3f4f } // Phantom Shetal
    ].forEach((cfg) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: 0x7a48c4,
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.72
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.15, 0.26), mat);
      body.position.y = 0.95;
      g.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.28, 0.25), mat);
      head.position.y = 1.72;
      g.add(head);
      const pos = new THREE.Vector3(cfg.x, 0, cfg.z);
      g.position.copy(pos);
      this.fxGroup.add(g);
      this.copies.push({ group: g, pos, hitCooldown: 0.7 });
    });
  }

  private updateHoles(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void,
    onSfx: () => void
  ): void {
    for (let i = this.holes.length - 1; i >= 0; i--) {
      const h = this.holes[i];
      h.age += dt;
      const t = Math.min(1, h.age / h.duration);
      h.fill.scale.set(t, t, 1);
      if (h.age >= h.duration && !h.detonated) {
        h.detonated = true;
        onSfx();
        if (Math.hypot(playerPos.x - h.pos.x, playerPos.z - h.pos.z) <= 2.55) {
          onPlayerHit(22, 'Fell into an erased floor void! Sprint out of violet cracks!');
        }
        disposeObject3D(h.group);
        this.fxGroup.remove(h.group);
        this.holes.splice(i, 1);
      }
    }
  }

  private updateCopies(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void,
    onSfx: () => void
  ): void {
    this.copies.forEach((c) => {
      c.hitCooldown = Math.max(0, c.hitCooldown - dt);
      const dx = playerPos.x - c.pos.x;
      const dz = playerPos.z - c.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.0) {
        c.pos.x += (dx / dist) * 3.35 * dt;
        c.pos.z += (dz / dist) * 3.35 * dt;
        c.group.position.copy(c.pos);
        c.group.rotation.y = Math.atan2(dx, dz);
      }
      if (dist < 1.25 && c.hitCooldown <= 0) {
        c.hitCooldown = 1.65;
        onSfx();
        onPlayerHit(17, 'Struck by a false memory copy! Shatter with [3] Mindflare II!');
      }
    });
  }
}
