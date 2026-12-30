import * as THREE from 'three';
import type { BossHudState, CampusBossId } from '../types';

export interface CampusBossUpdateResult {
  playerDamaged: number;
  damageMessage?: string;
  stressDelta: number;
  soundCue?: 'shock' | 'step' | 'lunge';
}

interface BossConfig {
  id: CampusBossId;
  name: string;
  title: string;
  maxHp: number;
  accentHex: string;
  accentColor: number;
  bodyColor: number;
  weaknessHint: string;
  baseSpeed: number;
  chaseSpeed: number;
  soundSensitive?: boolean;
  teleportInterval?: number;
}

const BOSS_CONFIGS: Record<CampusBossId, BossConfig> = {
  lab_specimen: {
    id: 'lab_specimen',
    name: 'ECHO-047',
    title: 'The Lab Specimen • Science Block B-12',
    maxHp: 300,
    accentHex: '#4ef2ff',
    accentColor: 0x4ef2ff,
    bodyColor: 0x102836,
    weaknessHint: 'Flip the 2 glowing Lab Grounding Switches [E] or blast with [2]/[3]!',
    baseSpeed: 2.5,
    chaseSpeed: 3.4,
    teleportInterval: 8.5
  },
  curfew_shadow: {
    id: 'curfew_shadow',
    name: 'THE CURFEW SHADOW',
    title: 'Warden’s Echo • Hostel Wing A',
    maxHp: 300,
    accentHex: '#ff5247',
    accentColor: 0xff5247,
    bodyColor: 0x181014,
    weaknessHint: 'Hide in wardrobes [E] when chased! Flip all 3 Hallway Light Breakers!',
    baseSpeed: 2.7,
    chaseSpeed: 4.1
  },
  archive_auditor: {
    id: 'archive_auditor',
    name: 'THE ARCHIVE AUDITOR',
    title: 'Keeper of Erased Names • Exam & Admin Block',
    maxHp: 330,
    accentHex: '#ff3b5c',
    accentColor: 0xff3b5c,
    bodyColor: 0x241016,
    weaknessHint: 'Shatter the 3 glowing Crimson Ledgers [E] on the exam desks!',
    baseSpeed: 2.4,
    chaseSpeed: 3.5,
    teleportInterval: 10.0
  },
  silent_librarian: {
    id: 'silent_librarian',
    name: 'THE SILENT LIBRARIAN',
    title: 'Guardian of Forbidden Memory • Central Library',
    maxHp: 330,
    accentHex: '#f5c76b',
    accentColor: 0xf5c76b,
    bodyColor: 0x18142a,
    weaknessHint: 'Crouch [C] to stay quiet! Ignite all 3 Brass Reading Lamps [E]!',
    baseSpeed: 1.6,
    chaseSpeed: 4.5,
    soundSensitive: true
  }
};

export class CampusGuardianBoss {
  public readonly group = new THREE.Group();
  public readonly id: CampusBossId;
  private readonly scene: THREE.Scene;
  private readonly cfg: BossConfig;

  private active = false;
  private defeated = false;
  private hp: number;
  private maxHp: number;
  private stunnedTimer = 0;
  private exposedTimer = 0;
  private attackCooldown = 2.6;
  private touchCooldown = 0;
  private teleportCooldown = 6.5;

  private bodyPivot = new THREE.Group();
  private auraLight!: THREE.PointLight;
  private haloRing!: THREE.Mesh;
  private shockwaveMesh!: THREE.Mesh;
  private shockwaveActive = false;
  private shockwaveRadius = 0;
  private shockwaveHitPlayer = false;
  private shockwaveOrigin = new THREE.Vector3();

  private hazardZoneMesh!: THREE.Mesh;
  private hazardTimer = 0;
  private hazardPos = new THREE.Vector3();

  constructor(scene: THREE.Scene, id: CampusBossId, spawnPos: THREE.Vector3) {
    this.scene = scene;
    this.id = id;
    this.cfg = BOSS_CONFIGS[id];
    this.hp = this.cfg.maxHp;
    this.maxHp = this.cfg.maxHp;

    this.group.position.copy(spawnPos);
    this.group.visible = false;
    this.buildVisual();
    scene.add(this.group);
  }

