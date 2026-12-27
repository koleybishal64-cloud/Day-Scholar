import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import type { DetectionLevel, EnemyState } from '../types';

export interface GatekeeperContext {
  dt: number;
  elapsed: number;
  playerPos: THREE.Vector3;
  playerCrouching: boolean;
  playerFlashlightOn: boolean;
  playerHidden: boolean;
  collision: CollisionWorld;
  onAttackPlayer: () => void;
  onAlert: () => void;
}

export class GatekeeperAI {
  public readonly group = new THREE.Group();
  public position = new THREE.Vector3(10.5, 0, 2.5);
  public yaw = -Math.PI * 0.5;
  public state: EnemyState = 'patrol';
  public detection: DetectionLevel = 'unseen';
  public active = false;

  private readonly waypoints: THREE.Vector3[] = [
    new THREE.Vector3(10.5, 0, 2.2),
    new THREE.Vector3(10.5, 0, 11.2),
    new THREE.Vector3(3.4, 0, 14.5),
    new THREE.Vector3(-4.2, 0, 12.6),
    new THREE.Vector3(-9.5, 0, 6.4),
    new THREE.Vector3(-5.8, 0, 1.4),
    new THREE.Vector3(2.8, 0, 1.6)
  ];

  private waypointIndex = 0;
  private investigateTarget: THREE.Vector3 | null = null;
  private lastSeenPos: THREE.Vector3 | null = null;
  private stateTimer = 0;
  private stunTimer = 0;
  private echoHighlight = false;
  private attackCooldown = 0;
  private walkCycle = 0;
  private alertCooldown = 0;

