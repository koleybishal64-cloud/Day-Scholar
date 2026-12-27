import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { AbilitySystem } from '../core/AbilitySystem';
import { AudioManager } from '../core/AudioManager';
import { CollisionWorld } from '../core/CollisionWorld';
import { InputManager } from '../core/InputManager';
import { SaveManager } from '../core/SaveManager';
import { SettingsManager } from '../core/SettingsManager';
import { BOSS_DEFINITIONS, BOSS_ORDER } from '../data/bossData';
import { DIALOGUES, ITEMS, OBJECTIVES } from '../data/storyData';
import { BossEntity } from '../entities/BossEntity';
import { GatekeeperAI } from '../entities/EnemyAI';
import { PlayerController } from '../entities/PlayerController';
import { AuditoriumScene } from '../environments/AuditoriumScene';
import { BedroomScene } from '../environments/BedroomScene';
import { BusRideScene } from '../environments/BusRideScene';
import { BusStopScene } from '../environments/BusStopScene';
import { CollegeCampus } from '../environments/CollegeCampus';
import { DimensionScene } from '../environments/DimensionScene';
import { HospitalScene } from '../environments/HospitalScene';
import { LibraryScene } from '../environments/LibraryScene';
import {
  QUALITY_PRESETS,
  type AbilityId,
  type AtmosphereMode,
  type BossId,
  type DialogueSequence,
  type GameMode,
  type GameSettings,
  type HidingSpot,
  type Interactable,
  type InventoryItem,
  type SceneId
} from '../types';
import { UIManager } from '../ui/UIManager';

