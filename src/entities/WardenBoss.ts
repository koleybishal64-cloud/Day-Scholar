import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import type { BossHudState, DetectionLevel } from '../types';

export interface WardenContext {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  playerHidden: boolean;
  playerCrouching: boolean;
  playerFlashlightOn: boolean;
  collision: CollisionWorld;
  onPlayerHit: (damage: number, label: string) => void;
  onIntercomFake: (msg: string, pingX: number, pingZ: number) => void;
  onWhistle: () => void;
  onBlackoutToggle: (active: boolean) => void;
  onLockdownToggle: (active: boolean) => void;
  onPhaseTwo: () => void;
  onSpawnRelays: () => void;
}

export class WardenBoss {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0, -4.0);
  public yaw = 0;
  public hp = 260;
  public readonly maxHp = 260;
  public phase: 1 | 2 = 1;
  public mode: 'patrol' | 'combat' | 'defeated' = 'patrol';
  public detection: DetectionLevel = 'unseen';

  private readonly scene: THREE.Scene;
  private readonly bodyPivot = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly rightLeg = new THREE.Group();
  private readonly batonArm = new THREE.Group();
  private readonly torchLight: THREE.PointLight;
  private readonly eyeMat: THREE.MeshBasicMaterial;
  private readonly uniformMat: THREE.MeshStandardMaterial;

  private readonly patrolPoints: THREE.Vector3[] = [
    new THREE.Vector3(0, 0, -8.5),
    new THREE.Vector3(0, 0, -2.5),
    new THREE.Vector3(0, 0, 6.2),
    new THREE.Vector3(0, 0, 11.2),
    new THREE.Vector3(0, 0, 4.0)
  ];
  private wpIdx = 0;
  private walkCycle = 0;
  private attackCooldown = 0;
  private intercomTimer = 11.0;

  // Combat states
  private exposedTimer = 0;
  private stunTimer = 0;
  private hitFlashTimer = 0;
  private combatActionTimer = 2.0;
  private chargeTelegraph = 0;
  private chargeActive = 0;
  private chargeDir = new THREE.Vector3();
  private blackoutTimer = 0;
  private lockdownTimer = 0;
  private patternCursor = 0;
  private echoHighlighted = false;
  private defeatAnim = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.uniformMat = new THREE.MeshStandardMaterial({ color: 0x3b3d2e, roughness: 0.85 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1a, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xbba48e, roughness: 0.78 });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xff5a4a });

    // Rigid towering hostel warden (~2.25m)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.92, 0.38), this.uniformMat);
    torso.position.y = 1.32;
    this.bodyPivot.add(torso);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.42), darkMat);
    belt.position.y = 0.92;
    this.bodyPivot.add(belt);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.28), skinMat);
    head.position.set(0, 1.94, 0.04);
    this.bodyPivot.add(head);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.12, 12), darkMat);
    cap.position.set(0, 2.14, 0.04);
    this.bodyPivot.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.24), darkMat);
    brim.position.set(0, 2.09, 0.18);
    this.bodyPivot.add(brim);

    [-0.07, 0.07].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.02), this.eyeMat);
      eye.position.set(ex, 1.96, 0.185);
      this.bodyPivot.add(eye);
    });

    this.leftLeg.position.set(-0.17, 0.85, 0);
    const lMesh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.84, 0.21), darkMat);
    lMesh.position.y = -0.42;
    this.leftLeg.add(lMesh);
    this.bodyPivot.add(this.leftLeg);

    this.rightLeg.position.set(0.17, 0.85, 0);
    const rMesh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.84, 0.21), darkMat);
    rMesh.position.y = -0.42;
    this.rightLeg.add(rMesh);
    this.bodyPivot.add(this.rightLeg);

    // Baton + red flashlight right arm
    this.batonArm.position.set(0.42, 1.65, 0.06);
    const armMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.62, 0.15), this.uniformMat);
    armMesh.position.y = -0.28;
    this.batonArm.add(armMesh);
    const baton = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.04, 0.72, 8),
      new THREE.MeshStandardMaterial({ color: 0x241812, metalness: 0.4, roughness: 0.5 })
    );
    baton.position.set(0, -0.56, 0.28);
    baton.rotation.x = Math.PI * 0.42;
    this.batonArm.add(baton);
    this.bodyPivot.add(this.batonArm);

    this.torchLight = new THREE.PointLight(0xff4a3a, 7.5, 13, 1.5);
    this.torchLight.position.set(0, 1.65, 0.75);
    this.bodyPivot.add(this.torchLight);

    this.group.add(this.bodyPivot);
    this.group.position.copy(this.position);
    scene.add(this.group);
  }

  public startCombat(): void {
    this.mode = 'combat';
    this.hp = this.maxHp;
    this.phase = 1;
    this.position.set(0, 0, -2.5);
    this.group.position.copy(this.position);
    this.exposedTimer = 0;
    this.stunTimer = 0;
    this.chargeTelegraph = 0;
    this.chargeActive = 0;
    this.combatActionTimer = 1.6;
    this.blackoutTimer = 0;
    this.lockdownTimer = 0;
    this.torchLight.intensity = 9.0;
  }

  public setAlreadyDefeated(): void {
    this.mode = 'defeated';
    this.group.visible = false;
  }

  public setEchoHighlighted(active: boolean): void {
    this.echoHighlighted = active;
  }

  public expose(duration: number): void {
    this.exposedTimer = Math.max(this.exposedTimer, duration);
  }

  public stun(duration: number): void {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.chargeTelegraph = 0;
    this.chargeActive = 0;
  }

  public takeDamage(baseAmount: number, bypassExposure = false): {
    dealt: number;
    critical: boolean;
    justDefeated: boolean;
  } {
    if (this.mode !== 'combat') return { dealt: 0, critical: false, justDefeated: false };
    const critical = bypassExposure || this.exposedTimer > 0 || this.stunTimer > 0;
    const dealt = Math.round(critical ? baseAmount * 1.85 : baseAmount * 0.65);
    this.hp = Math.max(0, this.hp - dealt);
    this.hitFlashTimer = 0.16;

    if (this.hp <= 0) {
      this.mode = 'defeated';
      return { dealt, critical, justDefeated: true };
    }
    return { dealt, critical, justDefeated: false };
  }

  public getHudState(): BossHudState {
    return {
      visible: this.mode === 'combat',
      id: 'warden',
      name: 'The Warden',
      title: this.phase === 2 ? 'Full Curfew Lockdown' : 'Abandoned College Hostel',
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      exposed: this.exposedTimer > 0,
      stunned: this.stunTimer > 0,
      weaknessHint:
        this.exposedTimer > 0
          ? 'SECURITY BREACHED! Strike hard with [2]/[3]!'
          : 'Use [1] Echo Sense in blackouts & overload Security Relays [E]!',
      accentHex: this.phase === 2 ? '#ff4438' : '#c47b54',
      index: 1,
      total: 7
    };
  }

  public update(ctx: WardenContext): void {
    const {
      dt,
      elapsed,
      playerPos,
      playerHidden,
      playerCrouching,
      playerFlashlightOn,
      collision,
      onPlayerHit,
      onIntercomFake,
      onWhistle,
      onBlackoutToggle,
      onLockdownToggle,
      onPhaseTwo,
      onSpawnRelays
    } = ctx;

    if (this.mode === 'defeated') {
      if (this.group.visible) {
        // Walks slowly into Room 104 and fades out ("Lights out. Everyone is home.")
        this.defeatAnim += dt;
        this.position.x = THREE.MathUtils.lerp(this.position.x, 7.2, dt * 0.6);
        this.group.position.copy(this.position);
        this.torchLight.intensity = Math.max(0, 7 * (1 - this.defeatAnim * 0.4));
        if (this.defeatAnim > 3.0) this.group.visible = false;
      }
      return;
    }

    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    // --- PRE-FIGHT PATROL & STEALTH ---
    if (this.mode === 'patrol') {
      this.intercomTimer -= dt;
      if (this.intercomTimer <= 0) {
        this.intercomTimer = 15.0;
        const lines = [
          'INTERCOM: "INSPECTION IN ROOM 101 — ALL STUDENTS REMAIN INSIDE!"',
          'INTERCOM: "CURFEW VIOLATION NEAR ROOM 104 — STAY IN YOUR BEDS!"',
          'INTERCOM: "LIGHTS OUT AT 10:00 PM. NO EXCEPTIONS."'
        ];
        onIntercomFake(
          lines[Math.floor(Math.random() * lines.length)],
          Math.random() > 0.5 ? -3 : 3,
          (Math.random() - 0.5) * 10
        );
      }

      const inCorridor = Math.abs(playerPos.x) < 4.1;
      let detectRange = playerFlashlightOn ? 11.5 : 8.5;
      if (playerCrouching) detectRange *= 0.6;
      const forwardX = Math.sin(this.yaw);
      const forwardZ = Math.cos(this.yaw);
      const facingPlayer = (dx * forwardX + dz * forwardZ) / Math.max(0.01, dist) > 0.38;
      const spotted = !playerHidden && inCorridor && dist < detectRange && (facingPlayer || dist < 2.2);

      let target = this.patrolPoints[this.wpIdx];
      let speed = 2.25;
      if (spotted) {
        this.detection = 'hunted';
        target = playerPos;
        speed = 4.2;
      } else {
        this.detection = playerHidden ? 'hidden' : dist < 8.0 && inCorridor ? 'caution' : 'unseen';
      }

      const tx = target.x - this.position.x;
      const tz = target.z - this.position.z;
      const tDist = Math.hypot(tx, tz);
      if (tDist > 0.7) {
        const res = collision.resolveCircleXZ(
          this.position.x + (tx / tDist) * speed * dt,
          0,
          this.position.z + (tz / tDist) * speed * dt,
          0.45,
          2.2
        );
        this.position.x = res.x;
        this.position.z = res.z;
        this.yaw = Math.atan2(tx, tz);
      } else if (!spotted) {
        this.wpIdx = (this.wpIdx + 1) % this.patrolPoints.length;
      }

      if (!playerHidden && dist < 1.38 && this.attackCooldown <= 0) {
        this.attackCooldown = 1.6;
        onWhistle();
        onPlayerHit(26, 'The Warden caught you past curfew! Hide in wardrobes/washrooms [E]!');
      }

      this.animateWalk(dt, speed * 2.2);
      this.torchLight.color.set(this.echoHighlighted ? 0x5be3f0 : spotted ? 0xff2820 : 0xff704a);
      this.torchLight.intensity = this.echoHighlighted ? 12 : 7.5;
      return;
    }

    // --- ACTIVE BOSS COMBAT ---
    if (this.phase === 1 && this.hp <= this.maxHp * 0.55) {
      this.phase = 2;
      onSpawnRelays();
      onPhaseTwo();
    }

    this.exposedTimer = Math.max(0, this.exposedTimer - dt);
    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);

    if (this.blackoutTimer > 0) {
      this.blackoutTimer -= dt;
      if (this.blackoutTimer <= 0) onBlackoutToggle(false);
    }
    if (this.lockdownTimer > 0) {
      this.lockdownTimer -= dt;
      if (this.lockdownTimer <= 0) onLockdownToggle(false);
    }

    if (this.hitFlashTimer > 0) {
      this.uniformMat.emissive.set(0xffffff);
      this.uniformMat.emissiveIntensity = 0.85;
    } else if (this.exposedTimer > 0 || this.echoHighlighted) {
      this.uniformMat.emissive.set(0x5be3f0);
      this.uniformMat.emissiveIntensity = 0.6;
    } else if (this.chargeTelegraph > 0) {
      this.uniformMat.emissive.set(0xff3828);
      this.uniformMat.emissiveIntensity = 0.8;
    } else {
      this.uniformMat.emissive.set(0x000000);
      this.uniformMat.emissiveIntensity = 0;
    }

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.bodyPivot.rotation.z = Math.sin(elapsed * 24) * 0.14;
      return;
    }
    this.bodyPivot.rotation.z = 0;

    // Charging telegraph & lunge
    if (this.chargeTelegraph > 0) {
      this.chargeTelegraph -= dt;
      this.yaw = Math.atan2(dx, dz);
      this.bodyPivot.rotation.y = this.yaw;
      this.batonArm.rotation.x = -1.9;
      if (this.chargeTelegraph <= 0) {
        this.chargeDir.set(dx, 0, dz).normalize();
        this.chargeActive = 0.72;
      }
      return;
    }

    if (this.chargeActive > 0) {
      this.chargeActive -= dt;
      const chargeSpeed = this.phase === 2 ? 12.2 : 9.8;
      const res = collision.resolveCircleXZ(
        this.position.x + this.chargeDir.x * chargeSpeed * dt,
        0,
        this.position.z + this.chargeDir.z * chargeSpeed * dt,
        0.48,
        2.2
      );
      this.position.x = res.x;
      this.position.z = res.z;
      this.animateWalk(dt, 14);
      if (dist < 1.55 && this.attackCooldown <= 0) {
        this.attackCooldown = 1.35;
        this.chargeActive = 0;
        onPlayerHit(this.phase === 2 ? 26 : 20, 'The Warden slammed you with his baton!');
      }
      return;
    }

    // Stalk toward Dev
    const stalkSpeed = this.phase === 2 ? 3.55 : 2.85;
    if (dist > 1.6) {
      const res = collision.resolveCircleXZ(
        this.position.x + (dx / Math.max(0.01, dist)) * stalkSpeed * dt,
        0,
        this.position.z + (dz / Math.max(0.01, dist)) * stalkSpeed * dt,
        0.46,
        2.2
      );
      this.position.x = res.x;
      this.position.z = res.z;
      this.yaw = Math.atan2(dx, dz);
      this.animateWalk(dt, stalkSpeed * 2.4);
    }

    if (dist < 1.5 && this.attackCooldown <= 0) {
      this.attackCooldown = 1.45;
      onPlayerHit(18, 'Warden baton strike!');
    }

    // Special Boss Action Cycle: Charge -> Blackout -> Fake Intercom + Lockdown Gate
    this.combatActionTimer -= dt;
    if (this.combatActionTimer <= 0) {
      this.combatActionTimer = this.phase === 2 ? 3.1 : 4.0;
      const pat = this.patternCursor % 4;
      this.patternCursor += 1;

      if (pat === 0 || pat === 2) {
        onWhistle();
        this.chargeTelegraph = 0.85;
      } else if (pat === 1) {
        this.blackoutTimer = 4.6;
        onBlackoutToggle(true);
        onIntercomFake('WARDEN: "LIGHTS OUT! YOU CAN’T HIDE IN THE DARK!"', -3, -2);
      } else {
        this.lockdownTimer = 5.2;
        onLockdownToggle(true);
        onSpawnRelays();
        onIntercomFake('INTERCOM: "CORRIDOR GATE SEALED — OVERLOAD THE SECURITY RELAYS!"', 3, 2);
      }
    }
  }

  public dispose(): void {
    this.scene.remove(this.group);
    disposeObject3D(this.group);
  }

  private animateWalk(dt: number, rate: number): void {
    this.walkCycle += dt * rate;
    this.leftLeg.rotation.x = Math.sin(this.walkCycle) * 0.5;
    this.rightLeg.rotation.x = -Math.sin(this.walkCycle) * 0.5;
    this.batonArm.rotation.x = -0.3 + Math.sin(this.walkCycle) * 0.25;
    this.group.position.copy(this.position);
    this.bodyPivot.rotation.y = this.yaw;
  }
}