  private bodyPivot = new THREE.Group();
  private leftLeg!: THREE.Group;
  private rightLeg!: THREE.Group;
  private lanternArm!: THREE.Group;
  private lanternLight!: THREE.PointLight;
  private lanternGlassMat!: THREE.MeshStandardMaterial;
  private eyeMat!: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.buildModel();
    this.group.position.copy(this.position);
    this.group.visible = false;
    scene.add(this.group);
  }

  public setActive(active: boolean, spawnPos?: THREE.Vector3): void {
    this.active = active;
    this.group.visible = active;
    if (spawnPos) {
      this.position.copy(spawnPos);
      this.group.position.copy(spawnPos);
    }
    if (active) {
      this.state = 'patrol';
      this.detection = 'unseen';
      this.investigateTarget = null;
      this.lastSeenPos = null;
      this.stateTimer = 0;
      this.attackCooldown = 1.0;
      this.waypointIndex = 0;
    } else {
      this.detection = 'unseen';
      this.lanternLight.intensity = 0;
    }
  }

  public stun(duration: number, pushFrom?: THREE.Vector3, collision?: CollisionWorld): void {
    if (!this.active) return;
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.state = 'search';
    this.stateTimer = Math.max(this.stateTimer, duration + 2.5);
    this.attackCooldown = Math.max(this.attackCooldown, duration);
    if (pushFrom && collision) {
      const dx = this.position.x - pushFrom.x;
      const dz = this.position.z - pushFrom.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const res = collision.resolveCircleXZ(
        this.position.x + (dx / len) * 2.6,
        this.position.y,
        this.position.z + (dz / len) * 2.6,
        0.42,
        2.2
      );
      this.position.x = res.x;
      this.position.z = res.z;
    }
  }

  public setEchoHighlighted(active: boolean): void {
    this.echoHighlight = active;
  }

  public notifyNoise(origin: THREE.Vector3, radius: number): void {
    if (!this.active) return;
    if (this.state === 'chase') return;
    const dist = Math.hypot(origin.x - this.position.x, origin.z - this.position.z);
    if (dist <= radius) {
      this.investigateTarget = origin.clone();
      this.state = 'investigate';
      this.stateTimer = 5.5;
    }
  }

  public canSeePosition(target: THREE.Vector3, maxRange: number): boolean {
    if (!this.active) return false;
    const dx = target.x - this.position.x;
    const dz = target.z - this.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > maxRange) return false;
    const forwardX = Math.sin(this.yaw);
    const forwardZ = Math.cos(this.yaw);
    const dot = (dx * forwardX + dz * forwardZ) / Math.max(0.0001, dist);
    return dot > 0.35; // ~138-degree eerie cone
  }

  public update(ctx: GatekeeperContext): void {
    if (!this.active) return;
    const {
      dt,
      elapsed,
      playerPos,
      playerCrouching,
      playerFlashlightOn,
      playerHidden,
      collision,
      onAttackPlayer,
      onAlert
    } = ctx;

    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.alertCooldown = Math.max(0, this.alertCooldown - dt);

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.group.position.copy(this.position);
      this.bodyPivot.rotation.z = Math.sin(elapsed * 26) * 0.1;
      this.lanternLight.color.set(this.echoHighlight ? 0x5be3f0 : 0xffd299);
      this.lanternLight.intensity = 10 + Math.sin(elapsed * 20) * 3;
      this.eyeMat.color.set(0x5be3f0);
      this.detection = playerHidden ? 'hidden' : 'caution';
      return;
    }
    this.bodyPivot.rotation.z = 0;

    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const distToPlayer = Math.hypot(dx, dz);

    // Vision range scales dramatically with crouch + flashlight!
    let visionRange = 11.5;
    if (playerCrouching) visionRange *= 0.6;
    if (playerFlashlightOn) visionRange *= 1.38;
    const canSee = !playerHidden && (this.canSeePosition(playerPos, visionRange) || distToPlayer < 2.2);

    // State transitions
    if (canSee) {
      if (this.state !== 'chase' && this.alertCooldown <= 0) {
        onAlert();
        this.alertCooldown = 6.0;
      }
      this.state = 'chase';
      this.lastSeenPos = playerPos.clone();
      this.stateTimer = 4.2;
      this.detection = 'hunted';
    } else if (this.state === 'chase') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0 || playerHidden) {
        this.state = 'search';
        this.stateTimer = 4.5;
        this.detection = playerHidden ? 'hidden' : 'caution';
      }
    } else if (this.state === 'search') {
      this.stateTimer -= dt;
      this.detection = playerHidden ? 'hidden' : 'caution';
      if (this.stateTimer <= 0) {
        this.state = 'patrol';
      }
    } else if (this.state === 'investigate') {
      this.stateTimer -= dt;
      this.detection = playerHidden ? 'hidden' : 'caution';
      if (this.stateTimer <= 0) {
        this.state = 'patrol';
        this.investigateTarget = null;
      }
    } else {
      this.detection = playerHidden ? 'hidden' : distToPlayer < 9.5 ? 'caution' : 'unseen';
    }

    // Choose target & speed
    let target: THREE.Vector3 | null = null;
    let speed = 1.95;

    if (this.echoHighlight) {
      this.lanternLight.color.set(0x5be3f0);
      this.lanternLight.intensity = 11.5;
      this.eyeMat.color.set(0x5be3f0);
    } else if (this.state === 'chase') {
      target = playerHidden && this.lastSeenPos ? this.lastSeenPos : playerPos;
      speed = 3.85;
    } else if (this.state === 'investigate' && this.investigateTarget) {
      target = this.investigateTarget;
      speed = 2.65;
    } else if (this.state === 'search' && this.lastSeenPos) {
      target = this.lastSeenPos;
      speed = 1.7;
    } else {
      target = this.waypoints[this.waypointIndex];
      speed = 1.95;
    }

    let moving = false;
    if (target) {
      const tx = target.x - this.position.x;
      const tz = target.z - this.position.z;
      const tDist = Math.hypot(tx, tz);

      if (tDist > 0.75) {
        moving = true;
        const stepX = (tx / tDist) * speed * dt;
        const stepZ = (tz / tDist) * speed * dt;
        const resolved = collision.resolveCircleXZ(
          this.position.x + stepX,
          this.position.y,
          this.position.z + stepZ,
          0.42,
          2.2
        );
        this.position.x = resolved.x;
        this.position.z = resolved.z;

        const targetYaw = Math.atan2(tx, tz);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * (this.state === 'chase' ? 6.5 : 3.2));
      } else {
        if (this.state === 'patrol') {
          this.waypointIndex = (this.waypointIndex + 1) % this.waypoints.length;
        } else if (this.state === 'investigate') {
          this.state = 'search';
          this.stateTimer = 3.2;
        } else if (this.state === 'search') {
          // Sweep lantern menacingly side to side
          this.yaw += Math.sin(elapsed * 2.2) * dt * 1.1;
        }
      }
    }

    // Attack check when in reach and player is exposed
    if (!playerHidden && distToPlayer < 1.38 && this.attackCooldown <= 0) {
      this.attackCooldown = 1.65;
      onAttackPlayer();
    }

    // Sync transform + ominous animation
    this.group.position.copy(this.position);
    this.bodyPivot.rotation.y = this.yaw;

    if (moving) {
      this.walkCycle += dt * (this.state === 'chase' ? 8.6 : 4.4);
      const swing = this.state === 'chase' ? 0.56 : 0.34;
      this.leftLeg.rotation.x = Math.sin(this.walkCycle) * swing;
      this.rightLeg.rotation.x = -Math.sin(this.walkCycle) * swing;
      this.bodyPivot.position.y = Math.abs(Math.cos(this.walkCycle)) * 0.05;
    } else {
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, dt * 6);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, dt * 6);
      this.bodyPivot.position.y = Math.sin(elapsed * 1.8) * 0.02;
    }

    // Lantern sway & eerie red shift while chasing
    this.lanternArm.rotation.z = Math.sin(elapsed * 3.1) * 0.09;
    if (this.echoHighlight) {
      this.lanternLight.color.set(0x5be3f0);
      this.lanternLight.intensity = 11.5;
      this.eyeMat.color.set(0x5be3f0);
    } else if (this.state === 'chase') {
      this.lanternLight.color.set(0xff4233);
      this.lanternLight.intensity = 10.5 + Math.sin(elapsed * 16) * 2.2;
      this.lanternGlassMat.emissive.set(0xff3b2f);
      this.eyeMat.color.set(0xff4433);
    } else if (this.state === 'investigate' || this.state === 'search') {
      this.lanternLight.color.set(0xffa442);
      this.lanternLight.intensity = 8.2;
      this.lanternGlassMat.emissive.set(0xff9c36);
      this.eyeMat.color.set(0xffbf66);
    } else {
      this.lanternLight.color.set(0xffc970);
      this.lanternLight.intensity = 6.8 + Math.sin(elapsed * 5.2) * 0.6;
      this.lanternGlassMat.emissive.set(0xffbc55);
      this.eyeMat.color.set(0xffe19c);
    }
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
  }

  private buildModel(): void {
    const coatMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.92 });
    const paleMat = new THREE.MeshStandardMaterial({ color: 0xc2b8aa, roughness: 0.78 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0x5c472c, roughness: 0.5, metalness: 0.7 });

    this.group.add(this.bodyPivot);

    // Tall hunched overcoat silhouette (~2.32m)
    const coat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.25, 0.44), coatMat);
    coat.position.y = 1.25;
    coat.castShadow = true;
    this.bodyPivot.add(coat);

    const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.46), coatMat);
    shoulders.position.y = 1.78;
    shoulders.rotation.x = 0.14;
    this.bodyPivot.add(shoulders);

    // Gaunt head + watchman peaked cap
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), paleMat);
    head.position.set(0, 2.02, 0.08);
    this.bodyPivot.add(head);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.12, 12), coatMat);
    cap.position.set(0, 2.23, 0.07);
    this.bodyPivot.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.24), coatMat);
    brim.position.set(0, 2.18, 0.2);
    this.bodyPivot.add(brim);

    // Glowing pinprick eyes
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe19c });
    [-0.07, 0.07].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.02), this.eyeMat);
      eye.position.set(ex, 2.04, 0.225);
      this.bodyPivot.add(eye);
    });

    // Legs
    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.18, 0.72, 0);
    const lMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.74, 0.22), coatMat);
    lMesh.position.y = -0.36;
    this.leftLeg.add(lMesh);
    this.bodyPivot.add(this.leftLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.18, 0.72, 0);
    const rMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.74, 0.22), coatMat);
    rMesh.position.y = -0.36;
    this.rightLeg.add(rMesh);
    this.bodyPivot.add(this.rightLeg);

    // Left arm hanging down
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.85, 0.16), coatMat);
    leftArm.position.set(-0.46, 1.38, 0.04);
    this.bodyPivot.add(leftArm);

    // Right arm holding swinging brass lantern
    this.lanternArm = new THREE.Group();
    this.lanternArm.position.set(0.46, 1.72, 0.1);
    const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.56, 0.16), coatMat);
    rArm.position.set(0, -0.25, 0.16);
    rArm.rotation.x = -0.75;
    this.lanternArm.add(rArm);

    const lanternBody = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.24, 8), brassMat);
    lanternBody.position.set(0, -0.58, 0.44);
    this.lanternArm.add(lanternBody);

    this.lanternGlassMat = new THREE.MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: 0xffbc55,
      emissiveIntensity: 2.2
    });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 8), this.lanternGlassMat);
    glass.position.set(0, -0.58, 0.44);
    this.lanternArm.add(glass);

    this.lanternLight = new THREE.PointLight(0xffc970, 0, 15, 1.5);
    this.lanternLight.position.set(0, -0.58, 0.58);
    this.lanternArm.add(this.lanternLight);

    this.bodyPivot.add(this.lanternArm);
  }
}
