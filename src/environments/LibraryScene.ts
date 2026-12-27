import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import { NpcActor } from '../entities/NpcActor';
import type { Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface LibraryCallbacks {
  onTalkAria: () => void;
  onClaimTome: () => void;
  onInspectShelf: () => void;
  onExitLibrary: () => void;
}

export class LibraryScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly aria: NpcActor;
  private readonly tomeMesh: THREE.Mesh;
  private readonly tomeMarker: THREE.Mesh;
  private readonly dustPoints: THREE.Points;
  private sunLight!: THREE.DirectionalLight;

  constructor(
    scene: THREE.Scene,
    collision: CollisionWorld,
    callbacks: LibraryCallbacks,
    tomeClaimed: boolean
  ) {
    this.scene = scene;
    this.textures = createTextureLibrary();
    collision.clear();

    this.scene.background = new THREE.Color(0x0c1114);
    this.scene.fog = new THREE.FogExp2(0x10181b, 0.048);

    const hemi = new THREE.HemisphereLight(0x4a6b70, 0x1a1510, 0.65);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0x7ca2bd, 0.5);
    this.sunLight.position.set(4, 9, 6);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    // Emerald/amber library reading lamps
    [
      [-3.2, 2.2, -2.5, 0x6fd9aa],
      [3.2, 2.2, -2.5, 0xe8b264],
      [0, 3.1, -6.2, 0x9ce2ff]
    ].forEach(([lx, ly, lz, color]) => {
      const p = new THREE.PointLight(color, 6.2, 13, 1.5);
      p.position.set(lx, ly, lz);
      this.scene.add(p);
      this.lights.push(p);
    });

    const floorMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.8 });
    const wallMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterCream, color: 0x666a67, roughness: 0.92 });
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0x2f1e14, roughness: 0.88 });
    const bookColors = [0x6e2b27, 0x2b455e, 0x3b5234, 0x6e542a, 0x4b3552];

    // Floor & ceiling (14m wide x 18m deep)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(15, 0.2, 19), floorMat);
    floor.position.set(0, -0.1, -2);
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceil = new THREE.Mesh(
      new THREE.BoxGeometry(15, 0.2, 19),
      new THREE.MeshStandardMaterial({ color: 0x1c1e20, roughness: 0.95 })
    );
    ceil.position.set(0, 4.9, -2);
    this.group.add(ceil);

    // Room walls
    const walls = [
      { id: 'lib_n', x: 0, y: 2.4, z: -11.2, w: 15, h: 5.0, d: 0.4 },
      { id: 'lib_s', x: 0, y: 2.4, z: 7.2, w: 15, h: 5.0, d: 0.4 },
      { id: 'lib_w', x: -7.2, y: 2.4, z: -2, w: 0.4, h: 5.0, d: 19 },
      { id: 'lib_e', x: 7.2, y: 2.4, z: -2, w: 0.4, h: 5.0, d: 19 }
    ];
    walls.forEach((w) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, w.h, w.d), wallMat);
      m.position.set(w.x, w.y, w.z);
      this.group.add(m);
      collision.addBox(w.id, w.x, w.y, w.z, w.w, w.h, w.d);
    });

    // Towering bookshelves lining left & right aisles
    [-5.2, 5.2].forEach((sx, sideIdx) => {
      [-7.4, -3.2, 1.0].forEach((sz, rowIdx) => {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.2, 3.0), shelfMat);
        shelf.position.set(sx, 2.1, sz);
        this.group.add(shelf);
        collision.addBox(`shelf_${sideIdx}_${rowIdx}`, sx, 2.1, sz, 1.25, 4.3, 3.15);

        // Colorful worn book spines
        for (let b = 0; b < 4; b++) {
          const spine = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.48, 2.5),
            new THREE.MeshStandardMaterial({ color: bookColors[(b + rowIdx + sideIdx) % bookColors.length], roughness: 0.85 })
          );
          spine.position.set(sx + (sx < 0 ? 0.54 : -0.54), 0.8 + b * 0.85, sz);
          this.group.add(spine);
        }
      });
    });

    // Reading shelf register clue (west aisle)
    this.interactables.push({
      id: 'library_shelf',
      label: 'Read Restricted Register',
      position: { x: -4.1, y: 1.2, z: -3.2 },
      radius: 2.3,
      enabled: true,
      onInteract: callbacks.onInspectShelf
    });

    // Central ritual archive pedestal + glowing Archive Tome
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.72, 1.15, 16),
      new THREE.MeshStandardMaterial({ color: 0x3b3835, roughness: 0.82 })
    );
    pedestal.position.set(0, 0.57, -6.5);
    this.group.add(pedestal);
    collision.addBox('lib_pedestal', 0, 0.6, -6.5, 1.4, 1.3, 1.4);

    this.tomeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.14, 0.68),
      new THREE.MeshStandardMaterial({
        color: 0x202736,
        emissive: 0x4caed8,
        emissiveIntensity: 0.9,
        roughness: 0.4
      })
    );
    this.tomeMesh.position.set(0, 1.28, -6.5);
    this.tomeMesh.visible = !tomeClaimed;
    this.group.add(this.tomeMesh);

    this.tomeMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: 0x72e6ff })
    );
    this.tomeMarker.position.set(0, 1.85, -6.5);
    this.tomeMarker.visible = !tomeClaimed;
    this.group.add(this.tomeMarker);

    this.interactables.push({
      id: 'claim_tome',
      label: 'Claim Restricted Archive Tome',
      position: { x: 0, y: 1.2, z: -5.8 },
      radius: 2.6,
      enabled: !tomeClaimed,
      onInteract: () => {
        this.tomeMesh.visible = false;
        this.tomeMarker.visible = false;
        callbacks.onClaimTome();
      }
    });

    // Aria waiting softly beside the central aisle
    this.aria = new NpcActor({
      name: 'Aria',
      x: 1.75,
      z: -5.4,
      yaw: -0.45,
      skinColor: 0xeadcd2,
      hairColor: 0x1d1b28,
      hairLong: true,
      topColor: 0x3b4d6e,
      bottomColor: 0x1c202c,
      accentColor: 0xaadfff,
      showMarker: true
    });
    this.group.add(this.aria.group);

    this.interactables.push({
      id: 'talk_aria_lib',
      label: 'Speak with Aria',
      position: { x: 1.75, y: 1.2, z: -5.4 },
      radius: 2.8,
      enabled: true,
      onInteract: callbacks.onTalkAria
    });

    // Exit door back to campus veranda
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 2.75, 0.14),
      new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.78 })
    );
    door.position.set(0, 1.38, 6.95);
    this.group.add(door);

    this.interactables.push({
      id: 'exit_library',
      label: 'Return to Campus Veranda',
      position: { x: 0, y: 1.2, z: 6.4 },
      radius: 2.4,
      enabled: true,
      onInteract: callbacks.onExitLibrary
    });

    // Floating dust motes
    const count = 110;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 12;
      pts[i * 3 + 1] = Math.random() * 4.4 + 0.3;
      pts[i * 3 + 2] = (Math.random() - 0.5) * 16 - 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.dustPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xaed4e0, size: 0.08, transparent: true, opacity: 0.45 })
    );
    this.group.add(this.dustPoints);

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
    this.aria.update(dt, elapsed, playerPos);
    if (this.tomeMarker.visible) {
      this.tomeMarker.rotation.y += dt * 1.8;
      this.tomeMarker.position.y = 1.85 + Math.sin(elapsed * 2.8) * 0.08;
      this.tomeMesh.rotation.y = Math.sin(elapsed * 0.8) * 0.14;
    }
    this.dustPoints.rotation.y += dt * 0.02;
  }

  public dispose(): void {
    this.lights.forEach((l) => this.scene.remove(l));
    this.scene.remove(this.group);
    disposeObject3D(this.group);
    this.textures.dispose();
  }
}
