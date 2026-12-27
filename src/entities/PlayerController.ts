import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import type { InputManager } from '../core/InputManager';
import type { AudioManager } from '../core/AudioManager';
import type { AtmosphereMode, PlayerStats, SurfaceType } from '../types';

export interface PlayerUpdateContext {
  dt: number;
  elapsed: number;
  input: InputManager;
  collision: CollisionWorld;
  audio: AudioManager;
  camera: THREE.PerspectiveCamera;
  sensitivity: number;
  invertY: boolean;
  atmosphere: AtmosphereMode;
  allowControl: boolean;
}

export class PlayerController {
  public readonly root = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();
  public readonly flashlight: THREE.SpotLight;
  public readonly flashlightTarget = new THREE.Object3D();

  public stats: PlayerStats = {
    health: 100,
    maxHealth: 100,
    stamina: 100,
    maxStamina: 100,
    stress: 12
  };

  public position = new THREE.Vector3(0, 0, 14);
  public velocityY = 0;
  public facingYaw = Math.PI; // Facing -Z (toward the college main building)
  public camYaw = 0; // Camera behind player looking toward -Z
  public camPitch = 0.24;
  public isGrounded = true;
  public isCrouching = false;
  public isSprinting = false;
  public flashlightOn = false;
  public currentSurface: SurfaceType = 'concrete';

  private headGroup!: THREE.Group;
  private torsoGroup!: THREE.Group;
  private leftArm!: THREE.Group;
  private rightArm!: THREE.Group;
  private leftLeg!: THREE.Group;
  private rightLeg!: THREE.Group;
  private walkCycle = 0;
  private stepTimer = 0;
  private crouchLerp = 0;
  private cameraCurrentPos = new THREE.Vector3(0, 3.2, 19);
  private cameraCurrentLook = new THREE.Vector3(0, 1.4, 13);
  private readonly radius = 0.34;

  constructor(scene: THREE.Scene) {
    this.buildDevModel();
    this.root.add(this.bodyPivot);
    this.root.position.copy(this.position);
    this.bodyPivot.rotation.y = this.facingYaw;
    scene.add(this.root);

    // Player flashlight (especially atmospheric during horror/night)
    this.flashlight = new THREE.SpotLight(0xffe9c2, 0, 26, Math.PI * 0.22, 0.45, 1.4);
    this.flashlight.castShadow = false;
    scene.add(this.flashlight);
    scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;
  }

  public setState(x: number, y: number, z: number, yaw: number): void {
    this.position.set(x, y, z);
    this.velocityY = 0;
    this.facingYaw = yaw;
    this.camYaw = yaw - Math.PI;
    this.root.position.copy(this.position);
    this.bodyPivot.rotation.y = this.facingYaw;
    this.snapCamera();
  }

  public snapCamera(): void {
    const desired = this.computeDesiredCamera();
    this.cameraCurrentPos.copy(desired.pos);
    this.cameraCurrentLook.copy(desired.look);
  }

  public setFlashlight(on: boolean): void {
    this.flashlightOn = on;
    this.flashlight.intensity = on ? 6.5 : 0;
  }

  public toggleFlashlight(audio: AudioManager): void {
    this.setFlashlight(!this.flashlightOn);
    audio.playFlashlightClick();
  }

  public update(ctx: PlayerUpdateContext): void {
    const { dt, elapsed, input, collision, audio, camera, sensitivity, invertY, atmosphere, allowControl } = ctx;

    // 1. Camera orbit from mouse
    if (allowControl) {
      const { dx, dy } = input.consumeMouseDelta();
      const sens = 0.0028 * sensitivity;
      this.camYaw -= dx * sens;
      this.camPitch += (invertY ? -dy : dy) * sens;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch, -0.32, 1.05);

      if (input.wasPressed('KeyF')) {
        this.toggleFlashlight(audio);
      }
    } else {
      input.consumeMouseDelta();
    }

    // 2. Movement & stances
    const moveAxis = allowControl ? input.getMoveAxis() : { x: 0, y: 0 };
    const isMoving = Math.hypot(moveAxis.x, moveAxis.y) > 0.05;

    this.isCrouching = allowControl && (input.isDown('KeyC') || input.isDown('ControlLeft'));
    const wantsSprint = allowControl && input.isDown('ShiftLeft') && !this.isCrouching && isMoving;

