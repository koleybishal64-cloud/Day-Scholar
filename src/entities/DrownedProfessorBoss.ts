import * as THREE from 'three';
import { disposeObject3D } from '../core/disposeUtils';
import type { BossHudState } from '../types';

interface WaterWave {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  hitPlayer: boolean;
}

interface GrabRing {
  group: THREE.Group;
  fill: THREE.Mesh;
  pos: THREE.Vector3;
  age: number;
  duration: number;
  detonated: boolean;
}

interface WaterClone {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  hp: number;
}

export interface DrownedProfContext {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  playerGrounded: boolean;
  playerInWater: boolean;
  waterElectrified: boolean;
  onPlayerHit: (damage: number, label: string) => void;
  onWaterSurgeSfx: () => void;
  onElectricZapSfx: () => void;
  onFloodCommand: (level: number) => void;
  onElectrifyWater: (duration: number) => void;
  onOpenDrainValve: () => void;
  onPhaseTwo: () => void;
}

export class DrownedProfessorBoss {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 1.5, -11.5);
  public hp = 295;
  public readonly maxHp = 295;
  public phase: 1 | 2 = 1;
  public mode: 'tank' | 'combat' | 'defeated' = 'tank';

  private readonly scene: THREE.Scene;
  private readonly fxGroup = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly coatMat: THREE.MeshStandardMaterial;
  private readonly auraLight: THREE.PointLight;
  private readonly coilsGroup = new THREE.Group();

  private exposedTimer = 0;
  private stunTimer = 0;
  private hitFlashTimer = 0;
  private attackTimer = 2.0;
  private patternIdx = 0;
  private shockTick = 0;
  private defeatAnim = 0;

  private waves: WaterWave[] = [];
  private grabs: GrabRing[] = [];
  private clones: WaterClone[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.coatMat = new THREE.MeshStandardMaterial({
      color: 0x9ab8be,
      emissive: 0x164a56,
      emissiveIntensity: 0.45,
      roughness: 0.55
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a282e, roughness: 0.85 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x6ef0ff });

    // Tattered lab coat + floating professor silhouette
    const coat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.38, 0.4), this.coatMat);
    coat.position.y = 1.25;
    this.bodyPivot.add(coat);

    const lower = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.2, 10), darkMat);
    lower.position.y = 0.6;
    this.bodyPivot.add(lower);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.3), this.coatMat);
    head.position.set(0, 2.12, 0.05);
    this.bodyPivot.add(head);

    // Cracked glowing spectacles
    [-0.08, 0.08].forEach((ex) => {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.03), eyeMat);
      lens.position.set(ex, 2.14, 0.21);
      this.bodyPivot.add(lens);
    });

    // Orbiting neural memory coils around shoulders
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const coil = new THREE.Mesh(
        new THREE.TorusGeometry(0.22, 0.04, 6, 14),
        new THREE.MeshBasicMaterial({ color: 0x5be3f0 })
      );
      coil.position.set(Math.cos(a) * 1.15, 1.65, Math.sin(a) * 1.15);
      this.coilsGroup.add(coil);
    }
    this.bodyPivot.add(this.coilsGroup);

    this.auraLight = new THREE.PointLight(0x5be3f0, 8.5, 16, 1.4);
    this.auraLight.position.set(0, 2.0, 0.5);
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
    this.position.set(0, 0.5, -5.2);
    this.group.position.copy(this.position);
    this.exposedTimer = 0;
    this.stunTimer = 0;
    this.attackTimer = 1.8;
    this.patternIdx = 0;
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
  }

  public shatterClones(): number {
    const count = this.clones.length;
    this.clones.forEach((c) => {
      disposeObject3D(c.mesh);
      this.fxGroup.remove(c.mesh);
    });
    this.clones = [];
    return count;
  }

  public takeDamage(baseAmount: number, bypassExposure = false): {
    dealt: number;
    critical: boolean;
    justDefeated: boolean;
  } {
    if (this.mode !== 'combat') return { dealt: 0, critical: false, justDefeated: false };
    const critical = bypassExposure || this.exposedTimer > 0 || this.stunTimer > 0;
    const dealt = Math.round(critical ? baseAmount * 1.9 : baseAmount * 0.72);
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
      id: 'drowned_professor',
      name: 'The Drowned Professor',
      title: this.phase === 2 ? 'Submerged Consciousness' : 'Flooded Science Laboratory',
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      exposed: this.exposedTimer > 0,
      stunned: this.stunTimer > 0,
      weaknessHint:
        this.clones.length > 0
          ? 'WATER CLONES! [1] Echo Sense / [3] Mindflare to shatter clones!'
          : 'Drain Water [E] (West) → Overload Machine [E] (North) or use [1]–[4]!',
      accentHex: this.phase === 2 ? '#6ef0ff' : '#4ea7c9',
      index: 2,
      total: 7
    };
  }

  public update(ctx: DrownedProfContext): void {
    const {
      dt,
      elapsed,
      playerPos,
      playerGrounded,
      playerInWater,
      waterElectrified,
      onPlayerHit,
      onWaterSurgeSfx,
      onElectricZapSfx,
      onFloodCommand,
      onElectrifyWater,
      onOpenDrainValve,
      onPhaseTwo
    } = ctx;

    this.coilsGroup.rotation.y += dt * 1.8;

    if (this.mode === 'tank') {
      // Floating eerily behind the glass cylinder watching Dev!
      this.group.position.set(0, 1.45 + Math.sin(elapsed * 1.6) * 0.22, -11.5);
      this.bodyPivot.rotation.y = Math.atan2(playerPos.x, playerPos.z + 11.5);
      return;
    }

    if (this.mode === 'defeated') {
      if (this.group.visible) {
        this.defeatAnim += dt;
        this.group.position.y = Math.max(-2.6, 0.5 - this.defeatAnim * 1.1);
        this.auraLight.intensity = Math.max(0, 8 * (1 - this.defeatAnim * 0.5));
        if (this.defeatAnim > 2.4) this.group.visible = false;
      }
      return;
    }

    if (this.phase === 1 && this.hp <= this.maxHp * 0.55) {
      this.phase = 2;
      this.spawnWaterClones();
      onPhaseTwo();
    }

    this.exposedTimer = Math.max(0, this.exposedTimer - dt);
    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);

    // Shock player if wading in electrified water!
    if (waterElectrified && playerInWater) {
      this.shockTick -= dt;
      if (this.shockTick <= 0) {
        this.shockTick = 0.85;
        onElectricZapSfx();
        onPlayerHit(15, 'Electrified water! Climb onto a dry steel platform!');
      }
    } else {
      this.shockTick = 0.25;
    }

    // Visual aura state
    if (this.hitFlashTimer > 0) {
      this.coatMat.emissive.set(0xffffff);
      this.coatMat.emissiveIntensity = 0.9;
    } else if (this.exposedTimer > 0) {
      this.coatMat.emissive.set(0xf6cf74);
      this.coatMat.emissiveIntensity = 0.8;
    } else {
      this.coatMat.emissive.set(0x165a6a);
      this.coatMat.emissiveIntensity = 0.5;
    }

    this.updateWaves(dt, playerPos, playerGrounded, onPlayerHit);
    this.updateGrabs(dt, playerPos, onPlayerHit, onWaterSurgeSfx);
    this.updateClones(dt, elapsed, playerPos);

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.bodyPivot.rotation.z = Math.sin(elapsed * 24) * 0.14;
      return;
    }
    this.bodyPivot.rotation.z = 0;

    // Glide around central flooded zone keeping distance
    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const angle = elapsed * (this.phase === 2 ? 0.65 : 0.42);
    const targetX = Math.sin(angle) * 5.8;
    const targetZ = -3.8 + Math.cos(angle * 0.8) * 3.4;
    this.position.x = THREE.MathUtils.lerp(this.position.x, targetX, dt * 1.4);
    this.position.z = THREE.MathUtils.lerp(this.position.z, targetZ, dt * 1.4);
    this.group.position.set(this.position.x, 0.5 + Math.sin(elapsed * 2.5) * 0.2, this.position.z);
    this.bodyPivot.rotation.y = Math.atan2(dx, dz);

    // Attack Cycle: Water Wave -> Underwater Grab -> Flood + Electrify (opens Drain Valve!) -> Clones
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.attackTimer = this.phase === 2 ? 2.4 : 3.1;
      const pat = this.patternIdx % 4;
      this.patternIdx += 1;

      if (pat === 0) {
        onWaterSurgeSfx();
        this.spawnWave(playerPos);
      } else if (pat === 1) {
        onWaterSurgeSfx();
        this.spawnGrabRing(playerPos);
      } else if (pat === 2) {
        onWaterSurgeSfx();
        onElectricZapSfx();
        onFloodCommand(0.68);
        onElectrifyWater(3.8);
        onOpenDrainValve();
      } else {
        if (this.phase === 2 && this.clones.length === 0) {
          onWaterSurgeSfx();
          this.spawnWaterClones();
        } else {
          onWaterSurgeSfx();
          this.spawnWave(playerPos);
          this.spawnGrabRing(playerPos);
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
    this.grabs = [];
    this.clones = [];
  }

  private spawnWave(target: THREE.Vector3): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.9, 0.65),
      new THREE.MeshBasicMaterial({
        color: 0x5be3f0,
        transparent: true,
        opacity: 0.72
      })
    );
    const start = new THREE.Vector3(this.position.x, 0.6, this.position.z);
    const dir = new THREE.Vector3(target.x - start.x, 0, target.z - start.z).normalize();
    mesh.position.copy(start);
    mesh.rotation.y = Math.atan2(dir.x, dir.z);
    this.fxGroup.add(mesh);
    this.waves.push({
      mesh,
      pos: start,
      vel: dir.multiplyScalar(this.phase === 2 ? 10.2 : 7.8),
      age: 0,
      hitPlayer: false
    });
  }

  private spawnGrabRing(target: THREE.Vector3): void {
    const pos = new THREE.Vector3(
      THREE.MathUtils.clamp(target.x, -11.5, 11.5),
      0.56,
      THREE.MathUtils.clamp(target.z, -10.5, 10.5)
    );
    const g = new THREE.Group();
    g.position.copy(pos);
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.35, 28),
      new THREE.MeshBasicMaterial({ color: 0x6ef0ff, side: THREE.DoubleSide })
    );
    rim.rotation.x = -Math.PI / 2;
    g.add(rim);

    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 28),
      new THREE.MeshBasicMaterial({
        color: 0x4ea7c9,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.28
      })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.scale.set(0.05, 0.05, 1);
    g.add(fill);

    this.fxGroup.add(g);
    this.grabs.push({ group: g, fill, pos, age: 0, duration: 1.05, detonated: false });
  }

  private spawnWaterClones(): void {
    this.shatterClones();
    [
      new THREE.Vector3(-5.8, 0.5, -1.5),
      new THREE.Vector3(5.8, 0.5, -1.5)
    ].forEach((p) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: 0x5be3f0,
        transparent: true,
        opacity: 0.5
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.5, 0.36), mat);
      body.position.y = 1.1;
      g.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.28), mat);
      head.position.y = 2.02;
      g.add(head);
      g.position.copy(p);
      this.fxGroup.add(g);
      this.clones.push({ mesh: g, pos: p, hp: 1 });
    });
  }

  private updateWaves(
    dt: number,
    playerPos: THREE.Vector3,
    playerGrounded: boolean,
    onPlayerHit: (dmg: number, msg: string) => void
  ): void {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.age += dt;
      w.pos.addScaledVector(w.vel, dt);
      w.mesh.position.copy(w.pos);

      if (!w.hitPlayer && playerGrounded && playerPos.y < 0.45) {
        if (Math.hypot(playerPos.x - w.pos.x, playerPos.z - w.pos.z) < 2.15) {
          w.hitPlayer = true;
          onPlayerHit(18, 'Hit by tidal wave! Jump [Space] or climb onto a dry platform!');
        }
      }

      if (w.age > 2.6 || Math.abs(w.pos.x) > 13.5 || Math.abs(w.pos.z) > 13.5) {
        disposeObject3D(w.mesh);
        this.fxGroup.remove(w.mesh);
        this.waves.splice(i, 1);
      }
    }
  }

  private updateGrabs(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void,
    onSfx: () => void
  ): void {
    for (let i = this.grabs.length - 1; i >= 0; i--) {
      const g = this.grabs[i];
      g.age += dt;
      const t = Math.min(1, g.age / g.duration);
      g.fill.scale.set(t, t, 1);
      if (g.age >= g.duration && !g.detonated) {
        g.detonated = true;
        onSfx();
        if (Math.hypot(playerPos.x - g.pos.x, playerPos.z - g.pos.z) <= 2.3) {
          onPlayerHit(20, 'Grabbed from underwater! Sprint out of bubbling rings!');
        }
        disposeObject3D(g.group);
        this.fxGroup.remove(g.group);
        this.grabs.splice(i, 1);
      }
    }
  }

  private updateClones(dt: number, elapsed: number, playerPos: THREE.Vector3): void {
    this.clones.forEach((c, idx) => {
      c.mesh.position.y = 0.5 + Math.sin(elapsed * 3.5 + idx * 2) * 0.18;
      c.mesh.rotation.y = Math.atan2(playerPos.x - c.pos.x, playerPos.z - c.pos.z);
      void dt;
    });
  }
}
