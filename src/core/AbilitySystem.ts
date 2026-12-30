import * as THREE from 'three';
import type { AbilityId, AbilityState, PlayerUpgrades } from '../types';

interface ExpandingRing {
  mesh: THREE.Mesh;
  age: number;
  duration: number;
  maxScale: number;
}

export class AbilitySystem {
  public readonly states: Record<AbilityId, AbilityState> = {
    echo_sense: {
      id: 'echo_sense',
      name: 'Echo Sense',
      key: '1',
      unlocked: false,
      cooldown: 0,
      maxCooldown: 6.0,
      activeTimer: 0
    },
    pulse_break: {
      id: 'pulse_break',
      name: 'Pulse Break',
      key: '2',
      unlocked: false,
      cooldown: 0,
      maxCooldown: 8.5,
      activeTimer: 0
    },
    mindflare: {
      id: 'mindflare',
      name: 'Mindflare',
      key: '3',
      unlocked: false,
      cooldown: 0,
      maxCooldown: 10.0,
      activeTimer: 0
    },
    memory_resist: {
      id: 'memory_resist',
      name: 'Memory Resist',
      key: '4',
      unlocked: false,
      cooldown: 0,
      maxCooldown: 14.0,
      activeTimer: 0
    }
  };

  private readonly scene: THREE.Scene;
  private rings: ExpandingRing[] = [];
  private flashLight: THREE.PointLight;
  private flashTimer = 0;
  private shieldRing: THREE.Mesh;
  private echoUpgraded = false;
  private pulseUpgraded = false;
  private resistAdvanced = false;
  private finalAscended = false;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.flashLight = new THREE.PointLight(0xffffff, 0, 22, 1.4);
    scene.add(this.flashLight);

