import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import type { Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface InfiniteLibraryCallbacks {
  onCollectGenuine: (index: number) => void;
  onTouchFakeMemory: () => void;
  onOpenReconstructAltar: () => void;
  onInspectSecretRedacted: () => void;
  onInspectSecretAria: () => void;
  onIgniteTrueBeacon: (index: number) => void;
  onExitLibrary: () => void;
}

interface ShiftingShelf {
  id: string;
  mesh: THREE.Mesh;
  posA: THREE.Vector3;
  posB: THREE.Vector3;
  size: THREE.Vector3;
  current: THREE.Vector3;
}

interface MemoryNode {
  index: number;
  isGenuine: boolean;
  orbMesh: THREE.Mesh;
  orbMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
  interact: Interactable;
  collected: boolean;
}

interface MemoryOrb {
  mesh: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
  basePos: THREE.Vector3;
}

export class InfiniteLibraryScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly collision: CollisionWorld;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly shelves: ShiftingShelf[] = [];
  private readonly memoryNodes: MemoryNode[] = [];
  private readonly beaconMeshes: THREE.Mesh[] = [];
  private readonly beaconLights: THREE.PointLight[] = [];
  private readonly beaconInteracts: Interactable[] = [];
  private readonly orbs: MemoryOrb[] = [];
  private readonly floatingPages: THREE.Points;

  private sunLight!: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private altarInteract!: Interactable;
  private altarLight!: THREE.PointLight;
  private exitInteract!: Interactable;

  private layoutB = false;
  private shelfShiftTimer = 14.0;
  private bossFightActive = false;
  private bossCompleted = false;
  private genuineCollected = new Set<number>();

  constructor(
    scene: THREE.Scene,
    collision: CollisionWorld,
    callbacks: InfiniteLibraryCallbacks,
    state: {
      genuineIds: number[];
      reconstructed: boolean;
      bossDefeated: boolean;
    }
  ) {
    this.scene = scene;
    this.collision = collision;
    this.textures = createTextureLibrary();
    this.bossCompleted = state.bossDefeated;
    state.genuineIds.forEach((n) => this.genuineCollected.add(n));
    collision.clear();

    this.fog = new THREE.FogExp2(0x0c0816, 0.032);
    this.scene.fog = this.fog;
    this.scene.background = this.fog.color.clone();

    const hemi = new THREE.HemisphereLight(0x6d54a8, 0x140d1d, 0.72);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0xc2a8ff, 0.52);
    this.sunLight.position.set(8, 16, 10);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    [
      [0, 6.2, 0, 0xd4b2ff, 8.0],
      [-10, 6.0, -10, 0x7a5be0, 6.2],
      [10, 6.0, -10, 0x7a5be0, 6.2],
      [-10, 6.0, 10, 0x8e6be8, 6.2],
      [10, 6.0, 10, 0x8e6be8, 6.2]
    ].forEach(([lx, ly, lz, color, inten]) => {
      const pl = new THREE.PointLight(color, inten, 18, 1.4);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
      this.lights.push(pl);
    });

    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodDark,
      color: 0x3b2f45,
      roughness: 0.72
    });
    const shelfMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodDark,
      color: 0x2a1f36,
      roughness: 0.88
    });

    // Vast library floor (32m x 32m) — open dark infinity overhead!
    const floor = new THREE.Mesh(new THREE.BoxGeometry(32.5, 0.3, 32.5), floorMat);
    floor.position.set(0, -0.15, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    // Towering 14m outer book walls stretching up into the infinite void
    this.addWall('il_n', 0, -16.0, 32.5, 14, 0.5, shelfMat);
    this.addWall('il_s', 0, 16.0, 32.5, 14, 0.5, shelfMat);
    this.addWall('il_w', -16.0, 0, 0.5, 14, 32.5, shelfMat);
    this.addWall('il_e', 16.0, 0, 0.5, 14, 32.5, shelfMat);

    // 4 Giant Rearranging Bookshelf Walls inside the arena!
    const shelfSpecs = [
      { id: 'il_shift_0', a: new THREE.Vector3(-7.2, 4.5, -5.5), b: new THREE.Vector3(-4.2, 4.5, -8.5), size: new THREE.Vector3(5.6, 9.0, 1.1) },
      { id: 'il_shift_1', a: new THREE.Vector3(7.2, 4.5, -5.5), b: new THREE.Vector3(4.2, 4.5, -8.5), size: new THREE.Vector3(5.6, 9.0, 1.1) },
      { id: 'il_shift_2', a: new THREE.Vector3(-7.2, 4.5, 5.5), b: new THREE.Vector3(-9.5, 4.5, 1.5), size: new THREE.Vector3(1.1, 9.0, 5.6) },
      { id: 'il_shift_3', a: new THREE.Vector3(7.2, 4.5, 5.5), b: new THREE.Vector3(9.5, 4.5, 1.5), size: new THREE.Vector3(1.1, 9.0, 5.6) }
    ];
    shelfSpecs.forEach((s) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s.size.x, s.size.y, s.size.z), shelfMat);
      m.position.copy(s.a);
      this.group.add(m);
      this.collision.addBox(s.id, s.a.x, s.a.y, s.a.z, s.size.x, s.size.y, s.size.z);
      this.shelves.push({
        id: s.id,
        mesh: m,
        posA: s.a,
        posB: s.b,
        size: s.size,
        current: s.a.clone()
      });
    });

    // --- CENTRAL MEMORY RECONSTRUCTION ALTAR (x = 0, z = 0) ---
    const altar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.35, 1.1, 16),
      new THREE.MeshStandardMaterial({ color: 0x3b2c52, roughness: 0.65 })
    );
    altar.position.set(0, 0.55, 0);
    this.group.add(altar);
    this.collision.addBox('il_altar', 0, 0.6, 0, 2.3, 1.2, 2.3);

    this.altarLight = new THREE.PointLight(0xd4a4ff, 6.0, 12, 1.4);
    this.altarLight.position.set(0, 2.2, 0);
    this.scene.add(this.altarLight);
    this.lights.push(this.altarLight);

    this.altarInteract = {
      id: 'il_reconstruct_altar',
      label: 'Reconstruct Genuine Memories (Altar)',
      position: { x: 0, y: 1.2, z: 1.5 },
      radius: 3.0,
      enabled: !state.reconstructed && !state.bossDefeated,
      onInteract: callbacks.onOpenReconstructAltar
    };
    this.interactables.push(this.altarInteract);

    // --- 6 MEMORY PEDESTALS (3 GENUINE vs 3 FAKE!) ---
    const nodeSpecs: Array<{ index: number; isGenuine: boolean; x: number; z: number; label: string }> = [
      { index: 0, isGenuine: true, x: -12.6, z: -12.2, label: 'Inspect Memory Crystal (NW)' },
      { index: 1, isGenuine: true, x: 12.6, z: -12.2, label: 'Inspect Memory Crystal (NE)' },
      { index: 2, isGenuine: true, x: -12.6, z: 11.2, label: 'Inspect Memory Crystal (SW)' },
      { index: 3, isGenuine: false, x: 12.6, z: 11.2, label: 'Inspect Memory Crystal (SE)' },
      { index: 4, isGenuine: false, x: 0, z: -13.2, label: 'Inspect Memory Crystal (North)' },
      { index: 5, isGenuine: false, x: -13.2, z: -0.5, label: 'Inspect Memory Crystal (West)' }
    ];

    nodeSpecs.forEach((n) => {
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.55, 0.95, 10),
        new THREE.MeshStandardMaterial({ color: 0x261d34 })
      );
      ped.position.set(n.x, 0.48, n.z);
      this.group.add(ped);

      const alreadyGot = n.isGenuine && (this.genuineCollected.has(n.index) || state.bossDefeated);
      const orbMat = new THREE.MeshStandardMaterial({
        color: 0xc299ff,
        emissive: 0x8e66d8,
        emissiveIntensity: 1.3
      });
      const orbMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), orbMat);
      orbMesh.position.set(n.x, 1.48, n.z);
      orbMesh.visible = !alreadyGot && !state.bossDefeated;
      this.group.add(orbMesh);

      const light = new THREE.PointLight(0xa47cff, alreadyGot || state.bossDefeated ? 0 : 4.5, 8, 1.5);
      light.position.set(n.x, 1.9, n.z);
      this.scene.add(light);
      this.lights.push(light);

      const interact: Interactable = {
        id: n.isGenuine ? `il_gen_${n.index}` : `il_fake_${n.index}`,
        label: n.label,
        position: { x: n.x, y: 1.1, z: n.z },
        radius: 2.6,
        enabled: !alreadyGot && !state.bossDefeated,
        onInteract: () => {
          if (n.isGenuine) {
            this.genuineCollected.add(n.index);
            orbMesh.visible = false;
            light.intensity = 0;
            interact.enabled = false;
            callbacks.onCollectGenuine(n.index);
          } else {
            orbMesh.visible = false;
            light.intensity = 0;
            interact.enabled = false;
            callbacks.onTouchFakeMemory();
          }
        }
      };
      this.interactables.push(interact);
      this.memoryNodes.push({
        index: n.index,
        isGenuine: n.isGenuine,
        orbMesh,
        orbMat,
        light,
        interact,
        collected: alreadyGot
      });
    });

    // --- 2 OPTIONAL SECRETS ---
    this.interactables.push({
      id: 'il_secret_redacted',
      label: 'Read Redacted Biography — Dev [Secret]',
      position: { x: 13.4, y: 1.1, z: -0.5 },
      radius: 2.5,
      enabled: true,
      onInteract: callbacks.onInspectSecretRedacted
    });
    const sec1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.14, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x6b2832, emissive: 0xc44854, emissiveIntensity: 0.6 })
    );
    sec1.position.set(14.2, 0.9, -0.5);
    this.group.add(sec1);

    this.interactables.push({
      id: 'il_secret_aria',
      label: 'Read Aria’s Unwritten Book [Secret]',
      position: { x: -4.2, y: 1.1, z: 13.2 },
      radius: 2.5,
      enabled: true,
      onInteract: callbacks.onInspectSecretAria
    });
    const sec2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.14, 0.6),
      new THREE.MeshStandardMaterial({ color: 0xe8f2ff, emissive: 0x72e6ff, emissiveIntensity: 0.75 })
    );
    sec2.position.set(-4.2, 0.9, 14.1);
    this.group.add(sec2);

    // --- 3 TRUE MEMORY BEACONS (Boss Fight Weakness Nodes!) ---
    [
      [-11.0, 1.5, -10.5],
      [11.0, 1.5, -10.5],
      [0, 1.5, 11.0]
    ].forEach(([bx, by, bz], idx) => {
      const bm = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 1),
        new THREE.MeshStandardMaterial({
          color: 0x5be3f0,
          emissive: 0x5be3f0,
          emissiveIntensity: 2.0
        })
      );
      bm.position.set(bx, by, bz);
      bm.visible = false;
      this.group.add(bm);
      this.beaconMeshes.push(bm);

      const bl = new THREE.PointLight(0x5be3f0, 0, 11, 1.4);
      bl.position.set(bx, by + 0.6, bz);
      this.scene.add(bl);
      this.beaconLights.push(bl);
      this.lights.push(bl);

      const bi: Interactable = {
        id: `il_beacon_${idx}`,
        label: 'Ignite Genuine Memory Beacon (Expose Creature!)',
        position: { x: bx, y: 1.2, z: bz },
        radius: 2.9,
        enabled: false,
        onInteract: () => callbacks.onIgniteTrueBeacon(idx)
      };
      this.beaconInteracts.push(bi);
      this.interactables.push(bi);
    });

    // 4 Memory Orbs during Boss Fight
    [
      new THREE.Vector3(-4.5, 1.15, -2.5),
      new THREE.Vector3(4.5, 1.15, -2.5),
      new THREE.Vector3(-4.5, 1.15, 6.5),
      new THREE.Vector3(4.5, 1.15, 6.5)
    ].forEach((bp) => {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 1),
        new THREE.MeshBasicMaterial({ color: 0xf4cf76 })
      );
      m.position.copy(bp);
      m.visible = false;
      this.group.add(m);
      this.orbs.push({ mesh: m, active: false, respawnTimer: 0, basePos: bp });
    });

    // South Exit Gate
    const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.6, 0.16), shelfMat);
    exitDoor.position.set(0, 1.8, 15.72);
    this.group.add(exitDoor);
    this.exitInteract = {
      id: 'il_exit_door',
      label: 'Return to Sanctum of Seven Doors',
      position: { x: 0, y: 1.2, z: 14.8 },
      radius: 2.7,
      enabled: true,
      onInteract: callbacks.onExitLibrary
    };
    this.interactables.push(this.exitInteract);

    // Floating glowing memory pages drifting upward
    const count = 200;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 30;
      pts[i * 3 + 1] = Math.random() * 12 + 0.5;
      pts[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.floatingPages = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xdec4ff, size: 0.14, transparent: true, opacity: 0.62 })
    );
    this.group.add(this.floatingPages);

    scene.add(this.group);
  }

  public allGenuineFound(): boolean {
    return this.genuineCollected.size >= 3;
  }

  public toggleShelfLayout(): void {
    this.layoutB = !this.layoutB;
  }

  public setEchoSenseActive(active: boolean): void {
    this.memoryNodes.forEach((n) => {
      if (!n.orbMesh.visible) return;
      if (active) {
        const c = n.isGenuine ? 0x5be3f0 : 0xff3b4e;
        n.orbMat.color.set(c);
        n.orbMat.emissive.set(c);
        n.orbMat.emissiveIntensity = 2.4;
        n.light.color.set(c);
        n.light.intensity = 9.0;
        n.interact.label = n.isGenuine ? 'GENUINE MEMORY — Recover!' : 'FAKE MEMORY — Avoid!';
      } else {
        n.orbMat.color.set(0xc299ff);
        n.orbMat.emissive.set(0x8e66d8);
        n.orbMat.emissiveIntensity = 1.3;
        n.light.color.set(0xa47cff);
        n.light.intensity = 4.5;
        n.interact.label = 'Inspect Memory Crystal';
      }
    });
  }

  public setBossFightMode(active: boolean, defeated = false): void {
    this.bossFightActive = active;
    if (defeated) this.bossCompleted = true;
    this.altarInteract.enabled = !active && !this.bossCompleted;
    this.exitInteract.enabled = !active;
    this.orbs.forEach((o) => {
      o.active = active;
      o.respawnTimer = 0;
      o.mesh.visible = active;
    });
    if (!active) {
      this.setBeaconsActive(false);
    }
  }

  public setBeaconsActive(active: boolean): void {
    this.beaconMeshes.forEach((m, i) => {
      m.visible = active;
      this.beaconLights[i].intensity = active ? 8.5 : 0;
      this.beaconInteracts[i].enabled = active;
    });
  }

  public disableBeacon(idx: number): void {
    if (this.beaconMeshes[idx]) this.beaconMeshes[idx].visible = false;
    if (this.beaconLights[idx]) this.beaconLights[idx].intensity = 0;
    if (this.beaconInteracts[idx]) this.beaconInteracts[idx].enabled = false;
  }

  public checkOrbPickup(playerPos: THREE.Vector3): boolean {
    if (!this.bossFightActive) return false;
    let picked = false;
    for (const o of this.orbs) {
      if (!o.active) continue;
      if (Math.hypot(playerPos.x - o.basePos.x, playerPos.z - o.basePos.z) < 1.4) {
        o.active = false;
        o.respawnTimer = 11.0;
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

  public update(dt: number, elapsed: number, _playerPos?: THREE.Vector3, onShelfShift?: () => void): void {
    // Periodic eerie bookshelf rearrangement during exploration
    if (!this.bossFightActive) {
      this.shelfShiftTimer -= dt;
      if (this.shelfShiftTimer <= 0) {
        this.shelfShiftTimer = 16.0;
        this.toggleShelfLayout();
        onShelfShift?.();
      }
    }

    // Smoothly move shifting shelves + update collision bounds!
    this.shelves.forEach((s) => {
      const target = this.layoutB ? s.posB : s.posA;
      s.current.lerp(target, Math.min(1, dt * 1.6));
      s.mesh.position.copy(s.current);
      this.collision.setBoxBounds(
        s.id,
        s.current.x - s.size.x * 0.5,
        s.current.x + s.size.x * 0.5,
        s.current.y - s.size.y * 0.5,
        s.current.y + s.size.y * 0.5,
        s.current.z - s.size.z * 0.5,
        s.current.z + s.size.z * 0.5
      );
    });

    this.memoryNodes.forEach((n, i) => {
      if (!n.orbMesh.visible) return;
      n.orbMesh.rotation.y += dt * 1.8;
      n.orbMesh.position.y = 1.48 + Math.sin(elapsed * 2.5 + i) * 0.14;
    });

    this.beaconMeshes.forEach((b, i) => {
      if (!b.visible) return;
      b.rotation.y += dt * 2.4;
      b.position.y = 1.5 + Math.sin(elapsed * 3.2 + i) * 0.18;
    });

    this.floatingPages.rotation.y += dt * 0.02;
    this.altarLight.intensity = 5.5 + Math.sin(elapsed * 2.8) * 1.4;

    if (this.bossFightActive) {
      for (const o of this.orbs) {
        if (o.active) {
          o.mesh.rotation.y += dt * 2.4;
          o.mesh.position.y = o.basePos.y + Math.sin(elapsed * 3 + o.basePos.x) * 0.14;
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

  private addWall(
    id: string,
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material
  ): void {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, h * 0.5, z);
    this.group.add(m);
    this.collision.addBox(id, x, h * 0.5, z, w, h, d);
  }
}