interface ActiveScene {
  getInteractables(): Interactable[];
  update(dt: number, elapsed: number, playerPos?: THREE.Vector3): void;
  dispose(): void;
  setShadowMapSize?(size: number, enabled: boolean): void;
}

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private readonly settingsManager = new SettingsManager();
  private readonly saveManager = new SaveManager();
  private readonly audio = new AudioManager();
  private readonly collision = new CollisionWorld();
  private readonly input: InputManager;
  private readonly ui: UIManager;
  private readonly player: PlayerController;
  private readonly gatekeeper: GatekeeperAI;
  private readonly abilities: AbilitySystem;

  private activeScene: ActiveScene | null = null;
  private campusRef: CollegeCampus | null = null;
  private busRideRef: BusRideScene | null = null;
  private auditoriumRef: AuditoriumScene | null = null;
  private dimensionRef: DimensionScene | null = null;
  private hospitalRef: HospitalScene | null = null;
  private activeBoss: BossEntity | null = null;
  private activeBossId: BossId = 'roll_caller';
  private bossesDefeated = new Set<BossId>();
  private currentSceneId: SceneId = 'campus';

  private settings: GameSettings;
  private mode: GameMode = 'menu';
  private atmosphere: AtmosphereMode = 'day';
  private currentObjectiveId = 'bedroom_get_ready';
  private completedIds = new Set<string>();
  private inventory: InventoryItem[] = [];
  private abilitiesUnlocked = false;
  private activeSequence: DialogueSequence | null = null;
  private activeLineIndex = 0;
  private onDialogueDone: (() => void) | null = null;
  private isTransitioning = false;
  private activeHideSpot: HidingSpot | null = null;
  private noiseTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fpsDisplay = 60;
  private nearestInteract: Interactable | null = null;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement, vignette: HTMLElement) {
    this.settings = this.settingsManager.get();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: QUALITY_PRESETS[this.settings.quality].antialias,
      powerPreference: 'high-performance'
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = QUALITY_PRESETS[this.settings.quality].shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 160);
    this.input = new InputManager(canvas);

    this.ui = new UIManager(uiRoot, vignette, this.settings, {
      onNewGame: () => this.startNewGame(),
      onContinue: () => this.continueSavedGame(),
      onResume: () => this.resumeGame(),
      onSaveGame: () => this.saveCheckpoint('Manual Checkpoint'),
      onReturnToMenu: () => this.returnToMenu(),
      onRetryCheckpoint: () => this.retryAfterGameOver(),
      onSelectBoss: (bossId) => this.launchBossFight(bossId),
      onStartFinale: (scene) => this.startFinaleScene(scene),
      onSettingsChange: (patch) => this.updateSettings(patch),
      onAdvanceDialogue: () => this.advanceDialogue(),
      onUiClick: () => {
        this.audio.unlock();
        this.audio.playUiClick();
      }
    });
    this.ui.setHasSave(this.saveManager.hasSave());

    this.player = new PlayerController(this.scene);
    this.gatekeeper = new GatekeeperAI(this.scene);
    this.abilities = new AbilitySystem(this.scene);
    this.loadScene('campus', false);
    this.player.setState(0, 0, 14.5, Math.PI);

    this.audio.setVolume(this.settings.volume);
    this.applyQualityPreset();
    this.handleResize();

    window.addEventListener('resize', this.handleResize);
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.input.dispose();
    this.activeBoss?.dispose();
    this.activeScene?.dispose();
    this.gatekeeper.dispose(this.scene);
    this.abilities.dispose();
    this.audio.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }

  private clearActiveBoss(): void {
    if (this.activeBoss) {
      this.activeBoss.dispose();
      this.activeBoss = null;
    }
    this.ui.updateBossHud(null);
  }

  private loadScene(id: SceneId, showPlayer = true): void {
    this.clearActiveBoss();
    if (this.activeScene) {
      this.activeScene.dispose();
      this.activeScene = null;
      this.campusRef = null;
      this.busRideRef = null;
      this.auditoriumRef = null;
      this.dimensionRef = null;
      this.hospitalRef = null;
    }

    this.activeHideSpot = null;
    this.ui.setHidingOverlay(false);
    this.gatekeeper.setActive(false);

    this.currentSceneId = id;
    this.ui.setSceneLabel(id);
    this.audio.setScene(id);
    this.player.root.visible = showPlayer;

    if (id === 'bedroom') {
      this.activeScene = new BedroomScene(
        this.scene,
        this.collision,
        {
          onPickupId: () => this.handlePickupId(),
          onPickupPass: () => this.handlePickupPass(),
          onInspectBed: () => this.startDialogue(DIALOGUES.bedroom_bed),
          onExitDoor: () => this.handleExitBedroom()
        },
        this.completedIds
      );
      this.player.setState(0, 0, 0.2, Math.PI);
    } else if (id === 'bus_stop') {
      this.activeScene = new BusStopScene(this.scene, this.collision, {
        onBoardBus: () => this.handleBoardBus(),
        onTalkCommuter: () => this.startDialogue(DIALOGUES.bus_commuter)
      });
      this.player.setState(-5.5, 0, 3.2, Math.PI * 0.5);
    } else if (id === 'bus_ride') {
      const busRide = new BusRideScene(this.scene, this.collision);
      this.activeScene = busRide;
      this.busRideRef = busRide;
      this.player.root.visible = false;
    } else if (id === 'library') {
      this.activeScene = new LibraryScene(
        this.scene,
        this.collision,
        {
          onTalkAria: () => this.handleTalkAriaLibrary(),
          onClaimTome: () => this.handleClaimTome(),
          onInspectShelf: () => this.startDialogue(DIALOGUES.library_shelf_clue),
          onExitLibrary: () => this.handleExitLibrary()
        },
        this.abilitiesUnlocked
      );
      this.player.setState(0, 0, 5.2, Math.PI);
      this.player.setFlashlight(true);
    } else if (id === 'auditorium') {
      const aud = new AuditoriumScene(this.scene, this.collision, {
        onExitArena: () => this.handleExitAuditorium()
      });
      this.activeScene = aud;
      this.auditoriumRef = aud;
      this.player.setState(0, 0, 8.8, Math.PI);
      this.player.setFlashlight(false);
    } else if (id === 'dimension') {
      const dim = new DimensionScene(this.scene, this.collision, {
        onReclaimMemory: (who) => this.handleReclaimMemory(who),
        onTalkAriaTruth: () => this.handleAriaRevelation()
      });
      this.activeScene = dim;
      this.dimensionRef = dim;
      this.player.setState(0, 0, 9.5, Math.PI);
      this.player.setFlashlight(false);
    } else if (id === 'hospital') {
      const hosp = new HospitalScene(this.scene, this.collision, {
        onHeartbeatBeep: () => this.audio.playHospitalBeep()
      });
      this.activeScene = hosp;
      this.hospitalRef = hosp;
      this.player.root.visible = false;
    } else {
      const campus = new CollegeCampus(this.scene, this.collision, {
        onInteractNoticeBoard: () => this.handleNoticeBoard(),
        onInteractBlackboard: () => this.handleBlackboard(),
        onInteractCanteen: () => this.handleCanteen(),
        onInteractPond: () => this.handlePond(),
        onInteractWatchman: () => this.handleWatchman(),
        onTalkKunalIshan: () => this.handleTalkFriends(),
        onTalkShetal: () => this.handleTalkShetal(),
        onTalkProfessor: () => this.handleTalkProfessor(),
        onToggleAtmosphere: () => this.cycleAtmosphere(),
        onDoorToggle: (isOpen) => {
          this.audio.playDoorCreak();
          this.gatekeeper.notifyNoise(this.player.position, 14);
          this.ui.showToast(isOpen ? 'Room 104 door opened' : 'Room 104 door closed');
        },
        onPickupGateKey: () => this.handlePickupGateKey(),
        onInteractGate: () => this.handleInteractGate(),
        onToggleHide: (spot) => this.handleToggleHide(spot),
        onTalkAriaCampus: () => this.handleTalkAriaCampus(),
        onEnterLibrary: () => this.handleEnterLibrary(),
        onActivatePondRitual: () => this.handleActivatePondRitual(),
        onEnterAuditorium: () => this.enterAuditoriumNextBoss()
      });
      campus.setAtmosphere(this.atmosphere);
      if (this.completedIds.has('talk_friends')) campus.setQuestMarker('friends', false);
      if (this.completedIds.has('talk_shetal')) campus.setQuestMarker('shetal', false);
      if (this.completedIds.has('talk_professor')) campus.setQuestMarker('professor', false);
      this.activeScene = campus;
      this.campusRef = campus;
      this.player.setState(0, 0, 21.8, Math.PI);
      this.syncHorrorState();
    }

    const preset = QUALITY_PRESETS[this.settings.quality];
    this.activeScene.setShadowMapSize?.(preset.shadowMapSize, preset.shadows);
  }

  private syncHorrorState(): void {
    if (!this.campusRef) return;
    const isHorror = this.atmosphere === 'horror' && this.currentSceneId === 'campus';
    const hasKey = this.inventory.some((i) => i.id === ITEMS.gate_key.id);
    const unlocked = this.completedIds.has('gate_unlocked');
    const ritualDone = this.completedIds.has('pond_ritual_done');

    this.campusRef.setGateLocked(isHorror && !unlocked);
    this.campusRef.setGateKeyVisible(isHorror && !hasKey && !unlocked);
    this.campusRef.setPhase4State(
      isHorror && unlocked && !ritualDone,
      isHorror && unlocked,
      isHorror && this.abilitiesUnlocked && !ritualDone,
      isHorror && ritualDone
    );
    this.gatekeeper.setActive(isHorror && !unlocked, new THREE.Vector3(10.5, 0, 2.2));
  }

  private spawnBoss(bossId: BossId): void {
    if (!this.auditoriumRef) return;
    this.clearActiveBoss();
    this.activeBossId = bossId;
    const def = BOSS_DEFINITIONS[bossId];
    this.auditoriumRef.applyBossTheme(def.accentColor, def.fogColor);
    this.auditoriumRef.resetOrbs();
    this.abilities.resetCooldowns();
    this.player.stats.health = Math.max(this.player.stats.health, 85);
    this.player.stats.stress = 20;
    this.player.setState(0, 0, 8.8, Math.PI);

    this.activeBoss = new BossEntity(this.scene, def);
    this.audio.playBossIntro();
    this.currentObjectiveId = 'auditorium_bosses';
    this.saveCheckpoint(`Boss: ${def.name}`);
    this.startDialogue(def.intro, () => {
      this.resumeGame();
      this.ui.showToast(`${def.name} approaches!`);
    });
  }

  private launchBossFight(bossId: BossId): void {
    this.audio.unlock();
    this.abilitiesUnlocked = true;
    this.abilities.unlockAll(true);
    this.atmosphere = 'horror';
    this.activeBossId = bossId;
    this.ui.setBossesDefeated(Array.from(this.bossesDefeated));
    this.transitionTo('auditorium', {
      atmosphere: 'horror',
      spawn: { x: 0, y: 0, z: 8.8, yaw: Math.PI },
      after: () => {
        this.spawnBoss(bossId);
      }
    });
  }

  private startFinaleScene(scene: 'dimension' | 'hospital'): void {
    this.audio.unlock();
    this.clearActiveBoss();
    if (scene === 'dimension') {
      this.abilitiesUnlocked = true;
      this.abilities.unlockAll(true);
      this.currentObjectiveId = 'dimension_anchors';
      this.transitionTo('dimension', {
        atmosphere: 'horror',
        spawn: { x: 0, y: 0, z: 9.5, yaw: Math.PI },
        after: () => {
          this.setMode('playing');
          this.ui.setObjective(OBJECTIVES[this.currentObjectiveId]);
          this.saveCheckpoint('The Other Dimension');
          this.startDialogue(DIALOGUES.dimension_intro);
        }
      });
    } else {
      this.enterHospitalFinale();
    }
  }

  private handleReclaimMemory(who: 'kunal' | 'ishan' | 'shetal'): void {
    this.audio.playRitualChime();
    const seq =
      who === 'kunal'
        ? DIALOGUES.memory_kunal
        : who === 'ishan'
          ? DIALOGUES.memory_ishan
          : DIALOGUES.memory_shetal;
    const count = this.dimensionRef?.getReclaimedCount() ?? 0;
    if (count >= 3) {
      this.currentObjectiveId = 'dimension_aria';
    }
    this.startDialogue(seq, () => {
      this.resumeGame();
      if (count >= 3) {
        this.ui.showToast('All 3 memories reclaimed — speak with Aria!');
      }
    });
  }

  private handleAriaRevelation(): void {
    this.audio.playRitualChime();
    this.startDialogue(
      DIALOGUES.aria_revelation,
      () => {
        this.audio.playEndingChord();
        this.enterHospitalFinale();
      },
      true
    );
  }

  private enterHospitalFinale(): void {
    this.currentObjectiveId = 'hospital_awake';
    this.transitionTo('hospital', {
      atmosphere: 'day',
      showPlayer: false,
      after: () => {
        this.ui.setObjective(OBJECTIVES[this.currentObjectiveId]);
        this.startDialogue(
          DIALOGUES.hospital_wakeup,
          () => {
            this.hospitalRef?.setHodReveal(true);
            this.audio.playHorrorSting();
            this.startDialogue(
              DIALOGUES.hod_final_smile,
              () => {
                this.audio.playEndingChord();
                this.setMode('ending');
              },
              true
            );
          },
          true
        );
      }
    });
  }

  private enterAuditoriumNextBoss(): void {
    const next = BOSS_ORDER.find((id) => !this.bossesDefeated.has(id)) ?? 'roll_caller';
    this.launchBossFight(next);
  }

  private handleExitAuditorium(): void {
    this.audio.playDoorCreak();
    this.clearActiveBoss();
    this.transitionTo('campus', {
      atmosphere: 'horror',
      spawn: { x: 10.5, y: 0.42, z: -3.2, yaw: 0 },
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(
          OBJECTIVES[this.bossesDefeated.size >= BOSS_ORDER.length ? 'phase5_done' : 'phase4_done']
        );
      }
    });
  }

  private retryAfterGameOver(): void {
    if (this.currentSceneId === 'auditorium') {
      this.player.stats.health = 100;
      this.player.stats.stress = 15;
      this.spawnBoss(this.activeBossId);
      return;
    }
    this.continueSavedGame();
  }

  private transitionTo(
    id: SceneId,
    options?: {
      after?: () => void;
      spawn?: { x: number; y: number; z: number; yaw: number };
      showPlayer?: boolean;
      atmosphere?: AtmosphereMode;
    }
  ): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.ui.setFade(true);

    window.setTimeout(() => {
      if (options?.atmosphere) {
        this.atmosphere = options.atmosphere;
        this.audio.setAtmosphere(options.atmosphere);
        this.ui.setAtmosphereVisual(options.atmosphere);
      }
      this.loadScene(id, options?.showPlayer ?? id !== 'bus_ride');
      if (options?.spawn) {
        this.player.setState(options.spawn.x, options.spawn.y, options.spawn.z, options.spawn.yaw);
      }
      this.ui.setFade(false);
      this.isTransitioning = false;
      options?.after?.();
    }, 460);
  }

  private startNewGame(): void {
    this.audio.unlock();
    this.completedIds.clear();
    this.bossesDefeated.clear();
    this.ui.setBossesDefeated([]);
    this.inventory = [];
    this.abilitiesUnlocked = false;
    this.abilities.unlockAll(false);
    this.ui.setInventory(this.inventory);
    this.atmosphere = 'day';
    this.currentObjectiveId = 'bedroom_get_ready';
    this.activeHideSpot = null;
    this.ui.setHidingOverlay(false);
    this.player.stats = {
      health: 100,
      maxHealth: 100,
      stamina: 100,
      maxStamina: 100,
      stress: 8
    };
    this.player.setFlashlight(false);

    this.transitionTo('bedroom', {
      atmosphere: 'day',
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(OBJECTIVES[this.currentObjectiveId]);
        this.saveCheckpoint('Dev’s Bedroom');
        this.startDialogue(DIALOGUES.bedroom_intro);
      }
    });
  }

  private continueSavedGame(): void {
    const save = this.saveManager.load();
    if (!save) {
      this.startNewGame();
      return;
    }
    this.audio.unlock();
    this.completedIds = new Set(save.completedIds ?? []);
    this.bossesDefeated = new Set(Array.isArray(save.bossesDefeated) ? save.bossesDefeated : []);
    this.ui.setBossesDefeated(Array.from(this.bossesDefeated));
    this.inventory = Array.isArray(save.inventory) ? [...save.inventory] : [];
    this.abilitiesUnlocked = Boolean(save.abilitiesUnlocked);
    this.abilities.unlockAll(this.abilitiesUnlocked);
    this.ui.setInventory(this.inventory);

    const targetScene: SceneId =
      save.sceneId === 'bedroom' ||
      save.sceneId === 'bus_stop' ||
      save.sceneId === 'campus' ||
      save.sceneId === 'library' ||
      save.sceneId === 'auditorium'
        ? save.sceneId
        : 'campus';

    this.currentObjectiveId = OBJECTIVES[save.objectiveId] ? save.objectiveId : 'campus_meet_friends';
    this.atmosphere = save.atmosphere ?? 'day';
    this.player.stats = {
      ...save.stats,
      health: Math.max(70, save.stats.health || 100)
    };
    this.player.setFlashlight(this.atmosphere === 'horror' && targetScene === 'campus');
    this.activeHideSpot = null;
    this.ui.setHidingOverlay(false);

    this.transitionTo(targetScene, {
      atmosphere: this.atmosphere,
      spawn: save.player,
      after: () => {
        if (targetScene === 'auditorium') {
          this.enterAuditoriumNextBoss();
        } else {
          this.setMode('playing');
          this.ui.setObjective(OBJECTIVES[this.currentObjectiveId]);
          this.ui.showToast(`Loaded: ${save.checkpointName || 'Saved Checkpoint'}`);
        }
      }
    });
  }

  private resumeGame(): void {
    this.input.reset();
    this.setMode('playing');
    this.ui.setObjective(OBJECTIVES[this.currentObjectiveId]);
    this.ui.setAtmosphereVisual(this.atmosphere);
  }

  private returnToMenu(): void {
    this.activeSequence = null;
    this.onDialogueDone = null;
    this.activeHideSpot = null;
    this.ui.setHidingOverlay(false);
    this.input.setPointerLockEnabled(false);
    this.input.reset();
    this.transitionTo('campus', {
      atmosphere: 'day',
      showPlayer: true,
      spawn: { x: 0, y: 0, z: 14.5, yaw: Math.PI },
      after: () => {
        this.setMode('menu');
        this.ui.setHasSave(this.saveManager.hasSave());
      }
    });
  }

  private setMode(mode: GameMode): void {
    this.mode = mode;
    this.ui.setMode(mode);
    if (mode === 'playing') {
      this.input.setPointerLockEnabled(true);
      this.ui.setObjective(OBJECTIVES[this.currentObjectiveId]);
      this.ui.setAtmosphereVisual(this.atmosphere);
    } else {
      this.input.setPointerLockEnabled(false);
    }
  }

  private updateSettings(patch: Partial<GameSettings>): void {
    this.settings = this.settingsManager.update(patch);
    this.audio.setVolume(this.settings.volume);
    this.ui.setSettings(this.settings);
    this.applyQualityPreset();
  }

  private applyQualityPreset(): void {
    const preset = QUALITY_PRESETS[this.settings.quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.activeScene?.setShadowMapSize?.(preset.shadowMapSize, preset.shadows);

    if (preset.usePostProcessing) {
      if (!this.composer) {
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloomPass = new UnrealBloomPass(
          new THREE.Vector2(window.innerWidth, window.innerHeight),
          preset.bloomStrength,
          0.4,
          0.86
        );
        this.composer.addPass(this.bloomPass);
      } else if (this.bloomPass) {
        this.bloomPass.strength = preset.bloomStrength;
      }
      this.composer.setSize(window.innerWidth, window.innerHeight);
    } else if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null;
    }
  }

  private addInventoryItem(item: InventoryItem): void {
    if (this.inventory.some((i) => i.id === item.id)) return;
    this.inventory.push(item);
    this.ui.setInventory(this.inventory);
    this.audio.playItemPickup();
    this.ui.showToast(`Added to backpack: ${item.name}`);
  }

  private saveCheckpoint(checkpointName: string): void {
    const ok = this.saveManager.save({
      version: 4,
      timestamp: Date.now(),
      sceneId: this.currentSceneId === 'bus_ride' ? 'campus' : this.currentSceneId,
      player: {
        x: this.player.position.x,
        y: this.player.position.y,
        z: this.player.position.z,
        yaw: this.player.facingYaw
      },
      stats: { ...this.player.stats },
      atmosphere: this.atmosphere,
      objectiveId: this.currentObjectiveId,
      completedIds: Array.from(this.completedIds),
      inventory: [...this.inventory],
      abilitiesUnlocked: this.abilitiesUnlocked,
      bossesDefeated: Array.from(this.bossesDefeated),
      checkpointName
    });
    this.ui.setHasSave(ok || this.saveManager.hasSave());
    if (ok && this.mode !== 'menu') {
      this.ui.showToast(`Checkpoint saved: ${checkpointName}`);
    }
  }

  private setAtmosphere(mode: AtmosphereMode, withSting = true): void {
    this.atmosphere = mode;
    this.campusRef?.setAtmosphere(mode);
    this.audio.setAtmosphere(mode);
    this.ui.setAtmosphereVisual(mode);
    this.syncHorrorState();
    if (mode === 'horror' && withSting) {
      this.audio.playGateSlam();
      this.audio.playHorrorSting();
      if (!this.player.flashlightOn) {
        this.player.setFlashlight(true);
      }
    }
  }

  private damageActiveBoss(baseDamage: number, stunSec = 0, exposeSec = 0, isWeaknessHit = false): void {
    if (!this.activeBoss || this.activeBoss.defeated) return;
    if (exposeSec > 0) this.activeBoss.expose(exposeSec);
    if (stunSec > 0) this.activeBoss.stun(stunSec);

    const amount = isWeaknessHit ? baseDamage * 1.4 : baseDamage;
    const res = this.activeBoss.takeDamage(amount);
    this.audio.playBossHit(res.critical || isWeaknessHit);

    if (res.dealt > 0) {
      this.shakeTimer = res.critical || isWeaknessHit ? 0.24 : 0.14;
      this.shakeIntensity = res.critical || isWeaknessHit ? 0.14 : 0.08;
      this.ui.showToast(
        `${res.critical || isWeaknessHit ? 'CRITICAL ' : ''}-${res.dealt} HP to ${this.activeBoss.def.name}!`
      );
    }

    if (res.justDefeated) {
      const defeatedDef = this.activeBoss.def;
      this.audio.playBossDefeat();
      this.bossesDefeated.add(defeatedDef.id);
      this.ui.setBossesDefeated(Array.from(this.bossesDefeated));
      this.player.stats.health = Math.min(100, this.player.stats.health + 40);
      this.player.stats.stress = Math.max(0, this.player.stats.stress - 30);
      this.ui.updateBossHud(null);

      const nextId = BOSS_ORDER[defeatedDef.order] ?? null;
      this.startDialogue(defeatedDef.defeat, () => {
        if (nextId) {
          this.spawnBoss(nextId);
        } else {
          this.currentObjectiveId = 'phase5_done';
          this.saveCheckpoint('All 7 Bosses Defeated!');
          this.startFinaleScene('dimension');
        }
      });
    }
  }

  private triggerAbility(id: AbilityId): void {
    if (!this.abilities.trigger(id, this.player.position)) return;

    const boss = this.activeBoss && !this.activeBoss.defeated ? this.activeBoss : null;
    const bossDist = boss
      ? Math.hypot(boss.position.x - this.player.position.x, boss.position.z - this.player.position.z)
      : Infinity;
    const isWeak = boss?.def.weakness === id;

    if (id === 'echo_sense') {
      this.audio.playEchoSense();
      if (boss) {
        this.damageActiveBoss(isWeak ? 22 : 12, isWeak ? 2.0 : 0, 6.5, isWeak);
      } else {
        this.ui.showToast('Echo Sense activated');
      }
    } else if (id === 'pulse_break') {
      this.audio.playPulseBreak();
      if (boss && bossDist < 12.5) {
        this.damageActiveBoss(30, 2.4, 0, isWeak);
      } else if (this.gatekeeper.active) {
        const d = Math.hypot(
          this.gatekeeper.position.x - this.player.position.x,
          this.gatekeeper.position.z - this.player.position.z
        );
        if (d < 9.5) this.gatekeeper.stun(4.0, this.player.position, this.collision);
        this.ui.showToast('Pulse Break shockwave!');
      } else {
        this.ui.showToast('Pulse Break shockwave!');
      }
    } else if (id === 'mindflare') {
      this.audio.playMindflare();
      if (boss && bossDist < 20) {
        this.damageActiveBoss(26, 2.8, isWeak ? 4.0 : 0, isWeak);
      } else if (this.gatekeeper.active) {
        const d = Math.hypot(
          this.gatekeeper.position.x - this.player.position.x,
          this.gatekeeper.position.z - this.player.position.z
        );
        if (d < 14.5) this.gatekeeper.stun(5.2);
        this.ui.showToast('Mindflare flash!');
      } else {
        this.ui.showToast('Mindflare flash!');
      }
    } else if (id === 'memory_resist') {
      this.audio.playMemoryResist();
      this.player.stats.stress = Math.max(0, this.player.stats.stress - 40);
      if (boss) {
        this.player.stats.health = Math.min(100, this.player.stats.health + 16);
        if (isWeak) {
          this.damageActiveBoss(20, 1.5, 5.5, true);
        } else {
          this.ui.showToast('Memory Resist shield + heal (+16 HP)');
        }
      } else {
        this.ui.showToast('Memory Resist shield active (6s)');
      }
    }
  }

  private startDialogue(sequence: DialogueSequence, onDone?: () => void, isCinematic = false): void {
    this.activeSequence = sequence;
    this.activeLineIndex = 0;
    this.onDialogueDone = onDone ?? null;
    this.setMode(isCinematic ? 'cinematic' : 'dialogue');
    this.ui.showDialogue(sequence.lines[0], 0, sequence.lines.length);
  }

  private advanceDialogue(): void {
    if (!this.activeSequence) {
      this.resumeGame();
      return;
    }
    this.activeLineIndex += 1;
    if (this.activeLineIndex >= this.activeSequence.lines.length) {
      const done = this.onDialogueDone;
      this.activeSequence = null;
      this.onDialogueDone = null;
      this.ui.showDialogue(null);
      if (done) done();
      else this.resumeGame();
    } else {
      this.ui.showDialogue(
        this.activeSequence.lines[this.activeLineIndex],
        this.activeLineIndex,
        this.activeSequence.lines.length
      );
    }
  }

  // --- Scene Story Handlers ---

  private handlePickupId(): void {
    this.completedIds.add('pickup_id');
    this.addInventoryItem(ITEMS.college_id);
    if (this.completedIds.has('pickup_pass')) this.currentObjectiveId = 'bedroom_leave';
    this.startDialogue(DIALOGUES.pickup_id);
  }

  private handlePickupPass(): void {
    this.completedIds.add('pickup_pass');
    this.addInventoryItem(ITEMS.bus_pass);
    if (this.completedIds.has('pickup_id')) this.currentObjectiveId = 'bedroom_leave';
    this.startDialogue(DIALOGUES.pickup_pass);
  }

  private handleExitBedroom(): void {
    if (!this.completedIds.has('pickup_id') || !this.completedIds.has('pickup_pass')) {
      this.startDialogue(DIALOGUES.bedroom_door_locked);
      return;
    }
    this.audio.playDoorCreak();
    this.currentObjectiveId = 'bus_stop_board';
    this.transitionTo('bus_stop', {
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(OBJECTIVES[this.currentObjectiveId]);
        this.saveCheckpoint('Morning Bus Stop');
        this.startDialogue(DIALOGUES.bus_stop_arrival);
      }
    });
  }

  private handleBoardBus(): void {
    this.audio.playBusHorn();
    this.currentObjectiveId = 'bus_ride';
    this.transitionTo('bus_ride', {
      showPlayer: false,
      after: () => {
        this.ui.setObjective(OBJECTIVES[this.currentObjectiveId]);
        this.startDialogue(
          DIALOGUES.bus_ride_seq,
          () => {
            this.audio.playBusHorn();
            this.currentObjectiveId = 'campus_meet_friends';
            this.transitionTo('campus', {
              atmosphere: 'day',
              spawn: { x: 0, y: 0, z: 21.8, yaw: Math.PI },
              after: () => {
                this.setMode('playing');
                this.ui.setObjective(OBJECTIVES[this.currentObjectiveId]);
                this.saveCheckpoint('College Entrance');
                this.startDialogue(DIALOGUES.campus_arrival);
              }
            });
          },
          true
        );
      }
    });
  }

  private handleTalkFriends(): void {
    this.audio.playInteract();
    this.completedIds.add('talk_friends');
    this.campusRef?.setQuestMarker('friends', false);
    if (this.currentObjectiveId === 'campus_meet_friends') {
      this.currentObjectiveId = 'campus_meet_shetal';
    }
    this.startDialogue(DIALOGUES.meet_kunal_ishan, () => {
      this.resumeGame();
      this.saveCheckpoint('Courtyard — Met Friends');
    });
  }

  private handleTalkShetal(): void {
    this.audio.playInteract();
    this.completedIds.add('talk_shetal');
    this.campusRef?.setQuestMarker('shetal', false);
    this.addInventoryItem(ITEMS.notes);
    if (
      this.currentObjectiveId === 'campus_meet_friends' ||
      this.currentObjectiveId === 'campus_meet_shetal'
    ) {
      this.currentObjectiveId = 'campus_attend_class';
    }
    this.startDialogue(DIALOGUES.meet_shetal, () => {
      this.resumeGame();
      this.saveCheckpoint('Academic Block Steps');
    });
  }

  private handleTalkProfessor(): void {
    this.audio.playBellRing();
    this.completedIds.add('talk_professor');
    this.campusRef?.setQuestMarker('professor', false);
    this.currentObjectiveId = 'campus_dusk_shift';
    this.setAtmosphere('dusk', false);
    this.startDialogue(DIALOGUES.professor_lecture, () => {
      this.resumeGame();
      this.saveCheckpoint('Room 104 — After Class');
    });
  }

  private handleToggleHide(spot: HidingSpot): void {
    if (this.activeHideSpot) {
      this.audio.playHideToggle();
      const exit = this.activeHideSpot.exitPos;
      this.activeHideSpot = null;
      this.ui.setHidingOverlay(false);
      this.player.root.visible = true;
      this.player.setState(exit.x, exit.y, exit.z, this.player.facingYaw);
      this.ui.showToast('Left hiding spot');
      return;
    }

    const dist = Math.hypot(
      this.gatekeeper.position.x - this.player.position.x,
      this.gatekeeper.position.z - this.player.position.z
    );
    if (
      this.gatekeeper.active &&
      this.gatekeeper.state === 'chase' &&
      dist < 6.2 &&
      this.gatekeeper.canSeePosition(this.player.position, 6.5)
    ) {
      this.audio.playEnemyAlert();
      this.ui.showToast('The Gatekeeper saw you enter!');
      this.handlePlayerHit(34, 'Hit by the Gatekeeper! Run or use [2] Pulse Break!');
      return;
    }

    this.audio.playHideToggle();
    this.activeHideSpot = spot;
    this.ui.setHidingOverlay(true);
    this.player.root.visible = false;
    this.player.setFlashlight(false);
    this.ui.showToast('Hidden — press [E] to exit');
  }

  private handlePickupGateKey(): void {
    this.addInventoryItem(ITEMS.gate_key);
    this.campusRef?.setGateKeyVisible(false);
    this.currentObjectiveId = 'horror_unlock_gate';
    this.gatekeeper.notifyNoise(this.player.position, 18);
    this.startDialogue(DIALOGUES.found_gate_key, () => {
      this.resumeGame();
      this.saveCheckpoint('Found Gate Key');
    });
  }

  private handleInteractGate(): void {
    const hasKey = this.inventory.some((i) => i.id === ITEMS.gate_key.id);
    if (!hasKey) {
      this.audio.playGateSlam();
      this.gatekeeper.notifyNoise(this.player.position, 16);
      this.startDialogue(DIALOGUES.gate_locked);
      return;
    }

    this.audio.playKeyUnlock();
    this.completedIds.add('gate_unlocked');
    this.currentObjectiveId = 'phase3_done';
    this.syncHorrorState();
    this.saveCheckpoint('Main Gate Unlocked — Aria Arrives');
    this.startDialogue(DIALOGUES.unlocked_gate);
  }

  private handleTalkAriaCampus(): void {
    this.audio.playRitualChime();
    this.startDialogue(DIALOGUES.aria_gate_encounter);
  }

  private handleEnterLibrary(): void {
    this.audio.playDoorCreak();
    this.currentObjectiveId = this.abilitiesUnlocked ? 'pond_ritual' : 'library_explore';
    this.transitionTo('library', {
      atmosphere: 'horror',
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(OBJECTIVES[this.currentObjectiveId]);
        this.saveCheckpoint('Restricted Library');
      }
    });
  }

  private handleTalkAriaLibrary(): void {
    this.audio.playInteract();
    this.startDialogue(DIALOGUES.aria_library);
  }

  private handleClaimTome(): void {
    this.audio.playRitualChime();
    this.abilitiesUnlocked = true;
    this.abilities.unlockAll(true);
    this.addInventoryItem(ITEMS.ritual_tome);
    this.currentObjectiveId = 'pond_ritual';
    this.saveCheckpoint('Abilities Awakened');
    this.startDialogue(DIALOGUES.claim_ritual_tome);
  }

  private handleExitLibrary(): void {
    this.audio.playDoorCreak();
    this.transitionTo('campus', {
      atmosphere: 'horror',
      spawn: { x: -10.5, y: 0.42, z: -3.2, yaw: 0 },
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(OBJECTIVES[this.currentObjectiveId]);
      }
    });
  }

  private handleActivatePondRitual(): void {
    this.audio.playRitualChime();
    this.completedIds.add('pond_ritual_done');
    this.addInventoryItem(ITEMS.pond_vessel);
    this.currentObjectiveId = 'phase4_done';
    this.syncHorrorState();
    this.saveCheckpoint('Pond Ritual Complete');
    this.startDialogue(DIALOGUES.pond_ritual_scene);
  }

  private handlePlayerHit(baseDmg = 34, toastMsg = 'You took damage!'): void {
    if (this.mode !== 'playing') return;
    this.audio.playDamageHit();
    this.ui.triggerDamageFlash();
    this.shakeTimer = 0.28;
    this.shakeIntensity = 0.2;
    const dmg = Math.round(this.abilities.isResistActive() ? baseDmg * 0.48 : baseDmg);
    this.player.stats.health = Math.max(0, this.player.stats.health - dmg);
    this.player.stats.stress = Math.min(100, this.player.stats.stress + (this.abilities.isResistActive() ? 6 : 22));

    if (this.player.stats.health <= 0) {
      this.activeHideSpot = null;
      this.ui.setHidingOverlay(false);
      this.player.root.visible = true;
      this.ui.updateBossHud(null);
      this.setMode('gameover');
    } else {
      this.ui.showToast(toastMsg);
    }
  }

  private handleNoticeBoard(): void {
    this.audio.playInteract();
    this.completedIds.add('notice_board');
    this.startDialogue(DIALOGUES.notice_board);
  }

  private handleBlackboard(): void {
    this.audio.playInteract();
    this.completedIds.add('classroom_blackboard');
    this.startDialogue(DIALOGUES.classroom_board);
  }

  private handleCanteen(): void {
    this.audio.playInteract();
    this.completedIds.add('canteen');
    this.startDialogue(DIALOGUES.canteen);
  }

  private handlePond(): void {
    this.audio.playInteract();
    this.completedIds.add('pond');
    this.startDialogue(DIALOGUES.pond);
  }

  private handleWatchman(): void {
    this.audio.playInteract();
    this.completedIds.add('watchman');
    this.startDialogue(DIALOGUES.watchman_cabin);
  }

  private cycleAtmosphere(): void {
    this.audio.playBellRing();
    this.activeHideSpot = null;
    this.ui.setHidingOverlay(false);
    this.player.root.visible = true;
    const next: AtmosphereMode =
      this.atmosphere === 'day' ? 'dusk' : this.atmosphere === 'dusk' ? 'horror' : 'day';
    this.setAtmosphere(next, true);
    if (next === 'horror') {
      this.completedIds.delete('gate_unlocked');
      this.currentObjectiveId = 'horror_find_key';
      this.syncHorrorState();
      this.saveCheckpoint('After Hours — Gatekeeper Patrol');
      this.startDialogue(DIALOGUES.horror_preview);
    } else if (next === 'dusk') {
      this.ui.showToast('Time shifts to Dusk (6:15 PM)');
    } else {
      this.ui.showToast('Returned to Morning Campus');
    }
  }

  private findNearestInteractable(): Interactable | null {
    if (this.activeHideSpot) {
      return {
        id: 'exit_hide',
        label: 'Exit Hiding Spot',
        position: this.activeHideSpot.exitPos,
        radius: 99,
        enabled: true,
        onInteract: () => this.handleToggleHide(this.activeHideSpot!)
      };
    }

    const list = this.activeScene?.getInteractables() ?? [];
    const priorityIds = new Set([
      'pond_ritual',
      'pickup_gate_key',
      'locked_main_gate',
      'enter_auditorium',
      'enter_library',
      'claim_tome',
      'aria_truth',
      'mem_kunal',
      'mem_ishan',
      'mem_shetal'
    ]);
    let best: Interactable | null = null;
    let bestDist = Infinity;
    let bestPriority = false;
    const px = this.player.position.x;
    const pz = this.player.position.z;

    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item.enabled) continue;
      const dist = Math.hypot(item.position.x - px, item.position.z - pz);
      if (dist > item.radius) continue;
      const isPriority = priorityIds.has(item.id);
      if (
        !best ||
        (isPriority && !bestPriority) ||
        (isPriority === bestPriority && dist < bestDist)
      ) {
        best = item;
        bestDist = dist;
        bestPriority = isPriority;
      }
    }
    return best;
  }

  private handleResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
  };

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsed += dt;

    this.fpsAccum += dt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.4) {
      this.fpsDisplay = this.fpsFrames / this.fpsAccum;
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // Global mute shortcut [M] works anytime
    if (this.input.wasPressed('KeyM')) {
      const muted = this.audio.toggleMute();
      this.ui.showToast(muted ? 'Audio muted [M]' : 'Audio unmuted [M]');
    }

    if (this.mode === 'playing') {
      if (this.input.wasPressed('Escape')) {
        this.setMode('paused');
      } else if (this.input.wasPressed('KeyI') || this.input.wasPressed('Tab')) {
        this.setMode('paused');
        this.ui.toggleInventory();
      } else {
        if (this.input.wasPressed('Digit1')) this.triggerAbility('echo_sense');
        if (this.input.wasPressed('Digit2')) this.triggerAbility('pulse_break');
        if (this.input.wasPressed('Digit3')) this.triggerAbility('mindflare');
        if (this.input.wasPressed('Digit4')) this.triggerAbility('memory_resist');

        this.nearestInteract = this.findNearestInteractable();
        if (this.input.wasPressed('KeyE') && this.nearestInteract) {
          this.nearestInteract.onInteract();
        }
      }
    } else if (this.mode === 'dialogue' || this.mode === 'cinematic') {
      if (this.input.wasPressed('KeyE') || this.input.wasPressed('Space') || this.input.wasPressed('Enter')) {
        this.audio.playUiClick();
        this.advanceDialogue();
      } else if (this.mode === 'dialogue' && this.input.wasPressed('Escape')) {
        const done = this.onDialogueDone;
        this.activeSequence = null;
        this.onDialogueDone = null;
        this.ui.showDialogue(null);
        if (done) done();
        else this.resumeGame();
      }
    } else if (this.mode === 'paused') {
      if (this.input.wasPressed('Escape')) {
        this.resumeGame();
      }
    }

    if (this.currentSceneId === 'hospital' && this.hospitalRef) {
      this.hospitalRef.update(dt, this.elapsed, undefined, () => this.audio.playHospitalBeep());
    } else {
      this.activeScene?.update(dt, this.elapsed, this.player.position);
    }
    this.abilities.update(dt, this.elapsed, this.player.position);
    this.gatekeeper.setEchoHighlighted(this.abilities.isEchoActive());

    if (this.mode === 'menu') {
      const t = this.elapsed * 0.14;
      this.camera.position.set(
        Math.sin(t) * 8.5 + 4.5,
        4.6 + Math.sin(t * 0.7) * 0.5,
        15.8 + Math.cos(t * 0.6) * 1.4
      );
      this.camera.lookAt(0, 3.0, -4.5);
      this.player.root.position.set(0, 0, 14.5);
    } else if (this.currentSceneId === 'bus_ride' && this.busRideRef) {
      const cam = this.busRideRef.getCameraTransform(this.elapsed);
      this.camera.position.copy(cam.pos);
      this.camera.lookAt(cam.look);
    } else if (this.currentSceneId === 'hospital' && this.hospitalRef) {
      const cam = this.hospitalRef.getCameraTransform(this.elapsed);
      this.camera.position.lerp(cam.pos, Math.min(1, dt * 1.4));
      this.camera.lookAt(cam.look);
    } else if (this.activeHideSpot) {
      const s = this.activeHideSpot;
      const sway = Math.sin(this.elapsed * 1.4) * 0.04;
      this.camera.position.set(s.position.x + sway, s.position.y, s.position.z);
      this.camera.lookAt(s.lookTarget.x, s.lookTarget.y, s.lookTarget.z);
    } else {
      this.player.update({
        dt,
        elapsed: this.elapsed,
        input: this.input,
        collision: this.collision,
        audio: this.audio,
        camera: this.camera,
        sensitivity: this.settings.sensitivity,
        invertY: this.settings.invertY,
        atmosphere: this.atmosphere,
        allowControl: this.mode === 'playing'
      });

      if (this.mode === 'playing' && this.gatekeeper.active) {
        this.noiseTimer += dt;
        if (this.player.isSprinting && this.noiseTimer >= 0.45) {
          this.noiseTimer = 0;
          this.gatekeeper.notifyNoise(this.player.position, 13.5);
        }
      }
    }

    // Active Gatekeeper AI (campus horror phase)
    if (this.mode === 'playing' && this.gatekeeper.active) {
      this.gatekeeper.update({
        dt,
        elapsed: this.elapsed,
        playerPos: this.player.position,
        playerCrouching: this.player.isCrouching,
        playerFlashlightOn: this.player.flashlightOn,
        playerHidden: Boolean(this.activeHideSpot),
        collision: this.collision,
        onAttackPlayer: () => this.handlePlayerHit(34, 'Hit by the Gatekeeper! Run or use [2] Pulse Break!'),
        onAlert: () => {
          this.audio.playEnemyAlert();
          this.player.stats.stress = Math.min(
            100,
            this.player.stats.stress + (this.abilities.isResistActive() ? 5 : 18)
          );
        }
      });
      if (this.gatekeeper.state === 'chase' && !this.abilities.isResistActive()) {
        this.player.stats.stress = Math.min(100, this.player.stats.stress + 10 * dt);
      }
    }

    // Active Auditorium Boss Battle & Memory Orbs
    if (this.mode === 'playing' && this.currentSceneId === 'auditorium' && this.auditoriumRef) {
      if (this.auditoriumRef.checkOrbPickup(this.player.position)) {
        this.audio.playOrbCollect();
        this.player.stats.health = Math.min(100, this.player.stats.health + 22);
        this.player.stats.stress = Math.max(0, this.player.stats.stress - 18);
        this.abilities.resetCooldowns();
        this.ui.showToast('Memory Orb: +22 HP & cooldowns reset!');
      }

      if (this.activeBoss) {
        this.activeBoss.update({
          dt,
          elapsed: this.elapsed,
          playerPos: this.player.position,
          playerGrounded: this.player.isGrounded,
          collision: this.collision,
          onPlayerHit: (damage, label) => this.handlePlayerHit(damage, label),
          onBossAttackSfx: () => this.audio.playBossAttack(),
          onPhaseTwo: () => {
            this.audio.playBossIntro();
            this.ui.showToast(`${this.activeBoss?.def.name} enters Phase II!`);
          }
        });
        this.ui.updateBossHud(
          this.activeBoss.getHudState(this.activeBoss.def.order - 1, BOSS_ORDER.length)
        );
      }
    } else if (this.mode === 'playing') {
      this.ui.updateBossHud(null);
    }

    if (this.mode !== 'menu') {
      this.audio.update(dt, this.player.stats.stress);
    }

    // Subtle impact screen-shake on damage & critical boss hits
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const amt = this.shakeIntensity * (this.shakeTimer / 0.28);
      this.camera.position.x += (Math.random() - 0.5) * amt;
      this.camera.position.y += (Math.random() - 0.5) * amt;
    }

    // Global mute shortcut [M] works anytime
    if (this.input.wasPressed('KeyM')) {
      const muted = this.audio.toggleMute();
      this.ui.showToast(muted ? 'Audio muted [M]' : 'Audio unmuted [M]');
    }

    if (this.mode === 'playing') {
      this.ui.updateHUD(
        this.player.stats,
        this.nearestInteract,
        this.fpsDisplay,
        this.player.isCrouching,
        this.player.isSprinting,
        this.player.flashlightOn,
        this.activeHideSpot ? 'hidden' : this.gatekeeper.detection,
        this.gatekeeper.active
      );
      this.ui.updateAbilities(this.abilities.getList(), this.abilities.isResistActive());
    }

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.input.endFrame();
  };
}
