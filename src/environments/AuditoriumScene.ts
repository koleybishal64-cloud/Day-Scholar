import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import type { Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface AuditoriumCallbacks {
  onExitArena: () => void;
}

interface MemoryOrb {
  mesh: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
  basePos: THREE.Vector3;
}

export class AuditoriumScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly accentSpot: THREE.PointLight;
  private readonly stageRimMat: THREE.MeshStandardMaterial;
  private readonly orbs: MemoryOrb[] = [];
  private readonly embers: THREE.Points;
  private sunLight!: THREE.DirectionalLight;
  private fog!: THREE.FogExp2;

  constructor(scene: THREE.Scene, collision: CollisionWorld, callbacks: AuditoriumCallbacks) {
    this.scene = scene;
    this.textures = createTextureLibrary();
    collision.clear();

    this.fog = new THREE.FogExp2(0x110c12, 0.028);
    this.scene.fog = this.fog;
    this.scene.background = this.fog.color.clone();

    const hemi = new THREE.HemisphereLight(0x554860, 0x161214, 0.72);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0xc8b2d0, 0.78);
    this.sunLight.position.set(8, 16, 10);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    this.accentSpot = new THREE.PointLight(0xff4a55, 11, 28, 1.3);
    this.accentSpot.position.set(0, 7.5, -5.0);
    this.scene.add(this.accentSpot);
    this.lights.push(this.accentSpot);

    const floorMat = new THREE.MeshStandardMaterial({ map: this.textures.corridorTile, color: 0x5c524c, roughness: 0.72 });
    const stageMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.65 });
    const wallMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterCream, color: 0x3b3538, roughness: 0.9 });
    const curtainMat = new THREE.MeshStandardMaterial({ color: 0x5e1622, roughness: 0.92 });
    const pillarMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterCream, color: 0x6f6763, roughness: 0.85 });

    // Arena Floor (26m x 26m)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(27, 0.3, 27), floorMat);
    floor.position.set(0, -0.15, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(27, 0.4, 27),
      new THREE.MeshStandardMaterial({ color: 0x121014, roughness: 0.95 })
    );
    ceiling.position.set(0, 10.6, 0);
    this.group.add(ceiling);

    // Outer perimeter walls
    const walls = [
      { id: 'aud_n', x: 0, y: 5.2, z: -13.2, w: 27, h: 10.8, d: 0.5 },
      { id: 'aud_s', x: 0, y: 5.2, z: 13.2, w: 27, h: 10.8, d: 0.5 },
      { id: 'aud_w', x: -13.2, y: 5.2, z: 0, w: 0.5, h: 10.8, d: 27 },
      { id: 'aud_e', x: 13.2, y: 5.2, z: 0, w: 0.5, h: 10.8, d: 27 }
    ];
    walls.forEach((w) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, w.h, w.d), wallMat);
      m.position.set(w.x, w.y, w.z);
      this.group.add(m);
      collision.addBox(w.id, w.x, w.y, w.z, w.w, w.h, w.d);
    });

    // Grand Stage Backdrop + Velvet Curtains (north side)
    const stageBase = new THREE.Mesh(new THREE.BoxGeometry(19, 0.38, 5.2), stageMat);
    stageBase.position.set(0, 0.19, -10.2);
    stageBase.receiveShadow = true;
    this.group.add(stageBase);
    collision.addBox('aud_stage', 0, 0.19, -10.2, 19, 0.38, 5.2, {
      isWalkableTop: true,
      blocksCamera: false,
      surface: 'wood'
    });

    this.stageRimMat = new THREE.MeshStandardMaterial({
      color: 0xff4a55,
      emissive: 0xff4a55,
      emissiveIntensity: 1.3
    });
    const rim = new THREE.Mesh(new THREE.BoxGeometry(19.1, 0.08, 0.14), this.stageRimMat);
    rim.position.set(0, 0.4, -7.6);
    this.group.add(rim);

    // Velvet curtains framing proscenium arch
    [-9.2, 9.2].forEach((cx) => {
      const c = new THREE.Mesh(new THREE.BoxGeometry(2.6, 9.8, 1.4), curtainMat);
      c.position.set(cx, 5.1, -9.8);
      this.group.add(c);
    });
    const topDrape = new THREE.Mesh(new THREE.BoxGeometry(22, 1.6, 1.2), curtainMat);
    topDrape.position.set(0, 9.4, -9.8);
    this.group.add(topDrape);

    // 4 Cover Pillars inside arena (block seeking orbs cleanly!)
    [
      [-6.5, -2.5],
      [6.5, -2.5],
      [-6.5, 4.8],
      [6.5, 4.8]
    ].forEach(([px, pz], idx) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 10.4, 12), pillarMat);
      p.position.set(px, 5.2, pz);
      p.castShadow = true;
      p.receiveShadow = true;
      this.group.add(p);
      collision.addBox(`aud_pillar_${idx}`, px, 5.2, pz, 1.4, 10.4, 1.4);
    });

    // 4 Collectible Memory Orbs around arena (heal + reset ability cooldowns!)
    const orbPositions = [
      new THREE.Vector3(-9.5, 1.15, 0.5),
      new THREE.Vector3(9.5, 1.15, 0.5),
      new THREE.Vector3(-4.0, 1.15, 8.2),
      new THREE.Vector3(4.0, 1.15, 8.2)
    ];
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xf6cf74 });
    orbPositions.forEach((bp) => {
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 1), orbMat);
      mesh.position.copy(bp);
      this.group.add(mesh);
      this.orbs.push({ mesh, active: true, respawnTimer: 0, basePos: bp });
    });

    // Arena Exit Door (south wall)
    const exitDoor = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 3.0, 0.16),
      new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.75 })
    );
    exitDoor.position.set(0, 1.5, 12.92);
    this.group.add(exitDoor);
    this.interactables.push({
      id: 'exit_auditorium',
      label: 'Return to Campus',
      position: { x: 0, y: 1.2, z: 12.1 },
      radius: 2.6,
      enabled: true,
      onInteract: callbacks.onExitArena
    });

    // Atmospheric embers floating in the spotlights
    const count = 160;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 24;
      pts[i * 3 + 1] = Math.random() * 9.5 + 0.3;
      pts[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.embers = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xffc688, size: 0.12, transparent: true, opacity: 0.55 })
    );
    this.group.add(this.embers);

    scene.add(this.group);
  }

  public applyBossTheme(accentColor: number, fogColor: number): void {
    this.accentSpot.color.set(accentColor);
    this.stageRimMat.color.set(accentColor);
    this.stageRimMat.emissive.set(accentColor);
    this.fog.color.set(fogColor);
    this.scene.background = this.fog.color.clone();
  }

  public checkOrbPickup(playerPos: THREE.Vector3): boolean {
    let picked = false;
    for (const o of this.orbs) {
      if (!o.active) continue;
      if (Math.hypot(playerPos.x - o.basePos.x, playerPos.z - o.basePos.z) < 1.35) {
        o.active = false;
        o.respawnTimer = 11.5;
        o.mesh.visible = false;
        picked = true;
      }
    }
    return picked;
  }

  public resetOrbs(): void {
    for (const o of this.orbs) {
      o.active = true;
      o.respawnTimer = 0;
      o.mesh.visible = true;
    }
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
    this.embers.rotation.y += dt * 0.03;
    const attr = this.embers.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) + dt * (0.45 + (i % 4) * 0.08);
      if (y > 9.8) y = 0.2;
      attr.setY(i, y);
    }
    attr.needsUpdate = true;

    for (const o of this.orbs) {
      if (o.active) {
        o.mesh.rotation.y += dt * 2.4;
        o.mesh.position.y = o.basePos.y + Math.sin(elapsed * 3.0 + o.basePos.x) * 0.16;
      } else {
        o.respawnTimer -= dt;
        if (o.respawnTimer <= 0) {
          o.active = true;
          o.mesh.visible = true;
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
