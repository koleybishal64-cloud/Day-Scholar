import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import { NpcActor } from '../entities/NpcActor';
import type { Interactable } from '../types';

export interface DimensionCallbacks {
  onReclaimMemory: (who: 'kunal' | 'ishan' | 'shetal') => void;
  onTalkAriaTruth: () => void;
}

interface FloatingProp {
  mesh: THREE.Object3D;
  baseY: number;
  speed: number;
  rotSpeed: number;
}

export class DimensionScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly floating: FloatingProp[] = [];
  private readonly fragmentMeshes: Record<string, THREE.Mesh> = {};
  private readonly fragmentLights: Record<string, THREE.PointLight> = {};
  private readonly aria: NpcActor;
  private readonly ariaBeam: THREE.Mesh;
  private readonly ariaInteract: Interactable;
  private readonly clockRing: THREE.Group;
  private readonly stars: THREE.Points;
  private readonly reclaimed = new Set<string>();
  private sunLight!: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  constructor(scene: THREE.Scene, collision: CollisionWorld, callbacks: DimensionCallbacks) {
    this.scene = scene;
    collision.clear();

    this.fog = new THREE.FogExp2(0x160d20, 0.024);
    this.scene.fog = this.fog;
    this.scene.background = this.fog.color.clone();

    const hemi = new THREE.HemisphereLight(0xa47cff, 0x261224, 0.9);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0xffb8d4, 1.45);
    this.sunLight.position.set(10, 20, 12);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    // Wide walkable fractured bridge & central altar platform
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x3b3348,
      roughness: 0.72,
      metalness: 0.2
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0x8a6fc4,
      emissive: 0x4b2f88,
      emissiveIntensity: 0.55
    });

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(14, 0.5, 28), slabMat);
    bridge.position.set(0, -0.25, -2);
    bridge.receiveShadow = true;
    this.group.add(bridge);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(14.25, 0.1, 28.25), edgeMat);
    trim.position.set(0, -0.45, -2);
    this.group.add(trim);

    // Safe perimeter guard so player can't walk off into empty abyss
    collision.addBox('dim_w', -7.2, 1.4, -2, 0.4, 3.0, 28.5, { blocksCamera: false });
    collision.addBox('dim_e', 7.2, 1.4, -2, 0.4, 3.0, 28.5, { blocksCamera: false });
    collision.addBox('dim_n', 0, 1.4, -16.2, 14.8, 3.0, 0.4, { blocksCamera: false });
    collision.addBox('dim_s', 0, 1.4, 12.2, 14.8, 3.0, 0.4, { blocksCamera: false });

    // Colossal broken college clock orbiting behind Aria's altar
    this.clockRing = new THREE.Group();
    this.clockRing.position.set(0, 6.2, -19.5);
    const bigRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.22, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0xdfc4ff, transparent: true, opacity: 0.72 })
    );
    this.clockRing.add(bigRing);
    const hand1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 5.2, 0.18),
      new THREE.MeshBasicMaterial({ color: 0xffd088 })
    );
    hand1.position.y = 2.0;
    this.clockRing.add(hand1);
    const hand2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 3.6, 0.16),
      new THREE.MeshBasicMaterial({ color: 0xff8098 })
    );
    hand2.rotation.z = Math.PI * 0.65;
    hand2.position.set(1.2, -0.8, 0.1);
    this.clockRing.add(hand2);
    this.group.add(this.clockRing);

    // Floating fractured college debris (desks, pillars, concrete slabs)
    const debrisMat = new THREE.MeshStandardMaterial({ color: 0x4b3f54, roughness: 0.85 });
    for (let i = 0; i < 18; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (9.5 + (i % 4) * 3.1);
      const y = -2.5 + (i % 6) * 2.2;
      const z = -16 + i * 1.65;
      const mesh = new THREE.Mesh(
        i % 3 === 0 ? new THREE.BoxGeometry(2.2, 0.4, 1.4) : new THREE.BoxGeometry(0.9, 3.6, 0.9),
        debrisMat
      );
      mesh.position.set(x, y, z);
      mesh.rotation.set(i * 0.3, i * 0.5, i * 0.2);
      this.group.add(mesh);
      this.floating.push({ mesh, baseY: y, speed: 0.8 + (i % 4) * 0.25, rotSpeed: 0.12 + (i % 3) * 0.08 });
    }

    // 3 Memory Fragment Pedestals (Kunal, Ishan, Shetal)
    const fragments: Array<{ id: 'kunal' | 'ishan' | 'shetal'; label: string; x: number; z: number; color: number }> = [
      { id: 'kunal', label: 'Reclaim Kunal’s Memory', x: -4.4, z: 3.6, color: 0x56d896 },
      { id: 'ishan', label: 'Reclaim Ishan’s Memory', x: 4.4, z: -0.6, color: 0xf0b85a },
      { id: 'shetal', label: 'Reclaim Shetal’s Memory', x: -3.2, z: -6.2, color: 0xff8ea6 }
    ];

    fragments.forEach((f) => {
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.7, 0.9, 12),
        new THREE.MeshStandardMaterial({ color: 0x2d2438, roughness: 0.8 })
      );
      ped.position.set(f.x, 0.45, f.z);
      this.group.add(ped);

      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.38, 1),
        new THREE.MeshStandardMaterial({
          color: f.color,
          emissive: f.color,
          emissiveIntensity: 1.5,
          roughness: 0.2
        })
      );
      orb.position.set(f.x, 1.55, f.z);
      this.group.add(orb);
      this.fragmentMeshes[f.id] = orb;

      const pl = new THREE.PointLight(f.color, 6.5, 11, 1.4);
      pl.position.set(f.x, 2.0, f.z);
      this.group.add(pl);
      this.fragmentLights[f.id] = pl;
      this.lights.push(pl);

      const interact: Interactable = {
        id: `mem_${f.id}`,
        label: f.label,
        position: { x: f.x, y: 1.0, z: f.z },
        radius: 2.8,
        enabled: true,
        onInteract: () => {
          if (this.reclaimed.has(f.id)) return;
          this.reclaimed.add(f.id);
          interact.enabled = false;
          orb.visible = false;
          pl.intensity = 1.2;
          this.updateAltarLight();
          callbacks.onReclaimMemory(f.id);
        }
      };
      this.interactables.push(interact);
    });

    // Aria waiting under the far altar beam (activates brightly once all 3 memories are reclaimed!)
    this.aria = new NpcActor({
      name: 'Aria',
      x: 0,
      z: -12.6,
      yaw: 0,
      skinColor: 0xf4ebe6,
      hairColor: 0x222030,
      hairLong: true,
      topColor: 0xdcebf7,
      bottomColor: 0x3b4d6e,
      accentColor: 0xffffff,
      showMarker: true
    });
    this.group.add(this.aria.group);

    this.ariaBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.9, 2.6, 18, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfff0d6,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.ariaBeam.position.set(0, 9.0, -12.6);
    this.group.add(this.ariaBeam);

    this.ariaInteract = {
      id: 'aria_truth',
      label: 'Speak with Aria',
      position: { x: 0, y: 1.2, z: -11.4 },
      radius: 3.4,
      enabled: false,
      onInteract: callbacks.onTalkAriaTruth
    };
    this.interactables.push(this.ariaInteract);

    // Floating memory starfield
    const count = 260;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 60;
      pts[i * 3 + 1] = Math.random() * 24 - 4;
      pts[i * 3 + 2] = (Math.random() - 0.5) * 56;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xf2d9ff, size: 0.16, transparent: true, opacity: 0.72 })
    );
    this.group.add(this.stars);

    scene.add(this.group);
  }

  public allReclaimed(): boolean {
    return this.reclaimed.size >= 3;
  }

  public getReclaimedCount(): number {
    return this.reclaimed.size;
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
    this.clockRing.rotation.z += dt * 0.14;
    this.stars.rotation.y += dt * 0.015;
    this.aria.update(dt, elapsed, playerPos);

    this.floating.forEach((f) => {
      f.mesh.position.y = f.baseY + Math.sin(elapsed * f.speed) * 0.55;
      f.mesh.rotation.y += dt * f.rotSpeed;
    });

    Object.entries(this.fragmentMeshes).forEach(([id, mesh], i) => {
      if (!mesh.visible) return;
      mesh.rotation.y += dt * 2.2;
      mesh.position.y = 1.55 + Math.sin(elapsed * 2.8 + i) * 0.18;
      this.fragmentLights[id].intensity = 5.5 + Math.sin(elapsed * 3.5 + i) * 1.5;
    });
  }

  public dispose(): void {
    this.lights.forEach((l) => this.scene.remove(l));
    this.scene.remove(this.group);
    disposeObject3D(this.group);
  }

  private updateAltarLight(): void {
    const t = this.reclaimed.size / 3;
    (this.ariaBeam.material as THREE.MeshBasicMaterial).opacity = 0.08 + t * 0.24;
    this.fog.color.lerp(new THREE.Color(0x282136), 0.25);
    this.scene.background = this.fog.color.clone();
    if (this.reclaimed.size >= 3) {
      this.ariaInteract.enabled = true;
    }
  }
}
