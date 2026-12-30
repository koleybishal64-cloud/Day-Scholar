import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import {
  createFluorescentFixture,
  createOverheadPipeRun,
  createSwitchboardProp,
  createWetPuddle
} from '../core/GraphicsPipeline';
import type { HidingSpot, Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export type CampusBuildingKind = 'campus_lab' | 'campus_hostel' | 'campus_admin' | 'campus_library';

export interface CampusBuildingCallbacks {
  onInspectClue: (clueIndex: number) => void;
  onOpenPuzzle: () => void;
  onTriggerBossNode: (nodeIndex: number) => void;
  onToggleHide: (spot: HidingSpot) => void;
  onExitBuilding: () => void;
}

export interface CampusBuildingInitState {
  puzzleSolved: boolean;
  bossDefeated: boolean;
}

export class CampusBuildingScene {
  public readonly group = new THREE.Group();
  public readonly kind: CampusBuildingKind;

  private readonly scene: THREE.Scene;
  private readonly collision: CollisionWorld;
  private readonly textures: TextureLibrary;

  private interactables: Interactable[] = [];
  private markers: THREE.Mesh[] = [];
  private flickerLights: Array<{ light: THREE.PointLight; base: number; phase: number }> = [];
  private bossNodeInteractables: Interactable[] = [];
  private bossNodeMeshes: THREE.Mesh[] = [];
  private bossNodeLights: THREE.PointLight[] = [];
  private bossNodeDone: boolean[] = [];
  private puzzleInteractable!: Interactable;
  private ambientLight!: THREE.HemisphereLight;
  private mainLight!: THREE.DirectionalLight;
  private rotatingBeacons: THREE.Mesh[] = [];
  private dustPoints: THREE.Points | null = null;
  private emergencyMode = false;

  public readonly arenaBounds = { minX: -9.8, maxX: 9.8, minZ: -11.2, maxZ: 10.2 };

  constructor(
    scene: THREE.Scene,
    collision: CollisionWorld,
    kind: CampusBuildingKind,
    callbacks: CampusBuildingCallbacks,
    state: CampusBuildingInitState
  ) {
    this.scene = scene;
    this.collision = collision;
    this.kind = kind;
    this.textures = createTextureLibrary();
    collision.clear();

    if (kind === 'campus_lab') {
      this.buildLabInterior(callbacks, state);
    } else if (kind === 'campus_hostel') {
      this.buildHostelInterior(callbacks, state);
    } else if (kind === 'campus_admin') {
      this.buildAdminInterior(callbacks, state);
    } else {
      this.buildLibraryInterior(callbacks, state);
    }

    // Shared Exit Door back onto PIT COLLEGE Campus
    this.buildExitDoor(callbacks.onExitBuilding);
    this.buildFloatingDust();

    scene.add(this.group);
  }

  public getInteractables(): Interactable[] {
    return this.interactables;
  }

  public setBossCombatActive(active: boolean): void {
    this.emergencyMode = active;
    if (this.puzzleInteractable) {
      this.puzzleInteractable.enabled = !active;
    }
    this.bossNodeInteractables.forEach((inter, idx) => {
      const stillAvailable = active && !this.bossNodeDone[idx];
      inter.enabled = stillAvailable;
      if (this.bossNodeMeshes[idx]) this.bossNodeMeshes[idx].visible = active;
      if (this.bossNodeLights[idx]) this.bossNodeLights[idx].intensity = stillAvailable ? 6.5 : 1.5;
    });
  }

  public markBossNodeTriggered(index: number): boolean {
    if (this.bossNodeDone[index]) return false;
    this.bossNodeDone[index] = true;
    if (this.bossNodeInteractables[index]) {
      this.bossNodeInteractables[index].enabled = false;
    }
    if (this.bossNodeMeshes[index]) {
      const mat = this.bossNodeMeshes[index].material as THREE.MeshStandardMaterial;
      mat.emissive.set(0x4aff9e);
      mat.color.set(0x3ce88a);
    }
    if (this.bossNodeLights[index]) {
      // Hostel & Library flood warm/white light when breaker/lamp is activated!
      this.bossNodeLights[index].color.set(this.kind === 'campus_library' ? 0xffe49e : 0xdbf5ff);
      this.bossNodeLights[index].intensity = 10.0;
    }
    return true;
  }

  public getRemainingBossNodes(): number {
    return this.bossNodeDone.filter((d) => !d).length;
  }

  public update(dt: number, elapsed: number): void {
    this.markers.forEach((m, i) => {
      m.rotation.y += dt * 1.6;
      m.position.y = (m.userData.baseY as number) + Math.sin(elapsed * 2.8 + i) * 0.08;
    });

    this.flickerLights.forEach((fl) => {
      const wave = Math.sin(elapsed * 11 + fl.phase) * Math.sin(elapsed * 2.7 + fl.phase);
      const drop = this.emergencyMode ? (wave > 0.55 ? 0.12 : 0.72) : wave > 0.85 ? 0.45 : 1.0;
      fl.light.intensity = fl.base * drop;
    });

    this.rotatingBeacons.forEach((b, i) => {
      b.rotation.y += dt * (2.6 + i * 0.4);
    });

    if (this.dustPoints) {
      this.dustPoints.rotation.y += dt * 0.02;
    }
  }

  public dispose(): void {
    this.scene.remove(this.ambientLight);
    this.scene.remove(this.mainLight);
    this.scene.remove(this.group);
    disposeObject3D(this.group);
    this.textures.dispose();
  }

  // =========================================================================
  // ROOM SHELL HELPER (Consistent, airtight, 60 FPS interior room geometry)
  // =========================================================================
  private buildRoomShell(opts: {
    w: number;
    h: number;
    d: number;
    wallMat: THREE.Material;
    floorMat: THREE.Material;
    ceilMat: THREE.Material;
    fogColor: number;
    hemiSky: number;
    hemiGround: number;
    dirColor: number;
  }): void {
    this.scene.fog = new THREE.FogExp2(opts.fogColor, 0.042);
    this.scene.background = new THREE.Color(opts.fogColor);

    this.ambientLight = new THREE.HemisphereLight(opts.hemiSky, opts.hemiGround, 0.55);
    this.scene.add(this.ambientLight);

    this.mainLight = new THREE.DirectionalLight(opts.dirColor, 0.65);
    this.mainLight.position.set(4, 9, 5);
    this.scene.add(this.mainLight);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(opts.w, opts.d), opts.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(opts.w, opts.d), opts.ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = opts.h;
    this.group.add(ceil);

    const walls: Array<[number, number, number, number, number, number, string]> = [
      [0, opts.h / 2, -opts.d / 2, opts.w, opts.h, 0.4, 'wall_n'],
      [0, opts.h / 2, opts.d / 2, opts.w, opts.h, 0.4, 'wall_s'],
      [-opts.w / 2, opts.h / 2, 0, 0.4, opts.h, opts.d, 'wall_w'],
      [opts.w / 2, opts.h / 2, 0, 0.4, opts.h, opts.d, 'wall_e']
    ];
    walls.forEach(([x, y, z, w, h, d, id]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), opts.wallMat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.group.add(m);
      this.collision.addBox(id, x, y, z, w + 0.2, h, d + 0.2);
    });
  }

  private buildExitDoor(onExit: () => void): void {
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 2.8, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x2c1f1a, roughness: 0.8 })
    );
    door.position.set(0, 1.4, 11.75);
    this.group.add(door);

    const exitSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.28, 0.08),
      new THREE.MeshBasicMaterial({ color: 0x4aff9e })
    );
    exitSign.position.set(0, 3.08, 11.65);
    this.group.add(exitSign);

    const exitLight = new THREE.PointLight(0x4aff9e, 2.4, 8, 1.6);
    exitLight.position.set(0, 3.0, 11.2);
    this.group.add(exitLight);

    this.interactables.push({
      id: 'bldg_exit_door',
      label: 'Exit Back to PIT College Campus',
      position: { x: 0, y: 1.2, z: 10.9 },
      radius: 2.8,
      enabled: true,
      onInteract: onExit
    });
  }

  private addMarker(x: number, y: number, z: number, color = 0xf4c878): THREE.Mesh {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
    );
    m.position.set(x, y, z);
    m.userData.baseY = y;
    this.group.add(m);
    this.markers.push(m);
    return m;
  }

  private addBossNode(
    idx: number,
    x: number,
    y: number,
    z: number,
    label: string,
    color: number,
    onTrigger: (i: number) => void,
    activeInitially: boolean
  ): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.85, 0.55),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.85,
        roughness: 0.35,
        metalness: 0.5
      })
    );
    mesh.position.set(x, y, z);
    mesh.visible = activeInitially;
    this.group.add(mesh);
    this.bossNodeMeshes.push(mesh);

    const light = new THREE.PointLight(color, activeInitially ? 6.5 : 0, 11, 1.5);
    light.position.set(x, y + 0.6, z);
    this.group.add(light);
    this.bossNodeLights.push(light);
    this.bossNodeDone.push(false);

    const inter: Interactable = {
      id: `boss_node_${idx}`,
      label,
      position: { x, y: 1.1, z },
      radius: 2.9,
      enabled: activeInitially,
      onInteract: () => onTrigger(idx)
    };
    this.bossNodeInteractables.push(inter);
    this.interactables.push(inter);
  }

  private buildFloatingDust(): void {
    const count = 90;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 20;
      pts[i * 3 + 1] = Math.random() * 4.2 + 0.3;
      pts[i * 3 + 2] = (Math.random() - 0.5) * 22;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.dustPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xb8d4dc, size: 0.08, transparent: true, opacity: 0.4, depthWrite: false })
    );
    this.group.add(this.dustPoints);
  }

  // =========================================================================
  // 1. SCIENCE & LAB BLOCK B-12 ("THE RESONANCE EXPERIMENT")
  // =========================================================================
  private buildLabInterior(cb: CampusBuildingCallbacks, state: CampusBuildingInitState): void {
    const wallMat = new THREE.MeshStandardMaterial({ map: this.textures.dadoTeal, roughness: 0.78 });
    const floorMat = new THREE.MeshStandardMaterial({ map: this.textures.corridorTile, roughness: 0.45, metalness: 0.15 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x162028, roughness: 0.9 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4954, roughness: 0.4, metalness: 0.65 });
    const benchTopMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.35, metalness: 0.2 });

    this.buildRoomShell({
      w: 22,
      h: 4.8,
      d: 24,
      wallMat,
      floorMat,
      ceilMat,
      fogColor: 0x07151c,
      hemiSky: 0x4ca6ba,
      hemiGround: 0x0c161c,
      dirColor: 0x8ce2f0
    });

    // Overhead pipes & cold cyan fluorescent tubes
    const pipe = createOverheadPipeRun(20, 0x3e4d55);
    pipe.position.set(0, 4.45, -4);
    this.group.add(pipe);

    [-6, 0, 6].forEach((fz, i) => {
      const tube = createFluorescentFixture(0xb4f4ff, 1.1);
      tube.position.set(0, 4.62, fz);
      this.group.add(tube);
      const pl = new THREE.PointLight(0x7eeeff, 7.2, 16, 1.6);
      pl.position.set(0, 4.2, fz);
      this.group.add(pl);
      this.flickerLights.push({ light: pl, base: 7.2, phase: i * 1.9 });
    });

    // Central Illuminated Pond-Water Specimen Containment Cylinder
    const tankBase = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.85, 0.7, 20), steelMat);
    tankBase.position.set(0, 0.35, -3.5);
    this.group.add(tankBase);
    const tankGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.38, 3.4, 20),
      new THREE.MeshStandardMaterial({
        color: 0x38e4ff,
        emissive: 0x1a8ba6,
        emissiveIntensity: 0.7,
        transparent: true,
        opacity: 0.48,
        roughness: 0.15
      })
    );
    tankGlass.position.set(0, 2.4, -3.5);
    this.group.add(tankGlass);
    const tankTop = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.45, 20), steelMat);
    tankTop.position.set(0, 4.2, -3.5);
    this.group.add(tankTop);
    const tankLight = new THREE.PointLight(0x38e4ff, 9.5, 14, 1.5);
    tankLight.position.set(0, 2.4, -3.5);
    this.group.add(tankLight);
    this.collision.addBox('lab_tank', 0, 2.2, -3.5, 3.4, 4.4, 3.4);

    // Wet puddles leaked from containment tank
    [[-2.2, -2.5], [2.4, -4.2], [0.5, 1.2]].forEach(([px, pz]) => {
      const p = createWetPuddle(1.8, 1.2, 0x0a2430);
      p.position.set(px, 0.02, pz);
      this.group.add(p);
    });

    // 4 Engineering Lab Workbenches with glowing flasks & oscilloscopes
    const benches: Array<[number, number]> = [
      [-6.5, -5.5],
      [6.5, -5.5],
      [-6.5, 2.5],
      [6.5, 2.5]
    ];
    benches.forEach(([bx, bz], idx) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.88, 1.3), steelMat);
      base.position.set(bx, 0.44, bz);
      const top = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.1, 1.45), benchTopMat);
      top.position.set(bx, 0.92, bz);
      this.group.add(base, top);
      this.collision.addBox(`lab_bench_${idx}`, bx, 0.5, bz, 4.5, 1.1, 1.55);

      // Lab glassware & oscilloscope monitor
      const scope = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.48, 0.45),
        new THREE.MeshStandardMaterial({ color: 0x222c34, emissive: 0x1e6b62, emissiveIntensity: 0.45 })
      );
      scope.position.set(bx - 1.1, 1.22, bz);
      this.group.add(scope);

      const flask = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.34, 10),
        new THREE.MeshStandardMaterial({ color: 0x62f5ff, emissive: 0x2ac4d6, emissiveIntensity: 0.6, transparent: true, opacity: 0.78 })
      );
      flask.position.set(bx + 1.0, 1.14, bz + 0.1);
      this.group.add(flask);
    });

    // 2 Readable Lab Logs
    this.addMarker(-6.5, 1.45, 2.5, 0x68f0ff);
    this.interactables.push({
      id: 'lab_clue_0',
      label: "Read Dr. Menon's Lab Log #1",
      position: { x: -6.5, y: 1.0, z: 3.4 },
      radius: 2.8,
      enabled: true,
      onInteract: () => cb.onInspectClue(0)
    });

    this.addMarker(6.5, 1.45, -5.5, 0x68f0ff);
    this.interactables.push({
      id: 'lab_clue_1',
      label: 'Read HOD Clearance Memo',
      position: { x: 6.5, y: 1.0, z: -4.4 },
      radius: 2.8,
      enabled: true,
      onInteract: () => cb.onInspectClue(1)
    });

    // Oscilloscope Vault Terminal at North Wall
    const vault = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.9), steelMat);
    vault.position.set(0, 1.1, -11.2);
    this.group.add(vault);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 0.72),
      new THREE.MeshBasicMaterial({ color: 0x28e2ff })
    );
    screen.position.set(0, 1.6, -10.74);
    this.group.add(screen);
    this.addMarker(0, 2.6, -10.7, 0x4ef2ff);

    this.puzzleInteractable = {
      id: 'lab_oscilloscope_puzzle',
      label: state.bossDefeated ? 'Specimen Vault Opened (47.0 Hz)' : 'Calibrate Oscilloscope Vault',
      position: { x: 0, y: 1.1, z: -9.8 },
      radius: 3.0,
      enabled: !state.puzzleSolved && !state.bossDefeated,
      onInteract: cb.onOpenPuzzle
    };
    this.interactables.push(this.puzzleInteractable);

    // 2 Lab Grounding Switches (West & East Walls) — Overload Echo-047 during Boss Fight!
    this.addBossNode(0, -10.4, 1.4, -1.5, 'Throw West Lab Grounding Switch', 0x4ef2ff, cb.onTriggerBossNode, false);
    this.addBossNode(1, 10.4, 1.4, -1.5, 'Throw East Lab Grounding Switch', 0x4ef2ff, cb.onTriggerBossNode, false);
  }

  // =========================================================================
  // 2. STUDENT HOSTEL BLOCK WING A — ROOM 204 ("THE CURFEW TAPE")
  // =========================================================================
  private buildHostelInterior(cb: CampusBuildingCallbacks, state: CampusBuildingInitState): void {
    const wallMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterOchre, roughness: 0.9 });
    const floorMat = new THREE.MeshStandardMaterial({ map: this.textures.corridorTile, roughness: 0.72 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x1c1714, roughness: 0.92 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4248, roughness: 0.55, metalness: 0.55 });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.82 });
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x6b453e, roughness: 0.88 });

    this.buildRoomShell({
      w: 22,
      h: 4.5,
      d: 24,
      wallMat,
      floorMat,
      ceilMat,
      fogColor: 0x140d0c,
      hemiSky: 0x7e5446,
      hemiGround: 0x1a100e,
      dirColor: 0xffb07c
    });

    [-7, 0, 7].forEach((fz, i) => {
      const tube = createFluorescentFixture(0xffd2a4, 0.95);
      tube.position.set(0, 4.32, fz);
      this.group.add(tube);
      const pl = new THREE.PointLight(i === 1 ? 0xff4c3b : 0xffb878, 6.2, 15, 1.6);
      pl.position.set(0, 3.9, fz);
      this.group.add(pl);
      this.flickerLights.push({ light: pl, base: 6.2, phase: i * 2.4 });
    });

    // 4 Metal Hostel Bunk Beds along West & East bays
    const bunks: Array<[number, number]> = [
      [-8.0, -7.0],
      [-8.0, 2.5],
      [8.0, -7.0],
      [8.0, 2.5]
    ];
    bunks.forEach(([bx, bz], idx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 1.25), steelMat);
      frame.position.set(bx, 1.05, bz);
      const matt1 = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.24, 1.15), bedMat);
      matt1.position.set(bx, 0.52, bz);
      const matt2 = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.24, 1.15), bedMat);
      matt2.position.set(bx, 1.56, bz);
      this.group.add(frame, matt1, matt2);
      this.collision.addBox(`hostel_bunk_${idx}`, bx, 1.05, bz, 2.75, 2.2, 1.4);
    });

    // 2 Usable Steel Wardrobes for stealth hiding from The Curfew Shadow!
    const wardrobes: Array<{ spot: HidingSpot; x: number; z: number }> = [
      {
        x: -9.8,
        z: -2.2,
        spot: {
          id: 'hide_hostel_w',
          label: 'Hide Inside West Hostel Wardrobe',
          position: { x: -9.8, y: 1.35, z: -2.2 },
          lookTarget: { x: 0, y: 1.4, z: -2.2 },
          exitPos: { x: -8.3, y: 0, z: -2.2 }
        }
      },
      {
        x: 9.8,
        z: -2.2,
        spot: {
          id: 'hide_hostel_e',
          label: 'Hide Inside East Hostel Wardrobe',
          position: { x: 9.8, y: 1.35, z: -2.2 },
          lookTarget: { x: 0, y: 1.4, z: -2.2 },
          exitPos: { x: 8.3, y: 0, z: -2.2 }
        }
      }
    ];
    wardrobes.forEach(({ spot, x, z }) => {
      const wMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.35, 1.25), steelMat);
      wMesh.position.set(x, 1.18, z);
      this.group.add(wMesh);
      this.collision.addBox(spot.id, x, 1.18, z, 1.2, 2.4, 1.35, { blocksCamera: false });
      this.interactables.push({
        id: spot.id,
        label: spot.label,
        position: { x: spot.exitPos.x, y: 1.0, z: spot.exitPos.z },
        radius: 2.5,
        enabled: true,
        onInteract: () => cb.onToggleHide(spot)
      });
    });

    // 3 Curfew Clues (Notice, Bunk Carving, Static Hostel Radio)
    this.addMarker(-6.6, 1.7, 6.8, 0xffa868);
    this.interactables.push({
      id: 'hostel_clue_0',
      label: "Read Warden's Curfew Notice",
      position: { x: -6.6, y: 1.1, z: 6.8 },
      radius: 2.8,
      enabled: true,
      onInteract: () => cb.onInspectClue(0)
    });

    this.addMarker(-6.2, 1.5, -7.0, 0xffa868);
    this.interactables.push({
      id: 'hostel_clue_1',
      label: 'Inspect Bunk #204-B Carvings',
      position: { x: -6.0, y: 1.1, z: -7.0 },
      radius: 2.9,
      enabled: true,
      onInteract: () => cb.onInspectClue(1)
    });

    const radioDesk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 0.9), woodMat);
    radioDesk.position.set(7.4, 0.42, 6.5);
    const radio = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.34, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x262422, emissive: 0xff5a3a, emissiveIntensity: 0.7 })
    );
    radio.position.set(7.4, 1.02, 6.5);
    this.group.add(radioDesk, radio);
    this.collision.addBox('hostel_radio_desk', 7.4, 0.5, 6.5, 1.7, 1.1, 1.0);
    this.addMarker(7.4, 1.65, 6.5, 0xff6b52);
    this.interactables.push({
      id: 'hostel_clue_2',
      label: 'Listen to Static Hostel Radio',
      position: { x: 6.3, y: 1.1, z: 6.5 },
      radius: 2.9,
      enabled: true,
      onInteract: () => cb.onInspectClue(2)
    });

    // Room 204 Iron Lockbox on North Wall
    const lockbox = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 0.8), steelMat);
    lockbox.position.set(0, 0.7, -11.2);
    this.group.add(lockbox);
    this.addMarker(0, 2.0, -10.8, 0xff6b52);
    this.puzzleInteractable = {
      id: 'hostel_lockbox_puzzle',
      label: state.bossDefeated ? 'Room 204 Lockbox Opened' : 'Unlock Room 204 Curfew Lockbox',
      position: { x: 0, y: 1.0, z: -10.0 },
      radius: 3.0,
      enabled: !state.puzzleSolved && !state.bossDefeated,
      onInteract: cb.onOpenPuzzle
    };
    this.interactables.push(this.puzzleInteractable);

    // 3 Hallway Light Breakers to banish The Curfew Shadow
    const sb = createSwitchboardProp();
    sb.position.set(-10.6, 1.5, 4.8);
    this.group.add(sb);
    this.addBossNode(0, -10.4, 1.4, 4.8, 'Flip South-West Light Breaker', 0xff5a4a, cb.onTriggerBossNode, false);
    this.addBossNode(1, 10.4, 1.4, 4.8, 'Flip South-East Light Breaker', 0xff5a4a, cb.onTriggerBossNode, false);
    this.addBossNode(2, 0, 1.5, -10.6, 'Flip North Corridor Master Breaker', 0xff5a4a, cb.onTriggerBossNode, false);
  }

  // =========================================================================
  // 3. EXAM & ADMIN BLOCK ("THE SEALED ATTENDANCE VAULT")
  // =========================================================================
  private buildAdminInterior(cb: CampusBuildingCallbacks, state: CampusBuildingInitState): void {
    const wallMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterCream, roughness: 0.85 });
    const floorMat = new THREE.MeshStandardMaterial({ map: this.textures.corridorTile, roughness: 0.55 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x161a24, roughness: 0.9 });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.78 });
    const cabMat = new THREE.MeshStandardMaterial({ color: 0x2f3842, roughness: 0.5, metalness: 0.55 });

    this.buildRoomShell({
      w: 22,
      h: 4.9,
      d: 24,
      wallMat,
      floorMat,
      ceilMat,
      fogColor: 0x0c0e18,
      hemiSky: 0x5c688a,
      hemiGround: 0x1a1216,
      dirColor: 0xd8b8c0
    });

    // Overhead lights + spinning red security beacon
    [-6, 1, 7].forEach((fz, i) => {
      const pl = new THREE.PointLight(i === 0 ? 0xff3b5c : 0xcad6f0, 6.2, 16, 1.6);
      pl.position.set(0, 4.3, fz);
      this.group.add(pl);
      this.flickerLights.push({ light: pl, base: 6.2, phase: i * 1.7 });
    });

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.26, 10),
      new THREE.MeshBasicMaterial({ color: 0xff2848 })
    );
    beacon.position.set(0, 4.68, -9.2);
    this.group.add(beacon);
    this.rotatingBeacons.push(beacon);

    // Rows of Examination Desks
    [-5.5, 5.5].forEach((dx) => {
      [-3.5, 1.5, 6.0].forEach((dz, i) => {
        const desk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.82, 0.95), woodMat);
        desk.position.set(dx, 0.41, dz);
        this.group.add(desk);
        this.collision.addBox(`admin_desk_${dx}_${i}`, dx, 0.45, dz, 3.3, 1.0, 1.05);
      });
    });

    // Steel Filing Cabinets lining West & East walls
    [-10.1, 10.1].forEach((fx) => {
      [-7, -1, 5].forEach((fz, idx) => {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.3, 1.6), cabMat);
        cab.position.set(fx, 1.15, fz);
        this.group.add(cab);
        this.collision.addBox(`admin_cab_${fx}_${idx}`, fx, 1.15, fz, 1.2, 2.3, 1.7);
      });
    });

    // 3 Inspectable Attendance Ledgers
    const ledgerPositions: Array<[number, number, string]> = [
      [-5.5, 6.0, 'Read Attendance Ledger I (Enrollment Roll)'],
      [5.5, 1.5, 'Read Attendance Ledger II (Gate Exit Log)'],
      [-5.5, -3.5, 'Read Attendance Ledger III (HOD Directive)']
    ];
    ledgerPositions.forEach(([lx, lz, label], idx) => {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.08, 0.42),
        new THREE.MeshStandardMaterial({ color: 0x7c1c28, emissive: 0x4a0c16, emissiveIntensity: 0.5 })
      );
      book.position.set(lx, 0.88, lz);
      this.group.add(book);
      this.addMarker(lx, 1.48, lz, 0xff5a74);
      this.interactables.push({
        id: `admin_clue_${idx}`,
        label,
        position: { x: lx, y: 1.0, z: lz + 1.1 },
        radius: 2.8,
        enabled: true,
        onInteract: () => cb.onInspectClue(idx)
      });
    });

    // Registrar Counter & HOD Sealed Attendance Vault at North End
    const vault = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.4, 1.0), cabMat);
    vault.position.set(0, 1.2, -11.1);
    const dial = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.05, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0xd9a852, metalness: 0.8, roughness: 0.25 })
    );
    dial.position.set(0, 1.35, -10.56);
    this.group.add(vault, dial);
    this.addMarker(0, 2.8, -10.5, 0xff4060);

    this.puzzleInteractable = {
      id: 'admin_vault_puzzle',
      label: state.bossDefeated ? 'HOD Attendance Vault Unsealed' : 'Decode HOD Attendance Vault',
      position: { x: 0, y: 1.1, z: -9.7 },
      radius: 3.1,
      enabled: !state.puzzleSolved && !state.bossDefeated,
      onInteract: cb.onOpenPuzzle
    };
    this.interactables.push(this.puzzleInteractable);

    // 3 Cursed Crimson Attendance Ledgers to smash during Archive Auditor boss fight!
    this.addBossNode(0, -5.5, 1.18, 6.0, 'Shatter Cursed Ledger I', 0xff3b5c, cb.onTriggerBossNode, false);
    this.addBossNode(1, 5.5, 1.18, 1.5, 'Shatter Cursed Ledger II', 0xff3b5c, cb.onTriggerBossNode, false);
    this.addBossNode(2, -5.5, 1.18, -3.5, 'Shatter Cursed Ledger III', 0xff3b5c, cb.onTriggerBossNode, false);
  }

  // =========================================================================
  // 4. CENTRAL LIBRARY & GRAND READING HALL ("ARIA'S ECHOES")
  // =========================================================================
  private buildLibraryInterior(cb: CampusBuildingCallbacks, state: CampusBuildingInitState): void {
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x261d1c, roughness: 0.88 });
    const floorMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.62 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x15111c, roughness: 0.92 });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.78 });
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0x3b261d, roughness: 0.82 });
    const greenLampMat = new THREE.MeshStandardMaterial({
      color: 0x2e8b57,
      emissive: 0x26a662,
      emissiveIntensity: 0.85
    });

    this.buildRoomShell({
      w: 22,
      h: 5.2,
      d: 24,
      wallMat,
      floorMat,
      ceilMat,
      fogColor: 0x0d0b16,
      hemiSky: 0x76649e,
      hemiGround: 0x1d1410,
      dirColor: 0xffd79e
    });

    // Warm golden chandeliers + banker's lamp ambience
    [-6, 1, 7].forEach((fz, i) => {
      const pl = new THREE.PointLight(0xffcb7c, 6.0, 16, 1.6);
      pl.position.set(0, 4.4, fz);
      this.group.add(pl);
      this.flickerLights.push({ light: pl, base: 6.0, phase: i * 1.5 });
    });

    // Towering Bookshelf Stacks creating atmospheric reading aisles
    const shelves: Array<[number, number]> = [
      [-7.4, -7.2],
      [-7.4, 2.2],
      [7.4, -7.2],
      [7.4, 2.2]
    ];
    shelves.forEach(([sx, sz], idx) => {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.6, 1.0), shelfMat);
      rack.position.set(sx, 1.8, sz);
      this.group.add(rack);
      this.collision.addBox(`lib_shelf_${idx}`, sx, 1.8, sz, 4.5, 3.6, 1.1);
    });

    // Reading Tables with Iconic Green Banker's Lamps
    [[-6.8, -2.5], [6.8, -2.5], [0, 6.2]].forEach(([tx, tz], idx) => {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.84, 1.3), woodMat);
      tbl.position.set(tx, 0.42, tz);
      const lampShade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.24), greenLampMat);
      lampShade.position.set(tx, 1.16, tz);
      this.group.add(tbl, lampShade);
      this.collision.addBox(`lib_tbl_${idx}`, tx, 0.45, tz, 3.3, 1.0, 1.4);
    });

    // 3 Golden Folios (Clues to PIT College's True Timeline)
    const folios: Array<[number, number, string]> = [
      [-6.8, -2.5, 'Read Golden Folio I (Year 1)'],
      [6.8, -2.5, 'Read Golden Folio II (Year 2)'],
      [0, 6.2, 'Read Golden Folio III (Year 3)']
    ];
    folios.forEach(([fx, fz, label], idx) => {
      const folio = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.08, 0.38),
        new THREE.MeshStandardMaterial({ color: 0xe6b85c, emissive: 0x8a6420, emissiveIntensity: 0.6 })
      );
      folio.position.set(fx + 0.6, 0.9, fz);
      this.group.add(folio);
      this.addMarker(fx + 0.6, 1.5, fz, 0xf7d074);
      this.interactables.push({
        id: `lib_clue_${idx}`,
        label,
        position: { x: fx, y: 1.0, z: fz + 1.15 },
        radius: 2.9,
        enabled: true,
        onInteract: () => cb.onInspectClue(idx)
      });
    });

    // Central Circular Rotunda Timeline Pedestal
    const rotunda = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 2.7, 32),
      new THREE.MeshBasicMaterial({ color: 0xf5c76b, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    rotunda.rotation.x = -Math.PI / 2;
    rotunda.position.set(0, 0.03, -6.2);
    this.group.add(rotunda);

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 1.2, 16), shelfMat);
    ped.position.set(0, 0.6, -6.2);
    this.group.add(ped);
    this.collision.addBox('lib_pedestal', 0, 0.65, -6.2, 1.5, 1.3, 1.5);
    this.addMarker(0, 1.95, -6.2, 0xf7d074);

    this.puzzleInteractable = {
      id: 'lib_timeline_puzzle',
      label: state.bossDefeated ? "Aria's Timeline Restored" : 'Align PIT College Timeline Pedestal',
      position: { x: 0, y: 1.0, z: -4.9 },
      radius: 3.0,
      enabled: !state.puzzleSolved && !state.bossDefeated,
      onInteract: cb.onOpenPuzzle
    };
    this.interactables.push(this.puzzleInteractable);

    // 3 Brass Reading Lamps around the Rotunda to banish The Silent Librarian!
    this.addBossNode(0, -6.8, 1.35, -9.8, 'Ignite North-West Brass Lamp', 0xf5c76b, cb.onTriggerBossNode, false);
    this.addBossNode(1, 6.8, 1.35, -9.8, 'Ignite North-East Brass Lamp', 0xf5c76b, cb.onTriggerBossNode, false);
    this.addBossNode(2, 0, 1.35, 1.6, 'Ignite Central Brass Lamp', 0xf5c76b, cb.onTriggerBossNode, false);
  }
}
