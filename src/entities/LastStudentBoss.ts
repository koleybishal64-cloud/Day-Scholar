import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import type { BossHudState, DetectionLevel } from '../types';

interface ThrownDesk {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  telegraph: number;
  launched: boolean;
  age: number;
}

interface PaperStorm {
  group: THREE.Group;
  center: THREE.Vector3;
  radius: number;
  maxRadius: number;
  age: number;
  duration: number;
  damageTick: number;
}

export interface LastStudentContext {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  playerHidden: boolean;
  playerCrouching: boolean;
  collision: CollisionWorld;
  onPenScratch: (distScale: number) => void;
  onPenStoppedAlert: (stopped: boolean) => void;
  onPlayerHit: (damage: number, label: string) => void;
  onWoodCrash: () => void;
  onPaperStormSfx: () => void;
  onPhaseTwo: () => void;
}

export class LastStudentBoss {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(5.2, 0, 5.75);
  public hp = 210;
  public readonly maxHp = 210;
  public phase: 1 | 2 = 1;
  public mode: 'writing' | 'scanning' | 'combat' | 'defeated' = 'writing';
  public detection: DetectionLevel = 'unseen';

  private readonly scene: THREE.Scene;
  private readonly fxGroup = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly auraLight: THREE.PointLight;
  private readonly eyeMat: THREE.MeshBasicMaterial;
  private readonly uniformMat: THREE.MeshStandardMaterial;

  private readonly teleportDesks: THREE.Vector3[] = [
    new THREE.Vector3(5.2, 0, 5.75),
    new THREE.Vector3(-5.2, 0, 5.75),
    new THREE.Vector3(0, 0, 1.35),
    new THREE.Vector3(-5.2, 0, -3.0),
    new THREE.Vector3(5.2, 0, -3.0)
  ];

  private scratchTimer = 0;
  private cycleTimer = 9.5;
  private scanAlerted = false;
  private scanAttackCooldown = 0;

  private exposedTimer = 0;
  private stunTimer = 0;
  private hitFlashTimer = 0;
  private attackTimer = 1.8;
  private patternIdx = 0;
  private defeatAnim = 0;

