import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AudioManager } from '../core/AudioManager';
import type { CollisionWorld } from '../core/CollisionWorld';
import { createContactShadowDisc, createVolumetricCone } from '../core/GraphicsPipeline';
import type { InputManager } from '../core/InputManager';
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
  cameraMotion?: boolean;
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
  public facingYaw = Math.PI;
  public camYaw = 0;
  public camPitch = 0.24;
  public isGrounded = true;
  public isCrouching = false;
  public isSprinting = false;
  public flashlightOn = false;
  public currentSurface: SurfaceType = 'concrete';

  // Keep the original procedural model as a loading/error fallback.
  private readonly primitiveVisual = new THREE.Group();
  private modelMixer: THREE.AnimationMixer | null = null;
  private readonly modelActions = new Map<string, THREE.AnimationAction>();
  private activeModelAction: THREE.AnimationAction | null = null;
  private fadingModelAction: THREE.AnimationAction | null = null;
  private modelFadeRemaining = 0;
  private modelTorch: THREE.Mesh | null = null;
  private modelHead: THREE.Bone | null = null;
  private readonly torchWorldRotation = new THREE.Quaternion();
  private readonly torchParentRotation = new THREE.Quaternion();
  private readonly torchAxis = new THREE.Vector3(0, 1, 0);
  private readonly modelHeadAdjustment = new THREE.Quaternion();
  private readonly modelHeadEuler = new THREE.Euler();

  private headGroup!: THREE.Group;
  private torsoGroup!: THREE.Group;
  private leftArm!: THREE.Group;
  private rightArm!: THREE.Group;
  private leftForearm!: THREE.Group;
  private rightForearm!: THREE.Group;
  private leftLeg!: THREE.Group;
  private rightLeg!: THREE.Group;
  private leftShin!: THREE.Group;
  private rightShin!: THREE.Group;
  private flashlightBeam!: THREE.Mesh;
  private flashlightTorch!: THREE.Mesh;
  private contactShadow!: THREE.Mesh;

  private walkCycle = 0;
  private stepTimer = 0;
  private crouchLerp = 0;
  private turnVelocity = 0;
  private staminaUpgraded = false;
  private cameraCurrentPos = new THREE.Vector3(0, 3.2, 19);
  private cameraCurrentLook = new THREE.Vector3(0, 1.4, 13);
  private flashAimPos = new THREE.Vector3(0, 1.2, 5);
  private readonly radius = 0.34;

  constructor(scene: THREE.Scene) {
    this.buildDevModel();
    this.root.add(this.bodyPivot);
    this.root.position.copy(this.position);
    this.bodyPivot.rotation.y = this.facingYaw;
    scene.add(this.root);

    // Keep the near plane beyond the player’s hand to reduce self-shadowing.
    this.flashlight = new THREE.SpotLight(0xfff0d4, 0, 32, Math.PI * 0.24, 0.52, 1.35);
    this.flashlight.castShadow = false;
    scene.add(this.flashlight);
    scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    this.flashlightBeam = createVolumetricCone(0xffe9c2, 1.9, 8.2, 0.055, true);
    this.flashlightBeam.visible = false;
    scene.add(this.flashlightBeam);

    this.loadRealisticModel();
  }

  private flashlightShadows = false;

  public setFlashlightShadows(enabled: boolean, size = 512): void {
    this.flashlightShadows = enabled;
    const shadow = this.flashlight.shadow;
    if (shadow.mapSize.x !== size || !enabled) {
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(size, size);
    }
    shadow.camera.near = 0.35;
    shadow.camera.far = this.flashlight.distance;
    shadow.camera.updateProjectionMatrix();
    shadow.bias = -0.00018;
    shadow.normalBias = 0.018;
    this.flashlight.castShadow = enabled && this.flashlightOn;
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

  public setStaminaUpgraded(upgraded: boolean): void {
    this.staminaUpgraded = upgraded;
    this.stats.maxStamina = upgraded ? 160 : 100;
    this.stats.stamina = Math.min(this.stats.maxStamina, Math.max(this.stats.stamina, upgraded ? 160 : 100));
  }

  public setFlashlight(on: boolean): void {
    this.flashlightOn = on;
    this.flashlight.castShadow = this.flashlightShadows && on;
    this.flashlight.intensity = on ? 14.0 : 0;
    if (this.flashlightBeam) this.flashlightBeam.visible = on;
    if (this.flashlightTorch) this.flashlightTorch.visible = on;
    if (this.modelTorch) this.modelTorch.visible = on;
  }

  public toggleFlashlight(audio: AudioManager): void {
    this.setFlashlight(!this.flashlightOn);
    audio.playFlashlightClick();
  }

  public update(ctx: PlayerUpdateContext): void {
    const {
      dt,
      elapsed,
      input,
      collision,
      audio,
      camera,
      sensitivity,
      invertY,
      atmosphere,
      allowControl
    } = ctx;

    // 1. Camera orbit from mouse
    if (allowControl) {
      const { dx, dy } = input.consumeMouseDelta();
      const sens = 0.0028 * sensitivity;
      this.camYaw -= dx * sens;
      this.camPitch += (invertY ? -dy : dy) * sens;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch, -0.32, 1.05);
      this.turnVelocity = THREE.MathUtils.lerp(this.turnVelocity, THREE.MathUtils.clamp(dx * 0.004, -0.06, 0.06), Math.min(1, dt * 8));

      if (input.wasPressed('KeyF')) {
        this.toggleFlashlight(audio);
      }
    } else {
      input.consumeMouseDelta();
      this.turnVelocity = THREE.MathUtils.lerp(this.turnVelocity, 0, Math.min(1, dt * 8));
    }

    // 2. Movement & stances
    const moveAxis = allowControl ? input.getMoveAxis() : { x: 0, y: 0 };
    const isMoving = Math.hypot(moveAxis.x, moveAxis.y) > 0.05;
    const isInjured = this.stats.health < 35;

    this.isCrouching = allowControl && (input.isDown('KeyC') || input.isDown('ControlLeft'));
    const wantsSprint = allowControl && input.isDown('ShiftLeft') && !this.isCrouching && isMoving;

    if (wantsSprint && this.stats.stamina > 2) {
      this.isSprinting = true;
      const drain = this.staminaUpgraded ? 14 : 22;
      this.stats.stamina = Math.max(0, this.stats.stamina - drain * dt);
    } else {
      this.isSprinting = false;
      const regenBase = isMoving ? 10 : 18;
      const regen = this.staminaUpgraded ? regenBase * 1.5 : regenBase;
      this.stats.stamina = Math.min(this.stats.maxStamina, this.stats.stamina + regen * dt);
    }

    const targetStress = atmosphere === 'horror' ? 68 : atmosphere === 'dusk' ? 32 : 10;
    const stressRate = atmosphere === 'horror' ? 3.5 : 4.5;
    this.stats.stress = THREE.MathUtils.lerp(
      this.stats.stress,
      targetStress + (this.isSprinting && atmosphere === 'horror' ? 14 : 0),
      Math.min(1, dt * (stressRate * 0.08))
    );

    const speed = this.isCrouching ? 2.25 : this.isSprinting ? (this.staminaUpgraded ? 7.45 : 6.5) : 3.9;
    const charHeight = this.isCrouching ? 1.25 : 1.78;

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

    this.position.x = THREE.MathUtils.clamp(this.position.x, -56, 56);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -48, 28);

    // 4. Sync transforms & animate Dev
    this.root.position.copy(this.position);
    this.bodyPivot.rotation.y = this.facingYaw;
    if (this.contactShadow) {
      this.contactShadow.position.y = Math.max(0.015, ground.y - this.position.y + 0.015);
      const lift = Math.max(0, this.position.y - ground.y);
      const sc = Math.max(0.45, 1.0 - lift * 0.25);
      this.contactShadow.scale.set(sc, sc, 1);
    }
    this.animateCharacter(dt, elapsed, isMoving, isInjured, atmosphere, audio);

    // 5. Realistic handheld flashlight with subtle breathing sway + volumetric beam alignment
    const swayX = Math.sin(elapsed * (isMoving ? 6.5 : 1.8)) * (isMoving ? 0.04 : 0.012);
    const swayY = Math.cos(elapsed * (isMoving ? 13.0 : 2.3)) * (isMoving ? 0.03 : 0.012);
    const flashOrigin = new THREE.Vector3(0.22, 1.24 - this.crouchLerp * 0.34, 0.32);
    if (this.modelTorch && this.flashlightOn) {
      this.modelTorch.getWorldPosition(flashOrigin);
    } else {
      this.root.localToWorld(flashOrigin);
    }

    const lookDir = new THREE.Vector3(
      -Math.sin(this.camYaw) * Math.cos(this.camPitch) + swayX * 0.25,
      -Math.sin(this.camPitch) * 0.68 - 0.06 + swayY * 0.25,
      -Math.cos(this.camYaw) * Math.cos(this.camPitch)
    ).normalize();

    // Move the emitter ahead of the sleeve, even when walking backwards.
    flashOrigin.addScaledVector(lookDir, 0.34);
    this.flashlight.position.copy(flashOrigin);
    const desiredTarget = flashOrigin.clone().addScaledVector(lookDir, 12);
    this.flashAimPos.lerp(desiredTarget, Math.min(1, dt * 16));
    this.flashlightTarget.position.copy(this.flashAimPos);
    // Aim the hand-held prop in the same world direction as the existing spotlight.
    if (this.modelTorch?.parent && this.flashlightOn) {
      this.modelTorch.parent.getWorldQuaternion(this.torchParentRotation);
      this.torchWorldRotation.setFromUnitVectors(this.torchAxis, lookDir);
      this.modelTorch.quaternion.copy(this.torchParentRotation.invert()).multiply(this.torchWorldRotation);
    }

    if (this.flashlightBeam && this.flashlightOn) {
      const aimDir = this.flashAimPos.clone().sub(flashOrigin).normalize();
      this.flashlightBeam.position.copy(flashOrigin).addScaledVector(aimDir, 4.1);
      this.flashlightBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), aimDir);
    }

    // 6. Rock-steady, silky-smooth third-person camera (zero shake, zero tremor, zero head-bob!)
    const desired = this.computeDesiredCamera();
    const safePos = collision.clipCameraRay(desired.look, desired.pos, 0.32);
    const smooth = Math.min(1, dt * 11.5);
    this.cameraCurrentPos.lerp(safePos, smooth);
    this.cameraCurrentLook.lerp(desired.look, Math.min(1, dt * 14.0));

    camera.position.copy(this.cameraCurrentPos);
    camera.lookAt(this.cameraCurrentLook);

    const targetFov = this.isSprinting && isMoving ? 59 : this.isCrouching ? 50 : 54;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6));
      camera.updateProjectionMatrix();
    }
  }

  private computeDesiredCamera(): { pos: THREE.Vector3; look: THREE.Vector3 } {
    const dist = this.isCrouching ? 2.75 : 3.35;
    const pivotHeight = 1.54 - this.crouchLerp * 0.36;
    const shoulderOffsetX = Math.cos(this.camYaw) * 0.42;
    const shoulderOffsetZ = -Math.sin(this.camYaw) * 0.42;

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

  private animateCharacter(
    dt: number,
    elapsed: number,
    isMoving: boolean,
    isInjured: boolean,
    atmosphere: AtmosphereMode,
    audio: AudioManager
  ): void {
    this.crouchLerp = THREE.MathUtils.lerp(this.crouchLerp, this.isCrouching ? 1 : 0, Math.min(1, dt * 10));

    if (this.modelMixer) {
      this.animateRealisticModel(dt, elapsed, isMoving, isInjured, atmosphere, audio);
      return;
    }

    if (isMoving && this.isGrounded) {
      const cycleSpeed = this.isCrouching ? 5.6 : this.isSprinting ? 12.2 : isInjured ? 6.4 : 8.2;
      this.walkCycle += dt * cycleSpeed;
      const swing = this.isCrouching ? 0.34 : this.isSprinting ? 0.85 : isInjured ? 0.42 : 0.56;

      const s = Math.sin(this.walkCycle);
      this.leftLeg.rotation.x = s * swing;
      this.rightLeg.rotation.x = -s * swing;
      // Realistic knee flexion on back-swing
      this.leftShin.rotation.x = Math.max(0, -s * swing * 0.85) + this.crouchLerp * 0.4;
      this.rightShin.rotation.x = Math.max(0, s * swing * 0.85) + this.crouchLerp * 0.4;

      this.leftArm.rotation.x = -s * swing * 0.7;
      this.leftForearm.rotation.x = -0.25 - Math.max(0, s * 0.45);
      if (this.flashlightOn) {
        this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.78 + s * 0.08, dt * 10);
        this.rightForearm.rotation.x = -0.35;
      } else {
        this.rightArm.rotation.x = s * swing * 0.7;
        this.rightForearm.rotation.x = -0.25 - Math.max(0, -s * 0.45);
      }

      const bob = Math.abs(Math.cos(this.walkCycle)) * (this.isSprinting ? 0.068 : 0.036);
      this.torsoGroup.position.y = 0.9 - this.crouchLerp * 0.24 + bob;
      this.torsoGroup.rotation.x = this.isCrouching ? 0.32 : this.isSprinting ? 0.18 : isInjured ? 0.14 : 0.04;
      this.torsoGroup.rotation.y = s * (this.isSprinting ? 0.12 : 0.06);
      this.torsoGroup.rotation.z = isInjured ? 0.09 + Math.sin(this.walkCycle) * 0.05 : Math.cos(this.walkCycle) * 0.025;

      const stepInterval = this.isCrouching ? 0.56 : this.isSprinting ? 0.28 : 0.41;
      this.stepTimer += dt;
      if (this.stepTimer >= stepInterval) {
        this.stepTimer = 0;
        audio.playFootstep(this.currentSurface, this.isSprinting, this.isCrouching);
      }
    } else if (!this.isGrounded) {
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0.35, dt * 8);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, -0.25, dt * 8);
      this.leftShin.rotation.x = THREE.MathUtils.lerp(this.leftShin.rotation.x, 0.55, dt * 8);
      this.rightShin.rotation.x = THREE.MathUtils.lerp(this.rightShin.rotation.x, 0.35, dt * 8);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, -0.5, dt * 8);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.5, dt * 8);
      this.torsoGroup.position.y = 0.9;
      this.torsoGroup.rotation.x = 0.08;
    } else {
      const breathRate = atmosphere === 'horror' || isInjured ? 3.4 : 2.0;
      const breath = Math.sin(elapsed * breathRate) * (atmosphere === 'horror' ? 0.017 : 0.011);
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, dt * 9);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, dt * 9);
      this.leftShin.rotation.x = THREE.MathUtils.lerp(this.leftShin.rotation.x, this.crouchLerp * 0.45, dt * 9);
      this.rightShin.rotation.x = THREE.MathUtils.lerp(this.rightShin.rotation.x, this.crouchLerp * 0.45, dt * 9);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, isInjured ? -0.35 : 0.04, dt * 9);
      this.leftForearm.rotation.x = THREE.MathUtils.lerp(this.leftForearm.rotation.x, isInjured ? -0.65 : -0.14, dt * 9);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(
        this.rightArm.rotation.x,
        this.flashlightOn ? -0.82 : 0.04,
        dt * 9
      );
      this.rightForearm.rotation.x = THREE.MathUtils.lerp(
        this.rightForearm.rotation.x,
        this.flashlightOn ? -0.32 : -0.14,
        dt * 9
      );
      this.torsoGroup.position.y = 0.9 - this.crouchLerp * 0.24 + breath;
      this.torsoGroup.rotation.x = THREE.MathUtils.lerp(
        this.torsoGroup.rotation.x,
        this.isCrouching ? 0.3 : isInjured ? 0.12 : 0,
        dt * 9
      );
      this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, 0, dt * 7);
      this.torsoGroup.rotation.z = THREE.MathUtils.lerp(this.torsoGroup.rotation.z, isInjured ? 0.08 : 0, dt * 7);
      this.stepTimer = 0.22;
    }

    this.leftLeg.position.y = 0.8 - this.crouchLerp * 0.16;
    this.rightLeg.position.y = 0.8 - this.crouchLerp * 0.16;
    const nervousLook =
      !isMoving && atmosphere === 'horror' && this.stats.stress > 55
        ? Math.sin(elapsed * 1.15) * 0.18
        : 0;
    this.headGroup.rotation.y = THREE.MathUtils.lerp(this.headGroup.rotation.y, nervousLook, dt * 4);
    this.headGroup.rotation.x = THREE.MathUtils.clamp(-this.camPitch * 0.28, -0.25, 0.25);
  }


  private loadRealisticModel(): void {
    // Resolve against the page URL so deployments under a subfolder also work.
    const url = new URL('models/characters/player.glb', document.baseURI).href;
    new GLTFLoader().load(
      url,
      (gltf) => {
        const model = gltf.scene;
        model.name = 'DevRealisticVisual';
        // The supplied GLB is authored in metres, feet at the origin,
        // standing height 1.78 m and facing +Z, matching bodyPivot.
        model.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            // Limit costly shadow casting to major opaque character surfaces.
            object.castShadow = !/brow|eye|hair|lanyard|header|print|photo|webbing/i.test(object.name);
            object.receiveShadow = true;
            if (object instanceof THREE.SkinnedMesh) {
              // Prevent animated limbs from being incorrectly culled.
              object.frustumCulled = false;
            }
          }
        });

        const mixer = new THREE.AnimationMixer(model);
        const actions = new Map<string, THREE.AnimationAction>();
        for (const sourceClip of gltf.animations) {
          const clip = sourceClip.clone();
          const key = clip.name.trim().toLowerCase();
          if (key === 'jump') {
            // CollisionWorld already moves the root vertically. Keep the jump
            // pose but suppress the authored pelvis translation to avoid a
            // second simulated jump inside the visual character.
            for (const track of clip.tracks) {
              if (/pelvis.*\.position$/i.test(track.name) && track.getValueSize() === 3) {
                const x = track.values[0], y = track.values[1], z = track.values[2];
                for (let i = 0; i < track.values.length; i += 3) {
                  track.values[i] = x; track.values[i + 1] = y; track.values[i + 2] = z;
                }
              }
            }
          }
          const action = mixer.clipAction(clip);
          if (key === 'jump') {
            action.setLoop(THREE.LoopOnce, 1);
            action.clampWhenFinished = true;
          } else {
            action.setLoop(THREE.LoopRepeat, Infinity);
          }
          actions.set(key, action);
        }
        if (!actions.has('idle')) {
          console.warn('[Day Scholar] player.glb has no Idle clip. Keeping the original player.');
          return;
        }

        // Attach a lightweight clone of the original torch mesh to the
        // character's right hand; no extra light or shadow pass is created.
        let hand: THREE.Bone | null = null;
        let head: THREE.Bone | null = null;
        model.traverse((object) => {
          if (object instanceof THREE.Bone) {
            if (/^hand_r$/i.test(object.name)) hand = object;
            if (/^head$/i.test(object.name)) head = object;
          }
        });
        if (hand && this.flashlightTorch) {
          const torch = this.flashlightTorch.clone(true);
          torch.position.set(0.018, 0.055, 0.015);
          torch.rotation.set(0, 0, 0);
          torch.castShadow = false;
          torch.visible = this.flashlightOn;
          (hand as THREE.Bone).add(torch);
          this.modelTorch = torch;
        }

        this.bodyPivot.add(model);
        this.modelMixer = mixer;
        this.modelHead = head;
        for (const [name, action] of actions) this.modelActions.set(name, action);
        this.playModelAnimation('idle');
        this.modelMixer.update(0);
        this.primitiveVisual.visible = false;
        console.info('[Day Scholar] Realistic player loaded:', [...actions.keys()].join(', '));
      },
      undefined,
      (error) => {
        console.warn('[Day Scholar] Could not load player.glb; original character retained.', error);
      }
    );
  }

  private playModelAnimation(name: string): void {
    const next = this.modelActions.get(name) ?? this.modelActions.get('idle');
    if (!next || this.activeModelAction === next) return;
    if (this.fadingModelAction) {
      this.fadingModelAction.stop();
      this.fadingModelAction = null;
    }
    const previous = this.activeModelAction;
    const fade = name === 'jump' ? 0.10 : 0.18;
    next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
    if (previous) {
      previous.fadeOut(fade);
      next.fadeIn(fade);
      this.fadingModelAction = previous;
      this.modelFadeRemaining = fade;
    }
    // Match the original controller's jump duration (approximately 0.71 sec).
    if (name === 'jump') next.setEffectiveTimeScale(next.getClip().duration / 0.71);
    if (name === 'walk') next.setEffectiveTimeScale(1.15);
    this.activeModelAction = next;
  }

  private animateRealisticModel(
    dt: number,
    elapsed: number,
    isMoving: boolean,
    isInjured: boolean,
    atmosphere: AtmosphereMode,
    audio: AudioManager
  ): void {
    let state = 'idle';
    if (!this.isGrounded) state = 'jump';
    else if (this.isCrouching) state = isMoving ? 'crouchwalk' : 'crouchidle';
    else if (isMoving) state = this.isSprinting ? 'sprint' : 'walk';
    else if (this.flashlightOn) state = 'flashlightidle';

    this.playModelAnimation(state);
    this.modelMixer?.update(dt);
    if (this.fadingModelAction) {
      this.modelFadeRemaining -= dt;
      if (this.modelFadeRemaining <= 0) {
        this.fadingModelAction.stop();
        this.fadingModelAction = null;
      }
    }

    // Preserve original movement-dependent footsteps and camera crouch logic.
    if (isMoving && this.isGrounded) {
      const stepInterval = this.isCrouching ? 0.56 : this.isSprinting ? 0.28 : 0.41;
      this.stepTimer += dt;
      if (this.stepTimer >= stepInterval) {
        this.stepTimer = 0;
        audio.playFootstep(this.currentSurface, this.isSprinting, this.isCrouching);
      }
    } else {
      this.stepTimer = 0.22;
    }

    // Subtle nervous head turn without changing controller facing or camera.
    // The authored animation tracks reset head pose every mixer update.
    if (this.modelHead) {
      const nervous = !isMoving && atmosphere === 'horror' && this.stats.stress > 55
        ? Math.sin(elapsed * 1.15) * 0.10 : 0;
      this.modelHeadEuler.set(
        THREE.MathUtils.clamp(-this.camPitch * 0.12, -0.10, 0.10),
        nervous, isInjured ? 0.035 : 0
      );
      this.modelHeadAdjustment.setFromEuler(this.modelHeadEuler);
      this.modelHead.quaternion.multiply(this.modelHeadAdjustment);
    }
  }

  private buildDevModel(): void {
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: 0xc9936c,
      roughness: 0.56,
      metalness: 0.02,
      sheen: 0.25,
      sheenColor: new THREE.Color(0xe6b595),
      sheenRoughness: 0.7
    });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x141212, roughness: 0.84, metalness: 0.08 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0x1d2b3c, roughness: 0.86, metalness: 0.05 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.86 });
    const jeansMat = new THREE.MeshStandardMaterial({ color: 0x19202c, roughness: 0.9, metalness: 0.04 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e1f24, roughness: 0.55, metalness: 0.1 });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.65 });
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x262528, roughness: 0.88, metalness: 0.08 });
    const lanyardMat = new THREE.MeshStandardMaterial({ color: 0xb63d34, roughness: 0.55 });

    // Ground contact shadow disc
    this.contactShadow = createContactShadowDisc(0.42, 0.46);
    this.root.add(this.contactShadow);

    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.y = 0.9;
    this.bodyPivot.add(this.primitiveVisual);
    this.primitiveVisual.add(this.torsoGroup);

    // Sculpted tapered torso & pelvis (organic capsule-based silhouette, not a sharp box!)
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.17, 0.16, 14), jeansMat);
    pelvis.scale.set(1.08, 1, 0.72);
    pelvis.position.y = -0.02;
    pelvis.castShadow = true;
    this.torsoGroup.add(pelvis);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.175, 0.48, 16), shirtMat);
    chest.scale.set(1.06, 1, 0.68);
    chest.position.y = 0.27;
    chest.castShadow = true;
    chest.receiveShadow = true;
    this.torsoGroup.add(chest);

    // Rounded shoulders cap
    const shoulderCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.28, 6, 12), shirtMat);
    shoulderCap.rotation.z = Math.PI / 2;
    shoulderCap.position.set(0, 0.47, 0);
    shoulderCap.castShadow = true;
    this.torsoGroup.add(shoulderCap);

    // Shirt collar + Day Scholar ID lanyard & metallic clip
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 16), collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.53;
    this.torsoGroup.add(collar);

    const lanyard = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.012), lanyardMat);
    lanyard.position.set(0, 0.37, 0.145);
    this.torsoGroup.add(lanyard);

    const idCard = new THREE.Mesh(
      new THREE.BoxGeometry(0.078, 0.105, 0.012),
      new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.38, metalness: 0.1 })
    );
    idCard.position.set(0, 0.24, 0.15);
    this.torsoGroup.add(idCard);

    // Detailed contoured College Backpack with side pockets & zipper trim
    const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.22, 6, 14), bagMat);
    pack.scale.set(1.18, 1.0, 0.68);
    pack.position.set(0, 0.29, -0.2);
    pack.castShadow = true;
    this.torsoGroup.add(pack);

    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x363438, roughness: 0.85 })
    );
    pocket.position.set(0, 0.2, -0.29);
    this.torsoGroup.add(pocket);

    [-0.125, 0.125].forEach((sx) => {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.42, 0.28), bagMat);
      strap.position.set(sx, 0.32, -0.01);
      this.torsoGroup.add(strap);
    });

    // Sculpted Head (cranial sphere + tapered jaw + nose + ears + glossy eyes + layered hair)
    this.headGroup = new THREE.Group();
    this.headGroup.position.y = 0.61;
    this.torsoGroup.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.12, 12), skinMat);
    neck.position.y = -0.02;
    this.headGroup.add(neck);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.128, 18, 14), skinMat);
    cranium.scale.set(0.94, 1.08, 1.0);
    cranium.position.y = 0.145;
    cranium.castShadow = true;
    this.headGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.068, 0.1, 14), skinMat);
    jaw.position.set(0, 0.065, 0.018);
    this.headGroup.add(jaw);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 6), skinMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, 0.125, 0.128);
    this.headGroup.add(nose);

    [-0.118, 0.118].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), skinMat);
      ear.scale.set(0.55, 1.15, 0.75);
      ear.position.set(ex, 0.135, 0);
      this.headGroup.add(ear);
    });

    // Layered sculpted hair volume
    const hairMain = new THREE.Mesh(new THREE.SphereGeometry(0.136, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairMain.scale.set(0.96, 1.05, 1.04);
    hairMain.position.set(0, 0.158, -0.01);
    hairMain.castShadow = true;
    this.headGroup.add(hairMain);

    const hairSweep = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.11, 5, 10), hairMat);
    hairSweep.rotation.z = Math.PI * 0.42;
    hairSweep.position.set(0.02, 0.255, 0.055);
    this.headGroup.add(hairSweep);

    // Realistic eyes (sclera + dark iris + eyebrow)
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.12, metalness: 0.05 });
    const irisMat = new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.08, metalness: 0.2 });
    [-0.044, 0.044].forEach((ex) => {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), scleraMat);
      sclera.scale.set(1.15, 0.72, 0.6);
      sclera.position.set(ex, 0.15, 0.112);
      this.headGroup.add(sclera);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), irisMat);
      iris.position.set(ex, 0.15, 0.122);
      this.headGroup.add(iris);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.01, 0.012), hairMat);
      brow.position.set(ex, 0.178, 0.118);
      this.headGroup.add(brow);
    });

    // Articulated Arms (upper + forearm/elbow + hand + handheld metallic flashlight on right hand)
    const leftA = this.createArticulatedArm(-0.26, shirtMat, skinMat, false);
    this.leftArm = leftA.upper;
    this.leftForearm = leftA.forearm;

    const rightA = this.createArticulatedArm(0.26, shirtMat, skinMat, true);
    this.rightArm = rightA.upper;
    this.rightForearm = rightA.forearm;
    this.torsoGroup.add(this.leftArm, this.rightArm);

    // Articulated Legs (thigh + knee + calf + contoured sneaker)
    const leftL = this.createArticulatedLeg(-0.11, jeansMat, shoeMat, soleMat);
    this.leftLeg = leftL.thigh;
    this.leftShin = leftL.shin;

    const rightL = this.createArticulatedLeg(0.11, jeansMat, shoeMat, soleMat);
    this.rightLeg = rightL.thigh;
    this.rightShin = rightL.shin;
    this.primitiveVisual.add(this.leftLeg, this.rightLeg);
  }

  private createArticulatedArm(
    offsetX: number,
    shirtMat: THREE.Material,
    skinMat: THREE.Material,
    withTorch: boolean
  ): { upper: THREE.Group; forearm: THREE.Group } {
    const upper = new THREE.Group();
    upper.position.set(offsetX, 0.47, 0);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.16, 6, 10), shirtMat);
    sleeve.position.y = -0.11;
    sleeve.castShadow = true;
    upper.add(sleeve);

    const forearm = new THREE.Group();
    forearm.position.y = -0.24;
    upper.add(forearm);

    const lowerMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.16, 6, 10), skinMat);
    lowerMesh.position.y = -0.11;
    lowerMesh.castShadow = true;
    forearm.add(lowerMesh);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), skinMat);
    hand.scale.set(0.85, 1.15, 0.72);
    hand.position.y = -0.24;
    forearm.add(hand);

    if (withTorch) {
      const torchBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.018, 0.16, 10),
        new THREE.MeshStandardMaterial({ color: 0x20242a, metalness: 0.82, roughness: 0.28 })
      );
      torchBody.rotation.x = Math.PI / 2;
      torchBody.position.set(0, -0.25, 0.06);
      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.02, 10),
        new THREE.MeshBasicMaterial({ color: 0xfff5d8 })
      );
      lens.position.set(0, 0.082, 0);
      lens.rotation.x = -Math.PI / 2;
      torchBody.add(lens);
      torchBody.visible = false;
      this.flashlightTorch = torchBody;
      forearm.add(torchBody);
    }

    return { upper, forearm };
  }

  private createArticulatedLeg(
    offsetX: number,
    jeansMat: THREE.Material,
    shoeMat: THREE.Material,
    soleMat: THREE.Material
  ): { thigh: THREE.Group; shin: THREE.Group } {
    const thigh = new THREE.Group();
    thigh.position.set(offsetX, 0.8, 0);

    const upperLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.24, 6, 12), jeansMat);
    upperLeg.position.y = -0.18;
    upperLeg.castShadow = true;
    upperLeg.receiveShadow = true;
    thigh.add(upperLeg);

    const shin = new THREE.Group();
    shin.position.y = -0.38;
    thigh.add(shin);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.24, 6, 12), jeansMat);
    calf.position.y = -0.17;
    calf.castShadow = true;
    calf.receiveShadow = true;
    shin.add(calf);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.14, 6, 10), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.35, 0.05);
    shoe.castShadow = true;
    shin.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.026, 0.245), soleMat);
    sole.position.set(0, -0.395, 0.05);
    shin.add(sole);

    return { thigh, shin };
  }
}
