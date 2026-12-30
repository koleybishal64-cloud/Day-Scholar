import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import { NpcActor } from '../entities/NpcActor';
import type { Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface TheatreCallbacks {
  onInspectFakePuppet: () => void;
  onInspectRealMemory: () => void;
  onCutString: (index: number) => void;
  onOpenStageConsole: () => void;
  onInspectSecretLedger: () => void;
  onInspectSecretScript: () => void;
  onDestroyWinch: (index: number) => void;
  onPatrolHit: () => void;
  onExitTheatre: () => void;
}

interface PuppetPatrol {
  npc: NpcActor;
  pos: THREE.Vector3;
  minX: number;
  maxX: number;
  dir: number;
  stunTimer: number;
  hitCooldown: number;
}

interface MovingFlat {
  mesh: THREE.Mesh;
  baseX: number;
  z: number;
  amp: number;
  speed: number;
  phase: number;
}

interface MemoryOrb {
  mesh: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
  basePos: THREE.Vector3;
}

export class TheatreScene {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;
  private readonly collision: CollisionWorld;
  private readonly textures: TextureLibrary;
  private readonly interactables: Interactable[] = [];
  private readonly lights: THREE.Light[] = [];
  private readonly stringMeshes: THREE.Mesh[] = [];
  private readonly stringInteracts: Interactable[] = [];
  private readonly patrols: PuppetPatrol[] = [];
  private readonly movingFlats: MovingFlat[] = [];
  private readonly winchMeshes: THREE.Mesh[] = [];
  private readonly winchLights: THREE.PointLight[] = [];
  private readonly winchInteracts: Interactable[] = [];
  private readonly orbs: MemoryOrb[] = [];
  private readonly stagePuppets: NpcActor[] = [];

  private sunLight!: THREE.DirectionalLight;
  private fog: THREE.FogExp2;
  private realMemoryLight!: THREE.PointLight;
  private mainCurtain!: THREE.Mesh;
  private consoleInteract!: Interactable;
  private exitInteract!: Interactable;
  private lonePuppet!: NpcActor;

  private cutStrings = new Set<number>();
  private bossFightActive = false;
  private stageMoving = false;
  private patrolHitCb: () => void;

  constructor(
    scene: THREE.Scene,
    collision: CollisionWorld,
    callbacks: TheatreCallbacks,
    state: {
      cutStrings: number[];
      stagePuzzleSolved: boolean;
      bossDefeated: boolean;
    }
  ) {
    this.scene = scene;
    this.collision = collision;
    this.textures = createTextureLibrary();
    this.patrolHitCb = callbacks.onPatrolHit;
    state.cutStrings.forEach((n) => this.cutStrings.add(n));
    collision.clear();

    this.fog = new THREE.FogExp2(0x14090d, 0.032);
    this.scene.fog = this.fog;
    this.scene.background = this.fog.color.clone();

    const hemi = new THREE.HemisphereLight(0x7c4855, 0x181014, 0.68);
    this.scene.add(hemi);
    this.lights.push(hemi);

    this.sunLight = new THREE.DirectionalLight(0xffb8a8, 0.55);
    this.sunLight.position.set(6, 14, 10);
    this.scene.add(this.sunLight);
    this.lights.push(this.sunLight);

    // Dramatic crimson, amber & violet theatre spotlights
    [
      [0, 6.2, 6.5, 0xd87c68, 6.5],
      [-6.5, 6.0, -5.5, 0xff5a68, 6.5],
      [0, 6.2, -5.5, 0xf2c26b, 7.5],
      [6.5, 6.0, -5.5, 0x9b7cff, 6.5],
      [0, 5.2, -13.5, 0xd85858, 6.2]
    ].forEach(([lx, ly, lz, color, inten]) => {
      const pl = new THREE.PointLight(color, inten, 16, 1.5);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
      this.lights.push(pl);
    });

    const carpetMat = new THREE.MeshStandardMaterial({ color: 0x451620, roughness: 0.92 });
    const stageWoodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.68 });
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.plasterCream,
      color: 0x3b2c32,
      roughness: 0.92
    });
    const velvetMat = new THREE.MeshStandardMaterial({ color: 0x6b1424, roughness: 0.94 });
    const stringMat = new THREE.MeshStandardMaterial({
      color: 0xff3b4a,
      emissive: 0xd42234,
      emissiveIntensity: 1.5
    });

    // Full theatre floor & ceiling (28m x 32m, z = -16..16)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.3, 32.5), carpetMat);
    floor.position.set(0, -0.15, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    const ceil = new THREE.Mesh(
      new THREE.BoxGeometry(28.5, 0.3, 32.5),
      new THREE.MeshStandardMaterial({ color: 0x110b0e, roughness: 0.96 })
    );
    ceil.position.set(0, 7.2, 0);
    this.group.add(ceil);

    // Outer walls
    this.addWall('th_n', 0, -16.0, 28.5, 7.4, 0.5, wallMat);
    this.addWall('th_s', 0, 16.0, 28.5, 7.4, 0.5, wallMat);
    this.addWall('th_w', -14.0, 0, 0.5, 7.4, 32.5, wallMat);
    this.addWall('th_e', 14.0, 0, 0.5, 7.4, 32.5, wallMat);

    // Backstage divider wall (z = -10.8) with open Left Wing (-13..-8) & Right Wing (8..13) passages!
    this.addWall('th_back_mid', 0, -10.8, 15.2, 7.0, 0.4, velvetMat);

    // --- RAISED WOODEN MAIN STAGE (z = -10.4..-2.2, walkable height 0.50) ---
    const stage = new THREE.Mesh(new THREE.BoxGeometry(24, 0.5, 8.4), stageWoodMat);
    stage.position.set(0, 0.25, -6.3);
    stage.receiveShadow = true;
    this.group.add(stage);
    this.collision.addBox('th_stage', 0, 0.25, -6.3, 24, 0.5, 8.4, {
      isWalkableTop: true,
      blocksCamera: false,
      surface: 'wood'
    });

    // Front center stage steps
    const step = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.25, 0.9), stageWoodMat);
    step.position.set(0, 0.125, -1.7);
    this.group.add(step);
    this.collision.addBox('th_stage_step', 0, 0.125, -1.7, 6.5, 0.25, 0.9, {
      isWalkableTop: true,
      blocksCamera: false,
      surface: 'wood'
    });

    // Proscenium Curtain Frame + Drop Curtain
    [-11.5, 11.5].forEach((cx) => {
      const c = new THREE.Mesh(new THREE.BoxGeometry(2.6, 6.8, 1.2), velvetMat);
      c.position.set(cx, 3.6, -2.5);
      this.group.add(c);
    });
    this.mainCurtain = new THREE.Mesh(new THREE.BoxGeometry(19.5, 6.4, 0.24), velvetMat);
    this.mainCurtain.position.set(0, state.stagePuzzleSolved || state.bossDefeated ? 7.8 : 3.7, -9.8);
    this.group.add(this.mainCurtain);

    // Theatre seating benches in audience floor (left & right blocks leaving wide central aisle)
    [-7.6, 7.6].forEach((sx, si) => {
      [2.2, 5.4, 8.6].forEach((sz, ri) => {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.85, 0.9), velvetMat);
        bench.position.set(sx, 0.42, sz);
        this.group.add(bench);
        this.collision.addBox(`th_seat_${si}_${ri}`, sx, 0.45, sz, 4.7, 0.95, 1.0);
      });
    });

    // --- 3 SPOTLIGHT PUPPETS: IDENTIFY REAL VS FAKE FRIENDS ---
    // Fake Puppet Kunal (Left Stage)
    this.addStagePuppet(-5.8, 0.5, -5.0, 0x3b6e52, false, 'Inspect Wooden Puppet (Kunal?)', callbacks.onInspectFakePuppet);
    // Fake Puppet Shetal (Right Stage)
    this.addStagePuppet(5.8, 0.5, -5.0, 0x8f3f4f, true, 'Inspect Wooden Puppet (Shetal?)', callbacks.onInspectFakePuppet);
    // TRUE Kunal Memory Echo (Center Stage — warm aura + revealed cleanly!)
    this.addStagePuppet(0, 0.5, -5.0, 0x4ca878, false, 'Speak with Glowing Kunal Memory', callbacks.onInspectRealMemory, true);

    this.realMemoryLight = new THREE.PointLight(0x72f0b8, 5.5, 8, 1.4);
    this.realMemoryLight.position.set(0, 2.2, -5.0);
    this.scene.add(this.realMemoryLight);
    this.lights.push(this.realMemoryLight);

    // --- BACKSTAGE PUPPET WORKSHOP: 3 CRIMSON STRINGS TO CUT + 2 SECRETS + 2 PUPPET PATROLS ---
    [
      { idx: 0, x: -9.8, z: -14.2, label: 'Cut Crimson Puppet String I' },
      { idx: 1, x: 0, z: -14.6, label: 'Cut Crimson Puppet String II' },
      { idx: 2, x: 9.8, z: -14.2, label: 'Cut Crimson Puppet String III' }
    ].forEach((s) => {
      const alreadyCut = this.cutStrings.has(s.idx) || state.bossDefeated;
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 7.0, 8), stringMat);
      cable.position.set(s.x, 3.5, s.z);
      cable.visible = !alreadyCut;
      this.group.add(cable);
      this.stringMeshes.push(cable);

      const inter: Interactable = {
        id: `th_string_${s.idx}`,
        label: s.label,
        position: { x: s.x, y: 1.2, z: s.z + 0.8 },
        radius: 2.6,
        enabled: !alreadyCut,
        onInteract: () => {
          this.cutStrings.add(s.idx);
          cable.visible = false;
          inter.enabled = false;
          callbacks.onCutString(s.idx);
        }
      };
      this.stringInteracts.push(inter);
      this.interactables.push(inter);
    });

    // Secret #1: Puppet Carver's Ledger (West Backstage bench)
    const benchW = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.88, 1.0), stageWoodMat);
    benchW.position.set(-5.2, 0.44, -14.8);
    this.group.add(benchW);
    this.collision.addBox('th_bench_w', -5.2, 0.45, -14.8, 2.5, 0.95, 1.1);
    this.interactables.push({
      id: 'th_secret_ledger',
      label: 'Read Puppet Carver’s Ledger [Secret]',
      position: { x: -5.2, y: 1.0, z: -13.9 },
      radius: 2.3,
      enabled: true,
      onInteract: callbacks.onInspectSecretLedger
    });

    // Secret #2: Torn Final Act Script (East Backstage bench)
    const benchE = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.88, 1.0), stageWoodMat);
    benchE.position.set(5.2, 0.44, -14.8);
    this.group.add(benchE);
    this.collision.addBox('th_bench_e', 5.2, 0.45, -14.8, 2.5, 0.95, 1.1);
    this.interactables.push({
      id: 'th_secret_script',
      label: 'Read Torn Script — Final Act [Secret]',
      position: { x: 5.2, y: 1.0, z: -13.9 },
      radius: 2.3,
      enabled: true,
      onInteract: callbacks.onInspectSecretScript
    });

    // 2 Roaming Wooden Puppet Patrols stalking backstage during exploration
    if (!state.bossDefeated && !state.stagePuzzleSolved) {
      this.spawnPuppetPatrol(-6.0, -12.6, -12.0, -1.2, 1);
      this.spawnPuppetPatrol(6.0, -12.6, 1.2, 12.0, -1);
    }

    // --- WEST STAGE CONTROL BOOTH (Lighting Sequence Puzzle) ---
    const booth = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.35, 2.2),
      new THREE.MeshStandardMaterial({
        color: 0x262028,
        emissive: 0xd15a6a,
        emissiveIntensity: 0.65
      })
    );
    booth.position.set(-12.6, 0.68, 4.2);
    this.group.add(booth);
    this.collision.addBox('th_booth', -12.6, 0.7, 4.2, 1.6, 1.5, 2.4);

    this.consoleInteract = {
      id: 'th_stage_console',
      label: 'Operate Stage Control Board (Puzzle)',
      position: { x: -11.4, y: 1.2, z: 4.2 },
      radius: 2.8,
      enabled: !state.stagePuzzleSolved && !state.bossDefeated,
      onInteract: callbacks.onOpenStageConsole
    };
    this.interactables.push(this.consoleInteract);

    // --- MOVING STAGE FLATS (Slide rhythmically during Boss Fight!) ---
    [
      { baseX: -5.5, z: -3.4, amp: 3.4, speed: 1.15, phase: 0 },
      { baseX: 5.5, z: -7.8, amp: 3.4, speed: 1.35, phase: Math.PI }
    ].forEach((f) => {
      const flat = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 3.2, 0.25),
        new THREE.MeshStandardMaterial({ color: 0x4b2a32, roughness: 0.85 })
      );
      flat.position.set(f.baseX, 2.1, f.z);
      flat.visible = false;
      this.group.add(flat);
      this.movingFlats.push({ mesh: flat, ...f });
    });

    // --- 2 STAGE WINCH CONTROL MECHANISMS (Weakness nodes during Boss Fight!) ---
    [
      [-9.8, 1.4, -6.2],
      [9.8, 1.4, -6.2]
    ].forEach(([wx, wy, wz], idx) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 1.1, 0.65),
        new THREE.MeshStandardMaterial({
          color: 0xf4c868,
          emissive: 0xf4c868,
          emissiveIntensity: 1.6
        })
      );
      m.position.set(wx, wy, wz);
      m.visible = false;
      this.group.add(m);
      this.winchMeshes.push(m);

      const wl = new THREE.PointLight(0xf4c868, 0, 10, 1.4);
      wl.position.set(wx, wy + 0.8, wz);
      this.scene.add(wl);
      this.winchLights.push(wl);
      this.lights.push(wl);

      const inter: Interactable = {
        id: `th_winch_${idx}`,
        label: 'Destroy Stage Winch (Expose Puppet Master!)',
        position: { x: wx < 0 ? wx + 1.0 : wx - 1.0, y: 1.2, z: wz },
        radius: 2.8,
        enabled: false,
        onInteract: () => callbacks.onDestroyWinch(idx)
      };
      this.winchInteracts.push(inter);
      this.interactables.push(inter);
    });

    // Lone Puppet that stays moving after Boss 4's defeat ("You are not holding the strings either.")
    this.lonePuppet = new NpcActor({
      name: 'LonePuppet',
      x: 0,
      y: 0.5,
      z: -6.2,
      yaw: 0,
      skinColor: 0xb68d68,
      topColor: 0x3b6e52,
      bottomColor: 0x252c36
    });
    this.lonePuppet.group.visible = state.bossDefeated;
    this.group.add(this.lonePuppet.group);

    // 4 Memory Orbs during Boss Fight
    [
      new THREE.Vector3(-4.2, 1.15, 3.8),
      new THREE.Vector3(4.2, 1.15, 3.8),
      new THREE.Vector3(-8.4, 1.65, -4.2),
      new THREE.Vector3(8.4, 1.65, -4.2)
    ].forEach((bp) => {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 1),
        new THREE.MeshBasicMaterial({ color: 0xf4cf76 })
      );
      m.position.copy(bp);
      m.visible = false;
      this.group.add(m);
      this.orbs.push({ mesh: m, active: false, respawnTimer: 0, basePos: bp });
    });

    // South Lobby Exit Door
    const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.4, 0.16), stageWoodMat);
    exitDoor.position.set(0, 1.7, 15.72);
    this.group.add(exitDoor);
    this.exitInteract = {
      id: 'th_exit_door',
      label: 'Return to Sanctum of Seven Doors',
      position: { x: 0, y: 1.2, z: 14.8 },
      radius: 2.7,
      enabled: true,
      onInteract: callbacks.onExitTheatre
    };
    this.interactables.push(this.exitInteract);

    scene.add(this.group);
  }

  public allStringsCut(): boolean {
    return this.cutStrings.size >= 3;
  }

  public getCutCount(): number {
    return this.cutStrings.size;
  }

  public setBossFightMode(active: boolean): void {
    this.bossFightActive = active;
    this.stageMoving = active;
    this.consoleInteract.enabled = !active;
    this.exitInteract.enabled = !active;
    this.patrols.forEach((p) => {
      p.npc.group.visible = false;
    });
    this.movingFlats.forEach((f) => {
      f.mesh.visible = active;
    });
    this.orbs.forEach((o) => {
      o.active = active;
      o.respawnTimer = 0;
      o.mesh.visible = active;
    });
    if (!active) {
      this.setWinchesActive(false);
    }
  }

  public raiseCurtain(): void {
    this.mainCurtain.position.y = 8.0;
  }

  public showLoneEndingPuppet(visible: boolean): void {
    this.lonePuppet.group.visible = visible;
  }

  public setWinchesActive(active: boolean): void {
    this.winchMeshes.forEach((m, i) => {
      m.visible = active;
      this.winchLights[i].intensity = active ? 7.5 : 0;
      this.winchInteracts[i].enabled = active;
    });
  }

  public disableWinch(idx: number): void {
    if (this.winchMeshes[idx]) this.winchMeshes[idx].visible = false;
    if (this.winchLights[idx]) this.winchLights[idx].intensity = 0;
    if (this.winchInteracts[idx]) this.winchInteracts[idx].enabled = false;
  }

  public stunPatrols(origin: THREE.Vector3, radius: number): boolean {
    let hit = false;
    this.patrols.forEach((p) => {
      if (!p.npc.group.visible) return;
      if (Math.hypot(p.pos.x - origin.x, p.pos.z - origin.z) <= radius) {
        p.stunTimer = 6.0;
        hit = true;
      }
    });
    return hit;
  }

  public checkOrbPickup(playerPos: THREE.Vector3): boolean {
    if (!this.bossFightActive) return false;
    let picked = false;
    for (const o of this.orbs) {
      if (!o.active) continue;
      if (Math.hypot(playerPos.x - o.basePos.x, playerPos.z - o.basePos.z) < 1.4) {
        o.active = false;
        o.respawnTimer = 11.0;
        o.mesh.visible = false;
        picked = true;
      }
    }
    return picked;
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
    this.stagePuppets.forEach((p) => p.update(dt, elapsed, playerPos));
    if (this.lonePuppet.group.visible) {
      this.lonePuppet.update(dt, elapsed, playerPos);
    }

    // Moving stage flats slide like a haunted theatre performance!
    if (this.stageMoving) {
      this.movingFlats.forEach((f) => {
        f.mesh.position.x = f.baseX + Math.sin(elapsed * f.speed + f.phase) * f.amp;
      });
    }

    // Backstage Puppet Patrols
    if (!this.bossFightActive && playerPos) {
      this.patrols.forEach((p) => {
        if (!p.npc.group.visible) return;
        p.hitCooldown = Math.max(0, p.hitCooldown - dt);
        if (p.stunTimer > 0) {
          p.stunTimer -= dt;
          return;
        }
        p.pos.x += p.dir * 2.6 * dt;
        if (p.pos.x > p.maxX) p.dir = -1;
        if (p.pos.x < p.minX) p.dir = 1;
        p.npc.group.position.copy(p.pos);
        p.npc.group.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        p.npc.update(dt, elapsed);

        if (Math.hypot(playerPos.x - p.pos.x, playerPos.z - p.pos.z) < 1.35 && p.hitCooldown <= 0) {
          p.hitCooldown = 1.9;
          this.patrolHitCb();
        }
      });
    }

    if (this.bossFightActive) {
      for (const o of this.orbs) {
        if (o.active) {
          o.mesh.rotation.y += dt * 2.4;
          o.mesh.position.y = o.basePos.y + Math.sin(elapsed * 3 + o.basePos.x) * 0.14;
        } else {
          o.respawnTimer -= dt;
          if (o.respawnTimer <= 0) {
            o.active = true;
            o.mesh.visible = true;
          }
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

  private addWall(
    id: string,
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material
  ): void {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, h * 0.5, z);
    this.group.add(m);
    this.collision.addBox(id, x, h * 0.5, z, w, h, d);
  }

  private addStagePuppet(
    x: number,
    y: number,
    z: number,
    topColor: number,
    hairLong: boolean,
    label: string,
    onInteract: () => void,
    isReal = false
  ): void {
    const npc = new NpcActor({
      name: label,
      x,
      y,
      z,
      yaw: 0,
      skinColor: isReal ? 0xdcb494 : 0xa8825e,
      topColor,
      bottomColor: 0x242830,
      hairLong,
      showMarker: isReal
    });
    // Add thin red strings rising to rafters for wooden puppets (NOT for real memory!)
    if (!isReal) {
      const strMat = new THREE.MeshBasicMaterial({ color: 0xd82838 });
      [-0.28, 0.28].forEach((sx) => {
        const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 6.2, 4), strMat);
        wire.position.set(sx, 4.2, 0);
        npc.group.add(wire);
      });
    }
    this.group.add(npc.group);
    this.stagePuppets.push(npc);

    this.interactables.push({
      id: isReal ? 'th_real_memory' : `th_fake_${x}`,
      label,
      position: { x, y: y + 0.8, z: z + 0.6 },
      radius: 2.5,
      enabled: true,
      onInteract
    });
  }

  private spawnPuppetPatrol(x: number, z: number, minX: number, maxX: number, dir: number): void {
    const npc = new NpcActor({
      name: 'PuppetPatrol',
      x,
      z,
      yaw: Math.PI / 2,
      skinColor: 0x9c7450,
      topColor: 0x5c242c,
      bottomColor: 0x1e1c20
    });
    this.group.add(npc.group);
    this.patrols.push({
      npc,
      pos: new THREE.Vector3(x, 0, z),
      minX,
      maxX,
      dir,
      stunTimer: 0,
      hitCooldown: 0
    });
  }
}
