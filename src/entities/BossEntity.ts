import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import type { BossDefinition } from '../data/bossData';
import type { BossHudState } from '../types';

interface Shockwave {
  mesh: THREE.Mesh;
  radius: number;
  maxRadius: number;
  speed: number;
  hitPlayer: boolean;
}

interface Projectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
}

interface WarningZone {
  group: THREE.Group;
  fill: THREE.Mesh;
  pos: THREE.Vector3;
  radius: number;
  age: number;
  duration: number;
  detonated: boolean;
}

export interface BossUpdateContext {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  playerGrounded: boolean;
  collision: CollisionWorld;
  onPlayerHit: (damage: number, label: string) => void;
  onBossAttackSfx: () => void;
  onPhaseTwo: () => void;
}

export class BossEntity {
  public readonly group = new THREE.Group();
  public readonly def: BossDefinition;
  public hp: number;
  public phase: 1 | 2 = 1;
  public defeated = false;
  public position = new THREE.Vector3(0, 0, -7.2);
  public yaw = 0;

  private readonly scene: THREE.Scene;
  private readonly fxGroup = new THREE.Group();
  private bodyPivot = new THREE.Group();
  private orbitGroup = new THREE.Group();
  private auraLight: THREE.PointLight;
  private exposedTimer = 0;
  private stunTimer = 0;
  private hitFlashTimer = 0;
  private attackTimer = 1.6;
  private dashTimer = 0;
  private dashDir = new THREE.Vector3();
  private patternCursor = 0;
  private defeatAnim = 0;