    this.shieldRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.035, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0xdcb4ff,
        transparent: true,
        opacity: 0.72
      })
    );
    this.shieldRing.rotation.x = Math.PI / 2;
    this.shieldRing.visible = false;
    scene.add(this.shieldRing);
  }

  public unlockAll(unlocked: boolean): void {
    (Object.keys(this.states) as AbilityId[]).forEach((k) => {
      this.states[k].unlocked = unlocked;
    });
  }

  public applyUpgrades(u: PlayerUpgrades): void {
    this.echoUpgraded = u.echoSenseUpgraded;
    this.pulseUpgraded = u.pulseBreakUpgraded;
    this.resistAdvanced = u.memoryResistAdvanced;
    this.finalAscended = u.finalUpgrade;

    this.states.echo_sense.maxCooldown = u.finalUpgrade ? 3.0 : u.echoSenseUpgraded ? 4.0 : 6.0;
    this.states.echo_sense.name = u.finalUpgrade
      ? 'Echo Sense III'
      : u.echoSenseUpgraded
        ? 'Echo Sense II'
        : 'Echo Sense';

    this.states.pulse_break.maxCooldown = u.finalUpgrade ? 4.6 : u.pulseBreakUpgraded ? 6.0 : 8.5;
    this.states.pulse_break.name = u.finalUpgrade
      ? 'Pulse Break III'
      : u.pulseBreakUpgraded
        ? 'Pulse Break II'
        : 'Pulse Break';

    this.states.mindflare.maxCooldown = u.finalUpgrade ? 5.8 : u.mindflareMastered ? 7.5 : 10.0;
    this.states.mindflare.name = u.finalUpgrade
      ? 'Mindflare III'
      : u.mindflareMastered
        ? 'Mindflare II'
        : 'Mindflare';

    this.states.memory_resist.maxCooldown = u.finalUpgrade ? 8.5 : u.memoryResistAdvanced ? 10.5 : 14.0;
    this.states.memory_resist.name = u.finalUpgrade
      ? 'Memory Resist III'
      : u.memoryResistAdvanced
        ? 'Memory Resist II'
        : 'Memory Resist';
  }

  public isEchoUpgraded(): boolean {
    return this.echoUpgraded;
  }

  public resetCooldowns(): void {
    (Object.keys(this.states) as AbilityId[]).forEach((k) => {
      this.states[k].cooldown = 0;
    });
  }

  public isResistActive(): boolean {
    return this.states.memory_resist.activeTimer > 0;
  }

  public isEchoActive(): boolean {
    return this.states.echo_sense.activeTimer > 0;
  }

  public trigger(id: AbilityId, origin: THREE.Vector3): boolean {
    const ab = this.states[id];
    if (!ab.unlocked || ab.cooldown > 0) return false;

    ab.cooldown = ab.maxCooldown;

    if (id === 'echo_sense') {
      ab.activeTimer = this.finalAscended ? 10.5 : this.echoUpgraded ? 8.5 : 5.0;
      this.spawnRing(origin, 0x5be3f0, this.finalAscended ? 36 : this.echoUpgraded ? 30 : 20, 1.35);
      this.spawnRing(origin, 0xf2cf7e, this.finalAscended ? 22 : this.echoUpgraded ? 18 : 12, 1.0);
    } else if (id === 'pulse_break') {
      ab.activeTimer = 0.5;
      this.spawnRing(origin, 0xff9e4f, this.finalAscended ? 14.5 : this.pulseUpgraded ? 12 : 8.5, 0.52);
      this.flashLight.color.set(0xffb466);
      this.flashLight.position.set(origin.x, origin.y + 1.2, origin.z);
      this.flashLight.intensity = this.finalAscended ? 16 : 12;
      this.flashTimer = 0.45;
    } else if (id === 'mindflare') {
      ab.activeTimer = 0.6;
      this.spawnRing(origin, 0xfff5d1, this.finalAscended ? 18 : 14, 0.42);
      this.flashLight.color.set(0xfff9e6);
      this.flashLight.position.set(origin.x, origin.y + 1.5, origin.z);
      this.flashLight.intensity = this.finalAscended ? 28 : 22;
      this.flashTimer = 0.55;
    } else if (id === 'memory_resist') {
      ab.activeTimer = this.finalAscended ? 11.0 : this.resistAdvanced ? 9.0 : 6.0;
      this.spawnRing(origin, 0xd49eff, this.finalAscended ? 4.2 : 3.2, 0.65);
      this.shieldRing.visible = true;
    }

    return true;
  }

  public update(dt: number, elapsed: number, playerPos: THREE.Vector3): void {
    (Object.keys(this.states) as AbilityId[]).forEach((k) => {
      const ab = this.states[k];
      if (ab.cooldown > 0) ab.cooldown = Math.max(0, ab.cooldown - dt);
      if (ab.activeTimer > 0) ab.activeTimer = Math.max(0, ab.activeTimer - dt);
    });

    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      this.flashLight.intensity = this.flashTimer * 36;
    } else {
      this.flashLight.intensity = 0;
    }

    if (this.states.memory_resist.activeTimer > 0) {
      this.shieldRing.visible = true;
      this.shieldRing.position.set(playerPos.x, playerPos.y + 1.0 + Math.sin(elapsed * 4) * 0.14, playerPos.z);
      this.shieldRing.rotation.z += dt * 1.8;
    } else {
      this.shieldRing.visible = false;
    }

    // Animate & clean up expanding rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      const t = r.age / r.duration;
      if (t >= 1) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
      } else {
        const s = 0.4 + t * r.maxScale;
        r.mesh.scale.set(s, s, 1);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.78;
      }
    }
  }

  public getList(): AbilityState[] {
    return [
      this.states.echo_sense,
      this.states.pulse_break,
      this.states.mindflare,
      this.states.memory_resist
    ];
  }

  public dispose(): void {
    this.rings.forEach((r) => {
      this.scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      (r.mesh.material as THREE.Material).dispose();
    });
    this.rings = [];
    this.scene.remove(this.flashLight);
    this.scene.remove(this.shieldRing);
  }

  private spawnRing(origin: THREE.Vector3, color: number, maxScale: number, duration: number): void {
    const geo = new THREE.RingGeometry(0.85, 1.0, 40);
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, origin.y + 0.16, origin.z);
    this.scene.add(mesh);
    this.rings.push({ mesh, age: 0, duration, maxScale });
  }
}
