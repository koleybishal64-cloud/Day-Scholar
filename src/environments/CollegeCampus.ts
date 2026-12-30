import * as THREE from 'three';
import type { CollisionWorld } from '../core/CollisionWorld';
import { disposeObject3D } from '../core/disposeUtils';
import {
  createFluorescentFixture,
  createOverheadPipeRun,
  createSwitchboardProp,
  createVolumetricCone,
  createWetPuddle
} from '../core/GraphicsPipeline';
import { createWetReflectiveFloorMaterial, updateWetFloorUniforms } from '../core/ReflectiveFloorShader';
import { createRealisticWaterMaterial } from '../core/WaterShader';
import { NpcActor } from '../entities/NpcActor';
import type { AtmosphereMode, HidingSpot, Interactable } from '../types';
import { createTextureLibrary, type TextureLibrary } from './textures';

export interface CampusCallbacks {
  onInteractNoticeBoard: () => void;
  onInteractBlackboard: () => void;
  onInteractCanteen: () => void;
  onInteractPond: () => void;
  onInteractWatchman: () => void;
  onTalkKunalIshan: () => void;
  onTalkShetal: () => void;
  onTalkProfessor: () => void;
  onToggleAtmosphere: () => void;
  onDoorToggle: (isOpen: boolean) => void;
  onPickupGateKey: () => void;
  onInteractGate: () => void;
  onToggleHide: (spot: HidingSpot) => void;
  onTalkAriaCampus: () => void;
  onEnterLibrary: () => void;
  onActivatePondRitual: () => void;
  onEnterAuditorium: () => void;
}

interface FlickerLight {
  light: THREE.PointLight;
  baseIntensity: number;
  bulbMat: THREE.MeshStandardMaterial;
  baseColor: number;
  phase: number;
  isHorrorOnly?: boolean;
}

export class CollegeCampus {
  public readonly group = new THREE.Group();
  private readonly textures: TextureLibrary;
  private readonly collision: CollisionWorld;
  private readonly scene: THREE.Scene;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;
  private skyDome!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;

  private flickerLights: FlickerLight[] = [];
  private lampBulbMats: THREE.MeshStandardMaterial[] = [];
  private upperWindowMats: THREE.MeshStandardMaterial[] = [];
  private ceilingFans: THREE.Group[] = [];
  private pondMat!: THREE.ShaderMaterial;
  private rainPoints!: THREE.Points;
  private wetPuddles: THREE.Mesh[] = [];
  private lampCones: THREE.Mesh[] = [];
  private classroomDoorPivot!: THREE.Group;
  private classroomDoorOpen = false;
  private doorTargetAngle = 0;
  private atmosphere: AtmosphereMode = 'day';
  private interactables: Interactable[] = [];
  private moonMesh!: THREE.Mesh;
  private moonHalo!: THREE.Mesh;
  private signMat!: THREE.MeshStandardMaterial;
  private blackboardMat!: THREE.MeshStandardMaterial;
  private wetRoadMat!: THREE.ShaderMaterial;
  private wetCorridorMat!: THREE.ShaderMaterial;
  private corridorRedLight!: THREE.PointLight;
  private classroomGodRays: THREE.Mesh[] = [];
  private clockMinuteHand!: THREE.Mesh;
  private clockHourHand!: THREE.Mesh;
  private markerMeshes: THREE.Mesh[] = [];
  private npcs: NpcActor[] = [];
  private npcGroup = new THREE.Group();
  private npcInteractables: Interactable[] = [];
  private questNpcRefs: Record<string, NpcActor> = {};
  private gateLeaves: THREE.Group[] = [];
  private gateLocked = false;
  private gateChainMesh!: THREE.Mesh;
  private gateKeyMesh!: THREE.Mesh;
  private gateKeyMarker!: THREE.Mesh;
  private gateKeyInteractable!: Interactable;
  private gateInteractable!: Interactable;
  private horrorParticles!: THREE.Points;
  private hidingSpots: HidingSpot[] = [];
  private ariaCampus!: NpcActor;
  private ariaCampusInteract!: Interactable;
  private libraryDoorInteract!: Interactable;
  private libraryDoorMarker!: THREE.Mesh;
  private ritualRing!: THREE.Mesh;
  private ritualLight!: THREE.PointLight;
  private ritualInteract!: Interactable;
  private pondInteract!: Interactable;
  private auditoriumDoorMarker!: THREE.Mesh;
  private auditoriumDoorInteract!: Interactable;

  constructor(scene: THREE.Scene, collision: CollisionWorld, callbacks: CampusCallbacks) {
    this.scene = scene;
    this.collision = collision;
    this.textures = createTextureLibrary();
    collision.clear();

    this.buildSkyAndLighting();
    this.buildGroundAndRoad();
    this.buildBoundaryAndGate(callbacks.onInteractGate);
    this.buildWatchmanCabin(callbacks.onInteractWatchman);
    this.buildCourtyardProps(callbacks.onInteractNoticeBoard);
    this.buildAcademicBlock(
      callbacks.onInteractBlackboard,
      callbacks.onToggleAtmosphere,
      callbacks.onDoorToggle,
      callbacks.onPickupGateKey
    );
    this.buildCanteenPavilion(callbacks.onInteractCanteen);
    this.buildCollegePond(callbacks.onInteractPond);
    this.buildTrees();
    this.buildHidingSpots(callbacks.onToggleHide);
    this.buildHorrorParticles();
    this.buildCampusRealismDetails();
    this.buildPhase4Elements(callbacks);
    this.buildNpcs(callbacks);

    this.group.add(this.npcGroup);
    scene.add(this.group);
    this.applyAtmosphere('day');
  }

  public getInteractables(): Interactable[] {
    return this.interactables;
  }

  public getWetFloorMaterials(): THREE.ShaderMaterial[] {
    return [this.wetRoadMat, this.wetCorridorMat].filter(Boolean);
  }

  public setAtmosphere(mode: AtmosphereMode): void {
    this.atmosphere = mode;
    this.applyAtmosphere(mode);
  }

  public getAtmosphere(): AtmosphereMode {
    return this.atmosphere;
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
    // Animate classroom door smoothly
    this.doorTargetAngle = this.classroomDoorOpen ? -Math.PI * 0.52 : 0;
    if (this.classroomDoorPivot) {
      this.classroomDoorPivot.rotation.y = THREE.MathUtils.lerp(
        this.classroomDoorPivot.rotation.y,
        this.doorTargetAngle,
        Math.min(1, dt * 6.5)
      );
    }

    // Animate wrought-iron gate swinging shut when locked in horror mode
    this.gateLeaves.forEach((leaf, idx) => {
      const side = idx === 0 ? -1 : 1;
      const target = this.gateLocked ? 0 : side * -1.32;
      leaf.rotation.y = THREE.MathUtils.lerp(leaf.rotation.y, target, Math.min(1, dt * 5.0));
    });

    // Drift horror ash/fog motes
    if (this.horrorParticles && this.horrorParticles.visible) {
      this.horrorParticles.rotation.y += dt * 0.025;
      const attr = this.horrorParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) + dt * (0.28 + (i % 5) * 0.05);
        if (y > 9.5) y = 0.2;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }

    // Rotate classroom ceiling fans (wobble ominously in horror mode)
    const fanSpeed = this.atmosphere === 'horror' ? 0.65 : this.atmosphere === 'dusk' ? 1.8 : 3.2;
    this.ceilingFans.forEach((fan, idx) => {
      fan.rotation.y += dt * (fanSpeed + idx * 0.12);
      if (this.atmosphere === 'horror') {
        fan.rotation.z = Math.sin(elapsed * 2.4 + idx) * 0.04;
      } else {
        fan.rotation.z = THREE.MathUtils.lerp(fan.rotation.z, 0, dt * 4);
      }
    });

    // Animate GLSL Pond Water Shader (waves, Fresnel, Dev proximity ripples, ritual distortion)
    if (this.pondMat) {
      this.pondMat.uniforms.uTime.value = elapsed;
      if (playerPos) {
        this.pondMat.uniforms.uPlayerPos.value.copy(playerPos);
      }
      this.pondMat.uniforms.uRitualIntensity.value = this.ritualRing?.visible ? 1.0 : this.atmosphere === 'horror' ? 0.22 : 0.0;
    }

    // Animate rain-slick wet asphalt road & wet CSE corridor mirror reflections!
    if (this.wetRoadMat) {
      updateWetFloorUniforms(this.wetRoadMat, elapsed);
    }
    if (this.wetCorridorMat) {
      updateWetFloorUniforms(this.wetCorridorMat, elapsed);
    }
    if (this.corridorRedLight) {
      this.corridorRedLight.intensity =
        this.atmosphere === 'horror'
          ? 9.5 + Math.sin(elapsed * 5.2) * 2.2
          : this.atmosphere === 'dusk'
            ? 3.2
            : 0;
    }

    // Animate Horror Night rain curtains
    if (this.rainPoints && this.rainPoints.visible) {
      const attr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - dt * 15.5;
        if (y < 0.1) y = 13.5;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }

    // Flicker corridor & courtyard lights in dusk / horror
    this.flickerLights.forEach((fl, i) => {
      if (this.atmosphere === 'day') {
        fl.light.intensity = 0;
        fl.bulbMat.emissiveIntensity = 0.05;
      } else if (this.atmosphere === 'dusk') {
        fl.light.intensity = fl.baseIntensity * 0.8;
        fl.bulbMat.emissiveIntensity = 0.9;
      } else {
        // Eerie intermittent flicker
        const wave = Math.sin(elapsed * (9 + i * 2.3) + fl.phase) * Math.sin(elapsed * 2.1 + fl.phase * 1.7);
        const drop = wave > 0.72 ? 0.15 : 1.0;
        const factor = fl.isHorrorOnly ? 1.15 : 0.95;
        fl.light.intensity = fl.baseIntensity * factor * drop;
        fl.bulbMat.emissiveIntensity = drop < 0.5 ? 0.15 : 1.4;
      }
    });

