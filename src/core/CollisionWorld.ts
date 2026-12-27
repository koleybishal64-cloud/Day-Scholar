import * as THREE from 'three';
import type { SurfaceType } from '../types';

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  blocksCamera: boolean;
  isWalkableTop: boolean;
  surface: SurfaceType;
  enabled: boolean;
}

export class CollisionWorld {
  private boxes: BoxCollider[] = [];

  public clear(): void {
    this.boxes = [];
  }

  public addBox(
    id: string,
    centerX: number,
    centerY: number,
    centerZ: number,
    sizeX: number,
    sizeY: number,
    sizeZ: number,
    options?: {
      blocksCamera?: boolean;
      isWalkableTop?: boolean;
      surface?: SurfaceType;
    }
  ): BoxCollider {
    const collider: BoxCollider = {
      id,
      minX: centerX - sizeX * 0.5,
      maxX: centerX + sizeX * 0.5,
      minY: centerY - sizeY * 0.5,
      maxY: centerY + sizeY * 0.5,
      minZ: centerZ - sizeZ * 0.5,
      maxZ: centerZ + sizeZ * 0.5,
      blocksCamera: options?.blocksCamera ?? true,
      isWalkableTop: options?.isWalkableTop ?? false,
      surface: options?.surface ?? 'concrete',
      enabled: true
    };
    this.boxes.push(collider);
    return collider;
  }

  public setBoxBounds(
    id: string,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number
  ): void {
    const box = this.boxes.find((b) => b.id === id);
    if (!box) return;
    box.minX = minX;
    box.maxX = maxX;
    box.minY = minY;
    box.maxY = maxY;
    box.minZ = minZ;
    box.maxZ = maxZ;
  }

  public setBoxEnabled(id: string, enabled: boolean): void {
    const box = this.boxes.find((b) => b.id === id);
    if (!box) return;
    box.enabled = enabled;
  }

  public getGroundHeight(x: number, z: number, currentY: number): { y: number; surface: SurfaceType } {
    let bestY = 0;
    let surface: SurfaceType = 'concrete';

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (!b.enabled || !b.isWalkableTop) continue;
      if (x >= b.minX - 0.12 && x <= b.maxX + 0.12 && z >= b.minZ - 0.12 && z <= b.maxZ + 0.12) {
        if (b.maxY <= currentY + 0.55 && b.maxY > bestY) {
          bestY = b.maxY;
          surface = b.surface;
        }
      }
    }

    // Grass lawns outside main paved paths
    if (bestY === 0 && (Math.abs(x) > 5.2 && z > -2.5 && z < 19.5)) {
      surface = 'grass';
    }

    return { y: bestY, surface };
  }

  public resolveCircleXZ(
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number
  ): { x: number; z: number } {
    let rx = x;
    let rz = z;

    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        if (!b.enabled) continue;
        // Skip boxes completely above or below the capsule (allow stepping up onto low curbs/walkable tops)
        if (y + height <= b.minY + 0.02 || y >= b.maxY - 0.02) continue;
        if (b.isWalkableTop && b.maxY - y <= 0.42) continue;

        const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));

        const dx = rx - closestX;
        const dz = rz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            // Center is inside box: push out along shallowest axis
            const left = rx - b.minX;
            const right = b.maxX - rx;
            const front = rz - b.minZ;
            const back = b.maxZ - rz;
            const minPen = Math.min(left, right, front, back);
            if (minPen === left) rx = b.minX - radius;
            else if (minPen === right) rx = b.maxX + radius;
            else if (minPen === front) rz = b.minZ - radius;
            else rz = b.maxZ + radius;
          }
        }
      }
    }

    return { x: rx, z: rz };
  }

  /**
   * Intersects ray from pivot -> desiredCam against blocking AABBs so the camera never clips inside walls.
   */
  public clipCameraRay(pivot: THREE.Vector3, desired: THREE.Vector3, margin = 0.28): THREE.Vector3 {
    const dir = new THREE.Vector3().subVectors(desired, pivot);
    const maxDist = dir.length();
    if (maxDist < 0.001) return desired.clone();
    dir.divideScalar(maxDist);

    let closestT = maxDist;

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (!b.enabled || !b.blocksCamera) continue;

      let tmin = 0;
      let tmax = closestT;

      // X slab
      if (Math.abs(dir.x) < 1e-6) {
        if (pivot.x < b.minX || pivot.x > b.maxX) continue;
      } else {
        const inv = 1 / dir.x;
        let t1 = (b.minX - pivot.x) * inv;
        let t2 = (b.maxX - pivot.x) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      // Y slab
      if (Math.abs(dir.y) < 1e-6) {
        if (pivot.y < b.minY || pivot.y > b.maxY) continue;
      } else {
        const inv = 1 / dir.y;
        let t1 = (b.minY - pivot.y) * inv;
        let t2 = (b.maxY - pivot.y) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      // Z slab
      if (Math.abs(dir.z) < 1e-6) {
        if (pivot.z < b.minZ || pivot.z > b.maxZ) continue;
      } else {
        const inv = 1 / dir.z;
        let t1 = (b.minZ - pivot.z) * inv;
        let t2 = (b.maxZ - pivot.z) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (tmin > 0 && tmin < closestT) {
        closestT = tmin;
      }
    }

    const safeT = Math.max(0.75, closestT - margin);
    if (safeT < maxDist) {
      return pivot.clone().addScaledVector(dir, safeT);
    }
    return desired.clone();
  }
}
