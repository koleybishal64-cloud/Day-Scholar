import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import type { Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface AdminTowerCallbacks {
  onCollectDoc: (index: number) => void;
  onFlipBreaker: (index: number) => void;
  onOpenExecutiveTerminal: () => void;
  onInspectSecretTape: () => void;
  onInspectSecretIntake: () => void;
  onHackOverrideConsole: (index: number) => void;
  onExitTower: () => void;
}

interface SecurityCamera {
  pivot: THREE.Group;
  coneMat: THREE.MeshBasicMaterial;
  light: THREE.PointLight;
  origin: THREE.Vector3;
  baseYaw: number;
  sweepAmp: number;
  sweepSpeed: number;
  phase: number;
  range: number;
  halfAngle: number;
  disabled: boolean;
  blindTimer: number;
  alertCooldown: number;
}

interface FacultyPatrol {
  group: THREE.Group;
  pos: THREE.Vector3;
  waypoints: THREE.Vector3[];
  wpIdx: number;
  stunTimer: number;
  hitCooldown: number;
}

interface LockdownGate {
  colliderId: string;
  mesh: THREE.Mesh;
  light: THREE.PointLight;
  active: boolean;
  timer: number;
}

interface MemoryOrb {
  mesh: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
  basePos: THREE.Vector3;
}

export class AdminTowerScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly collision: CollisionWorld;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly cameras: SecurityCamera[] = [];
  private readonly faculty: FacultyPatrol[] = [];
  private readonly lockdowns: LockdownGate[] = [];
  private readonly overrideMeshes: THREE.Mesh[] = [];
  private readonly overrideLights: THREE.PointLight[] = [];
  private readonly overrideInteracts: Interactable[] = [];
  private readonly orbs: MemoryOrb[] = [];
  private readonly dustPoints: THREE.Points;

  private sunLight!: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private terminalInteract!: Interactable;
  private terminalLight!: THREE.PointLight;
  private exitInteract!: Interactable;

  private docsCollected = new Set<number>();
  private breakersOff = new Set<number>();
  private bossFightActive = false;
  private bossCompleted = false;
  private distortionPulse = 0;

  constructor(
    scene: THREE.Scene,
    collision: CollisionWorld,
    callbacks: AdminTowerCallbacks,
    state: {
      docIds: number[];
      breakerIds: number[];
      terminalSolved: boolean;
      bossDefeated: boolean;
    }
  ) {
    this.scene = scene;
    this.collision = collision;
    this.textures = createTextureLibrary();
    this.bossCompleted = state.bossDefeated;
    state.docIds.forEach((n) => this.docsCollected.add(n));
    state.breakerIds.forEach((n) => this.breakersOff.add(n));
    collision.clear();

    this.fog = new THREE.FogExp2(0x130d0b, 0.029);
    this.scene.fog = this.fog;
    this.scene.background = this.fog.color.clone();

    const hemi = new THREE.HemisphereLight(0xb88652, 0x161214, 0.72);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0xf0c282, 0.58);
    this.sunLight.position.set(10, 16, 8);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    // Subterranean administrative brass & fluorescent ceiling lights
    [
      [0, 6.2, -11.5, 0xf2b462, 10.0], // Headmaster's Executive Office
      [-10, 5.8, -5, 0xd89c52, 6.5],
      [10, 5.8, -5, 0xd89c52, 6.5],
      [-10, 5.8, 7, 0xc27a48, 6.0],
      [10, 5.8, 7, 0xc27a48, 6.0],
      [0, 5.8, 12, 0xa87654, 5.5]
    ].forEach(([lx, ly, lz, color, inten]) => {
      const pl = new THREE.PointLight(color, inten, 18, 1.4);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
      this.lights.push(pl);
    });

    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.corridorTile,
      color: 0x3b3532,
      roughness: 0.45,
      metalness: 0.15
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.plasterCream,
      color: 0x352c26,
      roughness: 0.85
    });
    const cabinetMat = new THREE.MeshStandardMaterial({
      color: 0x2c3038,
      roughness: 0.55,
      metalness: 0.52
    });
    const deskMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodDark,
      color: 0x3e251a,
      roughness: 0.6
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc8984c,
      roughness: 0.35,
      metalness: 0.72
    });

    // Main Floor & Brutalist Ceiling (34m x 34m)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(34.5, 0.3, 34.5), floorMat);
    floor.position.set(0, -0.15, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceil = new THREE.Mesh(
      new THREE.BoxGeometry(34.5, 0.4, 34.5),
      new THREE.MeshStandardMaterial({ color: 0x1a1514, roughness: 0.92 })
    );
    ceil.position.set(0, 7.2, 0);
    this.group.add(ceil);

    // Outer Reinforced Concrete Walls
    this.addWall('at_n', 0, -17.0, 34.5, 7.2, 0.5, wallMat);
    this.addWall('at_s', 0, 17.0, 34.5, 7.2, 0.5, wallMat);
    this.addWall('at_w', -17.0, 0, 0.5, 7.2, 34.5, wallMat);
    this.addWall('at_e', 17.0, 0, 0.5, 7.2, 34.5, wallMat);

    // --- ROWS OF METAL FILING CABINETS (THOUSANDS OF STUDENT FILES) ---
    const cabSpecs: Array<[string, number, number, number, number]> = [
      ['at_cab_w1', -11.5, -5.0, 1.3, 5.2],
      ['at_cab_w2', -11.5, 5.5, 1.3, 5.2],
      ['at_cab_e1', 11.5, -5.0, 1.3, 5.2],
      ['at_cab_e2', 11.5, 5.5, 1.3, 5.2],
      ['at_cab_c1', -5.2, 2.2, 1.2, 4.4],
      ['at_cab_c2', 5.2, 2.2, 1.2, 4.4]
    ];
    cabSpecs.forEach(([id, cx, cz, cw, cd]) => {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(cw, 3.4, cd), cabinetMat);
      cab.position.set(cx, 1.7, cz);
      this.group.add(cab);
      this.collision.addBox(id, cx, 1.7, cz, cw, 3.4, cd);

      // Drawer handle strips & glowing Dev-face file tags
      for (let r = 0; r < 4; r++) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.06, 0.05, cd - 0.3), brassMat);
        strip.position.set(cx, 0.65 + r * 0.72, cz);
        this.group.add(strip);
      }
    });

    // --- PHOTO WALL OF STUDENT FILES (DEV'S FACE REPEATED!) ---
    const photoBoard = new THREE.Mesh(
      new THREE.BoxGeometry(9.0, 3.2, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x1e1a18 })
    );
    photoBoard.position.set(0, 2.9, -16.62);
    this.group.add(photoBoard);

    for (let px = -3.8; px <= 3.8; px += 0.95) {
      for (let py = 1.9; py <= 3.9; py += 0.95) {
        const isDevFace = Math.abs(Math.round(px * 3 + py * 5)) % 3 === 0;
        const card = new THREE.Mesh(
          new THREE.PlaneGeometry(0.62, 0.74),
          new THREE.MeshStandardMaterial({
            color: isDevFace ? 0xe8c488 : 0x7c746c,
            emissive: isDevFace ? 0xc46b28 : 0x111111,
            emissiveIntensity: isDevFace ? 0.55 : 0.1
          })
        );
        card.position.set(px, py, -16.52);
        this.group.add(card);
      }
    }

    // --- NORTH HEADMASTER'S EXECUTIVE DESK & TERMINAL ---
    const execDesk = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.05, 1.8), deskMat);
    execDesk.position.set(0, 0.52, -12.6);
    this.group.add(execDesk);
    this.collision.addBox('at_exec_desk', 0, 0.55, -12.6, 5.6, 1.1, 1.8);

    const terminalPed = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.35, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x22262e, metalness: 0.6 })
    );
    terminalPed.position.set(0, 0.68, -9.2);
    this.group.add(terminalPed);
    this.collision.addBox('at_term_ped', 0, 0.7, -9.2, 1.2, 1.4, 0.95);

    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.52),
      new THREE.MeshBasicMaterial({ color: 0xf2aa4c })
    );
    screenMesh.position.set(0, 1.12, -8.76);
    this.group.add(screenMesh);

    this.terminalLight = new THREE.PointLight(0xf2aa4c, 6.5, 11, 1.5);
    this.terminalLight.position.set(0, 1.75, -8.4);
    this.scene.add(this.terminalLight);
    this.lights.push(this.terminalLight);

    this.terminalInteract = {
      id: 'at_exec_terminal',
      label: 'Access Executive Identity & Password Terminal',
      position: { x: 0, y: 1.2, z: -7.9 },
      radius: 2.9,
      enabled: !state.terminalSolved && !state.bossDefeated,
      onInteract: callbacks.onOpenExecutiveTerminal
    };
    this.interactables.push(this.terminalInteract);

    // --- 3 CONFIDENTIAL DOCUMENTS ---
    const docSpecs: Array<{ index: number; x: number; z: number; label: string }> = [
      { index: 0, x: -14.2, z: -8.2, label: 'Read Confidential File I (West Archive)' },
      { index: 1, x: 14.2, z: -8.2, label: 'Read Confidential File II (East Vault)' },
      { index: 2, x: -14.2, z: 9.8, label: 'Read Confidential File III (South-West Desk)' }
    ];
    docSpecs.forEach((d) => {
      const already = this.docsCollected.has(d.index) || state.bossDefeated;
      const folder = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.1, 0.7),
        new THREE.MeshStandardMaterial({
          color: 0xd9a854,
          emissive: 0xe69832,
          emissiveIntensity: 0.9
        })
      );
      folder.position.set(d.x, 0.95, d.z);
      folder.visible = !already;
      this.group.add(folder);

      const desk = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.9, 1.0), deskMat);
      desk.position.set(d.x, 0.45, d.z);
      this.group.add(desk);

      const dl = new THREE.PointLight(0xf2b85c, already ? 0 : 4.2, 7.5, 1.5);
      dl.position.set(d.x, 1.5, d.z);
      this.scene.add(dl);
      this.lights.push(dl);

      const inter: Interactable = {
        id: `at_doc_${d.index}`,
        label: d.label,
        position: { x: d.x, y: 1.1, z: d.z },
        radius: 2.6,
        enabled: !already,
        onInteract: () => {
          this.docsCollected.add(d.index);
          folder.visible = false;
          dl.intensity = 0;
          inter.enabled = false;
          callbacks.onCollectDoc(d.index);
        }
      };
      this.interactables.push(inter);
    });

    // --- 2 SECURITY MECHANISM BREAKERS (Disable Exploration Cameras) ---
    const breakerSpecs: Array<{ index: number; x: number; z: number; label: string }> = [
      { index: 0, x: -15.6, z: 0.5, label: 'Disable West Security Breaker' },
      { index: 1, x: 15.6, z: 0.5, label: 'Disable East Security Breaker' }
    ];
    breakerSpecs.forEach((b) => {
      const already = this.breakersOff.has(b.index) || state.bossDefeated;
      const rack = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 2.2, 1.2),
        new THREE.MeshStandardMaterial({ color: 0x1f242c, metalness: 0.7 })
      );
      rack.position.set(b.x, 1.1, b.z);
      this.group.add(rack);

      const indMat = new THREE.MeshBasicMaterial({ color: already ? 0x4ef29c : 0xff4252 });
      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), indMat);
      ind.position.set(b.x + (b.x < 0 ? 0.46 : -0.46), 1.6, b.z);
      this.group.add(ind);

      const bl = new THREE.PointLight(already ? 0x4ef29c : 0xff4252, 5.2, 8, 1.5);
      bl.position.set(b.x + (b.x < 0 ? 0.8 : -0.8), 1.7, b.z);
      this.scene.add(bl);
      this.lights.push(bl);

      const inter: Interactable = {
        id: `at_breaker_${b.index}`,
        label: b.label,
        position: { x: b.x + (b.x < 0 ? 1.1 : -1.1), y: 1.1, z: b.z },
        radius: 2.7,
        enabled: !already,
        onInteract: () => {
          this.breakersOff.add(b.index);
          indMat.color.set(0x4ef29c);
          bl.color.set(0x4ef29c);
          inter.enabled = false;
          this.syncExplorationCameras();
          callbacks.onFlipBreaker(b.index);
        }
      };
      this.interactables.push(inter);
    });

    // --- 2 OPTIONAL SECRETS ---
    this.interactables.push({
      id: 'at_secret_tape',
      label: 'Listen to Headmaster’s Private Tape [Secret]',
      position: { x: 14.2, z: 10.6, y: 1.1 },
      radius: 2.5,
      enabled: true,
      onInteract: callbacks.onInspectSecretTape
    });
    const secTape = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.14, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x3b2c44, emissive: 0xd47cff, emissiveIntensity: 0.7 })
    );
    secTape.position.set(14.5, 0.8, 10.9);
    this.group.add(secTape);

    this.interactables.push({
      id: 'at_secret_intake',
      label: 'Inspect Dev’s Old Intake Photo #047 [Secret]',
      position: { x: -4.2, z: -15.5, y: 1.1 },
      radius: 2.6,
      enabled: true,
      onInteract: callbacks.onInspectSecretIntake
    });

    // --- 3 SWEEPING 3D SURVEILLANCE CAMERAS ---
    [
      { x: -8.0, z: -1.5, yaw: 0.2, amp: 0.95, spd: 0.72, phase: 0 },
      { x: 8.0, z: -1.5, yaw: -0.2, amp: 0.95, spd: 0.78, phase: 1.8 },
      { x: 0.0, z: 7.5, yaw: Math.PI, amp: 1.05, spd: 0.85, phase: 3.1 }
    ].forEach((cfg) => {
      const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.6, 8), cabinetMat);
      mount.position.set(cfg.x, 4.9, cfg.z);
      this.group.add(mount);

      const pivot = new THREE.Group();
      pivot.position.set(cfg.x, 4.2, cfg.z);
      const camHead = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.56), cabinetMat);
      pivot.add(camHead);

      const lens = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff3b4e })
      );
      lens.position.set(0, -0.02, 0.3);
      pivot.add(lens);

      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xff3b4e,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.8, 8.6, 16, 1, true), coneMat);
      cone.position.set(0, -2.0, 4.1);
      cone.rotation.x = -Math.PI * 0.36;
      pivot.add(cone);

      const light = new THREE.PointLight(0xff3b4e, 6.0, 12, 1.5);
      light.position.set(0, -0.8, 3.6);
      pivot.add(light);

      this.group.add(pivot);
      this.cameras.push({
        pivot,
        coneMat,
        light,
        origin: new THREE.Vector3(cfg.x, 0, cfg.z),
        baseYaw: cfg.yaw,
        sweepAmp: cfg.amp,
        sweepSpeed: cfg.spd,
        phase: cfg.phase,
        range: 8.4,
        halfAngle: 0.34,
        disabled: false,
        blindTimer: 0,
        alertCooldown: 0
      });
    });
    this.syncExplorationCameras();

    // --- 2 EXPLORATION FACULTY PATROLS ---
    if (!state.bossDefeated) {
      [
        [
          new THREE.Vector3(-8.2, 0, -10.5),
          new THREE.Vector3(-8.2, 0, 10.5),
          new THREE.Vector3(-14.0, 0, 10.5),
          new THREE.Vector3(-14.0, 0, -10.5)
        ],
        [
          new THREE.Vector3(8.2, 0, 10.5),
          new THREE.Vector3(8.2, 0, -10.5),
          new THREE.Vector3(14.0, 0, -10.5),
          new THREE.Vector3(14.0, 0, 10.5)
        ]
      ].forEach((wps) => {
        const g = this.buildFacultyMesh();
        g.position.copy(wps[0]);
        this.group.add(g);
        this.faculty.push({
          group: g,
          pos: wps[0].clone(),
          waypoints: wps,
          wpIdx: 1,
          stunTimer: 0,
          hitCooldown: 0
        });
      });
    }

    // --- 2 BOSS LOCKDOWN LASER CONTAINMENT BARRIERS ---
    [
      { id: 'at_lock_w', x: -5.2, z: -5.0, w: 0.22, d: 9.6 },
      { id: 'at_lock_e', x: 5.2, z: -5.0, w: 0.22, d: 9.6 }
    ].forEach((lg) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(lg.w, 3.6, lg.d),
        new THREE.MeshBasicMaterial({
          color: 0xff3b4e,
          transparent: true,
          opacity: 0.42
        })
      );
      m.position.set(lg.x, 1.8, lg.z);
      m.visible = false;
      this.group.add(m);
      this.collision.addBox(lg.id, lg.x, 1.8, lg.z, lg.w, 3.6, lg.d);
      this.collision.setBoxEnabled(lg.id, false);

      const ll = new THREE.PointLight(0xff3b4e, 0, 10, 1.5);
      ll.position.set(lg.x, 2.0, lg.z);
      this.scene.add(ll);
      this.lights.push(ll);

      this.lockdowns.push({ colliderId: lg.id, mesh: m, light: ll, active: false, timer: 0 });
    });

    // --- 2 BOSS SECURITY OVERRIDE CONSOLES (WEAKNESS NODES!) ---
    [
      [-9.2, 1.35, -8.5],
      [9.2, 1.35, -8.5]
    ].forEach(([ox, oy, oz], idx) => {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 1),
        new THREE.MeshStandardMaterial({
          color: 0x5be3f0,
          emissive: 0x5be3f0,
          emissiveIntensity: 2.2
        })
      );
      m.position.set(ox, oy, oz);
      m.visible = false;
      this.group.add(m);
      this.overrideMeshes.push(m);

      const ol = new THREE.PointLight(0x5be3f0, 0, 11, 1.4);
      ol.position.set(ox, oy + 0.5, oz);
      this.scene.add(ol);
      this.lights.push(ol);
      this.overrideLights.push(ol);

      const oi: Interactable = {
        id: `at_override_${idx}`,
        label: 'Hack Security Override Console (Expose Headmaster!)',
        position: { x: ox, y: 1.2, z: oz },
        radius: 2.9,
        enabled: false,
        onInteract: () => callbacks.onHackOverrideConsole(idx)
      };
      this.overrideInteracts.push(oi);
      this.interactables.push(oi);
    });

    // --- 4 MEMORY ORBS DURING BOSS FIGHT ---
    [
      new THREE.Vector3(-3.8, 1.15, -2.5),
      new THREE.Vector3(3.8, 1.15, -2.5),
      new THREE.Vector3(-8.5, 1.15, 7.5),
      new THREE.Vector3(8.5, 1.15, 7.5)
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

    // South Elevator / Exit Gate
    const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.8, 0.18), cabinetMat);
    exitDoor.position.set(0, 1.9, 16.7);
    this.group.add(exitDoor);
    this.exitInteract = {
      id: 'at_exit_door',
      label: 'Return to Sanctum of Seven Doors',
      position: { x: 0, y: 1.2, z: 15.6 },
      radius: 2.8,
      enabled: true,
      onInteract: callbacks.onExitTower
    };
    this.interactables.push(this.exitInteract);

    // Floating dust / shredded dossier ash
    const count = 170;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 32;
      pts[i * 3 + 1] = Math.random() * 6.5 + 0.4;
      pts[i * 3 + 2] = (Math.random() - 0.5) * 32;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.dustPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xf0cfa0, size: 0.11, transparent: true, opacity: 0.52 })
    );
    this.group.add(this.dustPoints);

    scene.add(this.group);
  }

  public isReadyForTerminal(): boolean {
    return this.docsCollected.size >= 3 && this.breakersOff.size >= 2;
  }

  public getProgressCounts(): { docs: number; breakers: number } {
    return { docs: this.docsCollected.size, breakers: this.breakersOff.size };
  }

  public setBossFightMode(active: boolean, defeated = false): void {
    this.bossFightActive = active;
    if (defeated) this.bossCompleted = true;
    this.terminalInteract.enabled = !active && !this.bossCompleted;
    this.exitInteract.enabled = !active;

    // Hide exploration faculty during combat (Headmaster spawns his own aggressive faculty!)
    this.faculty.forEach((f) => {
      f.group.visible = !active && !this.bossCompleted;
    });

    // Re-activate security cameras under Headmaster's control during boss fight!
    this.cameras.forEach((c) => {
      c.disabled = !active && this.breakersOff.size >= 2;
      c.blindTimer = 0;
    });
    if (defeated) {
      this.cameras.forEach((c) => (c.disabled = true));
    }

    this.orbs.forEach((o) => {
      o.active = active;
      o.respawnTimer = 0;
      o.mesh.visible = active;
    });
    if (!active) {
      this.setOverridesActive(false);
      this.shatterLockdowns();
    }
  }

  public setOverridesActive(active: boolean): void {
    this.overrideMeshes.forEach((m, i) => {
      m.visible = active;
      this.overrideLights[i].intensity = active ? 9.5 : 0;
      this.overrideInteracts[i].enabled = active;
    });
  }

  public disableOverride(idx: number): void {
    if (this.overrideMeshes[idx]) this.overrideMeshes[idx].visible = false;
    if (this.overrideLights[idx]) this.overrideLights[idx].intensity = 0;
    if (this.overrideInteracts[idx]) this.overrideInteracts[idx].enabled = false;
  }

  public triggerLockdownZones(duration = 7.5): void {
    this.lockdowns.forEach((l) => {
      l.active = true;
      l.timer = duration;
      l.mesh.visible = true;
      l.light.intensity = 8.0;
      this.collision.setBoxEnabled(l.colliderId, true);
    });
  }

  public shatterLockdowns(): boolean {
    let brokeAny = false;
    this.lockdowns.forEach((l) => {
      if (l.active) brokeAny = true;
      l.active = false;
      l.timer = 0;
      l.mesh.visible = false;
      l.light.intensity = 0;
      this.collision.setBoxEnabled(l.colliderId, false);
    });
    return brokeAny;
  }

  public blindCamerasAndStunFaculty(playerPos: THREE.Vector3, radius: number): number {
    let affected = 0;
    this.cameras.forEach((c) => {
      if (!c.disabled && Math.hypot(playerPos.x - c.origin.x, playerPos.z - c.origin.z) < radius + 5) {
        c.blindTimer = Math.max(c.blindTimer, 5.5);
        affected += 1;
      }
    });
    this.faculty.forEach((f) => {
      if (f.group.visible && Math.hypot(playerPos.x - f.pos.x, playerPos.z - f.pos.z) < radius) {
        f.stunTimer = Math.max(f.stunTimer, 5.0);
        affected += 1;
      }
    });
    return affected;
  }

  public triggerDistortionVisual(intensity = 1.0): void {
    this.distortionPulse = Math.max(this.distortionPulse, intensity);
  }

  public checkOrbPickup(playerPos: THREE.Vector3): boolean {
    if (!this.bossFightActive) return false;
    let picked = false;
    for (const o of this.orbs) {
      if (!o.active) continue;
      if (Math.hypot(playerPos.x - o.basePos.x, playerPos.z - o.basePos.z) < 1.45) {
        o.active = false;
        o.respawnTimer = 10.5;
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

  public update(
    dt: number,
    elapsed: number,
    playerPos?: THREE.Vector3,
    hooks?: {
      onCameraSpot: () => void;
      onFacultyHit: () => void;
    }
  ): void {
    this.dustPoints.rotation.y += dt * 0.018;
    this.terminalLight.intensity = 6.0 + Math.sin(elapsed * 3.0) * 1.4;

    // Reality distortion crimson-gold fog pulse
    if (this.distortionPulse > 0) {
      this.distortionPulse = Math.max(0, this.distortionPulse - dt * 0.55);
      this.fog.color.setRGB(
        0.075 + this.distortionPulse * 0.24,
        0.05 + this.distortionPulse * 0.06,
        0.045 + this.distortionPulse * 0.08
      );
      this.scene.background = this.fog.color;
    } else {
      this.fog.color.setHex(0x130d0b);
      this.scene.background = this.fog.color;
    }

    // Update lockdown barrier timers
    this.lockdowns.forEach((l) => {
      if (!l.active) return;
      l.timer -= dt;
      l.light.intensity = 6.5 + Math.sin(elapsed * 14) * 2.5;
      if (l.timer <= 0) {
        l.active = false;
        l.mesh.visible = false;
        l.light.intensity = 0;
        this.collision.setBoxEnabled(l.colliderId, false);
      }
    });

    // Update sweeping security cameras
    this.cameras.forEach((c) => {
      c.blindTimer = Math.max(0, c.blindTimer - dt);
      c.alertCooldown = Math.max(0, c.alertCooldown - dt);
      const offline = c.disabled || c.blindTimer > 0 || this.bossCompleted;
      c.pivot.visible = !c.disabled;
      c.light.intensity = offline ? 0 : 6.0;
      c.coneMat.opacity = offline ? 0.0 : 0.24;
      if (offline) return;

      const yaw = c.baseYaw + Math.sin(elapsed * c.sweepSpeed + c.phase) * c.sweepAmp;
      c.pivot.rotation.y = yaw;

      if (playerPos && c.alertCooldown <= 0) {
        const dx = playerPos.x - c.origin.x;
        const dz = playerPos.z - c.origin.z;
        const dist = Math.hypot(dx, dz);
        if (dist < c.range && dist > 0.6) {
          const forwardX = Math.sin(yaw);
          const forwardZ = Math.cos(yaw);
          const dot = (dx * forwardX + dz * forwardZ) / dist;
          if (dot > Math.cos(c.halfAngle)) {
            c.alertCooldown = 2.6;
            hooks?.onCameraSpot();
          }
        }
      }
    });

    // Exploration Faculty Patrols
    if (!this.bossFightActive && !this.bossCompleted && playerPos) {
      this.faculty.forEach((f) => {
        if (!f.group.visible) return;
        f.hitCooldown = Math.max(0, f.hitCooldown - dt);
        if (f.stunTimer > 0) {
          f.stunTimer = Math.max(0, f.stunTimer - dt);
          f.group.rotation.z = Math.sin(elapsed * 22) * 0.14;
          return;
        }
        f.group.rotation.z = 0;

        const target = f.waypoints[f.wpIdx];
        const dx = target.x - f.pos.x;
        const dz = target.z - f.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.4) {
          f.wpIdx = (f.wpIdx + 1) % f.waypoints.length;
        } else {
          f.pos.x += (dx / d) * 3.1 * dt;
          f.pos.z += (dz / d) * 3.1 * dt;
          f.group.position.copy(f.pos);
          f.group.rotation.y = Math.atan2(dx, dz);
        }

        if (Math.hypot(playerPos.x - f.pos.x, playerPos.z - f.pos.z) < 1.35 && f.hitCooldown <= 0) {
          f.hitCooldown = 2.2;
          hooks?.onFacultyHit();
        }
      });
    }

    this.overrideMeshes.forEach((m, i) => {
      if (!m.visible) return;
      m.rotation.y += dt * 2.8;
      m.position.y = 1.35 + Math.sin(elapsed * 3.4 + i) * 0.16;
    });

    if (this.bossFightActive) {
      for (const o of this.orbs) {
        if (o.active) {
          o.mesh.rotation.y += dt * 2.5;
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

  private syncExplorationCameras(): void {
    if (this.bossFightActive) return;
    const westOff = this.breakersOff.has(0);
    const eastOff = this.breakersOff.has(1);
    if (this.cameras[0]) this.cameras[0].disabled = westOff;
    if (this.cameras[1]) this.cameras[1].disabled = eastOff;
    if (this.cameras[2]) this.cameras[2].disabled = westOff && eastOff;
  }

  private buildFacultyMesh(): THREE.Group {
    const g = new THREE.Group();
    const coat = new THREE.MeshStandardMaterial({
      color: 0x262226,
      emissive: 0x5c2418,
      emissiveIntensity: 0.35
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.25, 0.3), coat);
    body.position.y = 0.96;
    g.add(body);
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.3, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x9e9284 })
    );
    head.position.y = 1.76;
    g.add(head);
    const glasses = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.06, 0.05),
      new THREE.MeshBasicMaterial({ color: 0xffaa44 })
    );
    glasses.position.set(0, 1.78, 0.14);
    g.add(glasses);
    return g;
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
