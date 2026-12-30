import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import type { HidingSpot, Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface ExamBlockCallbacks {
  onPickupSheet1: () => void;
  onPickupSheet2: () => void;
  onPickupFinalSheet: () => void;
  onOpenClockPuzzle: () => void;
  onInspectSecretPhoto: () => void;
  onInspectSecretTape: () => void;
  onInspectDeskClue: () => void;
  onToggleHide: (spot: HidingSpot) => void;
  onTearCorruptedSheet: () => void;
  onExitExamBlock: () => void;
}

interface MemoryOrb {
  mesh: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
  basePos: THREE.Vector3;
}

export class ExamBlockScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly collision: CollisionWorld;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly markers: THREE.Mesh[] = [];
  private readonly flickerLights: THREE.PointLight[] = [];
  private readonly orbs: MemoryOrb[] = [];
  private readonly phantomDoors: THREE.Mesh[] = [];
  private readonly dustPoints: THREE.Points;

  private sunLight!: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  private sheet1Mesh!: THREE.Mesh;
  private sheet2Mesh!: THREE.Mesh;
  private sheet3Mesh!: THREE.Mesh;
  private sheet3Interact!: Interactable;
  private safeDoorMesh!: THREE.Mesh;
  private clockInteract!: Interactable;
  private exitInteract!: Interactable;
  private corruptedSheetMesh!: THREE.Mesh;
  private corruptedSheetLight!: THREE.PointLight;
  private corruptedSheetInteract!: Interactable;

  private safeUnlocked = false;
  private bossFightActive = false;
  private loopIllusionActive = false;

  constructor(
    scene: THREE.Scene,
    collision: CollisionWorld,
    callbacks: ExamBlockCallbacks,
    state: {
      hasSheet1: boolean;
      hasSheet2: boolean;
      safeUnlocked: boolean;
      bossDefeated: boolean;
    }
  ) {
    this.scene = scene;
    this.collision = collision;
    this.textures = createTextureLibrary();
    this.safeUnlocked = state.safeUnlocked;
    collision.clear();

    this.fog = new THREE.FogExp2(0x111214, 0.038);
    this.scene.fog = this.fog;
    this.scene.background = this.fog.color.clone();

    const hemi = new THREE.HemisphereLight(0x6e6a5e, 0x161412, 0.65);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0xc8b89a, 0.55);
    this.sunLight.position.set(6, 12, 8);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.corridorTile,
      color: 0x6b665d,
      roughness: 0.72
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.plasterCream,
      color: 0x767063,
      roughness: 0.92
    });
    const dadoMat = new THREE.MeshStandardMaterial({
      map: this.textures.terracotta,
      color: 0x5c3c32,
      roughness: 0.9
    });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.82 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x2e343a, roughness: 0.55, metalness: 0.5 });

    // Full wing floor & ceiling (34m wide x 30m deep)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(34, 0.3, 30), floorMat);
    floor.position.set(0, -0.15, 1.5);
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.3, 30),
      new THREE.MeshStandardMaterial({ color: 0x201f1d, roughness: 0.96 })
    );
    ceiling.position.set(0, 4.9, 1.5);
    this.group.add(ceiling);

    // Outer perimeter walls
    this.addWall('ex_outer_n', 0, -13.2, 34, 5.2, 0.4, wallMat);
    this.addWall('ex_outer_s', 0, 16.2, 34, 5.2, 0.4, wallMat);
    this.addWall('ex_outer_w', -16.8, 1.5, 0.4, 5.2, 30, wallMat);
    this.addWall('ex_outer_e', 16.8, 1.5, 0.4, 5.2, 30, wallMat);

    // Vestibule divider wall (z = 9.2) with wide central entrance doorway (x = -2.2..2.2)
    this.addWall('ex_vest_l', -9.5, 9.2, 14.6, 5.0, 0.35, wallMat);
    this.addWall('ex_vest_r', 9.5, 9.2, 14.6, 5.0, 0.35, wallMat);

    // Boss Lock barrier across main hall entrance (enabled during Boss Fight!)
    this.collision.addBox('ex_boss_lock_s', 0, 2.0, 9.2, 4.6, 4.0, 0.4, { blocksCamera: false });
    this.collision.setBoxEnabled('ex_boss_lock_s', false);

    // West Office Wall (x = -9.4) with doorway gap at z = 1.0..4.0
    this.addWall('ex_west_n', -9.4, -6.0, 0.35, 5.0, 14.2, wallMat);
    this.addWall('ex_west_s', -9.4, 6.6, 0.35, 5.0, 5.2, wallMat);

    // East Archive Wall (x = 9.4) with doorway gap at z = 1.0..4.0
    this.addWall('ex_east_n', 9.4, -6.0, 0.35, 5.0, 14.2, wallMat);
    this.addWall('ex_east_s', 9.4, 6.6, 0.35, 5.0, 5.2, wallMat);

    // North Alcove divider walls (z = -7.6) with wide central opening (x = -3.2..3.2)
    this.addWall('ex_north_l', -6.3, -7.6, 6.2, 5.0, 0.35, wallMat);
    this.addWall('ex_north_r', 6.3, -7.6, 6.2, 5.0, 0.35, wallMat);

    // Flickering sickly examination hall overhead lights
    [
      [0, 4.4, 12.6, 0xe8c47a, 5.5],
      [0, 4.4, 2.2, 0xd8d6b2, 7.2],
      [0, 4.4, -4.2, 0xd2d8c0, 6.5],
      [-13.0, 4.3, 2.5, 0xe6b468, 5.5],
      [13.0, 4.3, 2.5, 0x9ec4b8, 5.5],
      [0, 4.3, -10.5, 0xf2cb7c, 6.2]
    ].forEach(([x, y, z, color, inten]) => {
      const pl = new THREE.PointLight(color, inten, 14, 1.5);
      pl.position.set(x, y, z);
      this.scene.add(pl);
      this.lights.push(pl);
      this.flickerLights.push(pl);

      const tube = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.08, 0.16),
        new THREE.MeshBasicMaterial({ color })
      );
      tube.position.set(x, 4.72, z);
      this.group.add(tube);
    });

    // --- VESTIBULE: Check-In Counter, Stopped Clock (03:17), Secret #1 Photo, Exit Door ---
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 0.9), woodMat);
    counter.position.set(-4.6, 0.52, 12.2);
    this.group.add(counter);
    this.collision.addBox('vest_counter', -4.6, 0.55, 12.2, 3.5, 1.1, 1.0);

    const photo = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.02, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xded2b8, emissive: 0x5c4a26, emissiveIntensity: 0.45 })
    );
    photo.position.set(-4.2, 1.07, 12.2);
    this.group.add(photo);
    this.interactables.push({
      id: 'exam_secret_photo',
      label: 'Inspect Faded 2016 Photograph [Secret]',
      position: { x: -4.2, y: 1.0, z: 12.8 },
      radius: 2.3,
      enabled: true,
      onInteract: callbacks.onInspectSecretPhoto
    });

    // Stopped wall clocks (all frozen at 03:17!)
    this.buildStoppedClock(4.5, 2.6, 9.42, 0);
    this.buildStoppedClock(-16.52, 2.6, 2.5, Math.PI / 2);
    this.buildStoppedClock(16.52, 2.6, 2.5, -Math.PI / 2);

    // South double exit doors back to Seven Doors Hub
    const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.16), woodMat);
    exitDoor.position.set(0, 1.6, 15.92);
    this.group.add(exitDoor);
    this.exitInteract = {
      id: 'exam_exit_door',
      label: 'Return to Sanctum of Seven Doors',
      position: { x: 0, y: 1.2, z: 15.1 },
      radius: 2.6,
      enabled: true,
      onInteract: callbacks.onExitExamBlock
    };
    this.interactables.push(this.exitInteract);

    // --- MAIN EXAMINATION HALL: Blackboard, Rows of Named Desks + 1 Nameless Back Desk ---
    const examBoardTex = this.makeExamBoardTexture();
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 1.9),
      new THREE.MeshStandardMaterial({ map: examBoardTex, roughness: 0.85 })
    );
    board.position.set(0, 2.45, -7.38);
    this.group.add(board);

    // 3 columns × 3 rows of examination desks inside main hall
    const deskCols = [-5.2, 0, 5.2];
    const deskRows = [-3.8, 0.6, 5.0];
    deskCols.forEach((dx, ci) => {
      deskRows.forEach((dz, ri) => {
        const isLastDesk = ci === 2 && ri === 2;
        const desk = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.9), woodMat);
        desk.position.set(dx, 0.96, dz);
        this.group.add(desk);

        const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.88, 0.72), dadoMat);
        body.position.set(dx, 0.44, dz);
        this.group.add(body);

        // Nameplate strip on every desk EXCEPT the last student's desk!
        if (!isLastDesk) {
          const strip = new THREE.Mesh(
            new THREE.BoxGeometry(0.6, 0.02, 0.16),
            new THREE.MeshBasicMaterial({ color: 0xe6dec8 })
          );
          strip.position.set(dx - 0.5, 1.02, dz + 0.25);
          this.group.add(strip);
        }

        // Scattered answer paper on desk
        const sheet = new THREE.Mesh(
          new THREE.PlaneGeometry(0.42, 0.54),
          new THREE.MeshBasicMaterial({ color: isLastDesk ? 0x262426 : 0xeae4d5, side: THREE.DoubleSide })
        );
        sheet.rotation.x = -Math.PI / 2;
        sheet.position.set(dx + 0.1, 1.02, dz);
        this.group.add(sheet);

        this.collision.addBox(`ex_desk_${ci}_${ri}`, dx, 0.55, dz, 2.15, 1.15, 0.95, {
          blocksCamera: false
        });
      });
    });

    // Desk clue interactable (middle front desk)
    this.interactables.push({
      id: 'exam_desk_clue',
      label: 'Inspect Exam Desk Nameplates',
      position: { x: 0, y: 1.0, z: -2.6 },
      radius: 2.2,
      enabled: true,
      onInteract: callbacks.onInspectDeskClue
    });

    // Corrupted Answer Sheet on the Last Student's back desk (glows when exposed during Boss Fight!)
    this.corruptedSheetMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.06, 0.7),
      new THREE.MeshStandardMaterial({
        color: 0x5be3f0,
        emissive: 0x5be3f0,
        emissiveIntensity: 1.8
      })
    );
    this.corruptedSheetMesh.position.set(5.2, 1.06, 5.0);
    this.corruptedSheetMesh.visible = false;
    this.group.add(this.corruptedSheetMesh);

    this.corruptedSheetLight = new THREE.PointLight(0x5be3f0, 0, 8, 1.4);
    this.corruptedSheetLight.position.set(5.2, 1.8, 5.0);
    this.scene.add(this.corruptedSheetLight);
    this.lights.push(this.corruptedSheetLight);

    this.corruptedSheetInteract = {
      id: 'exam_tear_corrupted_sheet',
      label: 'Destroy Corrupted Answer Sheet (Roll 047)',
      position: { x: 5.2, y: 1.0, z: 3.9 },
      radius: 2.9,
      enabled: false,
      onInteract: callbacks.onTearCorruptedSheet
    };
    this.interactables.push(this.corruptedSheetInteract);

    // --- 4 HIDING SPOTS BETWEEN / UNDER DESKS & CABINETS ---
    const hideSpots: HidingSpot[] = [
      {
        id: 'exam_hide_1',
        label: 'Hide Under Exam Desk (West)',
        position: { x: -5.2, y: 0.72, z: 0.6 },
        lookTarget: { x: 4.5, y: 1.3, z: 4.8 },
        exitPos: { x: -3.4, y: 0, z: 0.6 }
      },
      {
        id: 'exam_hide_2',
        label: 'Hide Under Exam Desk (Center)',
        position: { x: 0, y: 0.72, z: 0.6 },
        lookTarget: { x: 5.2, y: 1.3, z: 5.0 },
        exitPos: { x: -1.8, y: 0, z: 0.6 }
      },
      {
        id: 'exam_hide_3',
        label: 'Hide Under Front Desk',
        position: { x: -5.2, y: 0.72, z: -3.8 },
        lookTarget: { x: 3.5, y: 1.3, z: 3.5 },
        exitPos: { x: -3.4, y: 0, z: -3.8 }
      },
      {
        id: 'exam_hide_4',
        label: 'Hide Under East Desk',
        position: { x: 5.2, y: 0.72, z: -3.8 },
        lookTarget: { x: 5.0, y: 1.3, z: 4.8 },
        exitPos: { x: 3.4, y: 0, z: -3.8 }
      }
    ];
    hideSpots.forEach((spot) => {
      this.interactables.push({
        id: spot.id,
        label: spot.label,
        position: { x: spot.exitPos.x, y: 0.8, z: spot.exitPos.z },
        radius: 2.0,
        enabled: true,
        onInteract: () => callbacks.onToggleHide(spot)
      });
    });

    // --- WEST ROOM: INVIGILATOR'S OFFICE (Answer Sheet #1) ---
    const westTable = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 1.1), woodMat);
    westTable.position.set(-13.6, 0.45, -1.6);
    this.group.add(westTable);
    this.collision.addBox('west_office_desk', -13.6, 0.5, -1.6, 2.5, 1.0, 1.2);

    this.sheet1Mesh = this.createSheetPickup(-13.6, 0.94, -1.6, !state.hasSheet1 && !state.bossDefeated);
    this.interactables.push({
      id: 'exam_sheet_1',
      label: 'Take Missing Answer Sheet I',
      position: { x: -13.6, y: 1.0, z: -0.7 },
      radius: 2.5,
      enabled: !state.hasSheet1 && !state.bossDefeated,
      onInteract: () => {
        this.sheet1Mesh.visible = false;
        callbacks.onPickupSheet1();
      }
    });

    // --- EAST ROOM: ARCHIVE / RECORDS ROOM (Answer Sheet #2 + Secret Audio Log) ---
    const eastTable = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 1.1), woodMat);
    eastTable.position.set(13.6, 0.45, -1.6);
    this.group.add(eastTable);
    this.collision.addBox('east_archive_desk', 13.6, 0.5, -1.6, 2.5, 1.0, 1.2);

    this.sheet2Mesh = this.createSheetPickup(13.6, 0.94, -1.6, !state.hasSheet2 && !state.bossDefeated);
    this.interactables.push({
      id: 'exam_sheet_2',
      label: 'Take Answer Sheet II (Erased Ledger)',
      position: { x: 13.6, y: 1.0, z: -0.7 },
      radius: 2.5,
      enabled: !state.hasSheet2 && !state.bossDefeated,
      onInteract: () => {
        this.sheet2Mesh.visible = false;
        callbacks.onPickupSheet2();
      }
    });

    // Secret #2: Invigilator's Tape Recorder on east shelf
    const tapeBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x2b2d34, emissive: 0xb8483c, emissiveIntensity: 0.45 })
    );
    tapeBox.position.set(14.8, 0.98, 5.2);
    this.group.add(tapeBox);
    const tapeStand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.9), metalMat);
    tapeStand.position.set(14.8, 0.45, 5.2);
    this.group.add(tapeStand);
    this.collision.addBox('tape_stand', 14.8, 0.5, 5.2, 1.2, 1.0, 1.0);

    this.interactables.push({
      id: 'exam_secret_tape',
      label: 'Play Invigilator’s Audio Log [Secret]',
      position: { x: 13.9, y: 1.0, z: 5.2 },
      radius: 2.4,
      enabled: true,
      onInteract: callbacks.onInspectSecretTape
    });

    // --- NORTH ALCOVE: MASTER HALL CLOCK PUZZLE & INVIGILATOR'S SAFE (Final Sheet #3) ---
    this.buildStoppedClock(-1.8, 2.2, -12.88, 0, 1.5);
    const clockMarker = this.addMarker(-1.8, 3.5, -12.4);
    clockMarker.visible = !state.safeUnlocked && !state.bossDefeated;

    this.clockInteract = {
      id: 'exam_master_clock',
      label: 'Set Master Hall Clock (Puzzle)',
      position: { x: -1.8, y: 1.2, z: -11.6 },
      radius: 2.9,
      enabled: !state.safeUnlocked && !state.bossDefeated,
      onInteract: callbacks.onOpenClockPuzzle
    };
    this.interactables.push(this.clockInteract);

    // Invigilator's Steel Safe beside clock
    const safeBody = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 1.0), metalMat);
    safeBody.position.set(2.0, 0.75, -12.3);
    this.group.add(safeBody);
    this.collision.addBox('exam_safe', 2.0, 0.8, -12.3, 1.4, 1.6, 1.1);

    this.safeDoorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.35, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x3f474e, metalness: 0.7, roughness: 0.4 })
    );
    this.safeDoorMesh.position.set(2.0, 0.75, -11.78);
    if (state.safeUnlocked) {
      this.safeDoorMesh.position.x = 2.9;
      this.safeDoorMesh.rotation.y = 1.1;
    }
    this.group.add(this.safeDoorMesh);

    this.sheet3Mesh = this.createSheetPickup(2.0, 1.56, -12.15, state.safeUnlocked && !state.bossDefeated);
    this.sheet3Interact = {
      id: 'exam_sheet_3',
      label: 'Take Final Answer Sheet (Start Boss)',
      position: { x: 2.0, y: 1.1, z: -11.1 },
      radius: 2.7,
      enabled: state.safeUnlocked && !state.bossDefeated,
      onInteract: () => {
        this.sheet3Mesh.visible = false;
        this.sheet3Interact.enabled = false;
        callbacks.onPickupFinalSheet();
      }
    };
    this.interactables.push(this.sheet3Interact);

    // 4 Memory Orbs inside the main hall (active ONLY during the boss fight!)
    const orbCoords = [
      new THREE.Vector3(-7.6, 1.1, -5.6),
      new THREE.Vector3(7.6, 1.1, -5.6),
      new THREE.Vector3(-7.6, 1.1, 6.8),
      new THREE.Vector3(0, 1.1, 7.2)
    ];
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xf4cf76 });
    orbCoords.forEach((bp) => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), orbMat);
      m.position.copy(bp);
      m.visible = false;
      this.group.add(m);
      this.orbs.push({ mesh: m, active: false, respawnTimer: 0, basePos: bp });
    });

    // Phantom doors that appear along the main hall walls during Phase 2 Repeating-Room Trap!
    [
      [-9.15, 2.0, -3.5, Math.PI / 2],
      [9.15, 2.0, -3.5, -Math.PI / 2],
      [-4.2, 2.0, 8.95, Math.PI],
      [4.2, 2.0, 8.95, Math.PI]
    ].forEach(([px, py, pz, ry]) => {
      const d = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 3.0, 0.14),
        new THREE.MeshStandardMaterial({
          color: 0x45181c,
          emissive: 0x8a1c24,
          emissiveIntensity: 0.75
        })
      );
      d.position.set(px, py, pz);
      d.rotation.y = ry;
      d.visible = false;
      this.group.add(d);
      this.phantomDoors.push(d);
    });

    // Chalk & paper dust drifting through the exam block
    const count = 150;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 30;
      pts[i * 3 + 1] = Math.random() * 4.4 + 0.3;
      pts[i * 3 + 2] = (Math.random() - 0.5) * 26 + 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.dustPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xd9d2c2, size: 0.08, transparent: true, opacity: 0.42 })
    );
    this.group.add(this.dustPoints);

    scene.add(this.group);
  }

  public unlockSafe(): void {
    this.safeUnlocked = true;
    this.clockInteract.enabled = false;
    this.sheet3Mesh.visible = true;
    this.sheet3Interact.enabled = true;
  }

  public setBossFightMode(active: boolean): void {
    this.bossFightActive = active;
    this.collision.setBoxEnabled('ex_boss_lock_s', active);
    this.exitInteract.enabled = !active;
    this.orbs.forEach((o) => {
      o.active = active;
      o.respawnTimer = 0;
      o.mesh.visible = active;
    });
    if (!active) {
      this.setCorruptedSheetExposed(false);
      this.setLoopIllusion(false);
    }
  }

  public setCorruptedSheetExposed(exposed: boolean): void {
    this.corruptedSheetMesh.visible = exposed;
    this.corruptedSheetLight.intensity = exposed ? 7.5 : 0;
    this.corruptedSheetInteract.enabled = exposed;
  }

  public setLoopIllusion(active: boolean): void {
    this.loopIllusionActive = active;
    this.phantomDoors.forEach((d) => {
      d.visible = active;
    });
    this.fog.color.set(active ? 0x1c0b0e : 0x111214);
    this.scene.background = this.fog.color.clone();
  }

  public checkOrbPickup(playerPos: THREE.Vector3): boolean {
    if (!this.bossFightActive) return false;
    let picked = false;
    for (const o of this.orbs) {
      if (!o.active) continue;
      if (Math.hypot(playerPos.x - o.basePos.x, playerPos.z - o.basePos.z) < 1.35) {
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

  public update(dt: number, elapsed: number): void {
    if (this.safeUnlocked && this.safeDoorMesh.position.x < 2.88) {
      this.safeDoorMesh.position.x = THREE.MathUtils.lerp(this.safeDoorMesh.position.x, 2.9, dt * 5);
      this.safeDoorMesh.rotation.y = THREE.MathUtils.lerp(this.safeDoorMesh.rotation.y, 1.1, dt * 5);
    }

    // Flickering fluorescent tubes
    this.flickerLights.forEach((l, i) => {
      const wave = Math.sin(elapsed * (8 + i * 2.1) + i) * Math.sin(elapsed * 2.7 + i);
      const drop = wave > 0.78 ? 0.25 : 1.0;
      l.intensity = (this.loopIllusionActive ? 7.5 : 6.0) * drop;
      if (this.loopIllusionActive) {
        l.color.set(i % 2 === 0 ? 0xff6258 : 0xe8b266);
      }
    });

    this.markers.forEach((m, i) => {
      if (!m.visible) return;
      m.rotation.y += dt * 1.8;
      m.position.y = (m.userData.baseY as number) + Math.sin(elapsed * 2.8 + i) * 0.08;
    });

    if (this.corruptedSheetMesh.visible) {
      this.corruptedSheetMesh.position.y = 1.08 + Math.sin(elapsed * 5) * 0.05;
      this.corruptedSheetLight.intensity = 6.5 + Math.sin(elapsed * 8) * 2.0;
    }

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

    this.dustPoints.rotation.y += dt * 0.018;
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
    m.receiveShadow = true;
    this.group.add(m);
    this.collision.addBox(id, x, h * 0.5, z, w, h, d);
  }

  private createSheetPickup(x: number, y: number, z: number, visible: boolean): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.04, 0.54),
      new THREE.MeshStandardMaterial({
        color: 0xf4eee0,
        emissive: 0xd9a84e,
        emissiveIntensity: 0.72
      })
    );
    mesh.position.set(x, y, z);
    mesh.visible = visible;
    this.group.add(mesh);
    return mesh;
  }

  private addMarker(x: number, y: number, z: number): THREE.Mesh {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: 0xf4c878 })
    );
    m.position.set(x, y, z);
    m.userData.baseY = y;
    this.group.add(m);
    this.markers.push(m);
    return m;
  }

  private buildStoppedClock(x: number, y: number, z: number, rotY: number, scale = 1.0): void {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    g.scale.setScalar(scale);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.54, 0.1, 20),
      new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.6 })
    );
    rim.rotation.x = Math.PI / 2;
    g.add(rim);

    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.11, 20),
      new THREE.MeshBasicMaterial({ color: 0xe8e0cf })
    );
    face.rotation.x = Math.PI / 2;
    g.add(face);

    const handMat = new THREE.MeshBasicMaterial({ color: 0x161414 });
    // Hour hand frozen at 3
    const hour = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.02), handMat);
    hour.position.set(0.12, 0, 0.07);
    g.add(hour);
    // Minute hand frozen at 17 (~102 degrees clockwise from 12)
    const min = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.36, 0.02), handMat);
    min.position.set(0.14, -0.05, 0.08);
    min.rotation.z = -1.78;
    g.add(min);

    this.group.add(g);
  }

  private makeExamBoardTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 192;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#172821';
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = '#e5e0cf';
    ctx.textAlign = 'center';
    ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText('FINAL EXAMINATION — HALL B', 256, 52);
    ctx.font = '20px monospace';
    ctx.fillText('HALT TIME: 03:17   •   SILENCE REQUIRED', 256, 102);
    ctx.fillStyle = '#d98878';
    ctx.font = 'italic 19px Georgia, serif';
    ctx.fillText('DO NOT LOOK UP WHEN THE PEN STOPS', 256, 152);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