    // Subtle clock movement (stuck near 6:30 PM during horror!)
    if (this.clockHourHand && this.clockMinuteHand) {
      if (this.atmosphere === 'horror') {
        this.clockHourHand.rotation.z = -Math.PI * 1.08;
        this.clockMinuteHand.rotation.z = Math.PI + Math.sin(elapsed * 8) * 0.02;
      } else if (this.atmosphere === 'dusk') {
        this.clockHourHand.rotation.z = -Math.PI * 0.98;
        this.clockMinuteHand.rotation.z = -Math.PI * 0.6;
      } else {
        this.clockHourHand.rotation.z = -Math.PI * 0.66;
        this.clockMinuteHand.rotation.z = -elapsed * 0.03;
      }
    }

    // Gentle hover bob on subtle golden interaction diamonds
    this.markerMeshes.forEach((m, i) => {
      m.rotation.y += dt * 1.4;
      m.position.y = (m.userData.baseY as number) + Math.sin(elapsed * 2.6 + i) * 0.08;
    });

    // Update living NPCs when present
    if (this.npcGroup.visible) {
      this.npcs.forEach((npc) => npc.update(dt, elapsed, playerPos));
    }
    if (this.ariaCampus?.group.visible) {
      this.ariaCampus.update(dt, elapsed, playerPos);
    }
    if (this.ritualRing?.visible) {
      this.ritualRing.rotation.z += dt * 0.65;
      this.ritualLight.intensity = 6.5 + Math.sin(elapsed * 3.5) * 1.8;
    }
  }

  public setPhase4State(
    showAria: boolean,
    showLibraryEntry: boolean,
    showPondRitual: boolean,
    showAuditoriumEntry = false
  ): void {
    if (this.ariaCampus) this.ariaCampus.group.visible = showAria;
    if (this.ariaCampusInteract) this.ariaCampusInteract.enabled = showAria;
    if (this.libraryDoorInteract) this.libraryDoorInteract.enabled = showLibraryEntry;
    if (this.libraryDoorMarker) this.libraryDoorMarker.visible = showLibraryEntry;
    if (this.ritualRing) this.ritualRing.visible = showPondRitual;
    if (this.ritualLight) this.ritualLight.intensity = showPondRitual ? 7.0 : 0;
    if (this.ritualInteract) this.ritualInteract.enabled = showPondRitual;
    if (this.pondInteract) this.pondInteract.enabled = !showPondRitual;
    if (this.auditoriumDoorMarker) this.auditoriumDoorMarker.visible = showAuditoriumEntry;
    if (this.auditoriumDoorInteract) this.auditoriumDoorInteract.enabled = showAuditoriumEntry;
  }

  public setQuestMarker(id: string, visible: boolean): void {
    this.questNpcRefs[id]?.setMarkerVisible(visible);
  }

  public setGateLocked(locked: boolean): void {
    this.gateLocked = locked;
    this.collision.setBoxEnabled('gate_lock_col', locked);
    if (this.gateChainMesh) this.gateChainMesh.visible = locked;
    if (this.gateInteractable) this.gateInteractable.enabled = locked;
  }

  public setGateKeyVisible(visible: boolean): void {
    if (this.gateKeyMesh) this.gateKeyMesh.visible = visible;
    if (this.gateKeyMarker) this.gateKeyMarker.visible = visible;
    if (this.gateKeyInteractable) this.gateKeyInteractable.enabled = visible;
  }

  public getHidingSpots(): HidingSpot[] {
    return this.hidingSpots;
  }

  public dispose(): void {
    this.scene.remove(this.sunLight);
    this.scene.remove(this.hemiLight);
    this.scene.remove(this.group);
    disposeObject3D(this.group);
    this.textures.dispose();
  }

  private buildHidingSpots(onToggleHide: (spot: HidingSpot) => void): void {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3a484c, roughness: 0.52, metalness: 0.55 });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.85 });
    const shrubMat = new THREE.MeshStandardMaterial({ color: 0x1e3322, roughness: 0.95 });

    const configs: Array<{
      spot: HidingSpot;
      mesh: THREE.Object3D;
      col: [number, number, number];
    }> = [
      {
        spot: {
          id: 'hide_almirah',
          label: 'Hide in Steel Almirah',
          position: { x: -5.2, y: 1.65, z: -14.1 },
          lookTarget: { x: -0.4, y: 1.4, z: -9.5 },
          exitPos: { x: -4.2, y: 0.42, z: -13.2 }
        },
        mesh: new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.35, 0.9), steelMat),
        col: [1.3, 2.4, 1.0]
      },
      {
        spot: {
          id: 'hide_watchman_locker',
          label: 'Hide Behind Cabin Locker',
          position: { x: -10.5, y: 1.35, z: 14.3 },
          lookTarget: { x: -2.0, y: 1.3, z: 12.2 },
          exitPos: { x: -9.4, y: 0, z: 13.7 }
        },
        mesh: new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.15, 0.95), woodMat),
        col: [1.25, 2.2, 1.05]
      },
      {
        spot: {
          id: 'hide_canteen_alcove',
          label: 'Hide in Canteen Storage',
          position: { x: 20.6, y: 1.35, z: 10.6 },
          lookTarget: { x: 11.5, y: 1.3, z: 9.0 },
          exitPos: { x: 19.3, y: 0.22, z: 10.2 }
        },
        mesh: new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 1.0), steelMat),
        col: [1.35, 2.25, 1.1]
      },
      {
        spot: {
          id: 'hide_pond_shrubs',
          label: 'Hide in Pond Shrubs',
          position: { x: -12.6, y: 1.15, z: 1.5 },
          lookTarget: { x: -4.0, y: 1.3, z: 3.5 },
          exitPos: { x: -11.4, y: 0, z: 2.3 }
        },
        mesh: new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 1), shrubMat),
        col: [1.6, 1.8, 1.6]
      }
    ];

    configs.forEach(({ spot, mesh, col }) => {
      mesh.position.set(spot.position.x, col[1] * 0.5 + (spot.id === 'hide_almirah' ? 0.42 : 0), spot.position.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.collision.addBox(
        spot.id,
        spot.position.x,
        col[1] * 0.5,
        spot.position.z,
        col[0],
        col[1],
        col[2],
        { blocksCamera: false }
      );
      this.hidingSpots.push(spot);

      this.interactables.push({
        id: spot.id,
        label: spot.label,
        position: { x: spot.exitPos.x, y: 1.0, z: spot.exitPos.z },
        radius: 2.5,
        enabled: true,
        onInteract: () => onToggleHide(spot)
      });
    });
  }

  private buildHorrorParticles(): void {
    const count = 180;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 56;
      positions[i * 3 + 1] = Math.random() * 9.0 + 0.3;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 44 + 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xaabcc0,
      size: 0.14,
      transparent: true,
      opacity: 0.48,
      depthWrite: false
    });
    this.horrorParticles = new THREE.Points(geo, mat);
    this.horrorParticles.visible = false;
    this.group.add(this.horrorParticles);
  }

  private buildPhase4Elements(callbacks: CampusCallbacks): void {
    // Aria appearing near the Academic Block veranda after Horror Gate unlocks
    this.ariaCampus = new NpcActor({
      name: 'Aria',
      x: -7.5,
      y: 0.42,
      z: -3.2,
      yaw: 0.55,
      skinColor: 0xeadcd2,
      hairColor: 0x1d1b28,
      hairLong: true,
      topColor: 0x3b4d6e,
      bottomColor: 0x1c202c,
      accentColor: 0xaadfff,
      showMarker: true
    });
    this.ariaCampus.group.visible = false;
    this.group.add(this.ariaCampus.group);

    this.ariaCampusInteract = {
      id: 'talk_aria_campus',
      label: 'Speak with Aria',
      position: { x: -7.5, y: 1.2, z: -3.2 },
      radius: 2.9,
      enabled: false,
      onInteract: callbacks.onTalkAriaCampus
    };
    this.interactables.push(this.ariaCampusInteract);

    // Restricted Library Wing Door marker on left veranda wall
    const libDoor = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.55, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x2a1f1c, roughness: 0.85 })
    );
    libDoor.position.set(-10.5, 1.7, -5.44);
    this.group.add(libDoor);

    this.libraryDoorMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: 0x72e6ff })
    );
    this.libraryDoorMarker.position.set(-10.5, 3.35, -5.15);
    this.libraryDoorMarker.userData.baseY = 3.35;
    this.libraryDoorMarker.visible = false;
    this.group.add(this.libraryDoorMarker);
    this.markerMeshes.push(this.libraryDoorMarker);

    this.libraryDoorInteract = {
      id: 'enter_library',
      label: 'Enter Restricted Library',
      position: { x: -10.5, y: 1.2, z: -4.9 },
      radius: 2.9,
      enabled: false,
      onInteract: callbacks.onEnterLibrary
    };
    this.interactables.push(this.libraryDoorInteract);

    // Glowing Pond Ritual Circle resting just above the dark pond surface
    this.ritualRing = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 2.15, 32),
      new THREE.MeshBasicMaterial({
        color: 0x6ae2ff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78
      })
    );
    this.ritualRing.rotation.x = -Math.PI / 2;
    this.ritualRing.position.set(-16.2, 0.36, 3.8);
    this.ritualRing.visible = false;
    this.group.add(this.ritualRing);

    this.ritualLight = new THREE.PointLight(0x6ae2ff, 0, 14, 1.5);
    this.ritualLight.position.set(-16.2, 1.4, 3.8);
    this.group.add(this.ritualLight);

    this.ritualInteract = {
      id: 'pond_ritual',
      label: 'Perform the Pond Ritual',
      position: { x: -13.1, y: 0.9, z: 3.8 },
      radius: 4.2,
      enabled: false,
      onInteract: callbacks.onActivatePondRitual
    };
    this.interactables.push(this.ritualInteract);

    // Auditorium Boss Arena Door on right veranda wall
    const audDoor = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 2.7, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x3b181c, roughness: 0.8 })
    );
    audDoor.position.set(10.5, 1.75, -5.44);
    this.group.add(audDoor);

    this.auditoriumDoorMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: 0xff4f5e })
    );
    this.auditoriumDoorMarker.position.set(10.5, 3.4, -5.15);
    this.auditoriumDoorMarker.userData.baseY = 3.4;
    this.auditoriumDoorMarker.visible = false;
    this.group.add(this.auditoriumDoorMarker);
    this.markerMeshes.push(this.auditoriumDoorMarker);

    this.auditoriumDoorInteract = {
      id: 'enter_auditorium',
      label: 'Enter Auditorium (Boss Battles)',
      position: { x: 10.5, y: 1.2, z: -4.9 },
      radius: 3.0,
      enabled: false,
      onInteract: callbacks.onEnterAuditorium
    };
    this.interactables.push(this.auditoriumDoorInteract);
  }

  private buildNpcs(callbacks: CampusCallbacks): void {
    // Kunal & Ishan in courtyard near flagpole roundabout
    const kunal = new NpcActor({
      name: 'Kunal',
      x: -1.8,
      z: 5.5,
      yaw: 0.4,
      topColor: 0x3b6e52,
      bottomColor: 0x252c36,
      hasBackpack: true,
      showMarker: true
    });
    const ishan = new NpcActor({
      name: 'Ishan',
      x: -0.45,
      z: 5.3,
      yaw: -0.45,
      topColor: 0x9b5435,
      bottomColor: 0x242a33,
      hasBackpack: true
    });
    this.questNpcRefs.friends = kunal;
    this.npcs.push(kunal, ishan);
    this.npcGroup.add(kunal.group, ishan.group);

    const friendsInteract: Interactable = {
      id: 'talk_friends',
      label: 'Talk to Kunal & Ishan',
      position: { x: -1.1, y: 1.2, z: 5.4 },
      radius: 3.1,
      enabled: true,
      onInteract: callbacks.onTalkKunalIshan
    };
    this.interactables.push(friendsInteract);
    this.npcInteractables.push(friendsInteract);

    // Shetal waiting near the Academic Block steps
    const shetal = new NpcActor({
      name: 'Shetal',
      x: 2.35,
      z: -0.25,
      yaw: -0.25,
      skinColor: 0xcf9b76,
      hairLong: true,
      topColor: 0x8f3f4f,
      bottomColor: 0x262936,
      accentColor: 0xe6cfa8,
      hasBackpack: true,
      showMarker: true
    });
    this.questNpcRefs.shetal = shetal;
    this.npcs.push(shetal);
    this.npcGroup.add(shetal.group);

    const shetalInteract: Interactable = {
      id: 'talk_shetal',
      label: 'Talk to Shetal',
      position: { x: 2.35, y: 1.2, z: -0.25 },
      radius: 2.9,
      enabled: true,
      onInteract: callbacks.onTalkShetal
    };
    this.interactables.push(shetalInteract);
    this.npcInteractables.push(shetalInteract);

    // Watchman standing by the cabin
    const watchman = new NpcActor({
      name: 'Watchman',
      x: -6.1,
      z: 16.4,
      yaw: Math.PI / 2,
      topColor: 0x6f735a,
      bottomColor: 0x3b3d30,
      accentColor: 0x1e2226
    });
    this.npcs.push(watchman);
    this.npcGroup.add(watchman.group);

    // Professor Verma inside Room 104 by the podium
    const professor = new NpcActor({
      name: 'Professor Verma',
      x: -1.35,
      y: 0.42,
      z: -13.15,
      yaw: 0,
      topColor: 0xdfd8ca,
      bottomColor: 0x2c2f36,
      accentColor: 0x6b2c2c,
      hairColor: 0x3a3735,
      showMarker: true
    });
    this.questNpcRefs.professor = professor;
    this.npcs.push(professor);
    this.npcGroup.add(professor.group);

    const profInteract: Interactable = {
      id: 'talk_professor',
      label: 'Speak with Professor Verma',
      position: { x: -1.35, y: 1.2, z: -12.6 },
      radius: 3.1,
      enabled: true,
      onInteract: callbacks.onTalkProfessor
    };
    this.interactables.push(profInteract);
    this.npcInteractables.push(profInteract);

    // Seated students inside Room 104 (normal college life atmosphere)
    const students = [
      { x: -4.2, z: -10.55, top: 0x3c5d78, long: false },
      { x: -2.9, z: -10.55, top: 0x804c61, long: true },
      { x: 2.0, z: -8.55, top: 0x4f6b47, long: false },
      { x: 3.2, z: -6.55, top: 0x6d5b44, long: true }
    ];
    students.forEach((s, idx) => {
      const stu = new NpcActor({
        name: `Student_${idx}`,
        x: s.x,
        y: 0.42,
        z: s.z,
        yaw: Math.PI,
        topColor: s.top,
        bottomColor: 0x252b34,
        hairLong: s.long,
        seated: true
      });
      this.npcs.push(stu);
      this.npcGroup.add(stu.group);
    });
  }

  private applyAtmosphere(mode: AtmosphereMode): void {
    if (mode === 'day') {
      this.skyMat.uniforms.uTop.value.set(0x4b7eb3);
      this.skyMat.uniforms.uHorizon.value.set(0xe9cfa6);
      this.fog.color.set(0xdcc9ab);
      this.fog.density = 0.011;
      this.sunLight.color.set(0xffe1b5);
      this.sunLight.intensity = 2.65;
      this.sunLight.position.set(22, 30, 18);
      this.hemiLight.color.set(0xbddbff);
      this.hemiLight.groundColor.set(0x7c6648);
      this.hemiLight.intensity = 1.05;
      this.moonMesh.visible = false;
      if (this.moonHalo) this.moonHalo.visible = false;
      if (this.signMat) {
        this.signMat.emissive.set(0x000000);
        this.signMat.emissiveIntensity = 0;
      }
      if (this.blackboardMat) {
        this.blackboardMat.map = this.textures.blackboard;
        this.blackboardMat.needsUpdate = true;
      }
      if (this.wetRoadMat) {
        this.wetRoadMat.uniforms.uWetness.value = 0.08;
        this.wetRoadMat.uniforms.uFogColor.value.set(0xdcc9ab);
        this.wetRoadMat.uniforms.uFogDensity.value = 0.011;
        this.wetRoadMat.uniforms.uSkyReflect.value.set(0x88b4dc);
      }
      if (this.wetCorridorMat) {
        this.wetCorridorMat.uniforms.uWetness.value = 0.15;
        this.wetCorridorMat.uniforms.uFogColor.value.set(0xdcc9ab);
        this.wetCorridorMat.uniforms.uFogDensity.value = 0.011;
      }
      this.classroomGodRays.forEach((r) => (r.visible = true));
      this.lampBulbMats.forEach((m) => {
        m.emissive.set(0xffd7a0);
        m.emissiveIntensity = 0.08;
      });
      this.upperWindowMats.forEach((m) => {
        m.color.set(0x283a47);
        m.emissive.set(0x000000);
        m.emissiveIntensity = 0;
      });
      this.pondMat.uniforms.uDeepColor.value.set(0x16383a);
      this.pondMat.uniforms.uShallowColor.value.set(0x3b7670);
      this.pondMat.uniforms.uSkyColor.value.set(0x9bc4e6);
      this.pondMat.uniforms.uSpecularColor.value.set(0xfff1cc);
    } else if (mode === 'dusk') {
      this.skyMat.uniforms.uTop.value.set(0x1b2038);
      this.skyMat.uniforms.uHorizon.value.set(0xb66041);
      this.fog.color.set(0x4d3a46);
      this.fog.density = 0.018;
      this.sunLight.color.set(0xff9c63);
      this.sunLight.intensity = 1.15;
      this.sunLight.position.set(-28, 12, 16);
      this.hemiLight.color.set(0x7c6d99);
      this.hemiLight.groundColor.set(0x2f2523);
      this.hemiLight.intensity = 0.55;
      this.moonMesh.visible = false;
      if (this.moonHalo) this.moonHalo.visible = false;
      if (this.signMat) {
        this.signMat.emissive.set(0xffb454);
        this.signMat.emissiveIntensity = 0.65;
      }
      if (this.blackboardMat) {
        this.blackboardMat.map = this.textures.blackboard;
        this.blackboardMat.needsUpdate = true;
      }
      if (this.wetRoadMat) {
        this.wetRoadMat.uniforms.uWetness.value = 0.55;
        this.wetRoadMat.uniforms.uFogColor.value.set(0x4d3a46);
        this.wetRoadMat.uniforms.uFogDensity.value = 0.018;
        this.wetRoadMat.uniforms.uSkyReflect.value.set(0x8c5442);
      }
      if (this.wetCorridorMat) {
        this.wetCorridorMat.uniforms.uWetness.value = 0.6;
        this.wetCorridorMat.uniforms.uFogColor.value.set(0x4d3a46);
        this.wetCorridorMat.uniforms.uFogDensity.value = 0.018;
      }
      this.classroomGodRays.forEach((r) => (r.visible = true));
      this.lampBulbMats.forEach((m) => {
        m.emissive.set(0xffc97a);
        m.emissiveIntensity = 1.1;
      });
      this.upperWindowMats.forEach((m, i) => {
        m.color.set(0x1a1e2a);
        m.emissive.set(0xffb463);
        m.emissiveIntensity = i % 3 === 0 ? 0.5 : 0.04;
      });
      this.pondMat.uniforms.uDeepColor.value.set(0x0d1b24);
      this.pondMat.uniforms.uShallowColor.value.set(0x28434a);
      this.pondMat.uniforms.uSkyColor.value.set(0xb66041);
      this.pondMat.uniforms.uSpecularColor.value.set(0xffb472);
    } else {
      // Horror Night — Dark blue-grey cinema fog, luminous full moon, rain-slick mirror road & red corridor beacon!
      this.skyMat.uniforms.uTop.value.set(0x04070d);
      this.skyMat.uniforms.uHorizon.value.set(0x13202e);
      this.fog.color.set(0x0a1119);
      this.fog.density = 0.032;
      this.sunLight.color.set(0x7ca6cc);
      this.sunLight.intensity = 0.62;
      this.sunLight.position.set(-14, 28, -22);
      this.hemiLight.color.set(0x283e54);
      this.hemiLight.groundColor.set(0x0a0d12);
      this.hemiLight.intensity = 0.3;
      this.moonMesh.visible = true;
      if (this.moonHalo) this.moonHalo.visible = true;
      if (this.signMat) {
        this.signMat.emissive.set(0xffc268);
        this.signMat.emissiveIntensity = 1.15;
      }
      if (this.blackboardMat) {
        this.blackboardMat.map = this.textures.blackboardHorror;
        this.blackboardMat.needsUpdate = true;
      }
      if (this.wetRoadMat) {
        this.wetRoadMat.uniforms.uWetness.value = 0.96;
        this.wetRoadMat.uniforms.uFogColor.value.set(0x0a1119);
        this.wetRoadMat.uniforms.uFogDensity.value = 0.032;
        this.wetRoadMat.uniforms.uSkyReflect.value.set(0x243b4e);
      }
      if (this.wetCorridorMat) {
        this.wetCorridorMat.uniforms.uWetness.value = 0.94;
        this.wetCorridorMat.uniforms.uFogColor.value.set(0x0a1119);
        this.wetCorridorMat.uniforms.uFogDensity.value = 0.032;
        this.wetCorridorMat.uniforms.uSkyReflect.value.set(0x1c2d3a);
      }
      this.classroomGodRays.forEach((r) => (r.visible = true));
      this.lampBulbMats.forEach((m) => {
        m.emissive.set(0xaecfb5);
        m.emissiveIntensity = 1.25;
      });
      this.upperWindowMats.forEach((m, i) => {
        m.color.set(0x0d0f14);
        if (i === 4) {
          m.emissive.set(0xa82020);
          m.emissiveIntensity = 0.85;
        } else if (i === 1 || i === 7) {
          m.emissive.set(0xc98a4a);
          m.emissiveIntensity = 0.42;
        } else {
          m.emissive.set(0x000000);
          m.emissiveIntensity = 0;
        }
      });
      this.pondMat.uniforms.uDeepColor.value.set(0x040c10);
      this.pondMat.uniforms.uShallowColor.value.set(0x13383c);
      this.pondMat.uniforms.uSkyColor.value.set(0x1d343e);
      this.pondMat.uniforms.uSpecularColor.value.set(0x88d8e6);
    }

    this.scene.background = this.fog.color.clone();

    // Everyone mysteriously disappears when Horror Night descends
    const showNpcs = mode !== 'horror';
    this.npcGroup.visible = showNpcs;
    this.npcInteractables.forEach((i) => {
      i.enabled = showNpcs;
    });
    if (this.horrorParticles) {
      this.horrorParticles.visible = mode === 'horror';
    }
    if (this.rainPoints) {
      this.rainPoints.visible = mode === 'horror';
    }
    this.wetPuddles.forEach((p) => {
      p.visible = mode !== 'day';
    });
    this.lampCones.forEach((c) => {
      c.visible = mode !== 'day';
    });
  }

  private buildSkyAndLighting(): void {
    this.fog = new THREE.FogExp2(0xdcc9ab, 0.011);
    this.scene.fog = this.fog;

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x4b7eb3) },
        uHorizon: { value: new THREE.Color(0xe9cfa6) }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t = smoothstep(-0.08, 0.62, h);
          gl_FragColor = vec4(mix(uHorizon, uTop, t), 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(95, 24, 16), this.skyMat);
    this.group.add(this.skyDome);

    // Large luminous full moon + atmospheric blue-white halo framed behind PIT COLLEGE arch (reference top-left!)
    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(4.4, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0xecf5ff })
    );
    this.moonMesh.position.set(1.5, 25.5, -48);
    this.moonMesh.visible = false;
    this.group.add(this.moonMesh);

    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 128;
    haloCanvas.height = 128;
    const hctx = haloCanvas.getContext('2d')!;
    const hgrad = hctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    hgrad.addColorStop(0, 'rgba(215, 236, 255, 0.72)');
    hgrad.addColorStop(0.35, 'rgba(130, 175, 220, 0.28)');
    hgrad.addColorStop(1, 'rgba(10, 18, 28, 0)');
    hctx.fillStyle = hgrad;
    hctx.fillRect(0, 0, 128, 128);
    this.moonHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 26),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(haloCanvas),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.moonHalo.position.set(1.5, 25.5, -47.5);
    this.moonHalo.visible = false;
    this.group.add(this.moonHalo);

    this.hemiLight = new THREE.HemisphereLight(0xbddbff, 0x7c6648, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe1b5, 2.65);
    this.sunLight.position.set(22, 30, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
  }

  private buildGroundAndRoad(): void {
    // Main base earth/grass ground
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 100),
      new THREE.MeshStandardMaterial({ map: this.textures.grass, roughness: 0.96, metalness: 0.0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Paved courtyard main spine & approach road with AAA Real-Time Wet Reflective Shader (reference top-left!)
    this.wetRoadMat = createWetReflectiveFloorMaterial({
      baseColor: 0x262930,
      puddleColor: 0x0c131b,
      fogColor: 0xdcc9ab,
      fogDensity: 0.011,
      wetness: 0.08,
      isAsphalt: true,
      lights: [
        { pos: new THREE.Vector3(-4.3, 5.4, 19.6), color: new THREE.Color(0xffc978), intensity: 2.2 },
        { pos: new THREE.Vector3(4.3, 5.4, 19.6), color: new THREE.Color(0xffc978), intensity: 2.2 },
        { pos: new THREE.Vector3(0, 5.1, 19.6), color: new THREE.Color(0xffd288), intensity: 2.4 },
        { pos: new THREE.Vector3(-6.4, 2.2, 16.4), color: new THREE.Color(0xffb45c), intensity: 2.6 },
        { pos: new THREE.Vector3(-5.2, 4.4, 14.2), color: new THREE.Color(0xffcf84), intensity: 1.9 },
        { pos: new THREE.Vector3(5.2, 4.4, 14.2), color: new THREE.Color(0xffcf84), intensity: 1.9 }
      ]
    });

    const pavingMat = new THREE.MeshStandardMaterial({ map: this.textures.paving, roughness: 0.88 });
    const spine = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.04, 22), this.wetRoadMat);
    spine.position.set(0, 0.0, 9.2);
    spine.receiveShadow = true;
    this.group.add(spine);

    // Wide paved plaza in front of academic block steps
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(36, 0.04, 4.4), pavingMat);
    plaza.position.set(0, 0.0, 0.6);
    plaza.receiveShadow = true;
    this.group.add(plaza);

    // Cross path to canteen (east)
    const eastPath = new THREE.Mesh(new THREE.BoxGeometry(14, 0.035, 3.2), pavingMat);
    eastPath.position.set(10.5, 0.0, 7.6);
    eastPath.receiveShadow = true;
    this.group.add(eastPath);

    // Cross path to pond (west)
    const westPath = new THREE.Mesh(new THREE.BoxGeometry(13, 0.035, 2.8), pavingMat);
    westPath.position.set(-10.5, 0.0, 4.6);
    westPath.receiveShadow = true;
    this.group.add(westPath);

    // Outside approach road + bus stop shoulder (mirror-slick rain asphalt at night!)
    const road = new THREE.Mesh(new THREE.BoxGeometry(90, 0.03, 9.5), this.wetRoadMat);
    road.position.set(0, -0.02, 24.8);
    road.receiveShadow = true;
    this.group.add(road);

    // Road center yellow dashed markings
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xe3b94f });
    for (let x = -32; x <= 32; x += 6) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.01, 0.22), lineMat);
      dash.position.set(x, 0.0, 24.8);
      this.group.add(dash);
    }

    // Bus Stop shelter outside gate (east side of road)
    const shelterMat = new THREE.MeshStandardMaterial({ color: 0x3b4958, roughness: 0.65, metalness: 0.25 });
    const shelterRoof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 2.2), shelterMat);
    shelterRoof.position.set(9.5, 2.65, 21.8);
    shelterRoof.castShadow = true;
    this.group.add(shelterRoof);
    [-2.3, 2.3].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.65, 0.16), shelterMat);
      p.position.set(9.5 + px, 1.32, 21.1);
      p.castShadow = true;
      this.group.add(p);
    });
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(5.0, 1.5, 0.12),
      new THREE.MeshStandardMaterial({ map: this.textures.plasterCream, roughness: 0.85 })
    );
    backWall.position.set(9.5, 1.1, 21.0);
    this.group.add(backWall);
    const stopBench = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.45, 0.55),
      new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.8 })
    );
    stopBench.position.set(9.5, 0.42, 21.45);
    this.group.add(stopBench);
    this.collision.addBox('bus_stop_back', 9.5, 1.2, 21.0, 5.2, 2.4, 0.35);
  }

  private buildBoundaryAndGate(onInteractGate: () => void): void {
    const creamMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterCream, roughness: 0.9 });
    const terraMat = new THREE.MeshStandardMaterial({ map: this.textures.terracotta, roughness: 0.85 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.55, metalness: 0.65 });

    // Front compound walls with gate opening at x = -4.2..4.2
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(28, 2.2, 0.5), creamMat);
    leftWall.position.set(-18.2, 1.1, 19.6);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    this.group.add(leftWall);
    this.collision.addBox('front_wall_l', -18.2, 1.2, 19.6, 28, 2.6, 0.7);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(28, 2.2, 0.5), creamMat);
    rightWall.position.set(18.2, 1.1, 19.6);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    this.group.add(rightWall);
    this.collision.addBox('front_wall_r', 18.2, 1.2, 19.6, 28, 2.6, 0.7);

    // Side & back compound walls
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.4, 44), creamMat);
    westWall.position.set(-32, 1.2, -2);
    this.group.add(westWall);
    this.collision.addBox('west_wall', -32, 1.2, -2, 0.7, 2.8, 44);

    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.4, 44), creamMat);
    eastWall.position.set(32, 1.2, -2);
    this.group.add(eastWall);
    this.collision.addBox('east_wall', 32, 1.2, -2, 0.7, 2.8, 44);

    const northWall = new THREE.Mesh(new THREE.BoxGeometry(64.5, 2.4, 0.5), creamMat);
    northWall.position.set(0, 1.2, -24);
    this.group.add(northWall);
    this.collision.addBox('north_wall', 0, 1.2, -24, 65, 2.8, 0.7);

    // Terracotta coping trim along front walls
    [-18.2, 18.2].forEach((wx) => {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(28.1, 0.22, 0.72), terraMat);
      cap.position.set(wx, 2.25, 19.6);
      this.group.add(cap);
    });

    // Gate Pillars + Iconic Overhead Arch
    [-4.3, 4.3].forEach((gx, idx) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 5.2, 1.15), creamMat);
      pillar.position.set(gx, 2.6, 19.6);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.group.add(pillar);

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.1, 1.32), terraMat);
      base.position.set(gx, 0.55, 19.6);
      this.group.add(base);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.34, 1.38), terraMat);
      cap.position.set(gx, 5.25, 19.6);
      this.group.add(cap);

      this.collision.addBox(`gate_pillar_${idx}`, gx, 2.6, 19.6, 1.35, 5.2, 1.35);

      // Gate globe lamp
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfff2dc,
        emissive: 0xffd7a0,
        emissiveIntensity: 0.1
      });
      this.lampBulbMats.push(bulbMat);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), bulbMat);
      globe.position.set(gx, 5.65, 19.6);
      this.group.add(globe);
    });

    // Arch beam & backlit PIT COLLEGE signboard (reference top-left!)
    const archBeam = new THREE.Mesh(new THREE.BoxGeometry(9.8, 1.1, 0.85), creamMat);
    archBeam.position.set(0, 4.85, 19.6);
    archBeam.castShadow = true;
    this.group.add(archBeam);

    this.signMat = new THREE.MeshStandardMaterial({
      map: this.textures.collegeSign,
      emissiveMap: this.textures.collegeSign,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.45
    });
    const signFront = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.65, 0.16), this.signMat);
    signFront.position.set(0, 5.05, 20.06);
    this.group.add(signFront);
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.65, 0.16), this.signMat);
    signBack.position.set(0, 5.05, 19.14);
    signBack.rotation.y = Math.PI;
    this.group.add(signBack);

    // Pinned notice/missing flyers on the right gate pillar (reference top-left!)
    const pillarFlyers = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 1.65),
      new THREE.MeshStandardMaterial({ map: this.textures.pillarPosters, roughness: 0.82 })
    );
    pillarFlyers.position.set(4.3, 2.25, 20.19);
    this.group.add(pillarFlyers);

    // Open/lockable wrought-iron gate leaves
    this.gateLeaves = [];
    [-1, 1].forEach((side) => {
      const leaf = new THREE.Group();
      leaf.position.set(side * 3.7, 0, 19.55);
      leaf.rotation.y = side * -1.32;

      const frameTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 0.08), ironMat);
      frameTop.position.set(-side * 1.7, 2.55, 0);
      leaf.add(frameTop);

      const frameBot = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 0.08), ironMat);
      frameBot.position.set(-side * 1.7, 0.25, 0);
      leaf.add(frameBot);

      for (let i = 0; i < 8; i++) {
        const bx = -side * (0.3 + i * 0.41);
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.55, 6), ironMat);
        bar.position.set(bx, 1.42, 0);
        leaf.add(bar);
      }
      this.group.add(leaf);
      this.gateLeaves.push(leaf);
    });

    // Padlock/chain shown when gate is sealed in Horror mode
    this.gateChainMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.36, 0.18),
      new THREE.MeshStandardMaterial({
        color: 0xd8a649,
        emissive: 0x704910,
        emissiveIntensity: 0.55,
        metalness: 0.85,
        roughness: 0.3
      })
    );
    this.gateChainMesh.position.set(0, 1.35, 19.5);
    this.gateChainMesh.visible = false;
    this.group.add(this.gateChainMesh);

    this.collision.addBox('gate_lock_col', 0, 1.5, 19.55, 7.6, 3.0, 0.5, {
      blocksCamera: false
    });
    this.collision.setBoxEnabled('gate_lock_col', false);

    this.gateInteractable = {
      id: 'locked_main_gate',
      label: 'Unlock Main Gate',
      position: { x: 0, y: 1.2, z: 18.7 },
      radius: 3.1,
      enabled: false,
      onInteract: onInteractGate
    };
    this.interactables.push(this.gateInteractable);
  }

  private buildWatchmanCabin(onInteract: () => void): void {
    const cx = -8.4;
    const cz = 16.4;
    const creamMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterCream, roughness: 0.88 });
    const terraMat = new THREE.MeshStandardMaterial({ map: this.textures.terracotta, roughness: 0.85 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 3.0), creamMat);
    body.position.set(cx, 1.4, cz);
    body.castShadow = true;
    body.receiveShadow = true;
    this.group.add(body);

    const dado = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.9, 3.06), terraMat);
    dado.position.set(cx, 0.45, cz);
    this.group.add(dado);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.24, 3.7), terraMat);
    roof.position.set(cx, 2.9, cz);
    roof.castShadow = true;
    this.group.add(roof);

    // Shuttered window facing courtyard path
    const winFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 1.05, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.8 })
    );
    winFrame.position.set(cx + 1.61, 1.55, cz);
    this.group.add(winFrame);

    const winGlowMat = new THREE.MeshStandardMaterial({
      color: 0x262626,
      emissive: 0xffb35c,
      emissiveIntensity: 0.15
    });
    this.lampBulbMats.push(winGlowMat);
    const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 1.16), winGlowMat);
    winGlass.position.set(cx + 1.62, 1.55, cz);
    this.group.add(winGlass);

    this.collision.addBox('watchman_cabin', cx, 1.4, cz, 3.3, 2.9, 3.1);

    this.addPointLightFixture(cx + 1.9, 2.55, cz, 0xffc77e, 3.8, 12, true);
    this.addInteractableMarker(cx + 2.25, 1.25, cz);
    this.interactables.push({
      id: 'watchman_desk',
      label: 'Talk to Watchman',
      position: { x: cx + 2.2, y: 1.0, z: cz },
      radius: 2.9,
      enabled: true,
      onInteract
    });
  }

  private buildCourtyardProps(onInteractNotice: () => void): void {
    const terraMat = new THREE.MeshStandardMaterial({ map: this.textures.terracotta, roughness: 0.82 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xbcb3a3, roughness: 0.9 });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.82 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x2d3238, roughness: 0.5, metalness: 0.6 });

    // Central Flagpole Roundabout
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.95, 0.34, 24), terraMat);
    plinth.position.set(0, 0.17, 8.2);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    this.group.add(plinth);
    const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.36, 24), concreteMat);
    plinthTop.position.set(0, 0.2, 8.2);
    this.group.add(plinthTop);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 7.6, 12), metalMat);
    pole.position.set(0, 4.1, 8.2);
    pole.castShadow = true;
    this.group.add(pole);
    this.collision.addBox('flagpole_plinth', 0, 0.8, 8.2, 3.1, 2.2, 3.1);

    // Courtyard Notice Board (interactive!)
    const nx = 4.6;
    const nz = 12.2;
    const nbStandL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), metalMat);
    nbStandL.position.set(nx - 1.15, 1.1, nz);
    const nbStandR = nbStandL.clone();
    nbStandR.position.set(nx + 1.15, 1.1, nz);
    this.group.add(nbStandL, nbStandR);

    const nbFrame = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.35, 0.18), woodMat);
    nbFrame.position.set(nx, 1.65, nz);
    nbFrame.castShadow = true;
    this.group.add(nbFrame);

    const nbFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 1.12),
      new THREE.MeshStandardMaterial({ map: this.textures.noticeBoard, roughness: 0.78 })
    );
    nbFace.position.set(nx, 1.65, nz + 0.095);
    this.group.add(nbFace);
    const nbBack = nbFace.clone();
    nbBack.position.z = nz - 0.095;
    nbBack.rotation.y = Math.PI;
    this.group.add(nbBack);

    this.collision.addBox('notice_board', nx, 1.2, nz, 2.6, 2.5, 0.45);
    this.addInteractableMarker(nx, 2.65, nz);
    this.interactables.push({
      id: 'notice_board',
      label: 'Read Notice Board',
      position: { x: nx, y: 1.2, z: nz },
      radius: 3.1,
      enabled: true,
      onInteract: onInteractNotice
    });

    // Concrete + wood benches flanking main walkway
    const benchCoords = [
      { x: -5.8, z: 10.6, rot: Math.PI / 2 },
      { x: -5.8, z: 5.8, rot: Math.PI / 2 },
      { x: 5.8, z: 10.6, rot: -Math.PI / 2 },
      { x: 5.8, z: 5.8, rot: -Math.PI / 2 }
    ];
    benchCoords.forEach((bc, i) => {
      const b = new THREE.Group();
      b.position.set(bc.x, 0, bc.z);
      b.rotation.y = bc.rot;

      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.56), woodMat);
      seat.position.y = 0.46;
      seat.castShadow = true;
      b.add(seat);

      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.36, 0.08), woodMat);
      back.position.set(0, 0.72, -0.26);
      back.rotation.x = -0.14;
      b.add(back);

      [-0.82, 0.82].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.52), concreteMat);
        leg.position.set(lx, 0.23, 0);
        b.add(leg);
      });
      this.group.add(b);
      this.collision.addBox(`bench_${i}`, bc.x, 0.45, bc.z, 0.9, 1.0, 2.2);
    });

    // Courtyard tall lamp posts
    const lamps = [
      { x: -5.2, z: 14.2 },
      { x: 5.2, z: 14.2 },
      { x: -5.2, z: 2.2 },
      { x: 5.2, z: 2.2 }
    ];
    lamps.forEach((lp, i) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.1, 4.4, 8), metalMat);
      post.position.set(lp.x, 2.2, lp.z);
      post.castShadow = true;
      this.group.add(post);

      this.addPointLightFixture(lp.x, 4.48, lp.z, 0xffd28d, 8.5, 16, i % 2 === 0);
      this.collision.addBox(`lamp_${i}`, lp.x, 2.2, lp.z, 0.35, 4.5, 0.35);
    });
  }

  private buildAcademicBlock(
    onInteractBlackboard: () => void,
    onToggleAtmosphere: () => void,
    onDoorToggle: (isOpen: boolean) => void,
    onPickupGateKey: () => void
  ): void {
    const creamMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterCream, roughness: 0.9 });
    const ochreMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterOchre, roughness: 0.88 });
    const terraMat = new THREE.MeshStandardMaterial({ map: this.textures.terracotta, roughness: 0.85 });
    const tileMat = new THREE.MeshStandardMaterial({ map: this.textures.corridorTile, roughness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.78 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x262d34, roughness: 0.5, metalness: 0.5 });

    // Raised veranda plinth (y = 0..0.42) + mirror-wet CSE corridor reflective strip (reference mid-left!)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(34, 0.42, 14.2), tileMat);
    plinth.position.set(0, 0.21, -8.6);
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    this.group.add(plinth);

    this.wetCorridorMat = createWetReflectiveFloorMaterial({
      baseColor: 0x3b4448,
      puddleColor: 0x10191e,
      fogColor: 0xdcc9ab,
      fogDensity: 0.011,
      wetness: 0.15,
      tileScale: 0.8,
      isAsphalt: false,
      lights: [
        { pos: new THREE.Vector3(-9, 4.2, -3.7), color: new THREE.Color(0xd8f0ea), intensity: 2.1 },
        { pos: new THREE.Vector3(0, 4.2, -3.7), color: new THREE.Color(0xd8f0ea), intensity: 2.1 },
        { pos: new THREE.Vector3(9, 4.2, -3.7), color: new THREE.Color(0xd8f0ea), intensity: 2.1 },
        { pos: new THREE.Vector3(15.2, 3.6, -3.7), color: new THREE.Color(0xff2438), intensity: 3.4 },
        { pos: new THREE.Vector3(-15.2, 3.6, -3.7), color: new THREE.Color(0xd8f0ea), intensity: 1.4 }
      ]
    });
    const wetCorridorStrip = new THREE.Mesh(new THREE.PlaneGeometry(33.6, 3.7), this.wetCorridorMat);
    wetCorridorStrip.rotation.x = -Math.PI / 2;
    wetCorridorStrip.position.set(0, 0.428, -3.65);
    this.group.add(wetCorridorStrip);

    // Classic Indian college institutional TEAL-GREEN lower corridor dado along back verandah wall!
    const tealDadoMat = new THREE.MeshStandardMaterial({ map: this.textures.dadoTeal, roughness: 0.78 });
    [-11.6, 11.4].forEach((wx) => {
      const dadoBand = new THREE.Mesh(new THREE.BoxGeometry(10.85, 1.35, 0.08), tealDadoMat);
      dadoBand.position.set(wx, 1.09, -5.47);
      this.group.add(dadoBand);
    });

    // Blue metal CSE ↔ directional wall plaque (reference mid-left!)
    const csePlaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.56, 0.05),
      new THREE.MeshStandardMaterial({ map: this.textures.cseSign, roughness: 0.45, metalness: 0.35 })
    );
    csePlaque.position.set(-12.0, 2.5, -1.53);
    this.group.add(csePlaque);

    // Far-end Crimson Red Emergency Beacon glowing down the wet corridor (reference mid-left!)
    const redBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff283c })
    );
    redBeacon.position.set(15.4, 3.7, -3.7);
    this.group.add(redBeacon);
    this.corridorRedLight = new THREE.PointLight(0xff2238, 0, 18, 1.4);
    this.corridorRedLight.position.set(15.2, 3.55, -3.7);
    this.group.add(this.corridorRedLight);
    this.collision.addBox('academic_plinth', 0, 0.21, -8.6, 34, 0.42, 14.2, {
      isWalkableTop: true,
      blocksCamera: false,
      surface: 'tile'
    });

    // Two wide front entrance steps
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.21, 0.85), terraMat);
    step1.position.set(0, 0.105, -1.08);
    step1.receiveShadow = true;
    this.group.add(step1);
    this.collision.addBox('step_1', 0, 0.105, -1.08, 10.5, 0.21, 0.85, {
      isWalkableTop: true,
      blocksCamera: false,
      surface: 'concrete'
    });

    // Veranda front pillars (classic Indian engineering block colonnade)
    const pillarXs = [-16, -12, -8, -4, 4, 8, 12, 16];
    pillarXs.forEach((px, i) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.68, 4.1, 0.68), creamMat);
      p.position.set(px, 2.47, -1.9);
      p.castShadow = true;
      p.receiveShadow = true;
      this.group.add(p);

      const pdado = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.15, 0.74), terraMat);
      pdado.position.set(px, 1.0, -1.9);
      this.group.add(pdado);

      this.collision.addBox(`veranda_pillar_${i}`, px, 2.4, -1.9, 0.76, 4.2, 0.76);
    });

    // Veranda fluorescent tube lights overhead
    [-9, 0, 9].forEach((lx, i) => {
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.16), metalMat);
      fixture.position.set(lx, 4.38, -3.7);
      this.group.add(fixture);
      this.addPointLightFixture(lx, 4.28, -3.7, 0xd8f0ea, 7.5, 16, i === 1);
    });

    // Interactive Brass Dusk / Night Bell on central-right veranda pillar (x=4, z=-1.9)
    const bellGroup = new THREE.Group();
    bellGroup.position.set(3.52, 1.68, -1.9);
    const bell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.16, 0.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xd9a74a, roughness: 0.35, metalness: 0.85 })
    );
    bellGroup.add(bell);
    this.group.add(bellGroup);
    this.addInteractableMarker(3.15, 2.0, -1.9);
    this.interactables.push({
      id: 'atmosphere_bell',
      label: 'Ring Bell (Cycle Day / Dusk / Horror)',
      position: { x: 3.1, y: 1.5, z: -1.9 },
      radius: 2.7,
      enabled: true,
      onInteract: onToggleAtmosphere
    });

    // Ground floor back wall of academic block (behind Room 104)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(34, 4.2, 0.45), creamMat);
    backWall.position.set(0, 2.52, -15.4);
    backWall.receiveShadow = true;
    this.group.add(backWall);
    this.collision.addBox('acad_back_wall', 0, 2.5, -15.4, 34, 4.4, 0.55);

    // Side wing solid walls (left of Room 104: x=-17..-6.2, right of Room 104: x=5.8..17)
    const leftWingWall = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.2, 9.9), creamMat);
    leftWingWall.position.set(-11.6, 2.52, -10.45);
    leftWingWall.castShadow = true;
    leftWingWall.receiveShadow = true;
    this.group.add(leftWingWall);
    this.collision.addBox('acad_left_wing', -11.6, 2.5, -10.45, 10.8, 4.4, 9.9);

    const rightWingWall = new THREE.Mesh(new THREE.BoxGeometry(11.2, 4.2, 9.9), creamMat);
    rightWingWall.position.set(11.4, 2.52, -10.45);
    rightWingWall.castShadow = true;
    rightWingWall.receiveShadow = true;
    this.group.add(rightWingWall);
    this.collision.addBox('acad_right_wing', 11.4, 2.5, -10.45, 11.2, 4.4, 9.9);

    // Room 104 Front wall (z = -5.5) with doorway opening at x = -1.1..0.7
    const rFrontL = new THREE.Mesh(new THREE.BoxGeometry(5.1, 4.2, 0.35), creamMat);
    rFrontL.position.set(-3.65, 2.52, -5.5);
    rFrontL.castShadow = true;
    rFrontL.receiveShadow = true;
    this.group.add(rFrontL);
    this.collision.addBox('room_front_l', -3.65, 2.5, -5.5, 5.1, 4.2, 0.45);

    const rFrontR = new THREE.Mesh(new THREE.BoxGeometry(5.1, 4.2, 0.35), creamMat);
    rFrontR.position.set(3.25, 2.52, -5.5);
    rFrontR.castShadow = true;
    rFrontR.receiveShadow = true;
    this.group.add(rFrontR);
    this.collision.addBox('room_front_r', 3.25, 2.5, -5.5, 5.1, 4.2, 0.45);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.5, 0.38), creamMat);
    lintel.position.set(-0.2, 3.87, -5.5);
    this.group.add(lintel);

    // Room 104 nameplate above door
    const roomSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.05, 0.48, 0.08),
      new THREE.MeshStandardMaterial({ map: this.textures.roomSign, roughness: 0.55 })
    );
    roomSign.position.set(-0.2, 3.45, -5.27);
    this.group.add(roomSign);

    // Interactive Classroom Door (hinged at x=-1.1, z=-5.5)
    this.classroomDoorPivot = new THREE.Group();
    this.classroomDoorPivot.position.set(-1.1, 0.42, -5.5);
    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(1.76, 2.68, 0.1), woodMat);
    doorMesh.position.set(0.88, 1.34, 0);
    doorMesh.castShadow = true;
    this.classroomDoorPivot.add(doorMesh);

    const handle = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xcfa457, metalness: 0.8, roughness: 0.3 })
    );
    handle.position.set(1.52, 1.15, 0.08);
    this.classroomDoorPivot.add(handle);
    this.group.add(this.classroomDoorPivot);

    this.collision.addBox('room104_door_col', -0.2, 1.75, -5.5, 1.82, 2.7, 0.25, {
      blocksCamera: false
    });

    this.interactables.push({
      id: 'room104_door',
      label: 'Open / Close Room 104 Door',
      position: { x: -0.2, y: 1.5, z: -5.2 },
      radius: 2.5,
      enabled: true,
      onInteract: () => {
        this.classroomDoorOpen = !this.classroomDoorOpen;
        this.collision.setBoxEnabled('room104_door_col', !this.classroomDoorOpen);
        onDoorToggle(this.classroomDoorOpen);
      }
    });

    // Room 104 Interior: Blackboard on north wall (z = -15.1)
    const bbFrame = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.0, 0.12), woodMat);
    bbFrame.position.set(-0.2, 2.25, -15.12);
    this.group.add(bbFrame);

    this.blackboardMat = new THREE.MeshStandardMaterial({
      map: this.textures.blackboard,
      roughness: 0.85
    });
    const bbFace = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.75), this.blackboardMat);
    bbFace.position.set(-0.2, 2.25, -15.05);
    this.group.add(bbFace);

    // Dramatic diagonal volumetric window god-rays slicing across Room 104 desks (reference top-right!)
    [-12.2, -9.2].forEach((wz) => {
      const ray = createVolumetricCone(0xffe1a8, 1.9, 6.2, 0.068);
      ray.position.set(-3.2, 2.25, wz);
      ray.rotation.z = -0.74;
      this.group.add(ray);
      this.classroomGodRays.push(ray);
    });

    // Scattered chalk/exam papers across Room 104 dusty tile floor (reference top-right!)
    const sheetMat = new THREE.MeshStandardMaterial({ color: 0xe6dec8, roughness: 0.9, side: THREE.DoubleSide });
    for (let i = 0; i < 14; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.36), sheetMat);
      s.rotation.x = -Math.PI / 2;
      s.rotation.z = i * 1.1;
      s.position.set(-4.2 + (i % 5) * 2.1, 0.435, -13.6 + Math.floor(i / 5) * 2.4);
      this.group.add(s);
    }

    this.addInteractableMarker(-0.2, 3.6, -14.7);
    this.interactables.push({
      id: 'classroom_blackboard',
      label: 'Inspect Room 104 Blackboard',
      position: { x: -0.2, y: 1.6, z: -13.9 },
      radius: 3.1,
      enabled: true,
      onInteract: onInteractBlackboard
    });

    // Teacher's podium
    const podium = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 0.7), woodMat);
    podium.position.set(-2.4, 0.94, -13.3);
    podium.castShadow = true;
    this.group.add(podium);
    this.collision.addBox('podium', -2.4, 0.94, -13.3, 1.15, 1.1, 0.75);

    // Brass Gate Key (spawns on podium during Horror Night!)
    this.gateKeyMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.032, 8, 16),
      new THREE.MeshStandardMaterial({
        color: 0xf4c868,
        emissive: 0xa8761c,
        emissiveIntensity: 0.95,
        metalness: 0.9,
        roughness: 0.2
      })
    );
    this.gateKeyMesh.rotation.x = Math.PI / 2;
    this.gateKeyMesh.position.set(-2.4, 1.5, -13.3);
    this.gateKeyMesh.visible = false;
    this.group.add(this.gateKeyMesh);

    this.gateKeyMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12, 0),
      new THREE.MeshBasicMaterial({ color: 0xf4c878, transparent: true, opacity: 0.92 })
    );
    this.gateKeyMarker.position.set(-2.4, 2.02, -13.3);
    this.gateKeyMarker.userData.baseY = 2.02;
    this.gateKeyMarker.visible = false;
    this.group.add(this.gateKeyMarker);
    this.markerMeshes.push(this.gateKeyMarker);

    this.gateKeyInteractable = {
      id: 'pickup_gate_key',
      label: 'Take Heavy Brass Gate Key',
      position: { x: -2.4, y: 1.2, z: -12.6 },
      radius: 2.6,
      enabled: false,
      onInteract: onPickupGateKey
    };
    this.interactables.push(this.gateKeyInteractable);

    // Rows of student benches & desks inside Room 104
    const deskXs = [-3.6, 2.6];
    const deskZs = [-11.3, -9.2, -7.2];
    deskXs.forEach((dx, xi) => {
      deskZs.forEach((dz, zi) => {
        const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.72), woodMat);
        deskTop.position.set(dx, 1.18, dz);
        deskTop.castShadow = true;
        deskTop.receiveShadow = true;
        this.group.add(deskTop);

        const deskFront = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.74, 0.08), metalMat);
        deskFront.position.set(dx, 0.8, dz - 0.28);
        this.group.add(deskFront);

        const seat = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.07, 0.42), woodMat);
        seat.position.set(dx, 0.88, dz + 0.56);
        this.group.add(seat);

        this.collision.addBox(`desk_${xi}_${zi}`, dx, 0.9, dz + 0.1, 2.6, 1.0, 1.2);
      });
    });

    // Two rotating ceiling fans inside Room 104
    [-2.4, 2.2].forEach((fx) => {
      const fan = new THREE.Group();
      fan.position.set(fx, 4.18, -10.2);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), metalMat);
      rod.position.y = 0.22;
      fan.add(rod);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.1, 14),
        new THREE.MeshStandardMaterial({ color: 0xe6e0d2, roughness: 0.5 })
      );
      fan.add(hub);
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 0.03, 0.18),
          new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.6 })
        );
        const angle = (b * Math.PI * 2) / 3;
        blade.position.set(Math.cos(angle) * 0.65, 0, Math.sin(angle) * 0.65);
        blade.rotation.y = -angle;
        fan.add(blade);
      }
      this.group.add(fan);
      this.ceilingFans.push(fan);
    });

    // Classroom interior point light
    this.addPointLightFixture(-0.2, 4.25, -10.2, 0xe8f4ee, 9.5, 16, true);

    // Second Floor Slab + Façade + Parapet Balcony + Clock Pediment
    const slab = new THREE.Mesh(new THREE.BoxGeometry(34.6, 0.48, 14.6), ochreMat);
    slab.position.set(0, 4.65, -8.6);
    slab.castShadow = true;
    slab.receiveShadow = true;
    this.group.add(slab);

    const upperBody = new THREE.Mesh(new THREE.BoxGeometry(33.4, 4.1, 11.0), creamMat);
    upperBody.position.set(0, 6.94, -10.2);
    upperBody.castShadow = true;
    upperBody.receiveShadow = true;
    this.group.add(upperBody);

    // Balcony railing along 2nd floor front edge
    const balconyWall = new THREE.Mesh(new THREE.BoxGeometry(34.2, 1.05, 0.3), creamMat);
    balconyWall.position.set(0, 5.42, -1.75);
    this.group.add(balconyWall);
    const balconyCap = new THREE.Mesh(new THREE.BoxGeometry(34.4, 0.16, 0.44), terraMat);
    balconyCap.position.set(0, 5.98, -1.75);
    this.group.add(balconyCap);

    // Upper floor windows (select windows glow red/amber in horror mode!)
    for (let i = -4; i <= 4; i++) {
      const wx = i * 3.4;
      const winMat = new THREE.MeshStandardMaterial({
        color: 0x283a47,
        roughness: 0.25,
        metalness: 0.4
      });
      this.upperWindowMats.push(winMat);
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.65, 0.16), winMat);
      win.position.set(wx, 6.95, -4.68);
      this.group.add(win);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.82, 0.1), terraMat);
      frame.position.set(wx, 6.95, -4.72);
      this.group.add(frame);
    }

    // Roof cornice & central pediment clock tower
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(34.2, 0.55, 11.8), terraMat);
    roofCap.position.set(0, 9.2, -10.2);
    this.group.add(roofCap);

    const pediment = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.8, 1.8), ochreMat);
    pediment.position.set(0, 10.6, -5.2);
    pediment.castShadow = true;
    this.group.add(pediment);

    // College analog clock face
    const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.22, 24), terraMat);
    clockRim.rotation.x = Math.PI / 2;
    clockRim.position.set(0, 10.65, -4.26);
    this.group.add(clockRim);

    const clockFace = new THREE.Mesh(
      new THREE.CylinderGeometry(0.88, 0.88, 0.24, 24),
      new THREE.MeshStandardMaterial({ color: 0xf0ead6, roughness: 0.6 })
    );
    clockFace.rotation.x = Math.PI / 2;
    clockFace.position.set(0, 10.65, -4.25);
    this.group.add(clockFace);

    const handMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1d });
    this.clockHourHand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.04), handMat);
    this.clockHourHand.position.set(0, 10.65, -4.11);
    this.clockHourHand.geometry.translate(0, 0.22, 0);
    this.group.add(this.clockHourHand);

    this.clockMinuteHand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.72, 0.04), handMat);
    this.clockMinuteHand.position.set(0, 10.65, -4.09);
    this.clockMinuteHand.geometry.translate(0, 0.32, 0);
    this.group.add(this.clockMinuteHand);
  }

  private buildCanteenPavilion(onInteract: () => void): void {
    const cx = 17.5;
    const cz = 7.6;
    const terraMat = new THREE.MeshStandardMaterial({ map: this.textures.terracotta, roughness: 0.86 });
    const creamMat = new THREE.MeshStandardMaterial({ map: this.textures.plasterCream, roughness: 0.9 });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodDark, roughness: 0.82 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x5c3a2b, roughness: 0.7, metalness: 0.2 });

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 0.22, 8.2),
      new THREE.MeshStandardMaterial({ map: this.textures.paving, roughness: 0.88 })
    );
    floor.position.set(cx, 0.11, cz);
    floor.receiveShadow = true;
    this.group.add(floor);
    this.collision.addBox('canteen_floor', cx, 0.11, cz, 10.5, 0.22, 8.2, {
      isWalkableTop: true,
      blocksCamera: false,
      surface: 'concrete'
    });

    // Serving counter block at east edge
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.12, 6.2), terraMat);
    counter.position.set(cx + 3.4, 0.78, cz);
    counter.castShadow = true;
    this.group.add(counter);
    this.collision.addBox('canteen_counter', cx + 3.4, 0.8, cz, 2.5, 1.4, 6.3);

    const kioskBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.2, 6.6), creamMat);
    kioskBack.position.set(cx + 4.8, 1.8, cz);
    this.group.add(kioskBack);
    this.collision.addBox('canteen_back', cx + 4.8, 1.8, cz, 0.6, 3.3, 6.7);

    // Pavilion roof & corner pillars
    const roof = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.26, 9.0), roofMat);
    roof.position.set(cx, 3.62, cz);
    roof.castShadow = true;
    this.group.add(roof);

    [
      [-4.6, -3.5],
      [-4.6, 3.5],
      [4.6, -3.5],
      [4.6, 3.5]
    ].forEach(([ox, oz], i) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 0.32), creamMat);
      p.position.set(cx + ox, 1.9, cz + oz);
      p.castShadow = true;
      this.group.add(p);
      this.collision.addBox(`canteen_p_${i}`, cx + ox, 1.9, cz + oz, 0.4, 3.5, 0.4);
    });

    // Canteen sign facing courtyard
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.05, 0.14),
      new THREE.MeshStandardMaterial({ map: this.textures.canteenSign, roughness: 0.55 })
    );
    sign.position.set(cx - 5.2, 3.95, cz);
    sign.rotation.y = -Math.PI / 2;
    this.group.add(sign);

    // Two wooden picnic tables
    [-1.8, 1.8].forEach((tz, i) => {
      const table = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 1.15), woodMat);
      table.position.set(cx - 0.8, 0.92, cz + tz);
      table.castShadow = true;
      this.group.add(table);
      this.collision.addBox(`canteen_tbl_${i}`, cx - 0.8, 0.7, cz + tz, 2.5, 1.0, 1.3);
    });

    this.addPointLightFixture(cx - 0.6, 3.35, cz, 0xffca7a, 7.2, 14, true);
    this.addInteractableMarker(cx + 1.8, 1.95, cz);
    this.interactables.push({
      id: 'canteen_counter',
      label: 'Look at Canteen Counter',
      position: { x: cx + 1.8, y: 1.0, z: cz },
      radius: 3.3,
      enabled: true,
      onInteract
    });
  }

  private buildCollegePond(onInteract: () => void): void {
    const px = -19.5;
    const pz = 3.8;
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7b756a, roughness: 0.92 });

    // Stone pond rim embankment
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 7.0, 0.36, 28), stoneMat);
    rim.position.set(px, 0.12, pz);
    rim.receiveShadow = true;
    this.group.add(rim);

    // Animated GLSL Fresnel Water Surface (interactive ripples + ritual distortion)
    this.pondMat = createRealisticWaterMaterial({
      deepColor: 0x16383a,
      shallowColor: 0x3b7670,
      skyColor: 0x9bc4e6,
      specularColor: 0xfff1cc,
      opacity: 0.94,
      waveScale: 1.05
    });
    const water = new THREE.Mesh(new THREE.CircleGeometry(5.95, 48), this.pondMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(px, 0.31, pz);
    this.group.add(water);

    // Prevent player from walking straight into deep pond center
    this.collision.addBox('pond_water_guard', px, 0.8, pz, 8.8, 2.0, 8.8, {
      blocksCamera: false
    });

    // Concrete ritual steps on east edge
    const steps = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.32, 3.2), stoneMat);
    steps.position.set(px + 5.7, 0.18, pz);
    steps.receiveShadow = true;
    this.group.add(steps);

    this.addInteractableMarker(px + 6.4, 1.4, pz);
    this.pondInteract = {
      id: 'college_pond',
      label: 'Look into the College Pond',
      position: { x: px + 6.4, y: 0.9, z: pz },
      radius: 3.0,
      enabled: true,
      onInteract
    };
    this.interactables.push(this.pondInteract);
  }

  private buildCampusRealismDetails(): void {
    // Glossy rain-soaked courtyard puddles (visible at Dusk & Horror Night for wet reflections!)
    [
      [-3.5, 11.2, 2.2, 1.4],
      [4.8, 7.6, 1.9, 1.2],
      [-9.2, 5.4, 2.6, 1.7],
      [2.2, 16.5, 2.4, 1.5],
      [-12.8, 3.8, 2.1, 1.6]
    ].forEach(([x, z, rx, rz]) => {
      const puddle = createWetPuddle(rx, rz, 0x0f1d24);
      puddle.position.set(x, 0.03, z);
      puddle.visible = false;
      this.group.add(puddle);
      this.wetPuddles.push(puddle);
    });

    // Soft volumetric light shafts beneath courtyard lamps & verandah
    [
      [-10.5, 3.6, 10.5],
      [10.5, 3.6, 10.5],
      [-6.0, 2.7, -3.5],
      [6.0, 2.7, -3.5]
    ].forEach(([lx, ly, lz]) => {
      const cone = createVolumetricCone(0xb8dfc8, 2.5, 5.2, 0.06);
      cone.position.set(lx, ly - 1.5, lz);
      cone.visible = false;
      this.group.add(cone);
      this.lampCones.push(cone);
    });

    // Verandah fluorescent tube fixtures, conduit pipes & electrical switchboard
    [-6.0, 0, 6.0].forEach((fx) => {
      const fix = createFluorescentFixture(0xdfeee8, 0.9);
      fix.position.set(fx, 4.18, -3.6);
      this.group.add(fix);
    });
    const pipeRun = createOverheadPipeRun(22, 0x4b4642);
    pipeRun.position.set(0, 4.02, -5.2);
    this.group.add(pipeRun);

    const sb = createSwitchboardProp();
    sb.position.set(-4.1, 1.9, -5.25);
    this.group.add(sb);

    // Subtle atmospheric night rain streaks during Horror Night
    const rainCount = 420;
    const pts = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      pts[i * 3] = (Math.random() - 0.5) * 52;
      pts[i * 3 + 1] = Math.random() * 13.5;
      pts[i * 3 + 2] = (Math.random() - 0.5) * 48;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.rainPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0x9ec4d6,
        size: 0.09,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      })
    );
    this.rainPoints.visible = false;
    this.group.add(this.rainPoints);
  }

  private buildTrees(): void {
    const barkMat = new THREE.MeshStandardMaterial({ map: this.textures.bark, roughness: 0.95 });
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: 0x355c2b, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ color: 0x456e32, roughness: 0.86 }),
      new THREE.MeshStandardMaterial({ color: 0x2b4b26, roughness: 0.9 })
    ];

    const positions = [
      { x: -13.5, z: 14.5, s: 1.15 },
      { x: 12.2, z: 15.6, s: 1.08 },
      { x: 25.0, z: 15.2, s: 1.2 },
      { x: -25.8, z: 12.8, s: 1.25 },
      { x: -26.5, z: -2.6, s: 1.3 },
      { x: 26.2, z: -1.8, s: 1.1 },
      { x: -12.6, z: 7.4, s: 0.9 },
      { x: 11.4, z: 1.8, s: 0.95 },
      { x: -21.2, z: 12.0, s: 0.85 },
      { x: 23.0, z: 2.2, s: 0.95 }
    ];

    positions.forEach((t, idx) => {
      const tree = new THREE.Group();
      tree.position.set(t.x, 0, t.z);
      tree.scale.setScalar(t.s);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 3.8, 8), barkMat);
      trunk.position.y = 1.9;
      trunk.castShadow = true;
      tree.add(trunk);

      const mat = leafMats[idx % leafMats.length];
      const crownOffsets = [
        [0, 4.4, 0, 2.05],
        [-1.05, 3.9, 0.65, 1.45],
        [1.1, 4.0, -0.5, 1.5],
        [0.3, 5.2, 0.25, 1.4]
      ];
      crownOffsets.forEach(([ox, oy, oz, r]) => {
        const blob = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
        blob.position.set(ox, oy, oz);
        blob.castShadow = true;
        blob.receiveShadow = true;
        tree.add(blob);
      });

      this.group.add(tree);
      this.collision.addBox(`tree_${idx}`, t.x, 1.8, t.z, 0.72 * t.s, 3.8, 0.72 * t.s);
    });
  }

  private addPointLightFixture(
    x: number,
    y: number,
    z: number,
    color: number,
    intensity: number,
    distance: number,
    isHorrorOnly = false
  ): void {
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: color,
      emissiveIntensity: 0.1
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), bulbMat);
    bulb.position.set(x, y, z);
    this.group.add(bulb);
    this.lampBulbMats.push(bulbMat);

    const light = new THREE.PointLight(color, 0, distance, 1.6);
    light.position.set(x, y - 0.12, z);
    this.group.add(light);

    this.flickerLights.push({
      light,
      baseIntensity: intensity,
      bulbMat,
      baseColor: color,
      phase: x * 0.7 + z * 0.3,
      isHorrorOnly
    });
  }

  private addInteractableMarker(x: number, y: number, z: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf4c878,
      transparent: true,
      opacity: 0.85
    });
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), mat);
    diamond.position.set(x, y, z);
    diamond.userData.baseY = y;
    this.group.add(diamond);
    this.markerMeshes.push(diamond);
  }
}
