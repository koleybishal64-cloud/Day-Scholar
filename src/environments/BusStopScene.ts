import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import { NpcActor } from '../entities/NpcActor';
import type { Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface BusStopCallbacks {
  onBoardBus: () => void;
  onTalkCommuter: () => void;
}

export class BusStopScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly npcs: NpcActor[] = [];
  private readonly busGroup = new THREE.Group();
  private sunLight!: THREE.DirectionalLight;
  private marker!: THREE.Mesh;

  constructor(scene: THREE.Scene, collision: CollisionWorld, callbacks: BusStopCallbacks) {
    this.scene = scene;
    this.textures = createTextureLibrary();
    collision.clear();

    this.scene.background = new THREE.Color(0xcfdce8);
    this.scene.fog = new THREE.FogExp2(0xd6cfc2, 0.014);

    const hemi = new THREE.HemisphereLight(0xcbe0ff, 0x7c6850, 1.05);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0xffe1b5, 2.5);
    this.sunLight.position.set(16, 22, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 22;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    // Ground: grass, footpath, asphalt road
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 60),
      new THREE.MeshStandardMaterial({ map: this.textures.grass, roughness: 0.96 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.02;
    grass.receiveShadow = true;
    this.group.add(grass);

    const sidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(50, 0.14, 7.2),
      new THREE.MeshStandardMaterial({ map: this.textures.paving, roughness: 0.9 })
    );
    sidewalk.position.set(0, 0.05, 3.2);
    sidewalk.receiveShadow = true;
    this.group.add(sidewalk);

    const road = new THREE.Mesh(
      new THREE.BoxGeometry(64, 0.05, 10),
      new THREE.MeshStandardMaterial({ map: this.textures.asphalt, roughness: 0.92 })
    );
    road.position.set(0, -0.01, -5.2);
    road.receiveShadow = true;
    this.group.add(road);

    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe3b94f });
    for (let x = -28; x <= 28; x += 6) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.01, 0.22), lineMat);
      dash.position.set(x, 0.025, -5.2);
      this.group.add(dash);
    }

    // Invisible boundary so player stays on the street block
    collision.addBox('bs_w', -18, 1.5, 0, 0.8, 3.5, 24);
    collision.addBox('bs_e', 18, 1.5, 0, 0.8, 3.5, 24);
    collision.addBox('bs_s', 0, 1.5, 7.4, 38, 3.5, 0.8);
    collision.addBox('bs_n', 0, 1.5, -1.6, 38, 3.5, 0.8);

    // Background Indian neighborhood row houses across sidewalk
    const colors = [0xe0c9a6, 0xcf9b73, 0xd8d0be, 0xbfd0c5];
    [-12, -4, 4, 12].forEach((bx, idx) => {
      const house = new THREE.Mesh(
        new THREE.BoxGeometry(6.8, 5.4 + (idx % 2) * 1.4, 4.8),
        new THREE.MeshStandardMaterial({ color: colors[idx], roughness: 0.9 })
      );
      house.position.set(bx, 2.7 + (idx % 2) * 0.7, 10.6);
      house.castShadow = true;
      this.group.add(house);
    });

    // Bus stop shelter
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x354759, roughness: 0.6, metalness: 0.35 });
    const shelterRoof = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.16, 2.4), metalMat);
    shelterRoof.position.set(0, 2.7, 2.5);
    shelterRoof.castShadow = true;
    this.group.add(shelterRoof);
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.8, 0.14),
      new THREE.MeshStandardMaterial({ map: this.textures.plasterCream, roughness: 0.88 })
    );
    back.position.set(0, 1.2, 3.45);
    this.group.add(back);
    [-2.7, 2.7].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.16), metalMat);
      p.position.set(px, 1.35, 1.55);
      this.group.add(p);
    });
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.45, 0.55),
      new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.82 })
    );
    bench.position.set(0, 0.45, 2.85);
    this.group.add(bench);
    collision.addBox('bs_shelter', 0, 1.1, 3.25, 5.8, 2.4, 0.9);

    // Route 14B Indian College/City Bus idling right at the curb
    this.buildBus();
    this.busGroup.position.set(2.2, 0, -2.5);
    this.group.add(this.busGroup);

    this.marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: 0xf4c878 })
    );
    this.marker.position.set(0.1, 2.25, -0.5);
    this.group.add(this.marker);

    this.interactables.push({
      id: 'board_bus',
      label: 'Board Route 14B College Bus',
      position: { x: 0.2, y: 1.0, z: -0.9 },
      radius: 3.1,
      enabled: true,
      onInteract: callbacks.onBoardBus
    });

    // Waiting commuter NPC
    const commuter = new NpcActor({
      name: 'Student',
      x: -2.6,
      z: 1.8,
      yaw: 0.45,
      topColor: 0x6f4f73,
      bottomColor: 0x262e38,
      hasBackpack: true
    });
    this.group.add(commuter.group);
    this.npcs.push(commuter);

    this.interactables.push({
      id: 'bus_commuter',
      label: 'Talk to Waiting Student',
      position: { x: -2.6, y: 1.0, z: 1.8 },
      radius: 2.3,
      enabled: true,
      onInteract: callbacks.onTalkCommuter
    });

    // Trees lining road
    const barkMat = new THREE.MeshStandardMaterial({ map: this.textures.bark, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b662f, roughness: 0.88 });
    [-10, 9.5, -15, 16].forEach((tx) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 3.6, 8), barkMat);
      trunk.position.set(tx, 1.8, 5.8);
      trunk.castShadow = true;
      this.group.add(trunk);
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 1), leafMat);
      crown.position.set(tx, 4.4, 5.8);
      crown.castShadow = true;
      this.group.add(crown);
    });

    scene.add(this.group);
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
    // Gentle idling diesel bus vibration
    this.busGroup.position.y = Math.sin(elapsed * 28) * 0.014;
    this.marker.rotation.y += dt * 1.8;
    this.marker.position.y = 2.25 + Math.sin(elapsed * 2.8) * 0.1;
    this.npcs.forEach((n) => n.update(dt, elapsed, playerPos));
  }

  public dispose(): void {
    this.lights.forEach((l) => this.scene.remove(l));
    this.scene.remove(this.group);
    disposeObject3D(this.group);
    this.textures.dispose();
  }

  private buildBus(): void {
    const bodyBlue = new THREE.MeshStandardMaterial({ color: 0x26547c, roughness: 0.48, metalness: 0.25 });
    const stripeGold = new THREE.MeshStandardMaterial({ color: 0xe6a83c, roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e2c36, roughness: 0.15, metalness: 0.65 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.9 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.35, 2.65), bodyBlue);
    chassis.position.set(0, 1.85, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    this.busGroup.add(chassis);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(9.75, 0.24, 2.75),
      new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.7 })
    );
    roof.position.set(0, 3.1, 0);
    this.busGroup.add(roof);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(9.68, 0.42, 2.68), stripeGold);
    stripe.position.set(0, 1.38, 0);
    this.busGroup.add(stripe);

    // Side windows
    for (let i = -3; i <= 3; i++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.85, 2.7), glassMat);
      win.position.set(i * 1.25, 2.32, 0);
      this.busGroup.add(win);
    }

    // Front windshield & headlights
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 2.3), glassMat);
    windshield.position.set(-4.82, 2.25, 0);
    this.busGroup.add(windshield);

    const headLightMat = new THREE.MeshStandardMaterial({
      color: 0xfff5d4,
      emissive: 0xffdf99,
      emissiveIntensity: 1.5
    });
    [-0.85, 0.85].forEach((hz) => {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12), headLightMat);
      hl.rotation.z = Math.PI / 2;
      hl.position.set(-4.82, 1.12, hz);
      this.busGroup.add(hl);
    });

    // Wheels
    [
      [-3.0, -1.25],
      [-3.0, 1.25],
      [2.8, -1.25],
      [2.8, 1.25]
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.34, 16), wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.55, wz);
      w.castShadow = true;
      this.busGroup.add(w);
    });

    // Open boarding door indicator
    const doorHole = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 1.9, 0.08),
      new THREE.MeshBasicMaterial({ color: 0x182128 })
    );
    doorHole.position.set(-2.1, 1.68, 1.34);
    this.busGroup.add(doorHole);
  }
}
