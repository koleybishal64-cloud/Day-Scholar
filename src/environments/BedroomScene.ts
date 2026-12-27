import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import type { Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface BedroomCallbacks {
  onPickupId: () => void;
  onPickupPass: () => void;
  onInspectBed: () => void;
  onExitDoor: () => void;
}

export class BedroomScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly fan = new THREE.Group();
  private readonly lights: THREE.Light[] = [];
  private idCardMesh!: THREE.Mesh;
  private passMesh!: THREE.Mesh;
  private markers: Record<string, THREE.Mesh> = {};
  private sunLight!: THREE.DirectionalLight;

  constructor(
    scene: THREE.Scene,
    collision: CollisionWorld,
    callbacks: BedroomCallbacks,
    alreadyCollected: Set<string>
  ) {
    this.scene = scene;
    this.textures = createTextureLibrary();
    collision.clear();

    this.scene.background = new THREE.Color(0x1f2430);
    this.scene.fog = new THREE.FogExp2(0x282d38, 0.032);

    // Warm Indian morning sunlight streaming through window
    const hemi = new THREE.HemisphereLight(0xfff1d6, 0x5c4c3a, 1.05);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0xffdfb0, 2.2);
    this.sunLight.position.set(5.5, 4.5, -2.5);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    const bulb = new THREE.PointLight(0xffead0, 4.2, 12, 1.4);
    bulb.position.set(0, 2.85, 0);
    this.scene.add(bulb);
    this.lights.push(bulb);

    const wallMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterCream, roughness: 0.9 });
    const floorMat = new THREE.MeshStandardMaterial({ map: this.textures.corridorTile, roughness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x6e4a32, roughness: 0.8 });

    // Room bounds: 6.4m x 6.4m, height 3.2m
    const floor = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.2, 6.8), floorMat);
    floor.position.set(0, -0.1, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.2, 6.8),
      new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.9 })
    );
    ceiling.position.set(0, 3.25, 0);
    this.group.add(ceiling);

    // Walls
    const walls = [
      { id: 'bed_wall_n', x: 0, y: 1.6, z: -3.25, w: 6.6, h: 3.3, d: 0.25 },
      { id: 'bed_wall_s', x: 0, y: 1.6, z: 3.25, w: 6.6, h: 3.3, d: 0.25 },
      { id: 'bed_wall_w', x: -3.25, y: 1.6, z: 0, w: 0.25, h: 3.3, d: 6.6 },
      { id: 'bed_wall_e', x: 3.25, y: 1.6, z: 0, w: 0.25, h: 3.3, d: 6.6 }
    ];
    walls.forEach((w) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, w.h, w.d), wallMat);
      m.position.set(w.x, w.y, w.z);
      m.receiveShadow = true;
      this.group.add(m);
      collision.addBox(w.id, w.x, w.y, w.z, w.w, w.h, w.d);
    });

    // Morning window on east wall with glowing sky pane & curtains
    const winSky = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 1.45),
      new THREE.MeshBasicMaterial({ color: 0xffefc9 })
    );
    winSky.position.set(3.11, 1.8, -0.4);
    winSky.rotation.y = -Math.PI / 2;
    this.group.add(winSky);

    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 2.2), trimMat);
    frameTop.position.set(3.1, 2.55, -0.4);
    this.group.add(frameTop);
    const frameBot = frameTop.clone();
    frameBot.position.y = 1.05;
    this.group.add(frameBot);
    // Iron grille bars (authentic Indian bedroom window)
    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 1.5, 6),
        new THREE.MeshStandardMaterial({ color: 0x26292e, metalness: 0.6 })
      );
      bar.position.set(3.1, 1.8, -0.4 + i * 0.4);
      this.group.add(bar);
    }

    // Bed (southwest corner)
    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.36, 2.3), woodMat);
    bedFrame.position.set(-2.05, 0.18, -1.6);
    bedFrame.castShadow = true;
    this.group.add(bedFrame);

    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.22, 2.18),
      new THREE.MeshStandardMaterial({ color: 0x4b6a82, roughness: 0.9 })
    );
    mattress.position.set(-2.05, 0.45, -1.6);
    this.group.add(mattress);

    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.14, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xeee8db, roughness: 0.85 })
    );
    pillow.position.set(-2.05, 0.6, -2.35);
    this.group.add(pillow);

    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.12, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x8d4c3e, roughness: 0.95 })
    );
    blanket.position.set(-2.05, 0.58, -1.18);
    this.group.add(blanket);
    collision.addBox('bed', -2.05, 0.4, -1.6, 1.65, 0.9, 2.4);

    // Side table near bed + Bus Pass pickup
    const nightstand = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.58, 0.6), woodMat);
    nightstand.position.set(-0.92, 0.29, -2.45);
    nightstand.castShadow = true;
    this.group.add(nightstand);
    collision.addBox('nightstand', -0.92, 0.3, -2.45, 0.72, 0.7, 0.68);

    this.passMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.03, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xe6b86b, emissive: 0x6b4b18, emissiveIntensity: 0.4 })
    );
    this.passMesh.position.set(-0.92, 0.61, -2.42);
    this.passMesh.visible = !alreadyCollected.has('pickup_pass');
    this.group.add(this.passMesh);

    this.addMarker('pass', -0.92, 1.05, -2.42, !alreadyCollected.has('pickup_pass'));
    this.interactables.push({
      id: 'pickup_pass',
      label: 'Pick Up Monthly Bus Pass',
      position: { x: -0.92, y: 0.6, z: -2.2 },
      radius: 1.9,
      enabled: !alreadyCollected.has('pickup_pass'),
      onInteract: () => {
        this.passMesh.visible = false;
        this.setMarkerVisible('pass', false);
        callbacks.onPickupPass();
      }
    });

    this.interactables.push({
      id: 'bedroom_bed',
      label: 'Inspect Bed',
      position: { x: -1.7, y: 0.6, z: -0.9 },
      radius: 1.7,
      enabled: true,
      onInteract: callbacks.onInspectBed
    });

    // Study Desk (east wall beneath window) + Laptop + Books + College ID pickup
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 2.0), woodMat);
    deskTop.position.set(2.48, 0.76, -0.4);
    deskTop.castShadow = true;
    this.group.add(deskTop);
    const deskLeg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.74, 1.85), trimMat);
    deskLeg.position.set(2.55, 0.37, -0.4);
    this.group.add(deskLeg);
    collision.addBox('study_desk', 2.48, 0.5, -0.4, 1.15, 1.0, 2.1);

    // Closed laptop & stacked textbooks
    const laptop = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.04, 0.46),
      new THREE.MeshStandardMaterial({ color: 0x2c3038, metalness: 0.6, roughness: 0.3 })
    );
    laptop.position.set(2.56, 0.82, -0.85);
    this.group.add(laptop);

    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.14, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x2c5674, roughness: 0.8 })
    );
    book.position.set(2.58, 0.86, 0.18);
    this.group.add(book);

    // College ID Card on desk
    this.idCardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.03, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xf4eee0, emissive: 0x4b6e88, emissiveIntensity: 0.5 })
    );
    this.idCardMesh.position.set(2.26, 0.82, -0.22);
    this.idCardMesh.visible = !alreadyCollected.has('pickup_id');
    this.group.add(this.idCardMesh);

    this.addMarker('id', 2.26, 1.25, -0.22, !alreadyCollected.has('pickup_id'));
    this.interactables.push({
      id: 'pickup_id',
      label: 'Pick Up College ID & Backpack',
      position: { x: 2.0, y: 0.8, z: -0.22 },
      radius: 2.1,
      enabled: !alreadyCollected.has('pickup_id'),
      onInteract: () => {
        this.idCardMesh.visible = false;
        this.setMarkerVisible('id', false);
        callbacks.onPickupId();
      }
    });

    // Wardrobe (north-east corner)
    const wardrobe = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.25, 0.65), woodMat);
    wardrobe.position.set(1.7, 1.12, -2.78);
    wardrobe.castShadow = true;
    this.group.add(wardrobe);
    collision.addBox('wardrobe', 1.7, 1.12, -2.78, 1.5, 2.3, 0.75);

    // Floor rug
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x6f4338, roughness: 0.96 })
    );
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.15, 0.01, 0.25);
    this.group.add(rug);

    // Ceiling fan
    this.fan.position.set(0, 2.96, 0);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 8), trimMat);
    rod.position.y = 0.14;
    this.fan.add(rod);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: 0xe6e0d2 })
    );
    this.fan.add(hub);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.025, 0.16),
        new THREE.MeshStandardMaterial({ color: 0xd6cfc2 })
      );
      const a = (i * Math.PI * 2) / 3;
      blade.position.set(Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56);
      blade.rotation.y = -a;
      this.fan.add(blade);
    }
    this.group.add(this.fan);

    // Bedroom exit door (south wall)
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.3, 0.12), woodMat);
    door.position.set(0, 1.15, 3.12);
    this.group.add(door);
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xdcb162, metalness: 0.85, roughness: 0.3 })
    );
    knob.position.set(0.42, 1.08, 3.03);
    this.group.add(knob);

    this.addMarker('door', 0, 2.0, 2.68, true);
    this.interactables.push({
      id: 'bedroom_exit',
      label: 'Leave for Bus Stop',
      position: { x: 0, y: 1.0, z: 2.65 },
      radius: 2.0,
      enabled: true,
      onInteract: callbacks.onExitDoor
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

  public update(dt: number, elapsed: number): void {
    this.fan.rotation.y += dt * 4.5;
    Object.values(this.markers).forEach((m, i) => {
      if (!m.visible) return;
      m.rotation.y += dt * 1.8;
      m.position.y = (m.userData.baseY as number) + Math.sin(elapsed * 3.0 + i) * 0.06;
    });
  }

  public dispose(): void {
    this.lights.forEach((l) => this.scene.remove(l));
    this.scene.remove(this.group);
    disposeObject3D(this.group);
    this.textures.dispose();
  }

  private addMarker(key: string, x: number, y: number, z: number, visible: boolean): void {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.1, 0),
      new THREE.MeshBasicMaterial({ color: 0xf4c878, transparent: true, opacity: 0.9 })
    );
    m.position.set(x, y, z);
    m.userData.baseY = y;
    m.visible = visible;
    this.group.add(m);
    this.markers[key] = m;
  }

  private setMarkerVisible(key: string, visible: boolean): void {
    if (this.markers[key]) this.markers[key].visible = visible;
  }
}
