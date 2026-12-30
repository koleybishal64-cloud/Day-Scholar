import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import { createFluorescentFixture, createVolumetricCone } from '../core/GraphicsPipeline';
import { createRealisticWaterMaterial } from '../core/WaterShader';
import type { Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface FloodedLabCallbacks {
  onActivatePumpA: () => void;
  onActivatePumpB: () => void;
  onOpenCircuitPuzzle: () => void;
  onReadNote1: () => void;
  onReadNote2: () => void;
  onInspectSecretTape: () => void;
  onInspectSecretMemo: () => void;
  onPullDrainValve: () => void;
  onTriggerOverload: () => void;
  onLurkerHit: () => void;
  onExitLab: () => void;
}

interface FloatingDebris {
  mesh: THREE.Object3D;
  phase: number;
  offsetY: number;
}

interface WaterLurker {
  group: THREE.Group;
  pos: THREE.Vector3;
  angle: number;
  orbitCenter: THREE.Vector3;
  orbitRadius: number;
  stunTimer: number;
  hitCooldown: number;
}

interface MemoryOrb {
  mesh: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
  basePos: THREE.Vector3;
}

export class FloodedLabScene {
  public readonly group = new THREE.Group();
  public waterLevel = 0.56;
  private targetWaterLevel = 0.56;

  private readonly scene: THREE.Scene;
  private readonly collision: CollisionWorld;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly floatingDebris: FloatingDebris[] = [];
  private readonly lurkers: WaterLurker[] = [];
  private readonly orbs: MemoryOrb[] = [];

  private sunLight!: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private waterMesh!: THREE.Mesh;
  private waterMat!: THREE.ShaderMaterial;
  private glassTankMesh!: THREE.Mesh;
  private tankLight!: THREE.PointLight;
  private pumpAMat!: THREE.MeshStandardMaterial;
  private pumpBMat!: THREE.MeshStandardMaterial;
  private pumpAInteract!: Interactable;
  private pumpBInteract!: Interactable;
  private circuitInteract!: Interactable;
  private drainValveMesh!: THREE.Mesh;
  private drainValveInteract!: Interactable;
  private overloadMesh!: THREE.Mesh;
  private overloadLight!: THREE.PointLight;
  private overloadInteract!: Interactable;
  private exitInteract!: Interactable;

  private pumpAOn = false;
  private pumpBOn = false;
  private bossFightActive = false;
  private overloadReady = false;
  private electrifiedTimer = 0;

  constructor(
    scene: THREE.Scene,
    collision: CollisionWorld,
    callbacks: FloodedLabCallbacks,
    state: {
      pumpA: boolean;
      pumpB: boolean;
      circuitSolved: boolean;
      bossDefeated: boolean;
    }
  ) {
    this.scene = scene;
    this.collision = collision;
    this.textures = createTextureLibrary();
    this.pumpAOn = state.pumpA;
    this.pumpBOn = state.pumpB;
    this.waterLevel = state.bossDefeated ? 0.06 : state.pumpA && state.pumpB ? 0.24 : 0.56;
    this.targetWaterLevel = this.waterLevel;
    collision.clear();

    this.fog = new THREE.FogExp2(0x071419, 0.036);
    this.scene.fog = this.fog;
    this.scene.background = this.fog.color.clone();

    const hemi = new THREE.HemisphereLight(0x468899, 0x0c181d, 0.72);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0x7cc8d6, 0.55);
    this.sunLight.position.set(6, 12, 8);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    // Overhead cool laboratory fluorescent lights
    [
      [0, 5.2, 10.5, 0x9ce2ee, 5.5],
      [-9.5, 5.2, 1.5, 0x72c8d8, 5.5],
      [9.5, 5.2, 1.5, 0x72c8d8, 5.5],
      [0, 5.2, -3.0, 0x62b8c4, 6.5],
      [0, 5.2, -10.0, 0x86f0e8, 7.2]
    ].forEach(([lx, ly, lz, color, inten]) => {
      const pl = new THREE.PointLight(color, inten, 16, 1.5);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
      this.lights.push(pl);
      const lamp = createFluorescentFixture(color, 1.3);
      lamp.position.set(lx, 5.55, lz);
      this.group.add(lamp);
      const cone = createVolumetricCone(color, 3.2, 5.4, 0.055);
      cone.position.set(lx, 2.8, lz);
      this.group.add(cone);
    });

    const tileMat = new THREE.MeshStandardMaterial({
      map: this.textures.corridorTile,
      color: 0x3b4d52,
      roughness: 0.65
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.plasterCream,
      color: 0x45585e,
      roughness: 0.9
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x38454c,
      roughness: 0.48,
      metalness: 0.55
    });
    const pipeMat = new THREE.MeshStandardMaterial({
      color: 0x2b5059,
      roughness: 0.45,
      metalness: 0.65
    });

    // Main Lab Floor & Ceiling (28m x 28m)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.3, 28.5), tileMat);
    floor.position.set(0, -0.15, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceil = new THREE.Mesh(
      new THREE.BoxGeometry(28.5, 0.3, 28.5),
      new THREE.MeshStandardMaterial({ color: 0x111a1e, roughness: 0.96 })
    );
    ceil.position.set(0, 5.8, 0);
    this.group.add(ceil);

    // Outer perimeter walls
    this.addWall('lab_n', 0, -14.0, 28.5, 6.0, 0.5, wallMat);
    this.addWall('lab_s', 0, 14.0, 28.5, 6.0, 0.5, wallMat);
    this.addWall('lab_w', -14.0, 0, 0.5, 6.0, 28.5, wallMat);
    this.addWall('lab_e', 14.0, 0, 0.5, 6.0, 28.5, wallMat);

    // Overhead industrial water pipes
    [-6.5, 6.5].forEach((px) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 27, 10), pipeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, 5.1, 0);
      this.group.add(pipe);
    });

    // Dynamic 3D Animated GLSL Fresnel Water Plane (interactive ripples & live electric arcs!)
    this.waterMat = createRealisticWaterMaterial({
      deepColor: 0x071c22,
      shallowColor: 0x1e5c68,
      skyColor: 0x52a8bc,
      specularColor: 0xb2f4ff,
      opacity: 0.86,
      waveScale: 1.25
    });
    this.waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(27.8, 27.8, 44, 44), this.waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.y = this.waterLevel;
    this.group.add(this.waterMesh);

    // --- 4 RAISED DRY STEEL PLATFORMS (Safe from flooded/electrified floor!) ---
    // 1. South Airlock Entrance Platform
    this.addDryPlatform('plat_south', 0, 11.4, 8.2, 0.52, 4.4, steelMat);
    this.addDryStep('step_south', 0, 8.95, 4.4, 0.26, 0.8, steelMat);

    // 2. West Pump Bay Platform
    this.addDryPlatform('plat_west', -10.6, 1.5, 6.0, 0.52, 8.2, steelMat);
    this.addDryStep('step_west', -7.25, 1.5, 0.8, 0.26, 3.6, steelMat);

    // 3. East Pump Bay Platform
    this.addDryPlatform('plat_east', 10.6, 1.5, 6.0, 0.52, 8.2, steelMat);
    this.addDryStep('step_east', 7.25, 1.5, 0.8, 0.26, 3.6, steelMat);

    // 4. North Control Deck (in front of Submerged Tank)
    this.addDryPlatform('plat_north', 0, -9.8, 12.2, 0.52, 6.4, steelMat);
    this.addDryStep('step_north', 0, -6.25, 5.2, 0.26, 0.8, steelMat);

    // 5. Center Safe Island Lab Bench (tactical dry spot during boss fight!)
    this.addDryPlatform('plat_center', 0, 1.5, 4.2, 0.52, 4.2, steelMat);
    this.addDryStep('step_center_s', 0, 3.85, 2.4, 0.26, 0.7, steelMat);
    this.addDryStep('step_center_n', 0, -0.85, 2.4, 0.26, 0.7, steelMat);

    // Floating broken notebooks & glassware bobbing on water surface
    const bookColors = [0xd8d0be, 0x456b7a, 0x82443c, 0xc9b488];
    [
      [-4.2, 6.0],
      [4.8, 5.4],
      [-5.2, -3.5],
      [5.4, -3.0],
      [-2.8, 6.8],
      [3.2, -4.4]
    ].forEach(([dx, dz], idx) => {
      const nb = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.06, 0.58),
        new THREE.MeshStandardMaterial({ color: bookColors[idx % bookColors.length], roughness: 0.8 })
      );
      nb.position.set(dx, this.waterLevel, dz);
      nb.rotation.y = idx * 0.9;
      this.group.add(nb);
      this.floatingDebris.push({ mesh: nb, phase: idx * 1.1, offsetY: 0.02 });
    });

    // --- SUBMERGED GLASS OBSERVATION TANK (North Wall) ---
    const tankBase = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.8, 20), steelMat);
    tankBase.position.set(0, 0.9, -11.5);
    this.group.add(tankBase);
    this.collision.addBox('lab_tank_col', 0, 2.4, -11.5, 4.4, 4.8, 4.4);

    this.glassTankMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(2.15, 2.15, 3.8, 20, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x72e6ff,
        emissive: 0x1c6b78,
        emissiveIntensity: 0.6,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide
      })
    );
    this.glassTankMesh.position.set(0, 3.1, -11.5);
    this.glassTankMesh.visible = !state.circuitSolved && !state.bossDefeated;
    this.group.add(this.glassTankMesh);

    this.tankLight = new THREE.PointLight(0x5be3f0, 8.5, 14, 1.4);
    this.tankLight.position.set(0, 3.2, -11.5);
    this.scene.add(this.tankLight);
    this.lights.push(this.tankLight);

    // --- DRAINAGE PUMP A (West Bay) & SECRET CASSETTE ---
    this.pumpAMat = new THREE.MeshStandardMaterial({
      color: 0x3b4c54,
      emissive: state.pumpA ? 0x38d88a : 0xd45838,
      emissiveIntensity: 0.85
    });
    const pumpA = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 1.1), this.pumpAMat);
    pumpA.position.set(-12.2, 1.25, 1.5);
    this.group.add(pumpA);
    this.collision.addBox('lab_pumpA', -12.2, 1.25, 1.5, 1.4, 1.6, 1.2);

    this.pumpAInteract = {
      id: 'lab_pump_a',
      label: 'Activate Drainage Pump A (West)',
      position: { x: -11.0, y: 1.2, z: 1.5 },
      radius: 2.6,
      enabled: !state.pumpA && !state.bossDefeated,
      onInteract: () => {
        this.pumpAOn = true;
        this.pumpAMat.emissive.set(0x38d88a);
        this.pumpAInteract.enabled = false;
        this.updateWaterFromPumps();
        callbacks.onActivatePumpA();
      }
    };
    this.interactables.push(this.pumpAInteract);

    // Secret #1: Drowned Cassette on West Bay crate
    const tape = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.14, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x252c32, emissive: 0x5be3f0, emissiveIntensity: 0.55 })
    );
    tape.position.set(-11.4, 0.6, 4.6);
    this.group.add(tape);
    this.interactables.push({
      id: 'lab_secret_tape',
      label: 'Play Dr. Nair’s Drowned Cassette [Secret]',
      position: { x: -10.8, y: 1.0, z: 4.6 },
      radius: 2.3,
      enabled: true,
      onInteract: callbacks.onInspectSecretTape
    });

    // --- DRAINAGE PUMP B (East Bay), NOTE II & SECRET HOD MEMO ---
    this.pumpBMat = new THREE.MeshStandardMaterial({
      color: 0x3b4c54,
      emissive: state.pumpB ? 0x38d88a : 0xd45838,
      emissiveIntensity: 0.85
    });
    const pumpB = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 1.1), this.pumpBMat);
    pumpB.position.set(12.2, 1.25, 1.5);
    this.group.add(pumpB);
    this.collision.addBox('lab_pumpB', 12.2, 1.25, 1.5, 1.4, 1.6, 1.2);

    this.pumpBInteract = {
      id: 'lab_pump_b',
      label: 'Activate Drainage Pump B (East)',
      position: { x: 11.0, y: 1.2, z: 1.5 },
      radius: 2.6,
      enabled: !state.pumpB && !state.bossDefeated,
      onInteract: () => {
        this.pumpBOn = true;
        this.pumpBMat.emissive.set(0x38d88a);
        this.pumpBInteract.enabled = false;
        this.updateWaterFromPumps();
        callbacks.onActivatePumpB();
      }
    };
    this.interactables.push(this.pumpBInteract);

    // Experiment Note I (South Platform)
    const note1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.04, 0.46),
      new THREE.MeshStandardMaterial({ color: 0xe8e0cf, emissive: 0x806a38, emissiveIntensity: 0.45 })
    );
    note1.position.set(-2.6, 0.56, 10.6);
    this.group.add(note1);
    this.interactables.push({
      id: 'lab_note_1',
      label: 'Read Experiment Log I',
      position: { x: -2.6, y: 1.0, z: 10.6 },
      radius: 2.2,
      enabled: true,
      onInteract: callbacks.onReadNote1
    });

    // Experiment Note II (East Bay)
    const note2 = note1.clone();
    note2.position.set(10.6, 0.56, -1.6);
    this.group.add(note2);
    this.interactables.push({
      id: 'lab_note_2',
      label: 'Read Circuit Schematic Note II',
      position: { x: 10.6, y: 1.0, z: -1.6 },
      radius: 2.2,
      enabled: true,
      onInteract: callbacks.onReadNote2
    });

    // Secret #2: HOD's Red-Stamped Memo (East Bay South edge)
    const memo = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.05, 0.48),
      new THREE.MeshStandardMaterial({ color: 0xf0e0d0, emissive: 0xc23838, emissiveIntensity: 0.6 })
    );
    memo.position.set(11.4, 0.58, 4.6);
    this.group.add(memo);
    this.interactables.push({
      id: 'lab_secret_memo',
      label: 'Inspect HOD’s Red-Stamped Memo [Secret]',
      position: { x: 10.8, y: 1.0, z: 4.6 },
      radius: 2.3,
      enabled: true,
      onInteract: callbacks.onInspectSecretMemo
    });

    // --- NORTH CONTROL DECK: ELECTRICAL CIRCUIT PANEL & OVERLOAD MACHINE ---
    const panelMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.35, 0.85),
      new THREE.MeshStandardMaterial({
        color: 0x263238,
        emissive: 0x4ea7c9,
        emissiveIntensity: 0.65
      })
    );
    panelMesh.position.set(-3.2, 1.2, -8.6);
    this.group.add(panelMesh);
    this.collision.addBox('lab_circuit_panel', -3.2, 1.2, -8.6, 2.3, 1.5, 0.95);

    this.circuitInteract = {
      id: 'lab_circuit_puzzle',
      label: 'Access Electrical Circuit Panel (Puzzle)',
      position: { x: -3.2, y: 1.2, z: -7.5 },
      radius: 2.7,
      enabled: !state.circuitSolved && !state.bossDefeated,
      onInteract: callbacks.onOpenCircuitPuzzle
    };
    this.interactables.push(this.circuitInteract);

    // Boss Fight Emergency Drainage Valve (West Platform front)
    this.drainValveMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.07, 8, 16),
      new THREE.MeshStandardMaterial({
        color: 0xff9e4f,
        emissive: 0xd46824,
        emissiveIntensity: 1.4
      })
    );
    this.drainValveMesh.position.set(-8.6, 1.45, -1.6);
    this.drainValveMesh.visible = false;
    this.group.add(this.drainValveMesh);

    this.drainValveInteract = {
      id: 'lab_drain_valve',
      label: 'Pull Emergency Drainage Valve',
      position: { x: -8.6, y: 1.2, z: -1.6 },
      radius: 2.8,
      enabled: false,
      onInteract: callbacks.onPullDrainValve
    };
    this.interactables.push(this.drainValveInteract);

    // Boss Fight Experiment Overload Machine Switch (North Control Deck right)
    this.overloadMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.5, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0x5be3f0,
        emissive: 0x5be3f0,
        emissiveIntensity: 1.8
      })
    );
    this.overloadMesh.position.set(3.4, 1.25, -8.6);
    this.overloadMesh.visible = false;
    this.group.add(this.overloadMesh);

    this.overloadLight = new THREE.PointLight(0x5be3f0, 0, 10, 1.4);
    this.overloadLight.position.set(3.4, 2.4, -8.6);
    this.scene.add(this.overloadLight);
    this.lights.push(this.overloadLight);

    this.overloadInteract = {
      id: 'lab_overload_switch',
      label: 'OVERLOAD Experiment Machine (Stun Professor!)',
      position: { x: 3.4, y: 1.2, z: -7.5 },
      radius: 2.9,
      enabled: false,
      onInteract: callbacks.onTriggerOverload
    };
    this.interactables.push(this.overloadInteract);

    // South Airlock Exit Door
    const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.16), steelMat);
    exitDoor.position.set(0, 2.1, 13.72);
    this.group.add(exitDoor);
    this.exitInteract = {
      id: 'lab_exit_door',
      label: 'Return to Sanctum of Seven Doors',
      position: { x: 0, y: 1.2, z: 12.8 },
      radius: 2.6,
      enabled: true,
      onInteract: callbacks.onExitLab
    };
    this.interactables.push(this.exitInteract);

    // 2 Roaming Water-Based Lurkers patrolling the flooded lanes during exploration
    if (!state.bossDefeated && !state.circuitSolved) {
      this.spawnLurker(new THREE.Vector3(-4.5, 0, 3.5), 2.8, 0);
      this.spawnLurker(new THREE.Vector3(4.5, 0, -2.5), 2.8, Math.PI);
    }

    // 4 Respawning Memory Orbs on dry platforms during Boss Fight
    [
      new THREE.Vector3(-9.5, 1.65, 3.2),
      new THREE.Vector3(9.5, 1.65, 3.2),
      new THREE.Vector3(0, 1.65, 1.5),
      new THREE.Vector3(0, 1.65, 10.6)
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
    this.lurkerHitCallback = callbacks.onLurkerHit;
  }

  private lurkerHitCallback: () => void;

  public areBothPumpsOn(): boolean {
    return this.pumpAOn && this.pumpBOn;
  }

  public isPlayerInWater(playerPos: THREE.Vector3): boolean {
    return playerPos.y < this.waterLevel - 0.08 && this.waterLevel > 0.25;
  }

  public setWaterTarget(level: number): void {
    this.targetWaterLevel = THREE.MathUtils.clamp(level, 0.05, 0.72);
  }

  public triggerWaterElectrified(duration: number): void {
    this.electrifiedTimer = Math.max(this.electrifiedTimer, duration);
  }

  public isWaterElectrified(): boolean {
    return this.electrifiedTimer > 0 && this.waterLevel > 0.25;
  }

  public shatterGlassTank(): void {
    this.glassTankMesh.visible = false;
    this.circuitInteract.enabled = false;
    this.lurkers.forEach((l) => {
      l.group.visible = false;
    });
  }

  public setBossFightMode(active: boolean): void {
    this.bossFightActive = active;
    this.exitInteract.enabled = !active;
    this.orbs.forEach((o) => {
      o.active = active;
      o.respawnTimer = 0;
      o.mesh.visible = active;
    });
    if (!active) {
      this.setDrainValveReady(false);
      this.setOverloadReady(false);
      this.setWaterTarget(0.06);
    }
  }

  public setDrainValveReady(ready: boolean): void {
    this.drainValveMesh.visible = ready;
    this.drainValveInteract.enabled = ready;
  }

  public setOverloadReady(ready: boolean): void {
    this.overloadReady = ready;
    this.overloadMesh.visible = ready;
    this.overloadLight.intensity = ready ? 8.5 : 0;
    this.overloadInteract.enabled = ready;
  }

  public disperseLurkers(origin: THREE.Vector3, radius: number): boolean {
    let hit = false;
    this.lurkers.forEach((l) => {
      if (!l.group.visible) return;
      if (Math.hypot(l.pos.x - origin.x, l.pos.z - origin.z) <= radius) {
        l.stunTimer = 6.0;
        hit = true;
      }
    });
    return hit;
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

  public update(dt: number, elapsed: number, playerPos?: THREE.Vector3): void {
    this.waterLevel = THREE.MathUtils.lerp(this.waterLevel, this.targetWaterLevel, Math.min(1, dt * 1.4));
    this.waterMesh.position.y = this.waterLevel;
    this.waterMat.uniforms.uTime.value = elapsed;
    if (playerPos) {
      this.waterMat.uniforms.uPlayerPos.value.copy(playerPos);
    }

    if (this.electrifiedTimer > 0) {
      this.electrifiedTimer = Math.max(0, this.electrifiedTimer - dt);
      this.waterMat.uniforms.uElectricIntensity.value = 1.0;
    } else {
      this.waterMat.uniforms.uElectricIntensity.value = 0.0;
    }

    this.floatingDebris.forEach((d) => {
      d.mesh.position.y = this.waterLevel + d.offsetY + Math.sin(elapsed * 2.2 + d.phase) * 0.03;
      d.mesh.rotation.z = Math.sin(elapsed * 1.6 + d.phase) * 0.08;
    });

    if (this.drainValveMesh.visible) {
      this.drainValveMesh.rotation.z += dt * 1.6;
    }
    if (this.overloadReady) {
      this.overloadLight.intensity = 7.5 + Math.sin(elapsed * 9) * 2.5;
    }

    // Update roaming water lurkers during pre-boss exploration
    if (!this.bossFightActive && playerPos) {
      this.lurkers.forEach((l) => {
        if (!l.group.visible) return;
        l.hitCooldown = Math.max(0, l.hitCooldown - dt);
        if (l.stunTimer > 0) {
          l.stunTimer -= dt;
          l.group.position.y = this.waterLevel - 0.5;
          return;
        }
        l.angle += dt * 0.95;
        l.pos.set(
          l.orbitCenter.x + Math.cos(l.angle) * l.orbitRadius,
          this.waterLevel - 0.08,
          l.orbitCenter.z + Math.sin(l.angle) * l.orbitRadius
        );
        l.group.position.copy(l.pos);
        l.group.rotation.y = -l.angle;

        if (
          this.isPlayerInWater(playerPos) &&
          Math.hypot(playerPos.x - l.pos.x, playerPos.z - l.pos.z) < 1.55 &&
          l.hitCooldown <= 0
        ) {
          l.hitCooldown = 2.0;
          this.lurkerHitCallback();
        }
      });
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
  }

  public dispose(): void {
    this.lights.forEach((l) => this.scene.remove(l));
    this.scene.remove(this.group);
    disposeObject3D(this.group);
    this.textures.dispose();
  }

  private updateWaterFromPumps(): void {
    if (this.pumpAOn && this.pumpBOn) {
      this.setWaterTarget(0.2);
    } else {
      this.setWaterTarget(0.38);
    }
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

  private addDryPlatform(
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
    this.collision.addBox(id, x, h * 0.5, z, w, h, d, {
      isWalkableTop: true,
      blocksCamera: false,
      surface: 'tile'
    });
  }

  private addDryStep(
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
    this.collision.addBox(id, x, h * 0.5, z, w, h, d, {
      isWalkableTop: true,
      blocksCamera: false,
      surface: 'tile'
    });
  }

  private spawnLurker(center: THREE.Vector3, radius: number, startAngle: number): void {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: 0x3b9fb0,
      emissive: 0x267488,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.78
    });
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 6), mat);
    fin.rotation.x = Math.PI * 0.35;
    g.add(fin);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.75, 18),
      new THREE.MeshBasicMaterial({ color: 0x6ae6ff, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(ring);
    this.group.add(g);
    this.lurkers.push({
      group: g,
      pos: center.clone(),
      angle: startAngle,
      orbitCenter: center,
      orbitRadius: radius,
      stunTimer: 0,
      hitCooldown: 0
    });
  }
}