    if (wantsSprint && this.stats.stamina > 2) {
      this.isSprinting = true;
      this.stats.stamina = Math.max(0, this.stats.stamina - 22 * dt);
    } else {
      this.isSprinting = false;
      const regen = isMoving ? 10 : 18;
      this.stats.stamina = Math.min(this.stats.maxStamina, this.stats.stamina + regen * dt);
    }

    // Stress shifts naturally with atmosphere
    const targetStress = atmosphere === 'horror' ? 68 : atmosphere === 'dusk' ? 32 : 10;
    const stressRate = atmosphere === 'horror' ? 3.5 : 4.5;
    this.stats.stress = THREE.MathUtils.lerp(
      this.stats.stress,
      targetStress + (this.isSprinting && atmosphere === 'horror' ? 14 : 0),
      Math.min(1, dt * (stressRate * 0.08))
    );

    const speed = this.isCrouching ? 2.25 : this.isSprinting ? 6.5 : 3.9;
    const charHeight = this.isCrouching ? 1.25 : 1.78;

    // Camera-relative movement vectors
    const forward = new THREE.Vector3(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    const moveDir = new THREE.Vector3()
      .addScaledVector(forward, moveAxis.y)
      .addScaledVector(right, moveAxis.x);

    if (moveDir.lengthSq() > 0.0001) {
      moveDir.normalize();
      const targetX = this.position.x + moveDir.x * speed * dt;
      const targetZ = this.position.z + moveDir.z * speed * dt;
      const resolved = collision.resolveCircleXZ(targetX, this.position.y, targetZ, this.radius, charHeight);
      this.position.x = resolved.x;
      this.position.z = resolved.z;

      const desiredYaw = Math.atan2(moveDir.x, moveDir.z);
      let diff = desiredYaw - this.facingYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingYaw += diff * Math.min(1, dt * 11.5);
    }

    // 3. Jump & gravity
    if (allowControl && input.wasPressed('Space') && this.isGrounded && !this.isCrouching) {
      this.velocityY = 6.2;
      this.isGrounded = false;
      audio.playJump();
    }

    this.velocityY -= 17.5 * dt;
    this.position.y += this.velocityY * dt;

    const ground = collision.getGroundHeight(this.position.x, this.position.z, this.position.y);
    this.currentSurface = ground.surface;
    if (this.position.y <= ground.y) {
      if (!this.isGrounded && this.velocityY < -4.2) {
        audio.playLand(ground.surface);
      }
      this.position.y = ground.y;
      this.velocityY = 0;
      this.isGrounded = true;
    } else {
      this.isGrounded = false;
    }

    // Clamp to outer campus/world boundary failsafe (inner walls handled by CollisionWorld)
    this.position.x = THREE.MathUtils.clamp(this.position.x, -34, 34);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -28, 30);

    // 4. Sync transforms & animate Dev
    this.root.position.copy(this.position);
    this.bodyPivot.rotation.y = this.facingYaw;
    this.animateCharacter(dt, elapsed, isMoving, audio);

    // 5. Flashlight follow
    const flashOrigin = new THREE.Vector3(0, 1.32 - this.crouchLerp * 0.35, 0.25);
    this.root.localToWorld(flashOrigin);
    this.flashlight.position.copy(flashOrigin);
    const lookDir = new THREE.Vector3(
      -Math.sin(this.camYaw) * Math.cos(this.camPitch),
      -Math.sin(this.camPitch) * 0.65 - 0.08,
      -Math.cos(this.camYaw) * Math.cos(this.camPitch)
    );
    this.flashlightTarget.position.copy(flashOrigin).addScaledVector(lookDir, 10);

    // 6. Smooth third-person camera with collision pullback
    const desired = this.computeDesiredCamera();
    const safePos = collision.clipCameraRay(desired.look, desired.pos, 0.3);
    const smooth = Math.min(1, dt * 10);
    this.cameraCurrentPos.lerp(safePos, smooth);
    this.cameraCurrentLook.lerp(desired.look, Math.min(1, dt * 13));

