import * as THREE from 'three';

export interface NpcConfig {
  name: string;
  x: number;
  y?: number;
  z: number;
  yaw?: number;
  skinColor?: number;
  hairColor?: number;
  hairLong?: boolean;
  topColor: number;
  bottomColor: number;
  shoeColor?: number;
  accentColor?: number; // scarf / lanyard / tie
  seated?: boolean;
  scale?: number;
  showMarker?: boolean;
  hasBackpack?: boolean;
}

export class NpcActor {
  public readonly group = new THREE.Group();
  public readonly name: string;
  public readonly baseYaw: number;
  private readonly torso: THREE.Group;
  private readonly head: THREE.Group;
  private readonly leftArm: THREE.Group;
  private readonly rightArm: THREE.Group;
  private readonly seated: boolean;
  private marker: THREE.Mesh | null = null;
  private phase: number;

  constructor(cfg: NpcConfig) {
    this.name = cfg.name;
    this.seated = Boolean(cfg.seated);
    this.baseYaw = cfg.yaw ?? 0;
    this.phase = (cfg.x * 1.3 + cfg.z * 0.7) % (Math.PI * 2);

    this.group.position.set(cfg.x, cfg.y ?? 0, cfg.z);
    this.group.rotation.y = this.baseYaw;
    if (cfg.scale) {
      this.group.scale.setScalar(cfg.scale);
    }

    const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skinColor ?? 0xc6906a, roughness: 0.74 });
    const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hairColor ?? 0x1b1715, roughness: 0.88 });
    const topMat = new THREE.MeshStandardMaterial({ color: cfg.topColor, roughness: 0.82 });
    const bottomMat = new THREE.MeshStandardMaterial({ color: cfg.bottomColor, roughness: 0.88 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: cfg.shoeColor ?? 0x222226, roughness: 0.72 });

    // Torso
    this.torso = new THREE.Group();
    this.torso.position.y = this.seated ? 0.62 : 0.88;
    this.group.add(this.torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.54, 0.22), topMat);
    chest.position.y = 0.27;
    chest.castShadow = true;
    chest.receiveShadow = true;
    this.torso.add(chest);

    // Optional scarf / lanyard / tie accent
    if (cfg.accentColor !== undefined) {
      const accent = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.34, 0.03),
        new THREE.MeshStandardMaterial({ color: cfg.accentColor, roughness: 0.6 })
      );
      accent.position.set(0, 0.32, 0.115);
      this.torso.add(accent);
    }

    if (cfg.hasBackpack) {
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.29, 0.38, 0.15),
        new THREE.MeshStandardMaterial({ color: 0x302f33, roughness: 0.9 })
      );
      pack.position.set(0, 0.27, -0.18);
      pack.castShadow = true;
      this.torso.add(pack);
    }

    // Head
    this.head = new THREE.Group();
    this.head.position.y = 0.6;
    this.torso.add(this.head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.1, 10), skinMat);
    neck.position.y = -0.02;
    this.head.add(neck);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.25, 0.23), skinMat);
    skull.position.y = 0.125;
    skull.castShadow = true;
    this.head.add(skull);

    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, 0.25), hairMat);
    hairTop.position.set(0, 0.24, -0.01);
    this.head.add(hairTop);

    const hairBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, cfg.hairLong ? 0.36 : 0.17, cfg.hairLong ? 0.1 : 0.07),
      hairMat
    );
    hairBack.position.set(0, cfg.hairLong ? 0.06 : 0.15, -0.1);
    this.head.add(hairBack);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x161414 });
    [-0.052, 0.052].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.02), eyeMat);
      eye.position.set(ex, 0.14, 0.118);
      this.head.add(eye);
    });

    // Arms
    this.leftArm = this.makeArm(-0.27, topMat, skinMat);
    this.rightArm = this.makeArm(0.27, topMat, skinMat);
    if (this.seated) {
      this.leftArm.rotation.x = -0.58;
      this.rightArm.rotation.x = -0.58;
    }
    this.torso.add(this.leftArm, this.rightArm);

    // Legs
    if (this.seated) {
      [-0.11, 0.11].forEach((lx) => {
        const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.15, 0.42), bottomMat);
        thigh.position.set(lx, 0.54, 0.18);
        this.group.add(thigh);
        const shin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.15), bottomMat);
        shin.position.set(lx, 0.28, 0.34);
        this.group.add(shin);
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.24), shoeMat);
        shoe.position.set(lx, 0.06, 0.39);
        this.group.add(shoe);
      });
    } else {
      [-0.11, 0.11].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.66, 0.16), bottomMat);
        leg.position.set(lx, 0.45, 0);
        leg.castShadow = true;
        this.group.add(leg);
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.095, 0.26), shoeMat);
        shoe.position.set(lx, 0.06, 0.04);
        shoe.castShadow = true;
        this.group.add(shoe);
      });
    }

    // Subtle floating quest marker diamond
    if (cfg.showMarker) {
      this.marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        new THREE.MeshBasicMaterial({ color: 0xf4c878, transparent: true, opacity: 0.9 })
      );
      this.marker.position.set(0, this.seated ? 1.72 : 2.15, 0);
      this.group.add(this.marker);
    }
  }

  public setMarkerVisible(visible: boolean): void {
    if (this.marker) {
      this.marker.visible = visible;
    }
  }

  public update(dt: number, elapsed: number, playerPos?: THREE.Vector3): void {
    const breath = Math.sin(elapsed * 2.0 + this.phase) * 0.012;
    this.torso.position.y = (this.seated ? 0.62 : 0.88) + breath;

    if (!this.seated) {
      this.leftArm.rotation.z = Math.sin(elapsed * 1.4 + this.phase) * 0.03 + 0.04;
      this.rightArm.rotation.z = -Math.sin(elapsed * 1.4 + this.phase) * 0.03 - 0.04;
    }

    // Subtle look-at when Dev walks nearby
    if (playerPos) {
      const dx = playerPos.x - this.group.position.x;
      const dz = playerPos.z - this.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 4.5 && !this.seated) {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - this.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.group.rotation.y += diff * Math.min(1, dt * 3.8);
      } else if (!this.seated) {
        let diff = this.baseYaw - this.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.group.rotation.y += diff * Math.min(1, dt * 2.0);
      }
    }

    if (this.marker && this.marker.visible) {
      this.marker.rotation.y += dt * 1.6;
      this.marker.position.y = (this.seated ? 1.72 : 2.15) + Math.sin(elapsed * 2.8 + this.phase) * 0.08;
    }
  }

  private makeArm(offsetX: number, topMat: THREE.Material, skinMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    g.position.set(offsetX, 0.47, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.25, 0.125), topMat);
    sleeve.position.y = -0.11;
    sleeve.castShadow = true;
    g.add(sleeve);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 0.095), skinMat);
    arm.position.y = -0.34;
    arm.castShadow = true;
    g.add(arm);
    return g;
  }
}