  private thrownDesks: ThrownDesk[] = [];
  private storms: PaperStorm[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.uniformMat = new THREE.MeshStandardMaterial({ color: 0xc9beab, roughness: 0.85 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e2636, roughness: 0.88 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xbeb5a8, roughness: 0.78 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.92 });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0x161414 });

    // Seated / hunched old vintage uniform student model
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.28), this.uniformMat);
    torso.position.y = 1.1;
    this.bodyPivot.add(torso);

    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.36, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x542228 })
    );
    tie.position.set(0, 1.15, 0.15);
    this.bodyPivot.add(tie);

    [-0.14, 0.14].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.78, 0.18), pantsMat);
      leg.position.set(lx, 0.4, 0);
      this.bodyPivot.add(leg);
    });

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.54, 0.13), this.uniformMat);
    leftArm.position.set(-0.3, 1.12, 0.14);
    leftArm.rotation.x = -0.6;
    this.bodyPivot.add(leftArm);

    this.rightArm.position.set(0.3, 1.32, 0.06);
    const rMesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.54, 0.13), this.uniformMat);
    rMesh.position.set(0, -0.22, 0.14);
    rMesh.rotation.x = -0.85;
    this.rightArm.add(rMesh);
    const pen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.008, 0.24, 6),
      new THREE.MeshBasicMaterial({ color: 0x111114 })
    );
    pen.position.set(0, -0.42, 0.36);
    pen.rotation.x = Math.PI * 0.3;
    this.rightArm.add(pen);
    this.bodyPivot.add(this.rightArm);

    this.headGroup.position.set(0, 1.54, 0.04);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.26), skinMat);
    skull.position.y = 0.14;
    this.headGroup.add(skull);
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.28), hairMat);
    hair.position.set(0, 0.27, -0.01);
    this.headGroup.add(hair);
    [-0.06, 0.06].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.025, 0.02), this.eyeMat);
      eye.position.set(ex, 0.15, 0.135);
      this.headGroup.add(eye);
    });
    this.bodyPivot.add(this.headGroup);

    this.auraLight = new THREE.PointLight(0xe6b86b, 0, 14, 1.5);
    this.auraLight.position.set(0, 1.8, 0.3);
    this.bodyPivot.add(this.auraLight);

    this.group.add(this.bodyPivot);
    this.group.position.copy(this.position);
    this.bodyPivot.rotation.y = Math.PI; // Facing desk (-Z)

    scene.add(this.group);
    scene.add(this.fxGroup);
  }

  public startCombat(): void {
    this.mode = 'combat';
    this.hp = this.maxHp;
    this.phase = 1;
    this.attackTimer = 1.6;
    this.exposedTimer = 0;
    this.stunTimer = 0;
    this.headGroup.rotation.x = 0;
    this.auraLight.intensity = 7.5;
    this.eyeMat.color.set(0xffd27a);
  }

  public setAlreadyDefeated(): void {
    this.mode = 'defeated';
    this.group.visible = false;
  }

  public isExposed(): boolean {
    return this.exposedTimer > 0;
  }

  public expose(duration: number): void {
    this.exposedTimer = Math.max(this.exposedTimer, duration);
  }

  public stun(duration: number): void {
    this.stunTimer = Math.max(this.stunTimer, duration);
  }

  public takeDamage(baseAmount: number, bypassExposure = false): {
    dealt: number;
    critical: boolean;
    justDefeated: boolean;
  } {
    if (this.mode !== 'combat') return { dealt: 0, critical: false, justDefeated: false };
    const critical = bypassExposure || this.exposedTimer > 0 || this.stunTimer > 0;
    const dealt = Math.round(critical ? baseAmount * 1.9 : baseAmount * 0.7);
    this.hp = Math.max(0, this.hp - dealt);
    this.hitFlashTimer = 0.18;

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
      id: 'last_student',
      name: this.exposedTimer > 0 ? 'Raghav Sen — Roll 047' : 'The Last Student',
      title: this.phase === 2 ? 'Repeating Examination Hall' : 'Abandoned Examination Block',
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      exposed: this.exposedTimer > 0,
      stunned: this.stunTimer > 0,
      weaknessHint:
        this.exposedTimer > 0
          ? 'EXPOSED! Strike [2]/[3] or Destroy Sheet [E] at Back Desk!'
          : 'Use [1] Echo Sense to reveal his erased name & expose sheet!',
      accentHex: this.phase === 2 ? '#ff6458' : '#e6b86b',
      index: 0,
      total: 7
    };
  }

  public update(ctx: LastStudentContext): void {
    const {
      dt,
      elapsed,
      playerPos,
      playerHidden,
      playerCrouching,
      onPenScratch,
      onPenStoppedAlert,
      onPlayerHit,
      onWoodCrash,
      onPaperStormSfx,
      onPhaseTwo
    } = ctx;

    if (this.mode === 'defeated') {
      if (this.group.visible) {
        this.defeatAnim += dt;
        this.group.position.y = Math.max(-2.5, -this.defeatAnim * 0.9);
        this.auraLight.intensity = Math.max(0, 7 * (1 - this.defeatAnim));
        if (this.defeatAnim > 2.2) this.group.visible = false;
      }
      return;
    }

    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    // --- PRE-BOSS STEALTH MODE: WRITING vs STOPPED WRITING SCAN ---
    if (this.mode === 'writing' || this.mode === 'scanning') {
      this.scanAttackCooldown = Math.max(0, this.scanAttackCooldown - dt);
      this.cycleTimer -= dt;

      if (this.mode === 'writing') {
        this.headGroup.rotation.x = 0.55;
        this.bodyPivot.rotation.y = Math.PI;
        this.rightArm.rotation.z = Math.sin(elapsed * 22) * 0.14;
        this.eyeMat.color.set(0x161414);
        this.auraLight.intensity = 1.2;
        this.detection = playerHidden ? 'hidden' : 'unseen';

        this.scratchTimer += dt;
        if (this.scratchTimer >= 0.26) {
          this.scratchTimer = 0;
          if (dist < 22) {
            onPenScratch(Math.max(0.15, 1 - dist / 22));
          }
        }

        if (this.cycleTimer <= 0) {
          this.mode = 'scanning';
          this.cycleTimer = 4.6;
          this.scanAlerted = false;
          onPenStoppedAlert(true);
        }
      } else {
        // PEN STOPPED! Head snaps up and sweeps the main exam hall
        this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, -0.05, dt * 6);
        this.rightArm.rotation.z = 0;
        this.bodyPivot.rotation.y = Math.PI + Math.sin(elapsed * 1.9) * 1.1;
        this.eyeMat.color.set(0xffb454);
        this.auraLight.color.set(0xffa442);
        this.auraLight.intensity = 6.5;

        const playerInMainHall =
          playerPos.x > -9.2 && playerPos.x < 9.2 && playerPos.z > -7.5 && playerPos.z < 9.0;

        if (!playerHidden && playerInMainHall && (!playerCrouching || dist < 9.5)) {
          this.detection = 'hunted';
          if (!this.scanAlerted && this.scanAttackCooldown <= 0) {
            this.scanAlerted = true;
            this.scanAttackCooldown = 2.6;
            onWoodCrash();
            onPlayerHit(24, 'The Last Student saw you move when the pen stopped! Hide under a desk [E]!');
          }
        } else {
          this.detection = playerHidden ? 'hidden' : playerInMainHall ? 'caution' : 'unseen';
        }

        if (this.cycleTimer <= 0) {
          this.mode = 'writing';
          this.cycleTimer = 10.5;
          onPenStoppedAlert(false);
        }
      }
      return;
    }

    // --- ACTIVE BOSS COMBAT MODE ---
    if (this.phase === 1 && this.hp <= this.maxHp * 0.55) {
      this.phase = 2;
      this.spawnPaperStorm(this.position, onPaperStormSfx);
      onPhaseTwo();
    }

    this.exposedTimer = Math.max(0, this.exposedTimer - dt);
    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);

    if (this.hitFlashTimer > 0) {
      this.uniformMat.emissive.set(0xffffff);
      this.uniformMat.emissiveIntensity = 0.85;
    } else if (this.exposedTimer > 0) {
      this.uniformMat.emissive.set(0x5be3f0);
      this.uniformMat.emissiveIntensity = 0.55;
    } else if (this.phase === 2) {
      this.uniformMat.emissive.set(0x7a181e);
      this.uniformMat.emissiveIntensity = 0.35;
    } else {
      this.uniformMat.emissive.set(0x000000);
      this.uniformMat.emissiveIntensity = 0;
    }

    this.auraLight.color.set(
      this.exposedTimer > 0 ? 0x5be3f0 : this.phase === 2 ? 0xff4e42 : 0xe6b86b
    );

    this.updateThrownDesks(dt, playerPos, onPlayerHit, onWoodCrash);
    this.updatePaperStorms(dt, playerPos, onPlayerHit);

    // Phase 2 Repeating-Room subtle gravitational pull toward the nameless back desk unless Echo Sense is active!
    if (this.phase === 2 && this.exposedTimer <= 0 && !playerHidden) {
      const pullX = 5.2 - playerPos.x;
      const pullZ = 5.0 - playerPos.z;
      const pLen = Math.hypot(pullX, pullZ);
      if (pLen > 2.2) {
        playerPos.x += (pullX / pLen) * 0.85 * dt;
        playerPos.z += (pullZ / pLen) * 0.85 * dt;
      }
    }

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.bodyPivot.rotation.z = Math.sin(elapsed * 24) * 0.14;
      return;
    }
    this.bodyPivot.rotation.z = 0;

    // Face player eerily
    this.bodyPivot.rotation.y = Math.atan2(dx, dz);
    this.group.position.set(this.position.x, 0.25 + Math.sin(elapsed * 3.2) * 0.12, this.position.z);

    // Attack Pattern Cycle: Desk Throw -> Paper Storm -> Desk Teleport
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.attackTimer = this.phase === 2 ? 2.15 : 2.85;
      const pat = this.patternIdx % 3;
      this.patternIdx += 1;

      if (pat === 0) {
        this.spawnThrownDesk(playerPos);
        if (this.phase === 2) {
          this.spawnThrownDesk(new THREE.Vector3(playerPos.x + 2.0, 0, playerPos.z));
        }
      } else if (pat === 1) {
        this.spawnPaperStorm(playerPos, onPaperStormSfx);
      } else {
        // Teleport to a different examination desk across the hall!
        const nextDesk =
          this.teleportDesks[Math.floor(Math.random() * this.teleportDesks.length)];
        this.position.copy(nextDesk);
        this.group.position.copy(this.position);
        onPaperStormSfx();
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
    this.thrownDesks = [];
    this.storms = [];
  }

  private spawnThrownDesk(targetPos: THREE.Vector3): void {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({
      color: 0x6b4528,
      emissive: 0xc26828,
      emissiveIntensity: 0.65
    });
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.65), wood);
    g.add(top);
    const legs = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 0.5), wood);
    legs.position.y = -0.3;
    g.add(legs);

    const start = new THREE.Vector3(this.position.x, 2.35, this.position.z);
    g.position.copy(start);
    this.fxGroup.add(g);

    const dir = new THREE.Vector3(targetPos.x - start.x, 0, targetPos.z - start.z).normalize();
    this.thrownDesks.push({
      mesh: g,
      pos: start,
      vel: dir.multiplyScalar(this.phase === 2 ? 11.2 : 8.6),
      telegraph: 0.78,
      launched: false,
      age: 0
    });
  }

  private spawnPaperStorm(origin: THREE.Vector3, onSfx: () => void): void {
    onSfx();
    const g = new THREE.Group();
    const center = new THREE.Vector3(
      THREE.MathUtils.clamp(origin.x, -7.2, 7.2),
      0.14,
      THREE.MathUtils.clamp(origin.z, -5.5, 6.5)
    );
    g.position.copy(center);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.5, 2.75, 32),
      new THREE.MeshBasicMaterial({
        color: this.phase === 2 ? 0xff5a4f : 0xe6c88a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85
      })
    );
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);

    const pageMat = new THREE.MeshBasicMaterial({ color: 0xf2ecdf, side: THREE.DoubleSide });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = 0.7 + (i % 4) * 0.55;
      const page = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.44), pageMat);
      page.position.set(Math.cos(a) * r, 0.4 + (i % 5) * 0.42, Math.sin(a) * r);
      page.rotation.set(i * 0.4, a, i * 0.3);
      g.add(page);
    }

    this.fxGroup.add(g);
    this.storms.push({
      group: g,
      center,
      radius: 2.75,
      maxRadius: this.phase === 2 ? 3.8 : 3.0,
      age: 0,
      duration: 3.6,
      damageTick: 0.75
    });
  }

  private updateThrownDesks(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void,
    onWoodCrash: () => void
  ): void {
    for (let i = this.thrownDesks.length - 1; i >= 0; i--) {
      const d = this.thrownDesks[i];
      if (!d.launched) {
        d.telegraph -= dt;
        d.mesh.rotation.z = Math.sin(d.telegraph * 26) * 0.16;
        d.mesh.position.y = 2.35 + Math.sin(d.telegraph * 14) * 0.1;
        if (d.telegraph <= 0) {
          d.launched = true;
          const dir = new THREE.Vector3(playerPos.x - d.pos.x, 0, playerPos.z - d.pos.z).normalize();
          d.vel.copy(dir.multiplyScalar(this.phase === 2 ? 11.4 : 8.8));
          onWoodCrash();
        }
        continue;
      }

      d.age += dt;
      d.pos.addScaledVector(d.vel, dt);
      d.pos.y = Math.max(0.85, d.pos.y - dt * 1.4);
      d.mesh.position.copy(d.pos);
      d.mesh.rotation.x += dt * 7;

      const distPlayer = Math.hypot(playerPos.x - d.pos.x, playerPos.z - d.pos.z);
      if (distPlayer < 1.15) {
        onPlayerHit(18, 'Struck by a hurled examination desk!');
        disposeObject3D(d.mesh);
        this.fxGroup.remove(d.mesh);
        this.thrownDesks.splice(i, 1);
      } else if (d.age > 2.4 || Math.abs(d.pos.x) > 10.5 || Math.abs(d.pos.z) > 10.5) {
        disposeObject3D(d.mesh);
        this.fxGroup.remove(d.mesh);
        this.thrownDesks.splice(i, 1);
      }
    }
  }

  private updatePaperStorms(
    dt: number,
    playerPos: THREE.Vector3,
    onPlayerHit: (dmg: number, msg: string) => void
  ): void {
    for (let i = this.storms.length - 1; i >= 0; i--) {
      const s = this.storms[i];
      s.age += dt;
      s.group.rotation.y += dt * 4.8;
      s.damageTick -= dt;

      const dist = Math.hypot(playerPos.x - s.center.x, playerPos.z - s.center.z);
      if (dist < s.radius && s.damageTick <= 0) {
        s.damageTick = 0.85;
        onPlayerHit(14, 'Caught inside the Paper Storm! Sprint out!');
      }

      if (s.age >= s.duration) {
        disposeObject3D(s.group);
        this.fxGroup.remove(s.group);
        this.storms.splice(i, 1);
      }
    }
  }
}
