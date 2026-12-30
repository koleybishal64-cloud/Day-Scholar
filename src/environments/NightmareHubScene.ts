import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import { NIGHTMARE_DOORS } from '../data/nightmareData';
import { NpcActor } from '../entities/NpcActor';
import type { Interactable, NightmareBossId } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface NightmareHubCallbacks {
  onTalkAria: () => void;
  onInteractDoor: (doorId: NightmareBossId, unlocked: boolean, implemented: boolean) => void;
  onReturnSurface: () => void;
}

export class NightmareHubScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly aria: NpcActor;
  private readonly doorMarkers: THREE.Mesh[] = [];
  private readonly mistPoints: THREE.Points;
  private readonly pondWater: THREE.Mesh;
  private sunLight!: THREE.DirectionalLight;

  constructor(
    scene: THREE.Scene,
    collision: CollisionWorld,
    callbacks: NightmareHubCallbacks,
    defeated: Set<NightmareBossId>
  ) {
    this.scene = scene;
    this.textures = createTextureLibrary();
    collision.clear();

    const fog = new THREE.FogExp2(0x090d12, 0.036);
    this.scene.fog = fog;
    this.scene.background = fog.color.clone();

    const hemi = new THREE.HemisphereLight(0x4a6c7a, 0x101318, 0.72);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0x88b4cc, 0.65);
    this.sunLight.position.set(4, 10, 6);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.corridorTile,
      color: 0x5c6468,
      roughness: 0.42,
      metalness: 0.15
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.plasterCream,
      color: 0x454d52,
      roughness: 0.92
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      map: this.textures.terracotta,
      color: 0x553b35,
      roughness: 0.88
    });

    // Subterranean Mirror-College Sanctum (16m wide x 36m long)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.3, 36.5), floorMat);
    floor.position.set(0, -0.15, -4);
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(16.5, 0.3, 36.5),
      new THREE.MeshStandardMaterial({ color: 0x11171c, roughness: 0.95 })
    );
    ceiling.position.set(0, 6.2, -4);
    this.group.add(ceiling);

    // Outer walls
    const walls = [
      { id: 'hub_n', x: 0, y: 3.1, z: -22.2, w: 16.5, h: 6.4, d: 0.5 },
      { id: 'hub_s', x: 0, y: 3.1, z: 14.2, w: 16.5, h: 6.4, d: 0.5 },
      { id: 'hub_w', x: -8.2, y: 3.1, z: -4, w: 0.5, h: 6.4, d: 36.5 },
      { id: 'hub_e', x: 8.2, y: 3.1, z: -4, w: 0.5, h: 6.4, d: 36.5 }
    ];
    walls.forEach((w) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, w.h, w.d), wallMat);
      m.position.set(w.x, w.y, w.z);
      this.group.add(m);
      collision.addBox(w.id, w.x, w.y, w.z, w.w, w.h, w.d);
    });

    // Dark pond arrival pool on the south floor where Dev fell through
    this.pondWater = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 28),
      new THREE.MeshStandardMaterial({
        map: this.textures.water,
        color: 0x16383d,
        emissive: 0x14454d,
        emissiveIntensity: 0.6,
        roughness: 0.15,
        metalness: 0.4
      })
    );
    this.pondWater.rotation.x = -Math.PI / 2;
    this.pondWater.position.set(0, 0.03, 9.6);
    this.group.add(this.pondWater);

    const pondLight = new THREE.PointLight(0x52c8e0, 5.5, 12, 1.5);
    pondLight.position.set(0, 1.8, 9.6);
    this.scene.add(pondLight);
    this.lights.push(pondLight);

    // Return to Campus surface portal right beside the arrival pool
    this.interactables.push({
      id: 'hub_return_campus',
      label: 'Ascend Back to College Pond',
      position: { x: 0, y: 1.0, z: 12.2 },
      radius: 2.5,
      enabled: true,
      onInteract: callbacks.onReturnSurface
    });

    // Fluted colonnade pillars framing the corridor
    [-5.8, 5.8].forEach((px, s) => {
      for (let z = 6; z >= -18; z -= 6) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.75, 6.2, 0.75), pillarMat);
        p.position.set(px, 3.1, z);
        this.group.add(p);
        collision.addBox(`hub_p_${s}_${z}`, px, 3.1, z, 0.85, 6.2, 0.85);
      }
    });

    // Aria standing at the center of the hall welcoming Dev
    this.aria = new NpcActor({
      name: 'Aria',
      x: 0,
      z: 3.4,
      yaw: 0,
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
      id: 'hub_aria',
      label: 'Speak with Aria',
      position: { x: 0, y: 1.2, z: 3.4 },
      radius: 3.0,
      enabled: true,
      onInteract: callbacks.onTalkAria
    });

    // Build all 7 Nightmare Doors (3 on west wall, 3 on east wall, Door VII grandly at north end!)
    const doorCoords: Array<{ x: number; z: number; rotY: number; ix: number; iz: number }> = [
      { x: -7.85, z: 3.0, rotY: Math.PI / 2, ix: -6.4, iz: 3.0 },
      { x: 7.85, z: 3.0, rotY: -Math.PI / 2, ix: 6.4, iz: 3.0 },
      { x: -7.85, z: -6.0, rotY: Math.PI / 2, ix: -6.4, iz: -6.0 },
      { x: 7.85, z: -6.0, rotY: -Math.PI / 2, ix: 6.4, iz: -6.0 },
      { x: -7.85, z: -15.0, rotY: Math.PI / 2, ix: -6.4, iz: -15.0 },
      { x: 7.85, z: -15.0, rotY: -Math.PI / 2, ix: 6.4, iz: -15.0 },
      { x: 0, z: -21.85, rotY: 0, ix: 0, iz: -20.2 }
    ];

    NIGHTMARE_DOORS.forEach((door, idx) => {
      const c = doorCoords[idx];
      const prevDefeated = idx === 0 || defeated.has(NIGHTMARE_DOORS[idx - 1].id);
      const isCleared = defeated.has(door.id);
      const isUnlocked = prevDefeated;

      const doorGroup = new THREE.Group();
      doorGroup.position.set(c.x, 0, c.z);
      doorGroup.rotation.y = c.rotY;

      const frameMat = new THREE.MeshStandardMaterial({
        color: isCleared ? 0x3b6e52 : isUnlocked ? 0x85663a : 0x2a262c,
        roughness: 0.72
      });
      const leafMat = new THREE.MeshStandardMaterial({
        color: isUnlocked ? 0x2c221b : 0x17181d,
        roughness: 0.85
      });

      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 4.0, 0.28), frameMat);
      frame.position.y = 2.0;
      doorGroup.add(frame);

      const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.05, 3.55, 0.34), leafMat);
      leaf.position.y = 1.78;
      doorGroup.add(leaf);

      // Painted numeral & location plaque above each door
      const plaqueTex = this.makeDoorPlaque(door.numeral, door.location, isCleared ? 'CLEARED' : isUnlocked ? 'OPEN' : 'SEALED', door.accentHex);
      const plaque = new THREE.Mesh(
        new THREE.PlaneGeometry(2.7, 0.75),
        new THREE.MeshBasicMaterial({ map: plaqueTex })
      );
      plaque.position.set(0, 4.48, 0.16);
      doorGroup.add(plaque);

      // Overhead door status lantern
      const lightColor = isCleared ? 0x5be39d : isUnlocked ? new THREE.Color(door.accentHex).getHex() : 0x6b2025;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 10),
        new THREE.MeshBasicMaterial({ color: lightColor })
      );
      bulb.position.set(0, 3.85, 0.32);
      doorGroup.add(bulb);

      if (isUnlocked) {
        const pl = new THREE.PointLight(lightColor, isCleared ? 3.5 : 6.2, 10, 1.5);
        pl.position.set(c.ix, 3.4, c.iz);
        this.scene.add(pl);
        this.lights.push(pl);

        const marker = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.14, 0),
          new THREE.MeshBasicMaterial({ color: lightColor })
        );
        marker.position.set(c.ix, 2.3, c.iz);
        marker.userData.baseY = 2.3;
        this.group.add(marker);
        this.doorMarkers.push(marker);
      }

      this.group.add(doorGroup);

      const statusTag = isCleared ? ' (Replay)' : isUnlocked ? (door.implemented ? '' : ' [Next Build]') : ' [Locked]';
      this.interactables.push({
        id: `nightmare_door_${door.id}`,
        label: `Door ${door.numeral}: ${door.location}${statusTag}`,
        position: { x: c.ix, y: 1.2, z: c.iz },
        radius: 2.9,
        enabled: true,
        onInteract: () => callbacks.onInteractDoor(door.id, isUnlocked, door.implemented)
      });
    });

    // Subtle rising subterranean mist particles
    const count = 160;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 14;
      pts[i * 3 + 1] = Math.random() * 5.6 + 0.2;
      pts[i * 3 + 2] = (Math.random() - 0.5) * 34 - 4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.mistPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0x99cbd6, size: 0.1, transparent: true, opacity: 0.42 })
    );
    this.group.add(this.mistPoints);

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
    this.textures.water.offset.x = (elapsed * 0.03) % 1;
    this.mistPoints.rotation.y += dt * 0.015;
    this.doorMarkers.forEach((m, i) => {
      m.rotation.y += dt * 1.6;
      m.position.y = (m.userData.baseY as number) + Math.sin(elapsed * 2.5 + i) * 0.09;
    });
  }

  public dispose(): void {
    this.lights.forEach((l) => this.scene.remove(l));
    this.scene.remove(this.group);
    disposeObject3D(this.group);
    this.textures.dispose();
  }

  private makeDoorPlaque(numeral: string, title: string, status: string, accent: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 140;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#11151b';
    ctx.fillRect(0, 0, 512, 140);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 500, 128);
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(`DOOR ${numeral}  •  ${status}`, 256, 54);
    ctx.fillStyle = '#e8e2d6';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(title.toUpperCase(), 256, 104);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
