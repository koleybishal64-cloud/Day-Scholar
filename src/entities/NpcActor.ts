import * as THREE from 'three';
import { createContactShadowDisc } from '../core/GraphicsPipeline';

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
  accentColor?: number;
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
  private readonly leftLeg: THREE.Group | null = null;
  private readonly rightLeg: THREE.Group | null = null;
  private readonly seated: boolean;
  private marker: THREE.Mesh | null = null;
  private phase: number;
  private walkPhase = 0;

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

    const skinMat = new THREE.MeshStandardMaterial({
      color: cfg.skinColor ?? 0xc6906a,
      roughness: 0.62
    });
    const hairMat = new THREE.MeshStandardMaterial({ color: cfg.hairColor ?? 0x1b1715, roughness: 0.84 });
    const topMat = new THREE.MeshStandardMaterial({ color: cfg.topColor, roughness: 0.84 });
    const bottomMat = new THREE.MeshStandardMaterial({ color: cfg.bottomColor, roughness: 0.88 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: cfg.shoeColor ?? 0x222226, roughness: 0.58 });

    if (!this.seated) {
      this.group.add(createContactShadowDisc(0.4, 0.42));
    }

    // Sculpted Torso
    this.torso = new THREE.Group();
    this.torso.position.y = this.seated ? 0.62 : 0.9;
    this.group.add(this.torso);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.17, 0.48, 10), topMat);
    chest.scale.set(1.05, 1, 0.68);
    chest.position.y = 0.27;
    this.torso.add(chest);

    const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.26, 4, 8), topMat);
    shoulders.rotation.z = Math.PI / 2;
    shoulders.position.y = 0.46;
    this.torso.add(shoulders);

    if (cfg.accentColor !== undefined) {
      const accent = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.34, 0.02),
        new THREE.MeshStandardMaterial({ color: cfg.accentColor, roughness: 0.55 })
      );
      accent.position.set(0, 0.32, 0.14);
      this.torso.add(accent);
    }

    if (cfg.hasBackpack) {
      const pack = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.13, 0.2, 5, 10),
        new THREE.MeshStandardMaterial({ color: 0x2c2b30, roughness: 0.88 })
      );
      pack.scale.set(1.15, 1, 0.65);
      pack.position.set(0, 0.28, -0.19);
      pack.castShadow = true;
      this.torso.add(pack);
    }

    // Organic Sculpted Head & Face
    this.head = new THREE.Group();
    this.head.position.y = 0.6;
    this.torso.add(this.head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.066, 0.11, 10), skinMat);
    neck.position.y = -0.02;
    this.head.add(neck);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.124, 16, 12), skinMat);
    cranium.scale.set(0.94, 1.08, 1.0);
    cranium.position.y = 0.14;
    cranium.castShadow = true;
    this.head.add(cranium);

    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.064, 0.095, 12), skinMat);
    jaw.position.set(0, 0.06, 0.016);
    this.head.add(jaw);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.042, 6), skinMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, 0.12, 0.122);
    this.head.add(nose);

    const hairMain = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hairMain.scale.set(0.96, 1.05, 1.04);
    hairMain.position.set(0, 0.152, -0.01);
    hairMain.castShadow = true;
    this.head.add(hairMain);

    if (cfg.hairLong) {
      const longHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 5, 10), hairMat);
      longHair.scale.set(1.15, 1.0, 0.55);
      longHair.position.set(0, 0.02, -0.085);
      this.head.add(longHair);
    }

    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.12 });
    const irisMat = new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.1 });
    [-0.042, 0.042].forEach((ex) => {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), scleraMat);
      sclera.scale.set(1.12, 0.72, 0.6);
      sclera.position.set(ex, 0.145, 0.108);
      this.head.add(sclera);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), irisMat);
      iris.position.set(ex, 0.145, 0.118);
      this.head.add(iris);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.009, 0.01), hairMat);
      brow.position.set(ex, 0.172, 0.114);
      this.head.add(brow);
    });

    // Sculpted Arms
    this.leftArm = this.makeArm(-0.255, topMat, skinMat);
    this.rightArm = this.makeArm(0.255, topMat, skinMat);
    if (this.seated) {
      this.leftArm.rotation.x = -0.58;
      this.rightArm.rotation.x = -0.58;
    }
    this.torso.add(this.leftArm, this.rightArm);

    // Sculpted Legs
    if (this.seated) {
      [-0.105, 0.105].forEach((lx) => {
        const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.26, 5, 10), bottomMat);
        thigh.rotation.x = Math.PI / 2;
        thigh.position.set(lx, 0.54, 0.18);
        this.group.add(thigh);
        const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.28, 5, 10), bottomMat);
        shin.position.set(lx, 0.28, 0.34);
        this.group.add(shin);
        const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.13, 5, 8), shoeMat);
        shoe.rotation.x = Math.PI / 2;
        shoe.position.set(lx, 0.06, 0.39);
        this.group.add(shoe);
      });
    } else {
      const legGroups: THREE.Group[] = [];
      [-0.105, 0.105].forEach((lx) => {
        const lg = new THREE.Group();
        lg.position.set(lx, 0.76, 0);
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.56, 4, 8), bottomMat);
        leg.position.y = -0.31;
        lg.add(leg);
        const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.14, 4, 6), shoeMat);
        shoe.rotation.x = Math.PI / 2;
        shoe.position.set(0, -0.7, 0.045);
        lg.add(shoe);
        this.group.add(lg);
        legGroups.push(lg);
      });
      this.leftLeg = legGroups[0];
      this.rightLeg = legGroups[1];
    }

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

  public updateWalking(dt: number, elapsed: number, speed = 1.8): void {
    if (this.seated) return;
    this.walkPhase += dt * (speed * 4.2);
    const s = Math.sin(this.walkPhase);
    if (this.leftLeg) this.leftLeg.rotation.x = s * 0.45;
    if (this.rightLeg) this.rightLeg.rotation.x = -s * 0.45;
    this.leftArm.rotation.x = -s * 0.38;
    this.rightArm.rotation.x = s * 0.38;
    this.torso.position.y = 0.9 + Math.abs(Math.cos(this.walkPhase)) * 0.025;
    this.head.rotation.y = Math.sin(elapsed * 0.8 + this.phase) * 0.08;
  }

  public update(dt: number, elapsed: number, playerPos?: THREE.Vector3): void {
    const breath = Math.sin(elapsed * 2.0 + this.phase) * 0.012;
    this.torso.position.y = (this.seated ? 0.62 : 0.9) + breath;
    this.head.rotation.z = Math.sin(elapsed * 0.9 + this.phase) * 0.025;

    if (!this.seated) {
      this.leftArm.rotation.z = Math.sin(elapsed * 1.4 + this.phase) * 0.03 + 0.05;
      this.rightArm.rotation.z = -Math.sin(elapsed * 1.4 + this.phase) * 0.03 - 0.05;
    }

    if (playerPos) {
      const dx = playerPos.x - this.group.position.x;
      const dz = playerPos.z - this.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 5.0 && !this.seated) {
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
    g.position.set(offsetX, 0.46, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.16, 4, 6), topMat);
    sleeve.position.y = -0.11;
    g.add(sleeve);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.16, 4, 6), skinMat);
    arm.position.y = -0.32;
    g.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), skinMat);
    hand.position.y = -0.45;
    g.add(hand);
    return g;
  }
}
