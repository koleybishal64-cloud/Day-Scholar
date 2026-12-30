import * as THREE from 'three';
import { disposeObject3D } from '../core/disposeUtils';
import type { BossHudState } from '../types';

interface StringTrap {
  group: THREE.Group;
  fill: THREE.Mesh;
  pos: THREE.Vector3;
  age: number;
  duration: number;
  detonated: boolean;
}

interface ThrownChair {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
}

interface FriendClone {
  group: THREE.Group;
  pos: THREE.Vector3;
  hitCooldown: number;
}

export interface PuppetMasterContext {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  onPlayerHit: (damage: number, label: string) => void;
  onStringSnapSfx: () => void;
  onClatterSfx: () => void;
  onSpawnWinches: () => void;
  onPhaseTwo: () => void;
}

export class PuppetMasterBoss {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0.5, -8.2);
  public hp = 330;
  public readonly maxHp = 330;
  public phase: 1 | 2 = 1;
  public mode: 'hidden' | 'combat' | 'defeated' = 'hidden';

  private readonly scene: THREE.Scene;
  private readonly fxGroup = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly crossbar = new THREE.Group();
  private readonly coatMat: THREE.MeshStandardMaterial;
  private readonly auraLight: THREE.PointLight;

  private exposedTimer = 0;
  private stunTimer = 0;
  private hitFlashTimer = 0;
  private attackTimer = 1.8;
  private patternIdx = 0;
  private defeatAnim = 0;

  private traps: StringTrap[] = [];
  private chairs: ThrownChair[] = [];
  private clones: FriendClone[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.coatMat = new THREE.MeshStandardMaterial({ color: 0x3b121c, roughness: 0.72 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a603e, roughness: 0.78 });
    const redMat = new THREE.MeshBasicMaterial({ color: 0xff4054 });

    // Gaunt towering Ringmaster body
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.45, 0.42), this.coatMat);
    torso.position.y = 1.45;
    this.bodyPivot.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.32), woodMat);
    head.position.set(0, 2.38, 0.04);
    this.bodyPivot.add(head);

    // Painted eyes + tall top hat
    [-0.08, 0.08].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), redMat);
      eye.position.set(ex, 2.4, 0.21);
      this.bodyPivot.add(eye);
    });
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.52, 12), this.coatMat);
    hat.position.set(0, 2.82, 0.04);
    this.bodyPivot.add(hat);

    // Enormous spinning wooden Marionette Control Crossbar overhead!
    this.crossbar.position.set(0, 3.6, 0);
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.14), woodMat);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 3.2), woodMat);
    this.crossbar.add(bar1, bar2);
    [-1.4, 1.4].forEach((sx) => {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 3.6, 4), redMat);
      s.position.set(sx, -1.8, 0);
      this.crossbar.add(s);
    });
    this.bodyPivot.add(this.crossbar);

    this.auraLight = new THREE.PointLight(0xff4c62, 9.5, 18, 1.4);
    this.auraLight.position.set(0, 2.4, 0.6);
    this.bodyPivot.add(this.auraLight);

    this.group.add(this.bodyPivot);
    this.group.position.copy(this.position);
    this.group.visible = false;
    scene.add(this.group);
    scene.add(this.fxGroup);
  }

  public startCombat(): void {
    this.mode = 'combat';
    this.group.visible = true;
    this.hp = this.maxHp;
    this.phase = 1;
    this.position.set(0, 0.5, -7.2);
    this.group.position.copy(this.position);
    this.exposedTimer = 0;
    this.stunTimer = 0;
    this.attackTimer = 1.6;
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

  public shatterFriendClones(): number {
    const n = this.clones.length;
    this.clones.forEach((c) => {
      disposeObject3D(c.group);
      this.fxGroup.remove(c.group);
    });
    this.clones = [];
    return n;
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
      id: 'puppet_master',
      name: 'The Puppet Master',
      title: this.phase === 2 ? 'Act II — Grand Swapping' : 'Abandoned Theatre & Workshop',
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      exposed: this.exposedTimer > 0,
      stunned: this.stunTimer > 0,
      weaknessHint:
        this.clones.length > 0
          ? 'FAKE FRIEND PUPPETS! Shatter them with [3] Mindflare or [2] Pulse Break!'
          : 'Destroy Stage Winches [E] on the wings to expose his true body!',
      accentHex: this.phase === 2 ? '#ff4458' : '#d15a6a',
      index: 3,
      total: 7
    };
  }

  public update(ctx: PuppetMasterContext): void {
    const {
      dt,
      elapsed,
      playerPos,
      onPlayerHit,
      onStringSnapSfx,
      onClatterSfx,
      onSpawnWinches,
      onPhaseTwo
    } = ctx;

    if (this.mode === 'hidden') return;

    if (this.mode === 'defeated') {
      if (this.group.visible) {
        this.defeatAnim += dt;
        this.group.position.y = Math.max(-2.6, 0.5 - this.defeatAnim * 1.1);
        this.crossbar.rotation.z += dt * 4.0;
        this.auraLight.intensity = Math.max(0, 9 * (1 - this.defeatAnim * 0.5));
        if (this.defeatAnim > 2.4) this.group.visible = false;
      }
      return;
    }

    if (this.phase === 1 && this.hp <= this.maxHp * 0.55) {
      this.phase = 2;
      this.spawnFriendClones();
      onSpawnWinches();
      onPhaseTwo();
    }

    this.exposedTimer = Math.max(0, this.exposedTimer - dt);
    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    this.crossbar.rotation.y += dt * (this.phase === 2 ? 3.2 : 1.6);

    if (this.hitFlashTimer > 0) {
      this.coatMat.emissive.set(0xffffff);
      this.coatMat.emissiveIntensity = 0.85;
    } else if (this.exposedTimer > 0) {
      this.coatMat.emissive.set(0x5be3f0);
      this.coatMat.emissiveIntensity = 0.65;
    } else {
      this.coatMat.emissive.set(0x3a0a14);
      this.coatMat.emissiveIntensity = 0.35;
    }

    this.updateTraps(dt, playerPos, onPlayerHit, onStringSnapSfx);
    this.updateChairs(dt, playerPos, onPlayerHit);
    this.updateClones(dt, playerPos, onPlayerHit, onClatterSfx);

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.bodyPivot.rotation.z = Math.sin(elapsed * 24) * 0.14;
      return;
    }
    this.bodyPivot.rotation.z = 0;

    // Hover dramatically across stage
    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    this.position.x = THREE.MathUtils.lerp(
      this.position.x,
      Math.sin(elapsed * (this.phase === 2 ? 0.85 : 0.5)) * 7.2,
      dt * 1.6
    );
    this.group.position.set(this.position.x, 0.75 + Math.sin(elapsed * 2.6) * 0.25, this.position.z);
    this.bodyPivot.rotation.y = Math.atan2(dx, dz);

    // Attack Cycle: String Trap -> Remote-Controlled Chair -> Friend Clones -> Sudden Swap (Phase 2)
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.attackTimer = this.phase === 2 ? 2.15 : 2.85;
      const pat = this.patternIdx % 4;
      this.patternIdx += 1;

      if (pat === 0) {
        onStringSnapSfx();
        this.spawnStringTrap(playerPos);
        if (this.phase === 2) {
          this.spawnStringTrap(new THREE.Vector3(playerPos.x + 2.6, 0, playerPos.z - 1.5));
        }
      } else if (pat === 1) {
        onClatterSfx();
        this.spawnChair(playerPos);
        if (this.phase === 2) {
          this.spawnChair(new THREE.Vector3(playerPos.x - 2.0, 0, playerPos.z));
        }
      } else if (pat === 2) {
        if (this.clones.length === 0) {
          onClatterSfx();
          this.spawnFriendClones();
        } else {
          onStringSnapSfx();
          this.spawnStringTrap(playerPos);
        }
      } else {
        // Sudden Character Swap with a clone or stage flank!
        onStringSnapSfx();
        if (this.clones.length > 0) {
          const c = this.clones[0];
          const tmp = this.position.clone();
          this.position.set(c.pos.x, 0.5, THREE.MathUtils.clamp(c.pos.z, -8.5, 4.5));
          c.pos.copy(tmp);
        } else {
          this.position.x = -this.position.x;
        }
        onSpawnWinches();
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
    this.traps = [];
    this.chairs = [];
    this.clones = [];
  }

  private spawnStringTrap(target: THREE.Vector3): void {
    const pos = new THREE.Vector3(
      THREE.MathUtils.clamp(target.x, -10.5, 10.5),
      target.z < -2.0 ? 0.56 : 0.08,
      THREE.MathUtils.clamp(target.z, -9.5, 9.5)
    );
    const g = new THREE.Group();
    g.position.copy(pos);
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.4, 28),
      new THREE.MeshBasicMaterial({ color: 0xff3b52, side: THREE.DoubleSide })
    );
    rim.rotation.x = -Math.PI / 2;
    g.add(rim);
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(2.25, 28),
      new THREE.MeshBasicMaterial({
        color: 0xd82038,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.25
      })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.scale.set(0.05, 0.05, 1);
    g.add(fill);
    this.fxGroup.add(g);
    this.traps.push({ group: g, fill, pos, age: 0, duration: 1.05, detonated: false });
  }

  private spawnChair(target: THREE.Vector3): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.85, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x6b262e, emissive: 0x9b2434, emissiveIntensity: 0.65 })
    );
    const start = new THREE.Vector3(this.position.x, 1.8, this.position.z);
    mesh.position.copy(start);
    const dir = new THREE.Vector3(target.x - start.x, 0, target.z - start.z).normalize();
    this.fxGroup.add(mesh);
    this.chairs.push({
      mesh,
      pos: start,
      vel: dir.multiplyScalar(this.phase === 2 ? 11.2 : 8.8),
      age: 0
    });
  }

  private spawnFriendClones(): void {
    this.shatterFriendClones();
    [
      { x: -5.5, z: -3.5, color: 0x3b6e52 }, // Fake Kunal
      { x: 5.5, z: -3.5, color: 0x8f3f4f } // Fake Shetal
    ].forEach((cfg) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 1.1, 0.28),
        new THREE.MeshStandardMaterial({ color: cfg.color, emissive: 0x451218, emissiveIntensity: 0.4 })
      );
      body.position.y = 0.9;
      g.add(body);
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.28, 0.26),
        new THREE.MeshStandardMaterial({ color: 0xb68d68 })
      );
      head.position.y = 1.65;
      g.add(head);
      const wire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 5.5, 4),
        new THREE.MeshBasicMaterial({ color: 0xff3b4e })
      );
      wire.position.y = 3.6;
      g.add(wire);
      const pos = new THREE.Vector3(cfg.x, 0.5, cfg.z);
      g.position.copy(pos);
      this.fxGroup.add(g);
      this.clones.push({ group: g, pos, hitCooldown: 0.6 });
    });
  }

  private updateTraps(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void,
    onSfx: () => void
  ): void {
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const t = this.traps[i];
      t.age += dt;
      const pct = Math.min(1, t.age / t.duration);
      t.fill.scale.set(pct, pct, 1);
      if (t.age >= t.duration && !t.detonated) {
        t.detonated = true;
        onSfx();
        if (Math.hypot(playerPos.x - t.pos.x, playerPos.z - t.pos.z) <= 2.4) {
          onPlayerHit(18, 'Snared by crimson puppet strings!');
        }
        disposeObject3D(t.group);
        this.fxGroup.remove(t.group);
        this.traps.splice(i, 1);
      }
    }
  }

  private updateChairs(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void
  ): void {
    for (let i = this.chairs.length - 1; i >= 0; i--) {
      const c = this.chairs[i];
      c.age += dt;
      c.pos.addScaledVector(c.vel, dt);
      c.mesh.position.copy(c.pos);
      c.mesh.rotation.x += dt * 7;
      c.mesh.rotation.y += dt * 5;
      if (Math.hypot(playerPos.x - c.pos.x, playerPos.z - c.pos.z) < 1.15) {
        onPlayerHit(18, 'Hit by remote-controlled stage prop!');
        disposeObject3D(c.mesh);
        this.fxGroup.remove(c.mesh);
        this.chairs.splice(i, 1);
      } else if (c.age > 2.6 || Math.abs(c.pos.x) > 13.5 || Math.abs(c.pos.z) > 14.5) {
        disposeObject3D(c.mesh);
        this.fxGroup.remove(c.mesh);
        this.chairs.splice(i, 1);
      }
    }
  }

  private updateClones(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void,
    onClatter: () => void
  ): void {
    this.clones.forEach((c) => {
      c.hitCooldown = Math.max(0, c.hitCooldown - dt);
      const dx = playerPos.x - c.pos.x;
      const dz = playerPos.z - c.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.0) {
        c.pos.x += (dx / dist) * 3.1 * dt;
        c.pos.z += (dz / dist) * 3.1 * dt;
        c.pos.y = c.pos.z < -2.0 ? 0.5 : 0;
        c.group.position.copy(c.pos);
        c.group.rotation.y = Math.atan2(dx, dz);
      }
      if (dist < 1.25 && c.hitCooldown <= 0) {
        c.hitCooldown = 1.7;
        onClatter();
        onPlayerHit(15, 'Attacked by a fake friend puppet! Shatter them with [3] Mindflare!');
      }
    });
  }
}