    // Subtle horror stress micro-tremor
    const stressShake = atmosphere === 'horror' ? 0.012 : 0;
    camera.position.set(
      this.cameraCurrentPos.x + (stressShake ? Math.sin(elapsed * 19.3) * stressShake : 0),
      this.cameraCurrentPos.y + (stressShake ? Math.cos(elapsed * 23.1) * stressShake : 0),
      this.cameraCurrentPos.z
    );
    camera.lookAt(this.cameraCurrentLook);

    // Subtle dynamic FOV punch when sprinting
    const targetFov = this.isSprinting && isMoving ? 62 : this.isCrouching ? 54 : 58;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6));
      camera.updateProjectionMatrix();
    }
  }

  private computeDesiredCamera(): { pos: THREE.Vector3; look: THREE.Vector3 } {
    const dist = this.isCrouching ? 3.1 : 3.9;
    const pivotHeight = 1.56 - this.crouchLerp * 0.38;
    // Slight over-the-right-shoulder offset for cinematic indie horror framing
    const shoulderOffsetX = Math.cos(this.camYaw) * 0.34;
    const shoulderOffsetZ = -Math.sin(this.camYaw) * 0.34;

    const look = new THREE.Vector3(
      this.position.x + shoulderOffsetX,
      this.position.y + pivotHeight,
      this.position.z + shoulderOffsetZ
    );

    const horiz = Math.cos(this.camPitch) * dist;
    const vert = Math.sin(this.camPitch) * dist;
    const pos = new THREE.Vector3(
      look.x + Math.sin(this.camYaw) * horiz,
      Math.max(this.position.y + 0.45, look.y + vert),
      look.z + Math.cos(this.camYaw) * horiz
    );

    return { pos, look };
  }

  private animateCharacter(dt: number, elapsed: number, isMoving: boolean, audio: AudioManager): void {
    this.crouchLerp = THREE.MathUtils.lerp(this.crouchLerp, this.isCrouching ? 1 : 0, Math.min(1, dt * 10));

    if (isMoving && this.isGrounded) {
      const cycleSpeed = this.isCrouching ? 5.6 : this.isSprinting ? 12.2 : 8.2;
      this.walkCycle += dt * cycleSpeed;
      const swing = this.isCrouching ? 0.34 : this.isSprinting ? 0.82 : 0.54;

      this.leftLeg.rotation.x = Math.sin(this.walkCycle) * swing;
      this.rightLeg.rotation.x = -Math.sin(this.walkCycle) * swing;
      this.leftArm.rotation.x = -Math.sin(this.walkCycle) * swing * 0.72;
      this.rightArm.rotation.x = Math.sin(this.walkCycle) * swing * 0.72;

      const bob = Math.abs(Math.cos(this.walkCycle)) * (this.isSprinting ? 0.065 : 0.036);
      this.torsoGroup.position.y = 0.88 - this.crouchLerp * 0.24 + bob;
      this.torsoGroup.rotation.x = this.isCrouching ? 0.32 : this.isSprinting ? 0.16 : 0.04;

      // Synchronized footstep sounds
      const stepInterval = this.isCrouching ? 0.56 : this.isSprinting ? 0.28 : 0.41;
      this.stepTimer += dt;
      if (this.stepTimer >= stepInterval) {
        this.stepTimer = 0;
        audio.playFootstep(this.currentSurface, this.isSprinting, this.isCrouching);
      }
    } else if (!this.isGrounded) {
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0.35, dt * 8);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -0.25, dt * 8);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -0.5, dt * 8);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.5, dt * 8);
      this.torsoGroup.position.y = 0.88;
      this.torsoGroup.rotation.x = 0.08;
    } else {
      const breath = Math.sin(elapsed * 2.1) * 0.012;
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, dt * 9);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, dt * 9);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0.04, dt * 9);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(
        this.rightArm.rotation.x,
        this.flashlightOn ? -0.82 : 0.04,
        dt * 9
      );
      this.torsoGroup.position.y = 0.88 - this.crouchLerp * 0.24 + breath;
      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(
        this.torsoGroup.rotation.x,
        this.isCrouching ? 0.3 : 0,
        dt * 9
      );
      this.stepTimer = 0.22;
    }

    // Subtle crouch hip compression on legs
    this.leftLeg.position.y = 0.78 - this.crouchLerp * 0.16;
    this.rightLeg.position.y = 0.78 - this.crouchLerp * 0.16;
    this.headGroup.rotation.x = THREE.MathUtils.clamp(-this.camPitch * 0.28, -0.25, 0.25);
  }

  private buildDevModel(): void {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xc9966f, roughness: 0.72 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1a1715, roughness: 0.88 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0x4b6b8a, roughness: 0.8 }); // Casual slate-blue college shirt
    const jeansMat = new THREE.MeshStandardMaterial({ color: 0x263242, roughness: 0.88 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.7 });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.6 });
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x2f2d2b, roughness: 0.9 });
    const lanyardMat = new THREE.MeshStandardMaterial({ color: 0xb63d34, roughness: 0.5 });

    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.y = 0.88;
    this.bodyPivot.add(this.torsoGroup);

    // Torso (shirt)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.23), shirtMat);
    torso.position.y = 0.27;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.torsoGroup.add(torso);

    // Collar + Day Scholar ID lanyard
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.11, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b5670, roughness: 0.8 })
    );
    collar.position.y = 0.55;
    this.torsoGroup.add(collar);

    const lanyard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.015), lanyardMat);
    lanyard.position.set(0, 0.38, 0.12);
    this.torsoGroup.add(lanyard);

    const idCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.1, 0.014),
      new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.5 })
    );
    idCard.position.set(0, 0.25, 0.122);
    this.torsoGroup.add(idCard);

    // College Backpack
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.17), bagMat);
    pack.position.set(0, 0.29, -0.19);
    pack.castShadow = true;
    this.torsoGroup.add(pack);

    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x3c3a37, roughness: 0.9 })
    );
    pocket.position.set(0, 0.2, -0.285);
    this.torsoGroup.add(pocket);

    // Shoulder straps
    [-0.13, 0.13].forEach((sx) => {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.25), bagMat);
      strap.position.set(sx, 0.33, 0);
      this.torsoGroup.add(strap);
    });

    // Head
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 0.62;
    this.torsoGroup.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 10), skinMat);
    neck.position.y = -0.02;
    this.headGroup.add(neck);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skinMat);
    head.position.y = 0.13;
    head.castShadow = true;
    this.headGroup.add(head);

    // Hair cap + front sweep
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.26), hairMat);
    hairTop.position.set(0, 0.25, -0.01);
    this.headGroup.add(hairTop);

    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.18, 0.07), hairMat);
    hairBack.position.set(0, 0.15, -0.1);
    this.headGroup.add(hairBack);

    // Eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x161414 });
    [-0.055, 0.055].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.02), eyeMat);
      eye.position.set(ex, 0.145, 0.122);
      this.headGroup.add(eye);
    });

    // Arms
    this.leftArm = this.createArm(-0.28, shirtMat, skinMat);
    this.rightArm = this.createArm(0.28, shirtMat, skinMat);
    this.torsoGroup.add(this.leftArm, this.rightArm);

    // Legs
    this.leftLeg = this.createLeg(-0.115, jeansMat, shoeMat, soleMat);
    this.rightLeg = this.createLeg(0.115, jeansMat, shoeMat, soleMat);
    this.bodyPivot.add(this.leftLeg, this.rightLeg);
  }

  private createArm(
    offsetX: number,
    shirtMat: THREE.Material,
    skinMat: THREE.Material
  ): THREE.Group {
    const group = new THREE.Group();
    group.position.set(offsetX, 0.48, 0);

    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.13), shirtMat);
    sleeve.position.y = -0.11;
    sleeve.castShadow = true;
    group.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.26, 0.1), skinMat);
    forearm.position.y = -0.35;
    forearm.castShadow = true;
    group.add(forearm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), skinMat);
    hand.position.y = -0.5;
    group.add(hand);

    return group;
  }

  private createLeg(
    offsetX: number,
    jeansMat: THREE.Material,
    shoeMat: THREE.Material,
    soleMat: THREE.Material
  ): THREE.Group {
    const group = new THREE.Group();
    group.position.set(offsetX, 0.78, 0);

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.66, 0.165), jeansMat);
    leg.position.y = -0.33;
    leg.castShadow = true;
    leg.receiveShadow = true;
    group.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.27), shoeMat);
    shoe.position.set(0, -0.71, 0.045);
    shoe.castShadow = true;
    group.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.03, 0.275), soleMat);
    sole.position.set(0, -0.765, 0.045);
    group.add(sole);

    return group;
  }
}
