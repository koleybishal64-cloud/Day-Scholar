import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import { NpcActor } from '../entities/NpcActor';
import type { HidingSpot, Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface HostelCallbacks {
  onPickupKey102: () => void;
  onUnlockRoom102: () => void;
  onRescueStudent: () => void;
  onRestorePower: () => void;
  onOpenSecurityKeypad: () => void;
  onInspectSecretDiary: () => void;
  onInspectSecretTape: () => void;
  onToggleHide: (spot: HidingSpot) => void;
  onSmashRelay: (relayIndex: number) => void;
  onExitHostel: () => void;
}

interface MemoryOrb {
  mesh: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
  basePos: THREE.Vector3;
}

export class HostelScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly collision: CollisionWorld;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly hallwayLights: THREE.PointLight[] = [];
  private readonly hallwayBulbs: THREE.MeshBasicMaterial[] = [];
  private readonly orbs: MemoryOrb[] = [];
  private readonly relayMeshes: THREE.Mesh[] = [];
  private readonly relayLights: THREE.PointLight[] = [];
  private readonly relayInteracts: Interactable[] = [];
  private readonly fakeAlertLight: THREE.PointLight;
  private readonly lockdownBarMesh: THREE.Mesh;

  private sunLight!: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private key102Mesh!: THREE.Mesh;
  private key102Interact!: Interactable;
  private room102DoorMesh!: THREE.Mesh;
  private room102DoorInteract!: Interactable;
  private trappedStudent!: NpcActor;
  private rescueInteract!: Interactable;
  private fuseInteract!: Interactable;
  private consoleInteract!: Interactable;
  private consoleScreenMat!: THREE.MeshStandardMaterial;
  private exitInteract!: Interactable;

  private powerRestored = false;
  private room102Unlocked = false;
  private blackoutActive = false;
  private bossFightActive = false;
  private sirenActive = false;
  private lockdownActive = false;
  private fakeAlertTimer = 0;

  constructor(
    scene: THREE.Scene,
    collision: CollisionWorld,
    callbacks: HostelCallbacks,
    state: {
      hasKey102: boolean;
      room102Unlocked: boolean;
      studentRescued: boolean;
      powerRestored: boolean;
      bossDefeated: boolean;
    }
  ) {
    this.scene = scene;
    this.collision = collision;
    this.textures = createTextureLibrary();
    this.powerRestored = state.powerRestored;
    this.room102Unlocked = state.room102Unlocked;
    collision.clear();

    this.fog = new THREE.FogExp2(0x0c0e11, 0.042);
    this.scene.fog = this.fog;
    this.scene.background = this.fog.color.clone();

    const hemi = new THREE.HemisphereLight(0x4b5856, 0x141210, 0.58);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0x88999c, 0.42);
    this.sunLight.position.set(4, 10, 8);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.corridorTile,
      color: 0x565c59,
      roughness: 0.72
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.plasterCream,
      color: 0x677068,
      roughness: 0.92
    });
    const dadoMat = new THREE.MeshStandardMaterial({
      map: this.textures.terracotta,
      color: 0x543830,
      roughness: 0.88
    });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.84 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x2a3136, roughness: 0.5, metalness: 0.55 });

    // Floor & ceiling (25m wide x 31m deep)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(25, 0.3, 31), floorMat);
    floor.position.set(0, -0.15, 1.0);
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceil = new THREE.Mesh(
      new THREE.BoxGeometry(25, 0.3, 31),
      new THREE.MeshStandardMaterial({ color: 0x1b1e1d, roughness: 0.96 })
    );
    ceil.position.set(0, 4.6, 1.0);
    this.group.add(ceil);

    // Outer boundary walls
    this.addWall('hs_n', 0, -14.2, 25, 4.8, 0.4, wallMat);
    this.addWall('hs_s', 0, 16.2, 25, 4.8, 0.4, wallMat);
    this.addWall('hs_w', -12.2, 1.0, 0.4, 4.8, 31, wallMat);
    this.addWall('hs_e', 12.2, 1.0, 0.4, 4.8, 31, wallMat);

    // Corridor west walls (x = -3.8) separating Room 101 (z=2..11) and Room 103 (z=-8.5..1.5)
    // Doorways at z = 5.2..7.8 (Room 101) and z = -4.6..-2.0 (Room 103)
    this.addWall('hs_w_s1', -3.8, 12.0, 0.32, 4.6, 8.4, wallMat);
    this.addWall('hs_w_mid', -3.8, 1.6, 0.32, 4.6, 7.2, wallMat);
    this.addWall('hs_w_n1', -3.8, -6.8, 0.32, 4.6, 4.4, wallMat);
    // Partition between Room 101 & Room 103 (z = 1.8)
    this.addWall('hs_div_w', -8.0, 1.8, 8.4, 4.6, 0.32, wallMat);
    this.addWall('hs_div_w_n', -8.0, -8.8, 8.4, 4.6, 0.32, wallMat);
    this.addWall('hs_div_w_s', -8.0, 11.4, 8.4, 4.6, 0.32, wallMat);

    // Corridor east walls (x = 3.8) separating Room 102 (z=2..11) and Room 104 (z=-8.5..1.5)
    // Doorways at z = 5.2..7.8 (Room 102) and z = -4.6..-2.0 (Room 104)
    this.addWall('hs_e_s1', 3.8, 12.0, 0.32, 4.6, 8.4, wallMat);
    this.addWall('hs_e_mid', 3.8, 1.6, 0.32, 4.6, 7.2, wallMat);
    this.addWall('hs_e_n1', 3.8, -6.8, 0.32, 4.6, 4.4, wallMat);
    // Partition between Room 102 & Room 104
    this.addWall('hs_div_e', 8.0, 1.8, 8.4, 4.6, 0.32, wallMat);
    this.addWall('hs_div_e_n', 8.0, -8.8, 8.4, 4.6, 0.32, wallMat);
    this.addWall('hs_div_e_s', 8.0, 11.4, 8.4, 4.6, 0.32, wallMat);

    // Room number plaques over each hostel door
    this.addRoomPlaque(-3.6, 3.25, 6.5, Math.PI / 2, 'ROOM 101');
    this.addRoomPlaque(3.6, 3.25, 6.5, -Math.PI / 2, 'ROOM 102');
    this.addRoomPlaque(-3.6, 3.25, -3.3, Math.PI / 2, 'ROOM 103 — FUSE');
    this.addRoomPlaque(3.6, 3.25, -3.3, -Math.PI / 2, 'ROOM 104');

    // Overhead hallway & room lights (red dim until power restored -> buzzing amber-white)
    [
      [0, 4.15, 11.5],
      [0, 4.15, 4.5],
      [0, 4.15, -2.5],
      [0, 4.15, -10.5],
      [-7.8, 4.1, 6.5],
      [7.8, 4.1, 6.5],
      [-7.8, 4.1, -3.3],
      [7.8, 4.1, -3.3]
    ].forEach(([lx, ly, lz]) => {
      const pl = new THREE.PointLight(0xcc4433, 2.2, 13, 1.5);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
      this.lights.push(pl);
      this.hallwayLights.push(pl);

      const bm = new THREE.MeshBasicMaterial({ color: 0xcc4433 });
      this.hallwayBulbs.push(bm);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.16), bm);
      bulb.position.set(lx, 4.44, lz);
      this.group.add(bulb);
    });

    // Fake Intercom Alert Ping Light
    this.fakeAlertLight = new THREE.PointLight(0xff2c2c, 0, 14, 1.4);
    this.fakeAlertLight.position.set(0, 3.2, 5.0);
    this.scene.add(this.fakeAlertLight);
    this.lights.push(this.fakeAlertLight);

    // Temporary Curfew Lockdown Laser Barrier across central corridor (z = 1.6)
    this.lockdownBarMesh = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 3.0, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.48 })
    );
    this.lockdownBarMesh.position.set(0, 1.5, 1.6);
    this.lockdownBarMesh.visible = false;
    this.group.add(this.lockdownBarMesh);
    this.collision.addBox('hs_lockdown_bar', 0, 1.5, 1.6, 7.2, 3.0, 0.25, { blocksCamera: false });
    this.collision.setBoxEnabled('hs_lockdown_bar', false);

    // Exit Double Doors (South Corridor)
    const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.16), woodMat);
    exitDoor.position.set(0, 1.6, 15.92);
    this.group.add(exitDoor);
    this.exitInteract = {
      id: 'hostel_exit_door',
      label: 'Return to Sanctum of Seven Doors',
      position: { x: 0, y: 1.2, z: 15.0 },
      radius: 2.6,
      enabled: true,
      onInteract: callbacks.onExitHostel
    };
    this.interactables.push(this.exitInteract);

    // --- ROOM 101 (West-South): Broken Cot, Key 102, Wardrobe Hide #1 ---
    this.addCot(-9.6, 9.2, woodMat, dadoMat);
    const desk101 = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 0.9), woodMat);
    desk101.position.set(-9.6, 0.42, 4.2);
    this.group.add(desk101);
    this.collision.addBox('hs_desk101', -9.6, 0.45, 4.2, 1.7, 0.95, 1.0);

    this.key102Mesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.032, 8, 16),
      new THREE.MeshStandardMaterial({
        color: 0xf4c868,
        emissive: 0xa8741c,
        emissiveIntensity: 0.95,
        metalness: 0.85
      })
    );
    this.key102Mesh.rotation.x = Math.PI / 2;
    this.key102Mesh.position.set(-9.6, 0.9, 4.2);
    this.key102Mesh.visible = !state.hasKey102 && !state.room102Unlocked && !state.bossDefeated;
    this.group.add(this.key102Mesh);

    this.key102Interact = {
      id: 'hostel_key_102',
      label: 'Take Room 102 Brass Key',
      position: { x: -8.9, y: 0.9, z: 4.2 },
      radius: 2.4,
      enabled: !state.hasKey102 && !state.room102Unlocked && !state.bossDefeated,
      onInteract: () => {
        this.key102Mesh.visible = false;
        this.key102Interact.enabled = false;
        callbacks.onPickupKey102();
      }
    };
    this.interactables.push(this.key102Interact);

    // --- ROOM 102 (East-South): Locked Door, Trapped Student Memory, Bathroom Hide #2 ---
    this.room102DoorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.0, 2.5), woodMat);
    this.room102DoorMesh.position.set(3.8, 1.5, 6.5);
    this.room102DoorMesh.visible = !state.room102Unlocked;
    this.group.add(this.room102DoorMesh);
    this.collision.addBox('hs_door_102', 3.8, 1.5, 6.5, 0.35, 3.2, 2.6, { blocksCamera: false });
    this.collision.setBoxEnabled('hs_door_102', !state.room102Unlocked);

    this.room102DoorInteract = {
      id: 'hostel_unlock_102',
      label: 'Unlock Room 102 Door',
      position: { x: 3.1, y: 1.2, z: 6.5 },
      radius: 2.3,
      enabled: !state.room102Unlocked,
      onInteract: callbacks.onUnlockRoom102
    };
    this.interactables.push(this.room102DoorInteract);

    this.addCot(9.6, 9.2, woodMat, dadoMat);
    this.trappedStudent = new NpcActor({
      name: 'Arjun',
      x: 9.2,
      z: 4.2,
      yaw: -Math.PI * 0.5,
      skinColor: 0xdce4eb,
      topColor: 0x628099,
      bottomColor: 0x262e3a,
      showMarker: true
    });
    this.trappedStudent.group.visible = !state.studentRescued && !state.bossDefeated;
    this.group.add(this.trappedStudent.group);

    this.rescueInteract = {
      id: 'hostel_rescue_student',
      label: 'Free Trapped Student Memory',
      position: { x: 8.6, y: 1.1, z: 4.2 },
      radius: 2.7,
      enabled: !state.studentRescued && !state.bossDefeated,
      onInteract: () => {
        this.trappedStudent.group.visible = false;
        this.rescueInteract.enabled = false;
        callbacks.onRescueStudent();
      }
    };
    this.interactables.push(this.rescueInteract);

    // --- ROOM 103 (West-North): Fuse Box + Secret #1 Diary + Wardrobe Hide #3 ---
    const fuseBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 1.2, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0x3b444a,
        emissive: state.powerRestored ? 0x30aa60 : 0xc44828,
        emissiveIntensity: 0.7
      })
    );
    fuseBox.position.set(-11.85, 1.75, -3.3);
    this.group.add(fuseBox);

    this.fuseInteract = {
      id: 'hostel_fuse_box',
      label: 'Restore Hostel Electricity (Fuse Box)',
      position: { x: -10.8, y: 1.3, z: -3.3 },
      radius: 2.6,
      enabled: !state.powerRestored && !state.bossDefeated,
      onInteract: () => {
        this.fuseInteract.enabled = false;
        callbacks.onRestorePower();
      }
    };
    this.interactables.push(this.fuseInteract);

    const diary = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.06, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x5c2e26, emissive: 0x803824, emissiveIntensity: 0.4 })
    );
    diary.position.set(-8.8, 0.88, -6.8);
    this.group.add(diary);
    const shelf103 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.84, 0.9), woodMat);
    shelf103.position.set(-8.8, 0.42, -6.8);
    this.group.add(shelf103);
    this.collision.addBox('hs_shelf103', -8.8, 0.45, -6.8, 1.9, 0.9, 1.0);

    this.interactables.push({
      id: 'hostel_secret_diary',
      label: 'Read Warden’s Confiscated Diary [Secret]',
      position: { x: -8.8, y: 0.9, z: -5.9 },
      radius: 2.2,
      enabled: true,
      onInteract: callbacks.onInspectSecretDiary
    });

    // --- ROOM 104 (East-North): Punishment Room + Secret #2 Tape + Bathroom Hide #4 ---
    this.addCot(9.6, -6.8, metalMat, dadoMat);
    const tape104 = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.16, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x262a30, emissive: 0xc24838, emissiveIntensity: 0.5 })
    );
    tape104.position.set(10.6, 0.9, -0.5);
    this.group.add(tape104);
    const stand104 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.84, 0.9), metalMat);
    stand104.position.set(10.6, 0.42, -0.5);
    this.group.add(stand104);
    this.collision.addBox('hs_stand104', 10.6, 0.45, -0.5, 1.1, 0.9, 1.0);

    this.interactables.push({
      id: 'hostel_secret_tape',
      label: 'Play Room 104 Intercom Recording [Secret]',
      position: { x: 9.7, y: 1.0, z: -0.5 },
      radius: 2.2,
      enabled: true,
      onInteract: callbacks.onInspectSecretTape
    });

    // --- 4 HIDING SPOTS (2 Wardrobes + 2 Hostel Washroom Stalls) ---
    const hideSpots: Array<{ spot: HidingSpot; mat: THREE.Material }> = [
      {
        spot: {
          id: 'hs_hide_wardrobe1',
          label: 'Hide in Room 101 Wardrobe',
          position: { x: -10.8, y: 1.3, z: 6.4 },
          lookTarget: { x: -2.0, y: 1.3, z: 6.4 },
          exitPos: { x: -9.5, y: 0, z: 6.4 }
        },
        mat: woodMat
      },
      {
        spot: {
          id: 'hs_hide_bath1',
          label: 'Hide in Room 102 Washroom',
          position: { x: 10.8, y: 1.3, z: 6.4 },
          lookTarget: { x: 2.0, y: 1.3, z: 6.4 },
          exitPos: { x: 9.5, y: 0, z: 6.4 }
        },
        mat: metalMat
      },
      {
        spot: {
          id: 'hs_hide_wardrobe2',
          label: 'Hide in Room 103 Wardrobe',
          position: { x: -5.4, y: 1.3, z: -6.8 },
          lookTarget: { x: -5.4, y: 1.3, z: -2.0 },
          exitPos: { x: -5.4, y: 0, z: -5.5 }
        },
        mat: woodMat
      },
      {
        spot: {
          id: 'hs_hide_bath2',
          label: 'Hide in Room 104 Washroom',
          position: { x: 5.4, y: 1.3, z: -6.8 },
          lookTarget: { x: 5.4, y: 1.3, z: -2.0 },
          exitPos: { x: 5.4, y: 0, z: -5.5 }
        },
        mat: metalMat
      }
    ];
    hideSpots.forEach(({ spot, mat }) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.2, 1.15), mat);
      box.position.set(spot.position.x, 1.1, spot.position.z);
      this.group.add(box);
      this.collision.addBox(spot.id, spot.position.x, 1.1, spot.position.z, 1.25, 2.3, 1.25, {
        blocksCamera: false
      });
      this.interactables.push({
        id: spot.id,
        label: spot.label,
        position: { x: spot.exitPos.x, y: 1.0, z: spot.exitPos.z },
        radius: 2.2,
        enabled: true,
        onInteract: () => callbacks.onToggleHide(spot)
      });
    });

    // --- NORTH WARDEN'S SECURITY OFFICE: Security Console (Keypad Puzzle) ---
    const consoleBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 1.0), metalMat);
    consoleBody.position.set(0, 0.55, -13.1);
    this.group.add(consoleBody);
    this.collision.addBox('hs_console', 0, 0.6, -13.1, 2.7, 1.2, 1.1);

    this.consoleScreenMat = new THREE.MeshStandardMaterial({
      color: 0x162426,
      emissive: state.powerRestored ? 0x5be3f0 : 0x441414,
      emissiveIntensity: state.powerRestored ? 1.1 : 0.35
    });
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.65, 0.14), this.consoleScreenMat);
    screen.position.set(0, 1.48, -13.3);
    this.group.add(screen);

    this.consoleInteract = {
      id: 'hostel_security_console',
      label: 'Access Warden’s Security Console (Keypad)',
      position: { x: 0, y: 1.2, z: -11.9 },
      radius: 2.7,
      enabled: !state.bossDefeated,
      onInteract: callbacks.onOpenSecurityKeypad
    };
    this.interactables.push(this.consoleInteract);

    // --- 2 SECURITY RELAY BREAKERS (Weakness nodes during Boss Fight!) ---
    [
      [-3.3, 1.4, 3.2],
      [3.3, 1.4, -6.0]
    ].forEach(([rx, ry, rz], idx) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.85, 0.45),
        new THREE.MeshStandardMaterial({
          color: 0x5be3f0,
          emissive: 0x5be3f0,
          emissiveIntensity: 1.8
        })
      );
      m.position.set(rx, ry, rz);
      m.visible = false;
      this.group.add(m);
      this.relayMeshes.push(m);

      const rl = new THREE.PointLight(0x5be3f0, 0, 9, 1.4);
      rl.position.set(rx, ry + 0.5, rz);
      this.scene.add(rl);
      this.relayLights.push(rl);
      this.lights.push(rl);

      const inter: Interactable = {
        id: `hostel_relay_${idx}`,
        label: 'Overload Security Relay (Expose Warden)',
        position: { x: rx < 0 ? rx + 0.9 : rx - 0.9, y: 1.2, z: rz },
        radius: 2.6,
        enabled: false,
        onInteract: () => callbacks.onSmashRelay(idx)
      };
      this.relayInteracts.push(inter);
      this.interactables.push(inter);
    });

    // --- 4 MEMORY ORBS (Active during Warden Boss Fight) ---
    [
      new THREE.Vector3(0, 1.1, 10.5),
      new THREE.Vector3(-2.4, 1.1, -0.5),
      new THREE.Vector3(2.4, 1.1, -6.8),
      new THREE.Vector3(0, 1.1, -10.8)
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

    scene.add(this.group);
    this.syncLighting();
  }

  public unlockRoom102(): void {
    this.room102Unlocked = true;
    this.room102DoorMesh.visible = false;
    this.room102DoorInteract.enabled = false;
    this.collision.setBoxEnabled('hs_door_102', false);
  }

  public isRoom102Unlocked(): boolean {
    return this.room102Unlocked;
  }

  public restorePower(): void {
    this.powerRestored = true;
    this.consoleScreenMat.emissive.set(0x5be3f0);
    this.consoleScreenMat.emissiveIntensity = 1.2;
    this.syncLighting();
  }

  public isPowerRestored(): boolean {
    return this.powerRestored;
  }

  public setBossFightMode(active: boolean): void {
    this.bossFightActive = active;
    this.consoleInteract.enabled = !active;
    this.exitInteract.enabled = !active;
    this.orbs.forEach((o) => {
      o.active = active;
      o.respawnTimer = 0;
      o.mesh.visible = active;
    });
    if (!active) {
      this.setBlackout(false);
      this.setLockdownBarrier(false);
      this.setRelaysActive(false);
      this.sirenActive = false;
    }
  }

  public setBlackout(active: boolean): void {
    this.blackoutActive = active;
    this.syncLighting();
  }

  public setSiren(active: boolean): void {
    this.sirenActive = active;
  }

  public setLockdownBarrier(active: boolean): void {
    this.lockdownActive = active;
    this.lockdownBarMesh.visible = active;
    this.collision.setBoxEnabled('hs_lockdown_bar', active);
  }

  public setRelaysActive(active: boolean): void {
    this.relayMeshes.forEach((m, i) => {
      m.visible = active;
      this.relayLights[i].intensity = active ? 6.5 : 0;
      this.relayInteracts[i].enabled = active;
    });
  }

  public disableRelay(idx: number): void {
    if (this.relayMeshes[idx]) this.relayMeshes[idx].visible = false;
    if (this.relayLights[idx]) this.relayLights[idx].intensity = 0;
    if (this.relayInteracts[idx]) this.relayInteracts[idx].enabled = false;
  }

  public triggerFakeAlert(x: number, z: number): void {
    this.fakeAlertLight.position.set(x, 3.1, z);
    this.fakeAlertTimer = 2.4;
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

  public update(dt: number, elapsed: number, playerPos?: THREE.Vector3): void {
    if (this.trappedStudent.group.visible) {
      this.trappedStudent.update(dt, elapsed, playerPos);
    }

    if (this.fakeAlertTimer > 0) {
      this.fakeAlertTimer = Math.max(0, this.fakeAlertTimer - dt);
      this.fakeAlertLight.intensity = Math.sin(elapsed * 22) > 0 ? 11 : 0;
    } else {
      this.fakeAlertLight.intensity = 0;
    }

    if (this.lockdownActive) {
      (this.lockdownBarMesh.material as THREE.MeshBasicMaterial).opacity =
        0.38 + Math.sin(elapsed * 12) * 0.14;
    }

    if (this.sirenActive && !this.blackoutActive) {
      this.hallwayLights.forEach((l, i) => {
        const pulse = Math.sin(elapsed * 9 + i) > 0;
        l.color.set(pulse ? 0xff4238 : 0xdcb470);
        l.intensity = pulse ? 6.5 : 3.2;
      });
    }

    if (this.bossFightActive) {
      for (const o of this.orbs) {
        if (o.active) {
          o.mesh.rotation.y += dt * 2.4;
          o.mesh.position.y = o.basePos.y + Math.sin(elapsed * 3 + o.basePos.z) * 0.14;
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

  private syncLighting(): void {
    const color = this.blackoutActive ? 0x050608 : this.powerRestored ? 0xe4d4a8 : 0xb83c30;
    const intensity = this.blackoutActive ? 0.18 : this.powerRestored ? 5.6 : 2.3;
    this.hallwayLights.forEach((l) => {
      l.color.set(color);
      l.intensity = intensity;
    });
    this.hallwayBulbs.forEach((b) => b.color.set(this.blackoutActive ? 0x121216 : color));
    this.fog.color.set(this.blackoutActive ? 0x040507 : 0x0c0e11);
    this.scene.background = this.fog.color.clone();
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

  private addCot(x: number, z: number, frameMat: THREE.Material, sheetMat: THREE.Material): void {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 2.2), frameMat);
    frame.position.set(x, 0.22, z);
    this.group.add(frame);
    const matt = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.2, 2.05), sheetMat);
    matt.position.set(x, 0.52, z);
    this.group.add(matt);
    this.collision.addBox(`cot_${x}_${z}`, x, 0.4, z, 1.5, 0.9, 2.3);
  }

  private addRoomPlaque(x: number, y: number, z: number, rotY: number, label: string): void {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#1b2226';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#c47b54';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = '#f0e6d2';
    ctx.textAlign = 'center';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(label, 128, 41);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 0.42),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    this.group.add(mesh);
  }
}
