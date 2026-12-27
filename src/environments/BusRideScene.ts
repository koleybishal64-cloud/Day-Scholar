import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import { NpcActor } from '../entities/NpcActor';
import type { Interactable } from '../types';

export class BusRideScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly lights: THREE.Light[] = [];
  private readonly straps: THREE.Group[] = [];
  private readonly outsideTrees: THREE.Mesh[] = [];
  private readonly passengers: NpcActor[] = [];
  private readonly busInterior = new THREE.Group();

  constructor(scene: THREE.Scene, collision: CollisionWorld) {
    this.scene = scene;
    collision.clear();

    this.scene.background = new THREE.Color(0xc8d9e6);
    this.scene.fog = new THREE.FogExp2(0xd8cfc2, 0.025);

    const hemi = new THREE.HemisphereLight(0xffe9c2, 0x3b444f, 1.25);
    this.scene.add(hemi);
    this.lights.push(hemi);

    const interiorLight = new THREE.PointLight(0xfff0d0, 4.5, 14, 1.4);
    interiorLight.position.set(0, 2.35, 0);
    this.scene.add(interiorLight);
    this.lights.push(interiorLight);

    const floorMat = new THREE.MeshStandardMaterial({ color: 0x393c42, roughness: 0.9 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xc8c0ae, roughness: 0.85 });
    const seatMat = new THREE.MeshStandardMaterial({ color: 0x26547c, roughness: 0.78 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa4ad, metalness: 0.8, roughness: 0.35 });

    // Bus floor, ceiling, walls
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 10.5), floorMat);
    floor.position.set(0, 0, 0);
    this.busInterior.add(floor);

    const ceil = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.14, 10.5), wallMat);
    ceil.position.set(0, 2.55, 0);
    this.busInterior.add(ceil);

    // Lower side panels leaving upper windows open so scenery scrolls past!
    [-1.36, 1.36].forEach((sx) => {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 10.5), wallMat);
      panel.position.set(sx, 0.55, 0);
      this.busInterior.add(panel);
      const topStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 10.5), wallMat);
      topStrip.position.set(sx, 2.35, 0);
      this.busInterior.add(topStrip);

      // Overhead grab rail
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 9.6, 8), railMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(sx * 0.48, 2.08, 0);
      this.busInterior.add(rail);
    });

    // Hanging bus hand straps that sway!
    for (let z = -3.2; z <= 3.2; z += 1.6) {
      [-0.65, 0.65].forEach((sx) => {
        const g = new THREE.Group();
        g.position.set(sx, 2.08, z);
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 0.03), railMat);
        strap.position.y = -0.14;
        g.add(strap);
        const loop = new THREE.Mesh(
          new THREE.TorusGeometry(0.065, 0.014, 6, 12),
          new THREE.MeshStandardMaterial({ color: 0xd99b43 })
        );
        loop.position.y = -0.32;
        g.add(loop);
        this.busInterior.add(g);
        this.straps.push(g);
      });
    }

    // Seat rows
    for (let z = -3.2; z <= 2.4; z += 1.4) {
      [-0.88, 0.88].forEach((sx) => {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.55), seatMat);
        seat.position.set(sx, 0.38, z);
        this.busInterior.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.1), seatMat);
        back.position.set(sx, 0.82, z - 0.24);
        this.busInterior.add(back);
      });
    }

    // Crowded passengers standing & seated
    const passengerConfigs = [
      { name: 'P1', x: -0.88, y: 0.12, z: -3.2, top: 0x6b4f4a, seated: true },
      { name: 'P2', x: 0.88, y: 0.12, z: -1.8, top: 0x3b6355, seated: true },
      { name: 'P3', x: -0.88, y: 0.12, z: -0.4, top: 0x564d75, seated: true },
      { name: 'P4', x: 0.15, y: 0.06, z: -1.1, top: 0x3e4b59, seated: false },
      { name: 'P5', x: -0.22, y: 0.06, z: -2.5, top: 0x7a5b3e, seated: false },
      { name: 'Driver', x: -0.68, y: 0.12, z: -4.4, top: 0x8b959e, seated: true }
    ];
    passengerConfigs.forEach((p) => {
      const npc = new NpcActor({
        name: p.name,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: Math.PI,
        topColor: p.top,
        bottomColor: 0x242830,
        seated: p.seated
      });
      this.busInterior.add(npc.group);
      this.passengers.push(npc);
    });

    this.group.add(this.busInterior);

    // Passing roadside trees & buildings scrolling past the bus windows
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x3b632d, roughness: 0.9 });
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const blob = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.6 + (i % 3) * 0.4, 0),
        treeMat
      );
      blob.position.set(side * (5.2 + (i % 3) * 1.4), 1.8, -22 + i * 3.0);
      this.group.add(blob);
      this.outsideTrees.push(blob);
    }

    scene.add(this.group);
  }

  public getInteractables(): Interactable[] {
    return [];
  }

  public getCameraTransform(elapsed: number): { pos: THREE.Vector3; look: THREE.Vector3 } {
    const bob = Math.sin(elapsed * 9.5) * 0.025 + Math.sin(elapsed * 19) * 0.008;
    const sway = Math.sin(elapsed * 1.4) * 0.06;
    return {
      pos: new THREE.Vector3(0.18 + sway, 1.56 + bob, 2.55),
      look: new THREE.Vector3(-0.08, 1.45, -4.5)
    };
  }

  public update(dt: number, elapsed: number): void {
    // Gentle swaying motion of bus interior & straps
    this.busInterior.rotation.z = Math.sin(elapsed * 1.5) * 0.015;
    this.busInterior.position.y = Math.sin(elapsed * 14) * 0.012;
    this.straps.forEach((s, i) => {
      s.rotation.z = Math.sin(elapsed * 2.8 + i * 0.5) * 0.16;
      s.rotation.x = Math.cos(elapsed * 2.1 + i * 0.3) * 0.08;
    });

    // Scroll outside trees backward to sell bus speed
    this.outsideTrees.forEach((t) => {
      t.position.z += dt * 16.0;
      if (t.position.z > 14) {
        t.position.z = -34;
      }
    });

    this.passengers.forEach((p) => p.update(dt, elapsed));
  }

  public dispose(): void {
    this.lights.forEach((l) => this.scene.remove(l));
    this.scene.remove(this.group);
    disposeObject3D(this.group);
  }
}