  private buildVisual(): void {
    const cloakMat = new THREE.MeshStandardMaterial({
      color: this.cfg.bodyColor,
      roughness: 0.72,
      metalness: 0.25,
      emissive: this.cfg.accentColor,
      emissiveIntensity: 0.16
    });
    const glowMat = new THREE.MeshBasicMaterial({ color: this.cfg.accentColor });

    // Grounded contact shadow disc (lightweight, zero shadow-map cost)
    const contact = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.52, depthWrite: false })
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.03;
    this.group.add(contact);

    // Tall ominous silhouette body
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.56, 1.95, 10), cloakMat);
    robe.position.y = 1.05;
    this.bodyPivot.add(robe);

    const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.32, 0.42), cloakMat);
    shoulders.position.y = 1.96;
    this.bodyPivot.add(shoulders);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), cloakMat);
    head.position.y = 2.34;
    this.bodyPivot.add(head);

    // Glowing eyes
    [-0.08, 0.08].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), glowMat);
      eye.position.set(ex, 2.36, 0.21);
      this.bodyPivot.add(eye);
    });

    // Unique signature prop per building boss
    if (this.id === 'lab_specimen') {
      // Orbiting electric containment arcs
      for (let i = 0; i < 2; i++) {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(0.75 + i * 0.2, 0.025, 8, 24),
          new THREE.MeshBasicMaterial({ color: 0x4ef2ff, transparent: true, opacity: 0.78 })
        );
        arc.position.y = 1.45;
        arc.rotation.x = Math.PI * 0.38 * (i === 0 ? 1 : -1);
        this.bodyPivot.add(arc);
      }
    } else if (this.id === 'curfew_shadow') {
      // Red glowing curfew lantern held in right hand
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.78, 8), cloakMat);
      arm.position.set(0.55, 1.72, 0.28);
      arm.rotation.x = -Math.PI * 0.35;
      this.bodyPivot.add(arm);
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.28, 8), glowMat);
      lantern.position.set(0.55, 1.48, 0.62);
      this.bodyPivot.add(lantern);
    } else if (this.id === 'archive_auditor') {
      // Tall crimson stamp staff
      const staff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 2.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x3b1218, metalness: 0.7, roughness: 0.3 })
      );
      staff.position.set(0.62, 1.35, 0.22);
      this.bodyPivot.add(staff);
      const seal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glowMat);
      seal.position.set(0.62, 2.65, 0.22);
      this.bodyPivot.add(seal);
    } else {
      // Silent Librarian — floating orbiting golden pages
      for (let i = 0; i < 5; i++) {
        const page = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.32, 0.02),
          new THREE.MeshBasicMaterial({ color: 0xf7dca0 })
        );
        const a = (i / 5) * Math.PI * 2;
        page.position.set(Math.cos(a) * 0.92, 1.45 + (i % 2) * 0.3, Math.sin(a) * 0.92);
        this.bodyPivot.add(page);
      }
    }

    // Vulnerability halo ring
    this.haloRing = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.05, 24),
      new THREE.MeshBasicMaterial({
        color: this.cfg.accentColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65
      })
    );
    this.haloRing.rotation.x = -Math.PI / 2;
    this.haloRing.position.y = 0.08;
    this.group.add(this.haloRing);

    this.auraLight = new THREE.PointLight(this.cfg.accentColor, 4.8, 13, 1.6);
    this.auraLight.position.set(0, 2.0, 0.3);
    this.group.add(this.auraLight);
    this.group.add(this.bodyPivot);

    // Expanding ground shockwave ring (player jumps [Space] or steps back to dodge!)
    this.shockwaveMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1.0, 32),
      new THREE.MeshBasicMaterial({
        color: this.cfg.accentColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85
      })
    );
    this.shockwaveMesh.rotation.x = -Math.PI / 2;
    this.shockwaveMesh.visible = false;
    this.scene.add(this.shockwaveMesh);

    // Floor trap ring (used by Archive Auditor & Lab Specimen)
    this.hazardZoneMesh = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 24),
      new THREE.MeshBasicMaterial({
        color: this.cfg.accentColor,
        transparent: true,
        opacity: 0.35,
        depthWrite: false
      })
    );
    this.hazardZoneMesh.rotation.x = -Math.PI / 2;
    this.hazardZoneMesh.visible = false;
    this.scene.add(this.hazardZoneMesh);
  }

  public activate(): void {
    if (this.defeated) return;
    this.active = true;
    this.group.visible = true;
    this.attackCooldown = 2.4;
    this.touchCooldown = 1.2;
  }

  public setAlreadyDefeated(): void {
    this.defeated = true;
    this.active = false;
    this.hp = 0;
    this.group.visible = false;
  }

  public isActive(): boolean {
    return this.active && !this.defeated;
  }

  public isDefeated(): boolean {
    return this.defeated;
  }

  public getPosition(): THREE.Vector3 {
    return this.group.position;
  }

  public expose(duration: number): void {
    this.exposedTimer = Math.max(this.exposedTimer, duration);
  }

  public stun(duration: number): void {
    this.stunnedTimer = Math.max(this.stunnedTimer, duration);
    this.exposedTimer = Math.max(this.exposedTimer, duration + 1.5);
  }

  public takeDamage(amount: number, bonusMultiplier = 1): { dealt: number; defeatedNow: boolean; critical: boolean } {
    if (!this.active || this.defeated) return { dealt: 0, defeatedNow: false, critical: false };
    const isCrit = this.exposedTimer > 0 || this.stunnedTimer > 0 || bonusMultiplier > 1.2;
    const dealt = Math.round(amount * bonusMultiplier * (this.exposedTimer > 0 ? 1.35 : 1.0));
    this.hp = Math.max(0, this.hp - dealt);
    if (this.hp <= 0) {
      this.defeated = true;
      this.active = false;
      this.group.visible = false;
      this.shockwaveMesh.visible = false;
      this.hazardZoneMesh.visible = false;
      return { dealt, defeatedNow: true, critical: isCrit };
    }
    return { dealt, defeatedNow: false, critical: isCrit };
  }

  public getHudState(): BossHudState | null {
    if (!this.active || this.defeated) return null;
    const phase: 1 | 2 = this.hp <= this.maxHp * 0.5 ? 2 : 1;
    return {
      visible: true,
      id: this.id,
      name: this.cfg.name,
      title: this.cfg.title,
      hp: this.hp,
      maxHp: this.maxHp,
      phase,
      exposed: this.exposedTimer > 0,
      stunned: this.stunnedTimer > 0,
      weaknessHint: this.cfg.weaknessHint,
      accentHex: this.cfg.accentHex,
      index: 1,
      total: 1
    };
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    isPlayerHidden: boolean,
    isPlayerCrouching: boolean,
    playerSpeed: number,
    arenaBounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  ): CampusBossUpdateResult {
    const res: CampusBossUpdateResult = { playerDamaged: 0, stressDelta: 0 };
    if (!this.active || this.defeated) return res;

    this.stunnedTimer = Math.max(0, this.stunnedTimer - dt);
    this.exposedTimer = Math.max(0, this.exposedTimer - dt);
    this.touchCooldown = Math.max(0, this.touchCooldown - dt);

    // Subtle floating motion
    this.bodyPivot.position.y = Math.sin(elapsed * 3.1) * 0.14;
    this.haloRing.rotation.z += dt * (this.stunnedTimer > 0 ? 5.0 : 1.6);
    this.auraLight.intensity = this.stunnedTimer > 0 ? 2.0 : 4.8 + Math.sin(elapsed * 5.2) * 1.1;

    // Update expanding shockwave
    if (this.shockwaveActive) {
      this.shockwaveRadius += dt * 7.2;
      this.shockwaveMesh.scale.setScalar(this.shockwaveRadius);
      const distPlayer = Math.hypot(
        playerPos.x - this.shockwaveOrigin.x,
        playerPos.z - this.shockwaveOrigin.z
      );
      if (
        !this.shockwaveHitPlayer &&
        !isPlayerHidden &&
        playerPos.y < 0.52 &&
        Math.abs(distPlayer - this.shockwaveRadius) < 0.65
      ) {
        this.shockwaveHitPlayer = true;
        res.playerDamaged += 16;
        res.damageMessage = `${this.cfg.name}'s pulse hit you! Jump [Space] over rings!`;
      }
      if (this.shockwaveRadius > 10.5) {
        this.shockwaveActive = false;
        this.shockwaveMesh.visible = false;
      }
    }

    // Update floor hazard zone
    if (this.hazardTimer > 0) {
      this.hazardTimer -= dt;
      const mat = this.hazardZoneMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.25 + Math.abs(Math.sin(elapsed * 10)) * 0.35;
      if (this.hazardTimer <= 0) {
        this.hazardZoneMesh.visible = false;
        if (!isPlayerHidden && Math.hypot(playerPos.x - this.hazardPos.x, playerPos.z - this.hazardPos.z) < 2.2) {
          res.playerDamaged += 18;
          res.damageMessage = `Caught inside ${this.cfg.name}'s cursed seal! Keep moving!`;
        }
      }
    }

    if (this.stunnedTimer > 0) {
      return res;
    }

    // Movement & pursuit AI
    const toPlayerX = playerPos.x - this.group.position.x;
    const toPlayerZ = playerPos.z - this.group.position.z;
    const dist = Math.hypot(toPlayerX, toPlayerZ);

    const phaseMult = this.hp <= this.maxHp * 0.5 ? 1.18 : 1.0;

    if (isPlayerHidden) {
      // Patrol peacefully along center axis while player is hidden in wardrobe
      const patrolZ = Math.sin(elapsed * 0.55) * 6.5;
      const dz = patrolZ - this.group.position.z;
      const moveZ = Math.sign(dz) * Math.min(Math.abs(dz), this.cfg.baseSpeed * 0.75 * dt);
      this.group.position.z += moveZ;
      this.group.rotation.y = moveZ >= 0 ? 0 : Math.PI;
    } else {
      let speed = this.cfg.baseSpeed * phaseMult;
      if (this.cfg.soundSensitive) {
        // Silent Librarian tracks noise: slow when player crouches, fast when sprinting!
        if (isPlayerCrouching || playerSpeed < 0.4) {
          speed = 1.05;
        } else if (playerSpeed > 4.2) {
          speed = this.cfg.chaseSpeed * phaseMult;
        } else {
          speed = 2.6 * phaseMult;
        }
      } else if (dist < 11) {
        speed = this.cfg.chaseSpeed * phaseMult;
      }

      if (dist > 0.6) {
        this.group.position.x += (toPlayerX / dist) * speed * dt;
        this.group.position.z += (toPlayerZ / dist) * speed * dt;
        this.group.rotation.y = Math.atan2(toPlayerX, toPlayerZ);
      }

      // Keep inside room bounds
      this.group.position.x = THREE.MathUtils.clamp(this.group.position.x, arenaBounds.minX, arenaBounds.maxX);
      this.group.position.z = THREE.MathUtils.clamp(this.group.position.z, arenaBounds.minZ, arenaBounds.maxZ);

      // Proximity stress
      if (dist < 7.5) {
        res.stressDelta += (7.5 - dist) * 1.45 * dt;
      }

      // Direct melee contact
      if (dist < 1.35 && this.touchCooldown <= 0) {
        this.touchCooldown = 1.85;
        res.playerDamaged += 18;
        res.damageMessage = `${this.cfg.name} struck you! Keep moving or trigger the room mechanism!`;
        res.soundCue = 'lunge';
      }

      // Special shockwave / hazard attacks
      this.attackCooldown -= dt;
      if (this.attackCooldown <= 0) {
        this.attackCooldown = this.hp <= this.maxHp * 0.5 ? 4.0 : 5.2;
        if (!this.shockwaveActive && dist < 13) {
          this.shockwaveActive = true;
          this.shockwaveRadius = 0.8;
          this.shockwaveHitPlayer = false;
          this.shockwaveOrigin.copy(this.group.position);
          this.shockwaveMesh.position.set(this.group.position.x, 0.08, this.group.position.z);
          this.shockwaveMesh.scale.setScalar(0.8);
          this.shockwaveMesh.visible = true;
          res.soundCue = 'shock';
        } else if (this.hazardTimer <= 0) {
          this.hazardPos.set(playerPos.x, 0.07, playerPos.z);
          this.hazardZoneMesh.position.copy(this.hazardPos);
          this.hazardZoneMesh.visible = true;
          this.hazardTimer = 1.85;
          res.soundCue = 'shock';
        }
      }

      // Teleport flicker for Lab Specimen & Archive Auditor
      if (this.cfg.teleportInterval) {
        this.teleportCooldown -= dt;
        if (this.teleportCooldown <= 0 && dist > 6.5) {
          this.teleportCooldown = this.cfg.teleportInterval;
          const angle = Math.random() * Math.PI * 2;
          const tx = THREE.MathUtils.clamp(playerPos.x + Math.cos(angle) * 5.2, arenaBounds.minX, arenaBounds.maxX);
          const tz = THREE.MathUtils.clamp(playerPos.z + Math.sin(angle) * 5.2, arenaBounds.minZ, arenaBounds.maxZ);
          this.group.position.set(tx, 0, tz);
        }
      }
    }

    return res;
  }

  public dispose(): void {
    this.scene.remove(this.group);
    this.scene.remove(this.shockwaveMesh);
    this.scene.remove(this.hazardZoneMesh);
    this.shockwaveMesh.geometry.dispose();
    (this.shockwaveMesh.material as THREE.Material).dispose();
    this.hazardZoneMesh.geometry.dispose();
    (this.hazardZoneMesh.material as THREE.Material).dispose();
  }
}