  private shockwaves: Shockwave[] = [];
  private projectiles: Projectile[] = [];
  private zones: WarningZone[] = [];
  private bodyMat: THREE.MeshStandardMaterial;
  private accentMat: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene, def: BossDefinition) {
    this.scene = scene;
    this.def = def;
    this.hp = def.maxHp;

    this.bodyMat = new THREE.MeshStandardMaterial({
      color: def.primaryColor,
      roughness: 0.65,
      metalness: 0.25
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: def.accentColor,
      emissive: def.accentColor,
      emissiveIntensity: 1.4,
      roughness: 0.35
    });

    this.auraLight = new THREE.PointLight(def.accentColor, 9, 18, 1.4);
    this.auraLight.position.set(0, 2.2, 0.5);
    this.bodyPivot.add(this.auraLight);

    this.buildSilhouette();
    this.group.add(this.bodyPivot);
    this.bodyPivot.add(this.orbitGroup);
    this.group.scale.setScalar(def.scale);
    this.group.position.copy(this.position);

    scene.add(this.group);
    scene.add(this.fxGroup);
  }

  public isExposed(): boolean {
    return this.exposedTimer > 0;
  }

  public isStunned(): boolean {
    return this.stunTimer > 0;
  }

  public expose(duration: number): void {
    this.exposedTimer = Math.max(this.exposedTimer, duration);
  }

  public stun(duration: number): void {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.dashTimer = 0;
  }

  public takeDamage(baseAmount: number): { dealt: number; critical: boolean; justDefeated: boolean } {
    if (this.defeated) return { dealt: 0, critical: false, justDefeated: false };
    const critical = this.exposedTimer > 0 || this.stunTimer > 0;
    const dealt = Math.round(critical ? baseAmount * 1.85 : baseAmount);
    this.hp = Math.max(0, this.hp - dealt);
    this.hitFlashTimer = 0.16;

    if (this.hp <= 0) {
      this.defeated = true;
      this.clearProjectiles();
      return { dealt, critical, justDefeated: true };
    }
    return { dealt, critical, justDefeated: false };
  }

  public getHudState(index: number, total: number): BossHudState {
    return {
      visible: !this.defeated,
      id: this.def.id,
      name: this.def.name,
      title: this.def.title,
      hp: this.hp,
      maxHp: this.def.maxHp,
      phase: this.phase,
      exposed: this.exposedTimer > 0,
      stunned: this.stunTimer > 0,
      weaknessHint: this.def.weaknessHint,
      accentHex: this.def.accentHex,
      index,
      total
    };
  }

  public update(ctx: BossUpdateContext): void {
    const { dt, elapsed, playerPos, playerGrounded, collision, onPlayerHit, onBossAttackSfx, onPhaseTwo } = ctx;

    if (this.defeated) {
      this.defeatAnim += dt;
      this.group.position.y = Math.max(-3.2, -this.defeatAnim * 1.4);
      this.group.rotation.y += dt * 4.5;
      this.group.scale.setScalar(Math.max(0.01, this.def.scale * (1 - this.defeatAnim * 0.6)));
      this.auraLight.intensity = Math.max(0, 9 * (1 - this.defeatAnim));
      return;
    }

    // Trigger Phase 2 at 50% HP
    if (this.phase === 1 && this.hp <= this.def.maxHp * 0.5) {
      this.phase = 2;
      this.spawnShockwave();
      onPhaseTwo();
    }

    this.exposedTimer = Math.max(0, this.exposedTimer - dt);
    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    this.orbitGroup.rotation.y += dt * (this.phase === 2 ? 2.8 : 1.5);

    // Visual state feedback
    if (this.hitFlashTimer > 0) {
      this.bodyMat.emissive.set(0xffffff);
      this.bodyMat.emissiveIntensity = 0.85;
    } else if (this.exposedTimer > 0) {
      this.bodyMat.emissive.set(0x5be3f0);
      this.bodyMat.emissiveIntensity = 0.55;
    } else if (this.phase === 2) {
      this.bodyMat.emissive.set(0x9b1822);
      this.bodyMat.emissiveIntensity = 0.35 + Math.sin(elapsed * 8) * 0.15;
    } else {
      this.bodyMat.emissive.set(0x000000);
      this.bodyMat.emissiveIntensity = 0;
    }

    this.auraLight.color.set(
      this.exposedTimer > 0 ? 0x5be3f0 : this.phase === 2 ? 0xff3b3b : this.def.accentColor
    );

    // Always update active telegraphed attacks even if stunned
    this.updateShockwaves(dt, playerPos, playerGrounded, onPlayerHit);
    this.updateProjectiles(dt, playerPos, collision, onPlayerHit);
    this.updateZones(dt, playerPos, onPlayerHit);

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.bodyPivot.rotation.z = Math.sin(elapsed * 26) * 0.12;
      return;
    }
    this.bodyPivot.rotation.z = 0;

    // Movement / Hover / Dash
    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    this.yaw = Math.atan2(dx, dz);
    this.bodyPivot.rotation.y = this.yaw;

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      const dashSpeed = this.phase === 2 ? 12.2 : 9.6;
      const res = collision.resolveCircleXZ(
        this.position.x + this.dashDir.x * dashSpeed * dt,
        0,
        this.position.z + this.dashDir.z * dashSpeed * dt,
        0.7,
        2.6
      );
      this.position.x = THREE.MathUtils.clamp(res.x, -11, 11);
      this.position.z = THREE.MathUtils.clamp(res.z, -10, 10);

      if (dist < 1.65) {
        this.dashTimer = 0;
        onPlayerHit(this.phase === 2 ? 22 : 16, `${this.def.name} lunge!`);
      }
    } else if (dist > 4.2) {
      const moveSpeed = this.def.speed * (this.phase === 2 ? 1.25 : 1.0);
      const res = collision.resolveCircleXZ(
        this.position.x + (dx / Math.max(0.01, dist)) * moveSpeed * dt,
        0,
        this.position.z + (dz / Math.max(0.01, dist)) * moveSpeed * dt,
        0.7,
        2.6
      );
      this.position.x = THREE.MathUtils.clamp(res.x, -11, 11);
      this.position.z = THREE.MathUtils.clamp(res.z, -10, 10);
    }

    // Float slightly for ethereal bosses
    const floatBoss =
      this.def.id === 'sheela_mask' ||
      this.def.id === 'mirror_bride' ||
      this.def.id === 'prakash_whisperer' ||
      this.def.id === 'principal';
    this.group.position.set(
      this.position.x,
      floatBoss ? 0.55 + Math.sin(elapsed * 2.6) * 0.22 : Math.abs(Math.sin(elapsed * 3.0)) * 0.08,
      this.position.z
    );

    // Attack cadence
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      const interval = this.def.attackInterval * (this.phase === 2 ? 0.72 : 1.0);
      this.attackTimer = interval;

      const pat = this.def.patterns[this.patternCursor % this.def.patterns.length];
      this.patternCursor += 1;
      onBossAttackSfx();

      if (pat === 'ring') {
        this.spawnShockwave();
      } else if (pat === 'orb') {
        this.spawnProjectile(playerPos);
        if (this.phase === 2) {
          this.spawnProjectile(playerPos, 0.28);
          this.spawnProjectile(playerPos, -0.28);
        }
      } else if (pat === 'zone') {
        this.spawnWarningZone(playerPos);
        if (this.phase === 2) {
          this.spawnWarningZone(
            new THREE.Vector3(playerPos.x + (Math.random() - 0.5) * 4, 0, playerPos.z + (Math.random() - 0.5) * 4)
          );
        }
      } else if (pat === 'dash') {
        this.dashDir.set(dx, 0, dz).normalize();
        this.dashTimer = 0.55;
      }
    }
  }

  public dispose(): void {
    this.clearProjectiles();
    this.scene.remove(this.group);
    this.scene.remove(this.fxGroup);
    disposeObject3D(this.group);
    disposeObject3D(this.fxGroup);
  }

  private clearProjectiles(): void {
    while (this.fxGroup.children.length > 0) {
      const child = this.fxGroup.children[0];
      disposeObject3D(child);
      this.fxGroup.remove(child);
    }
    this.shockwaves = [];
    this.projectiles = [];
    this.zones = [];
  }

  private spawnShockwave(): void {
    const geo = new THREE.RingGeometry(0.6, 1.0, 44);
    const mat = new THREE.MeshBasicMaterial({
      color: this.phase === 2 ? 0xff4242 : this.def.accentColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(this.position.x, 0.22, this.position.z);
    this.fxGroup.add(mesh);
    this.shockwaves.push({
      mesh,
      radius: 0.9,
      maxRadius: 18,
      speed: this.phase === 2 ? 7.8 : 6.0,
      hitPlayer: false
    });
  }

  private spawnProjectile(target: THREE.Vector3, angleOffset = 0): void {
    const mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.32, 1),
      new THREE.MeshBasicMaterial({ color: this.phase === 2 ? 0xff4455 : this.def.accentColor })
    );
    const start = new THREE.Vector3(this.position.x, 1.55, this.position.z);
    mesh.position.copy(start);
    const dir = new THREE.Vector3(target.x - start.x, 0, target.z - start.z).normalize();
    if (angleOffset !== 0) {
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), angleOffset);
    }
    this.fxGroup.add(mesh);
    this.projectiles.push({
      mesh,
      pos: start,
      vel: dir.multiplyScalar(this.phase === 2 ? 9.4 : 7.2),
      age: 0
    });
  }

  private spawnWarningZone(target: THREE.Vector3): void {
    const pos = new THREE.Vector3(
      THREE.MathUtils.clamp(target.x, -10.5, 10.5),
      0.09,
      THREE.MathUtils.clamp(target.z, -9.5, 9.5)
    );
    const group = new THREE.Group();
    group.position.copy(pos);
    const radius = 2.65;

    const rim = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.14, radius, 32),
      new THREE.MeshBasicMaterial({
        color: this.phase === 2 ? 0xff3b3b : this.def.accentColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92
      })
    );
    rim.rotation.x = -Math.PI / 2;
    group.add(rim);

    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 32),
      new THREE.MeshBasicMaterial({
        color: 0xff3b3b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.22
      })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.scale.set(0.05, 0.05, 1);
    group.add(fill);

    this.fxGroup.add(group);
    this.zones.push({
      group,
      fill,
      pos,
      radius,
      age: 0,
      duration: this.phase === 2 ? 1.05 : 1.35,
      detonated: false
    });
  }

  private updateShockwaves(
    dt: number,
    playerPos: THREE.Vector3,
    playerGrounded: boolean,
    onPlayerHit: (damage: number, label: string) => void
  ): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.radius += s.speed * dt;
      s.mesh.scale.set(s.radius, s.radius, 1);
      const t = s.radius / s.maxRadius;
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.9);

      if (!s.hitPlayer && playerGrounded) {
        const d = Math.hypot(playerPos.x - s.mesh.position.x, playerPos.z - s.mesh.position.z);
        if (Math.abs(d - s.radius) < 0.72) {
          s.hitPlayer = true;
          onPlayerHit(this.phase === 2 ? 20 : 15, 'Shockwave hit! Jump [Space] over rings!');
        }
      }

      if (s.radius >= s.maxRadius) {
        this.fxGroup.remove(s.mesh);
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }

  private updateProjectiles(
    dt: number,
    playerPos: THREE.Vector3,
    collision: CollisionWorld,
    onPlayerHit: (damage: number, label: string) => void
  ): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      p.mesh.rotation.y += dt * 6;

      // Hit arena cover pillar or outer wall?
      const clamped = collision.resolveCircleXZ(p.pos.x, 1.4, p.pos.z, 0.35, 0.5);
      const hitWall = Math.hypot(clamped.x - p.pos.x, clamped.z - p.pos.z) > 0.05;
      const distPlayer = Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z);

      if (distPlayer < 0.85) {
        onPlayerHit(this.phase === 2 ? 18 : 13, `${this.def.name} orb hit!`);
        this.fxGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
      } else if (hitWall || p.age > 3.6 || Math.abs(p.pos.x) > 13 || Math.abs(p.pos.z) > 13) {
        this.fxGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateZones(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (damage: number, label: string) => void
  ): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.age += dt;
      const t = Math.min(1, z.age / z.duration);
      z.fill.scale.set(t, t, 1);
      if (z.age >= z.duration && !z.detonated) {
        z.detonated = true;
        const d = Math.hypot(playerPos.x - z.pos.x, playerPos.z - z.pos.z);
        if (d <= z.radius) {
          onPlayerHit(this.phase === 2 ? 22 : 16, 'Shadow blast! Step out of circles!');
        }
        this.fxGroup.remove(z.group);
        this.zones.splice(i, 1);
      }
    }
  }

  private buildSilhouette(): void {
    const secMat = new THREE.MeshStandardMaterial({ color: this.def.secondaryColor, roughness: 0.7 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: this.def.accentColor });

    // Base imposing body customized per boss
    if (this.def.id === 'sheela_mask') {
      // Giant levitating dual-faced porcelain mask + floating dark ribbons
      const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.56, 0.24, 16), this.bodyMat);
      mask.rotation.x = Math.PI / 2;
      mask.position.y = 1.9;
      this.bodyPivot.add(mask);

      [-0.22, 0.22].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), eyeMat);
        eye.position.set(ex, 2.02, 0.14);
        this.bodyPivot.add(eye);
      });
      const smile = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 6, 14, Math.PI), eyeMat);
      smile.position.set(0, 1.78, 0.15);
      smile.rotation.z = Math.PI;
      this.bodyPivot.add(smile);

      for (let i = 0; i < 4; i++) {
        const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.06), secMat);
        const a = (i / 4) * Math.PI * 2;
        ribbon.position.set(Math.cos(a) * 0.9, 1.15, Math.sin(a) * 0.9);
        this.orbitGroup.add(ribbon);
      }
      return;
    }

    // Humanoid towering boss core
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(this.def.id === 'principal' ? 0.92 : 0.7, 1.38, 0.44),
      this.bodyMat
    );
    torso.position.y = 1.42;
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    const cloak = new THREE.Mesh(
      new THREE.ConeGeometry(this.def.id === 'mirror_bride' ? 0.88 : 0.68, 1.45, 10),
      secMat
    );
    cloak.position.y = 0.72;
    this.bodyPivot.add(cloak);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.32), secMat);
    head.position.set(0, 2.34, 0.06);
    this.bodyPivot.add(head);

    [-0.08, 0.08].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.03, 0.02), eyeMat);
      eye.position.set(ex, 2.36, 0.23);
      this.bodyPivot.add(eye);
    });

    // Unique boss iconic props & orbiting silhouettes
    if (this.def.id === 'roll_caller') {
      // Glowing attendance ledger floating in front
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.36, 0.08), this.accentMat);
      book.position.set(0.45, 1.55, 0.42);
      this.bodyPivot.add(book);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.14, 12), this.bodyMat);
      cap.position.set(0, 2.58, 0.06);
      this.bodyPivot.add(cap);
    } else if (this.def.id === 'mirror_bride') {
      // Orbiting jagged mirror shards
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), this.accentMat);
        shard.scale.set(0.45, 1.8, 0.18);
        shard.position.set(Math.cos(a) * 1.25, 1.55 + Math.sin(i * 2) * 0.35, Math.sin(a) * 1.25);
        this.orbitGroup.add(shard);
      }
    } else if (this.def.id === 'prakash_whisperer') {
      // Hood + orbiting whisper orbs
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.48, 8), this.bodyMat);
      hood.position.set(0, 2.6, 0.02);
      this.bodyPivot.add(hood);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), this.accentMat);
        orb.position.set(Math.cos(a) * 1.4, 1.75, Math.sin(a) * 1.4);
        this.orbitGroup.add(orb);
      }
    } else if (this.def.id === 'kabir_puppet') {
      // Glowing crimson puppet strings rising toward the ceiling
      [-0.5, -0.18, 0.18, 0.5].forEach((sx) => {
        const str = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 9.0, 4), this.accentMat);
        str.position.set(sx, 6.1, 0);
        this.bodyPivot.add(str);
      });
    } else if (this.def.id === 'hod') {
      // Spectacles + disciplinary golden seal halo behind shoulders
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 8, 28), this.accentMat);
      halo.position.set(0, 2.1, -0.25);
      this.bodyPivot.add(halo);
      const smile = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.016, 6, 10, Math.PI), eyeMat);
      smile.position.set(0, 2.24, 0.23);
      smile.rotation.z = Math.PI;
      this.bodyPivot.add(smile);
    } else if (this.def.id === 'principal') {
      // Towering 7-seal rotating crimson crown ring!
      const bigRing = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.06, 8, 36), this.accentMat);
      bigRing.position.set(0, 2.15, -0.35);
      this.bodyPivot.add(bigRing);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const seal = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), this.accentMat);
        seal.position.set(Math.cos(a) * 1.45, 2.15 + Math.sin(a) * 1.45, -0.35);
        this.bodyPivot.add(seal);
      }
    }
  }
}
