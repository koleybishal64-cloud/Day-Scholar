import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import { createRealisticWaterMaterial } from '../core/WaterShader';
import { NpcActor } from '../entities/NpcActor';
import type { Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface FinalNightmareCallbacks {
  onCompleteShrine: (index: number) => void;
  onTalkShiftingNpc: (who: 'kunal' | 'ishan' | 'shetal' | 'aria') => void;
  onInspectAriaNote: () => void;
  onConfrontWaiting: () => void;
  onAlignTruthSeal: (index: number) => void;
  onExitFinal: () => void;
}

interface FloorFragment {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  falling: boolean;
  drop: number;
  tiltAxis: THREE.Vector3;
}

interface MemoryOrb {
  mesh: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
  basePos: THREE.Vector3;
}

export class FinalNightmareScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly collision: CollisionWorld;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly npcs: Array<{ actor: NpcActor; baseX: number; baseZ: number; phase: number }> = [];
  private readonly shrineMeshes: THREE.Mesh[] = [];
  private readonly shrineLights: THREE.PointLight[] = [];
  private readonly truthSealMeshes: THREE.Mesh[] = [];
  private readonly truthSealLights: THREE.PointLight[] = [];
  private readonly truthSealInteracts: Interactable[] = [];
  private readonly outerFragments: FloorFragment[] = [];
  private readonly orbs: MemoryOrb[] = [];
  private readonly skyShards: THREE.Points;

  private sunLight!: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private pondWaterMat!: THREE.ShaderMaterial;
  private confrontInteract!: Interactable;
  private exitInteract!: Interactable;

  private shrinesCleared = new Set<number>();
  private truthSealsAligned = new Set<number>();
  private bossFightActive = false;
  private arenaFractured = false;
  private bossCompleted = false;

  constructor(
    scene: THREE.Scene,
    collision: CollisionWorld,
    callbacks: FinalNightmareCallbacks,
    state: {
      shrineIds: number[];
      bossDefeated: boolean;
    }
  ) {
    this.scene = scene;
    this.collision = collision;
    this.textures = createTextureLibrary();
    this.bossCompleted = state.bossDefeated;
    state.shrineIds.forEach((n) => this.shrinesCleared.add(n));
    collision.clear();

    this.fog = new THREE.FogExp2(0x11070d, 0.025);
    this.scene.fog = this.fog;
    this.scene.background = this.fog.color.clone();

    const hemi = new THREE.HemisphereLight(0xd96678, 0x160a14, 0.78);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0xffb4a8, 0.62);
    this.sunLight.position.set(10, 18, 12);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    // Dramatic corridor & 6-realm accent lighting
    [
      [0, 6.5, -13.5, 0xff3b52, 11.0], // North end: The One Who Was Waiting
      [0, 5.5, 0, 0x4de6ff, 9.0], // Central Pond Mirror
      [-12, 5.0, -10, 0xc47b54, 6.0], // Hostel Wing fragment
      [-12, 5.0, 10, 0xd8b46e, 6.0], // Exam Block fragment
      [12, 5.0, -10, 0x9d74e6, 6.0], // Infinite Library fragment
      [12, 5.0, 10, 0xd15a6a, 6.0] // Theatre fragment
    ].forEach(([lx, ly, lz, color, inten]) => {
      const pl = new THREE.PointLight(color, inten, 19, 1.4);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
      this.lights.push(pl);
    });

    const coreFloorMat = new THREE.MeshStandardMaterial({
      map: this.textures.corridorTile,
      color: 0x35252d,
      roughness: 0.55
    });
    const fragFloorMat = new THREE.MeshStandardMaterial({
      map: this.textures.paving,
      color: 0x2a1d24,
      roughness: 0.72
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      map: this.textures.plasterCream,
      color: 0x44333a,
      roughness: 0.82
    });

    // --- SAFE CENTRAL CORRIDOR & CROSS-BRIDGES (Always intact during Phase 3!) ---
    const mainStrip = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.35, 36.0), coreFloorMat);
    mainStrip.position.set(0, -0.18, 0);
    mainStrip.receiveShadow = true;
    this.group.add(mainStrip);

    const crossStrip = new THREE.Mesh(new THREE.BoxGeometry(36.0, 0.35, 9.0), coreFloorMat);
    crossStrip.position.set(0, -0.19, 0);
    crossStrip.receiveShadow = true;
    this.group.add(crossStrip);

    // --- 8 BREAKABLE OUTER FLOOR QUADRANTS (Drop into the crimson void in Phase 3!) ---
    const fragPositions: Array<[number, number]> = [
      [-11.5, -11.5],
      [-11.5, -5.8],
      [-11.5, 5.8],
      [-11.5, 11.5],
      [11.5, -11.5],
      [11.5, -5.8],
      [11.5, 5.8],
      [11.5, 11.5]
    ];
    fragPositions.forEach(([fx, fz], idx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.35, 6.4), fragFloorMat);
      const bp = new THREE.Vector3(fx, -0.2, fz);
      m.position.copy(bp);
      this.group.add(m);
      this.outerFragments.push({
        mesh: m,
        basePos: bp,
        falling: false,
        drop: 0,
        tiltAxis: new THREE.Vector3(idx % 2 === 0 ? 1 : -1, 0, idx % 3 === 0 ? 1 : -1).normalize()
      });
    });

    // Outer invisible boundary barriers (36m x 36m)
    this.collision.addBox('fn_n', 0, 4, -17.8, 36, 8, 0.6);
    this.collision.addBox('fn_s', 0, 4, 17.8, 36, 8, 0.6);
    this.collision.addBox('fn_w', -17.8, 4, 0, 0.6, 8, 36);
    this.collision.addBox('fn_e', 17.8, 4, 0, 0.6, 8, 36);

    // Distorted College Corridor Pillars lining the main walkway
    [-4.8, 4.8].forEach((px) => {
      [-12, -6, 6, 12].forEach((pz, i) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.85, 6.2, 0.85), pillarMat);
        p.position.set(px, 3.1, pz);
        p.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.04;
        this.group.add(p);
        this.collision.addBox(`fn_p_${px}_${pz}`, px, 2.5, pz, 0.9, 5, 0.9);
      });
    });

    // --- CENTRAL ORIGINAL COLLEGE POND MIRROR (x = 0, z = 0) ---
    const pondRim = new THREE.Mesh(
      new THREE.TorusGeometry(3.1, 0.25, 10, 32),
      new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.7 })
    );
    pondRim.rotation.x = Math.PI / 2;
    pondRim.position.set(0, 0.14, 0);
    this.group.add(pondRim);

    this.pondWaterMat = createRealisticWaterMaterial({
      deepColor: 0x05141c,
      shallowColor: 0x1b5c6e,
      skyColor: 0x3b1a28,
      specularColor: 0x7aeaff,
      opacity: 0.94,
      waveScale: 1.1,
      ritualGlow: 0.85
    });
    const pondWater = new THREE.Mesh(new THREE.CircleGeometry(3.0, 48), this.pondWaterMat);
    pondWater.rotation.x = -Math.PI / 2;
    pondWater.position.set(0, 0.06, 0);
    this.group.add(pondWater);

    // --- VISUAL LANDMARKS FROM ALL 6 PREVIOUS BOSS LEVELS ---
    // 1. Exam Block Desk + 03:17 Clock (SW: -12, 10)
    const examDesk = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.85, 1.0),
      new THREE.MeshStandardMaterial({ map: this.textures.woodDark, color: 0x6b4c32 })
    );
    examDesk.position.set(-12.5, 0.42, 10.5);
    this.group.add(examDesk);
    const examClock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.12, 18),
      new THREE.MeshStandardMaterial({ color: 0xe6d6b0, emissive: 0xd8b46e, emissiveIntensity: 0.45 })
    );
    examClock.rotation.x = Math.PI / 2;
    examClock.position.set(-12.5, 2.8, 12.2);
    this.group.add(examClock);

    // 2. Hostel Iron Bed + Curfew Bell (NW: -12.5, -10.5)
    const hostelBed = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.7, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x4a352c, metalness: 0.5 })
    );
    hostelBed.position.set(-12.5, 0.35, -10.5);
    this.group.add(hostelBed);

    // 3. Flooded Lab Glass Chamber (West: -14, 0)
    const labTank = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 3.2, 16),
      new THREE.MeshStandardMaterial({
        color: 0x52c8e8,
        emissive: 0x248aa8,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.55
      })
    );
    labTank.position.set(-14.2, 1.6, 0);
    this.group.add(labTank);

    // 4. Theatre Crimson Curtains & Puppet Crossbar (SE: 12.5, 10.5)
    const curtain = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 4.2, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x6b1420, emissive: 0x3b0810, emissiveIntensity: 0.4 })
    );
    curtain.position.set(12.5, 2.1, 12.2);
    this.group.add(curtain);

    // 5. Infinite Library Floating Violet Shelf (NE: 12.5, -10.5)
    const violetShelf = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 4.8, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x2d1e42, emissive: 0x5e3ba8, emissiveIntensity: 0.45 })
    );
    violetShelf.position.set(12.5, 2.8, -12.2);
    this.group.add(violetShelf);

    // 6. Buried Tower Brass Filing Cabinet & Eye (East: 14.2, 0)
    const towerCab = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 3.6, 2.6),
      new THREE.MeshStandardMaterial({ color: 0x2c3038, metalness: 0.65 })
    );
    towerCab.position.set(14.6, 1.8, 0);
    this.group.add(towerCab);

    // --- 7 MEMORY CHALLENGES (1 per Boss World + Central Pond!) ---
    const shrineSpecs: Array<{ index: number; x: number; z: number; color: number; label: string }> = [
      { index: 0, x: -12.5, z: 9.2, color: 0xd8b46e, label: 'Memory Challenge I — Erased Exam Desk (Roll 047)' },
      { index: 1, x: -12.5, z: -9.2, color: 0xc47b54, label: 'Memory Challenge II — Hostel Room 104 Bell' },
      { index: 2, x: -12.2, z: 0, color: 0x4ea7c9, label: 'Memory Challenge III — Flooded Lab Tank' },
      { index: 3, x: 12.5, z: 9.2, color: 0xd15a6a, label: 'Memory Challenge IV — Puppet Theatre Strings' },
      { index: 4, x: 12.5, z: -9.2, color: 0x9d74e6, label: 'Memory Challenge V — Infinite Library Tome' },
      { index: 5, x: 12.2, z: 0, color: 0xe09a43, label: 'Memory Challenge VI — Headmaster’s File #047' },
      { index: 6, x: 0, z: 2.8, color: 0x5be3f0, label: 'Memory Challenge VII — Purpose of the Original Pond' }
    ];

    shrineSpecs.forEach((s) => {
      const done = this.shrinesCleared.has(s.index) || state.bossDefeated;
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.38, 1),
        new THREE.MeshStandardMaterial({
          color: s.color,
          emissive: s.color,
          emissiveIntensity: done ? 0.35 : 2.0
        })
      );
      orb.position.set(s.x, 1.45, s.z);
      orb.visible = !done;
      this.group.add(orb);
      this.shrineMeshes.push(orb);

      const sl = new THREE.PointLight(s.color, done ? 0 : 6.0, 9, 1.4);
      sl.position.set(s.x, 1.9, s.z);
      this.scene.add(sl);
      this.lights.push(sl);
      this.shrineLights.push(sl);

      const inter: Interactable = {
        id: `fn_shrine_${s.index}`,
        label: s.label,
        position: { x: s.x, y: 1.1, z: s.z },
        radius: 2.8,
        enabled: !done,
        onInteract: () => {
          this.shrinesCleared.add(s.index);
          orb.visible = false;
          sl.intensity = 0;
          inter.enabled = false;
          callbacks.onCompleteShrine(s.index);
        }
      };
      this.interactables.push(inter);
    });

    // --- SHIFTING VERSIONS OF KUNAL, ISHAN, SHETAL & ARIA ---
    const npcConfigs: Array<{
      who: 'kunal' | 'ishan' | 'shetal' | 'aria';
      name: string;
      x: number;
      z: number;
      yaw: number;
      topColor: number;
      hairLong?: boolean;
      label: string;
    }> = [
      { who: 'kunal', name: 'Kunal', x: -6.2, z: 7.4, yaw: 0.6, topColor: 0x3b6e52, label: 'Speak to Kunal (Shifting Memory)' },
      { who: 'ishan', name: 'Ishan', x: 6.2, z: 7.4, yaw: -0.6, topColor: 0x9b5435, label: 'Speak to Ishan (Shifting Memory)' },
      { who: 'shetal', name: 'Shetal', x: -6.2, z: -5.4, yaw: 0.8, topColor: 0x8f3f4f, hairLong: true, label: 'Speak to Shetal (Shifting Memory)' },
      { who: 'aria', name: 'Aria', x: 3.4, z: 3.8, yaw: -0.5, topColor: 0x3b4d6e, hairLong: true, label: 'Speak to Aria (By the Pond)' }
    ];
    npcConfigs.forEach((nc, idx) => {
      const actor = new NpcActor({
        name: nc.name,
        x: nc.x,
        z: nc.z,
        yaw: nc.yaw,
        topColor: nc.topColor,
        bottomColor: 0x222632,
        hairLong: nc.hairLong
      });
      this.group.add(actor.group);
      this.npcs.push({ actor, baseX: nc.x, baseZ: nc.z, phase: idx * 1.4 });
      this.interactables.push({
        id: `fn_npc_${nc.who}`,
        label: nc.label,
        position: { x: nc.x, y: 1.1, z: nc.z },
        radius: 2.6,
        enabled: !state.bossDefeated,
        onInteract: () => callbacks.onTalkShiftingNpc(nc.who)
      });
    });

    // Optional Secret: Aria's Confessional Note
    this.interactables.push({
      id: 'fn_secret_aria_note',
      label: 'Read Aria’s Confessional Note [Secret]',
      position: { x: -3.2, y: 1.0, z: 3.4 },
      radius: 2.4,
      enabled: true,
      onInteract: callbacks.onInspectAriaNote
    });

    // --- CONFRONTATION TRIGGER AT NORTH END OF CORRIDOR ---
    this.confrontInteract = {
      id: 'fn_confront_waiting',
      label: 'Confront The One Who Was Waiting',
      position: { x: 0, y: 1.2, z: -12.6 },
      radius: 3.6,
      enabled: !state.bossDefeated,
      onInteract: callbacks.onConfrontWaiting
    };
    this.interactables.push(this.confrontInteract);

    // --- PHASE 3: 3 FRACTURED TRUTH SEALS (On Safe Central Cross-Bridges!) ---
    [
      [0, 1.45, -8.5],
      [-8.5, 1.45, 0],
      [8.5, 1.45, 0]
    ].forEach(([tx, ty, tz], idx) => {
      const sm = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.46, 1),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0x5be3f0,
          emissiveIntensity: 2.4
        })
      );
      sm.position.set(tx, ty, tz);
      sm.visible = false;
      this.group.add(sm);
      this.truthSealMeshes.push(sm);

      const tl = new THREE.PointLight(0x5be3f0, 0, 12, 1.4);
      tl.position.set(tx, ty + 0.5, tz);
      this.scene.add(tl);
      this.lights.push(tl);
      this.truthSealLights.push(tl);

      const ti: Interactable = {
        id: `fn_truth_seal_${idx}`,
        label: `Align Fractured Truth Seal ${idx + 1}/3`,
        position: { x: tx, y: 1.2, z: tz },
        radius: 3.0,
        enabled: false,
        onInteract: () => {
          this.truthSealsAligned.add(idx);
          sm.visible = false;
          tl.intensity = 0;
          ti.enabled = false;
          callbacks.onAlignTruthSeal(idx);
        }
      };
      this.truthSealInteracts.push(ti);
      this.interactables.push(ti);
    });

    // 4 Respawning Golden Memory Orbs on Safe Cross-Bridges
    [
      new THREE.Vector3(-3.6, 1.15, -4.0),
      new THREE.Vector3(3.6, 1.15, -4.0),
      new THREE.Vector3(-3.6, 1.15, 5.5),
      new THREE.Vector3(3.6, 1.15, 5.5)
    ].forEach((bp) => {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.25, 1),
        new THREE.MeshBasicMaterial({ color: 0xf4cf76 })
      );
      m.position.copy(bp);
      m.visible = false;
      this.group.add(m);
      this.orbs.push({ mesh: m, active: false, respawnTimer: 0, basePos: bp });
    });

    // South Return Portal
    this.exitInteract = {
      id: 'fn_exit_door',
      label: 'Return to Sanctum of Seven Doors',
      position: { x: 0, y: 1.2, z: 16.4 },
      radius: 2.8,
      enabled: true,
      onInteract: callbacks.onExitFinal
    };
    this.interactables.push(this.exitInteract);

    // Floating mirror glass shards suspended across the sky
    const count = 240;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 38;
      pts[i * 3 + 1] = Math.random() * 14 + 0.8;
      pts[i * 3 + 2] = (Math.random() - 0.5) * 38;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.skyShards = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xffd2d8, size: 0.14, transparent: true, opacity: 0.65 })
    );
    this.group.add(this.skyShards);

    scene.add(this.group);
  }

  public allShrinesCleared(): boolean {
    return this.shrinesCleared.size >= 7;
  }

  public getShrineCount(): number {
    return this.shrinesCleared.size;
  }

  public getAlignedTruthSealCount(): number {
    return this.truthSealsAligned.size;
  }

  public setBossFightMode(active: boolean, defeated = false): void {
    this.bossFightActive = active;
    if (defeated) this.bossCompleted = true;
    this.confrontInteract.enabled = !active && !this.bossCompleted;
    this.exitInteract.enabled = !active;
    this.npcs.forEach((n) => {
      n.actor.group.visible = !active;
    });
    this.orbs.forEach((o) => {
      o.active = active;
      o.respawnTimer = 0;
      o.mesh.visible = active;
    });
    if (!active) {
      this.setTruthSealsActive(false);
    }
  }

  public triggerArenaFracture(): void {
    this.arenaFractured = true;
    this.outerFragments.forEach((f) => {
      f.falling = true;
    });
    this.truthSealsAligned.clear();
    this.setTruthSealsActive(true);
  }

  public resetArenaFragments(): void {
    this.arenaFractured = false;
    this.truthSealsAligned.clear();
    this.setTruthSealsActive(false);
    this.outerFragments.forEach((f) => {
      f.falling = false;
      f.drop = 0;
      f.mesh.position.copy(f.basePos);
      f.mesh.rotation.set(0, 0, 0);
    });
  }

  public setTruthSealsActive(active: boolean): void {
    this.truthSealMeshes.forEach((m, i) => {
      const show = active && !this.truthSealsAligned.has(i);
      m.visible = show;
      this.truthSealLights[i].intensity = show ? 10.0 : 0;
      this.truthSealInteracts[i].enabled = show;
    });
  }

  public isPlayerInFracturedVoid(playerPos: THREE.Vector3): boolean {
    if (!this.arenaFractured) return false;
    // Safe zone is central corridor (|x| <= 5.4) OR central cross-bridge (|z| <= 4.7)
    return Math.abs(playerPos.x) > 5.6 && Math.abs(playerPos.z) > 4.9;
  }

  public checkOrbPickup(playerPos: THREE.Vector3): boolean {
    if (!this.bossFightActive) return false;
    let picked = false;
    for (const o of this.orbs) {
      if (!o.active) continue;
      if (Math.hypot(playerPos.x - o.basePos.x, playerPos.z - o.basePos.z) < 1.45) {
        o.active = false;
        o.respawnTimer = 9.5;
        o.mesh.visible = false;
        picked = true;
      }
    }
    return picked;
  }

  public getInteractables(): Interactable[] {
    return this.interactables;
  }

  public setShadowMapSize(size: number, enabled: boolean): void {
    this.sunLight.castShadow = enabled;
    if (enabled && this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  public update(dt: number, elapsed: number, playerPos?: THREE.Vector3): void {
    this.skyShards.rotation.y += dt * 0.025;
    if (this.pondWaterMat) {
      this.pondWaterMat.uniforms.uTime.value = elapsed;
      if (playerPos) {
        this.pondWaterMat.uniforms.uPlayerPos.value.copy(playerPos);
      }
    }

    // Eerie shifting NPCs subtly flicker & drift slightly
    this.npcs.forEach((n) => {
      if (!n.actor.group.visible) return;
      n.actor.update(dt, elapsed);
      n.actor.group.position.x = n.baseX + Math.sin(elapsed * 0.8 + n.phase) * 0.25;
      n.actor.group.position.z = n.baseZ + Math.cos(elapsed * 0.7 + n.phase) * 0.25;
    });

    this.shrineMeshes.forEach((m, i) => {
      if (!m.visible) return;
      m.rotation.y += dt * 2.2;
      m.position.y = 1.45 + Math.sin(elapsed * 2.6 + i) * 0.16;
    });

    this.truthSealMeshes.forEach((m, i) => {
      if (!m.visible) return;
      m.rotation.y += dt * 3.0;
      m.position.y = 1.45 + Math.sin(elapsed * 3.5 + i) * 0.18;
    });

    // Phase 3 falling floor fragments!
    this.outerFragments.forEach((f, idx) => {
      if (!f.falling) return;
      f.drop = Math.min(7.5, f.drop + dt * (1.2 + (idx % 3) * 0.35));
      f.mesh.position.y = f.basePos.y - f.drop;
      f.mesh.rotateOnAxis(f.tiltAxis, dt * 0.14);
    });

    if (this.bossFightActive) {
      for (const o of this.orbs) {
        if (o.active) {
          o.mesh.rotation.y += dt * 2.6;
          o.mesh.position.y = o.basePos.y + Math.sin(elapsed * 3.2 + o.basePos.x) * 0.14;
        } else {
          o.respawnTimer -= dt;
          if (o.respawnTimer <= 0) {
            o.active = true;
            o.mesh.visible = true;
          }
        }
      }
    }
  }

  public dispose(): void {
    this.lights.forEach((l) => this.scene.remove(l));
    this.scene.remove(this.group);
    disposeObject3D(this.group);
    this.textures.dispose();
  }
}
