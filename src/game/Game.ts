import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { AbilitySystem } from '../core/AbilitySystem';
import { AudioManager } from '../core/AudioManager';
import { CollisionWorld } from '../core/CollisionWorld';
import {
  applyPbrDetailPass,
  clearVolumetricBeamRegistry,
  createHorrorGradePass,
  decorateBossEnvironmentRealism,
  EnvironmentLightingManager,
  updateVolumetricBeams
} from '../core/GraphicsPipeline';
import { InputManager } from '../core/InputManager';
import { updateWetFloorUniforms } from '../core/ReflectiveFloorShader';
import { ScreenSpacePass } from '../core/ScreenSpacePass';
import { SaveManager } from '../core/SaveManager';
import { SettingsManager } from '../core/SettingsManager';
import { BOSS_DEFINITIONS, BOSS_ORDER } from '../data/bossData';
import {
  NIGHTMARE_DIALOGUES,
  NIGHTMARE_ITEMS,
  NIGHTMARE_OBJECTIVES
} from '../data/nightmareData';
import {
  CAMPUS_BUILDING_DIALOGUES,
  CAMPUS_BUILDING_ITEMS,
  CAMPUS_BUILDING_OBJECTIVES
} from '../data/campusBuildingsData';
import { DIALOGUES, ITEMS, OBJECTIVES } from '../data/storyData';
import { BossEntity } from '../entities/BossEntity';
import { CampusGuardianBoss } from '../entities/CampusGuardianBoss';
import { DrownedProfessorBoss } from '../entities/DrownedProfessorBoss';
import { GatekeeperAI } from '../entities/EnemyAI';
import { HeadmasterBoss } from '../entities/HeadmasterBoss';
import { LastStudentBoss } from '../entities/LastStudentBoss';
import { MemoryEaterBoss } from '../entities/MemoryEaterBoss';
import { PlayerController } from '../entities/PlayerController';
import { PuppetMasterBoss } from '../entities/PuppetMasterBoss';
import { TheOneWaitingBoss } from '../entities/TheOneWaitingBoss';
import { WardenBoss } from '../entities/WardenBoss';
import { AdminTowerScene } from '../environments/AdminTowerScene';
import { AuditoriumScene } from '../environments/AuditoriumScene';
import { BedroomScene } from '../environments/BedroomScene';
import { BusRideScene } from '../environments/BusRideScene';
import { BusStopScene } from '../environments/BusStopScene';
import { CampusBuildingScene, type CampusBuildingKind } from '../environments/CampusBuildingsScene';
import { CollegeCampus } from '../environments/CollegeCampus';
import { DimensionScene } from '../environments/DimensionScene';
import { ExamBlockScene } from '../environments/ExamBlockScene';
import { FinalNightmareScene } from '../environments/FinalNightmareScene';
import { FloodedLabScene } from '../environments/FloodedLabScene';
import { HospitalScene } from '../environments/HospitalScene';
import { HostelScene } from '../environments/HostelScene';
import { InfiniteLibraryScene } from '../environments/InfiniteLibraryScene';
import { LibraryScene } from '../environments/LibraryScene';
import { NightmareHubScene } from '../environments/NightmareHubScene';
import { TheatreScene } from '../environments/TheatreScene';
import { createSharedPbrMaps, type PbrDetailMaps } from '../environments/textures';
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
  type NightmareBossId,
  type ObjectiveData,
  type PlayerUpgrades,
  type SceneId
} from '../types';
import { UIManager } from '../ui/UIManager';

interface StaticVisibilityChunk {
  object: THREE.Object3D;
  localBounds: THREE.Box3;
}

interface ActiveScene {
  group?: THREE.Group;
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
  private postKey = '';
  private adaptiveScale = 1;
  private scaleTimer = 0;
  private scaleFrames = 0;
  private headroom = 0;
  private readonly bufferSize = new THREE.Vector2();
  private readonly flashDirection = new THREE.Vector3();
  private gradePass: ShaderPass | null = null;
  private readonly envLighting: EnvironmentLightingManager;
  private readonly sharedPbr: PbrDetailMaps;
  private activeWetFloors: THREE.ShaderMaterial[] = [];
  private damagePostPulse = 0;

  // Rendering-only visibility optimization; never hides gameplay entities.
  private readonly visibilityChunks: StaticVisibilityChunk[] = [];
  private readonly hiddenRenderChunks: THREE.Object3D[] = [];
  private readonly cameraFrustum = new THREE.Frustum();
  private readonly viewProjection = new THREE.Matrix4();
  private readonly worldChunkBounds = new THREE.Box3();
  private readonly inverseChunkMatrix = new THREE.Matrix4();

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
  private examBlockRef: ExamBlockScene | null = null;
  private lastStudentBoss: LastStudentBoss | null = null;
  private hostelRef: HostelScene | null = null;
  private wardenBoss: WardenBoss | null = null;
  private floodedLabRef: FloodedLabScene | null = null;
  private drownedBoss: DrownedProfessorBoss | null = null;
  private theatreRef: TheatreScene | null = null;
  private puppetBoss: PuppetMasterBoss | null = null;
  private infLibRef: InfiniteLibraryScene | null = null;
  private memoryEaterBoss: MemoryEaterBoss | null = null;
  private adminTowerRef: AdminTowerScene | null = null;
  private headmasterBoss: HeadmasterBoss | null = null;
  private finalSceneRef: FinalNightmareScene | null = null;
  private finalBoss: TheOneWaitingBoss | null = null;
  private campusBuildingRef: CampusBuildingScene | null = null;
  private campusGuardian: CampusGuardianBoss | null = null;
  private campusReturnPos: { x: number; z: number; yaw: number } = { x: 0, z: 21.8, yaw: Math.PI };
  private campusSavedObjectiveId: string | null = null;
  private finalTruthSolved = false;
  private voidFallCooldown = 0;
  private objectiveErased = false;
  private activeBoss: BossEntity | null = null;
  private activeBossId: BossId = 'roll_caller';
  private bossesDefeated = new Set<BossId>();
  private nightmareDefeated = new Set<NightmareBossId>();
  private secretsFound = new Set<string>();
  private upgrades: PlayerUpgrades = {
    echoSenseUpgraded: false,
    staminaUpgraded: false,
    pulseBreakUpgraded: false,
    mindflareMastered: false,
    memoryResistAdvanced: false,
    finalUpgrade: false
  };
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
    this.envLighting = new EnvironmentLightingManager(this.renderer);
    this.sharedPbr = createSharedPbrMaps();
    this.input = new InputManager(canvas);

    this.ui = new UIManager(uiRoot, vignette, this.settings, {
      onNewGame: () => this.startNewGame(),
      onContinue: () => this.continueSavedGame(),
      onResume: () => this.resumeGame(),
      onSaveGame: () => this.saveCheckpoint('Manual Checkpoint'),
      onReturnToMenu: () => this.returnToMenu(),
      onRetryCheckpoint: () => this.retryAfterGameOver(),
      onSelectBoss: (bossId) => this.launchBossFight(bossId),
      onSelectNightmare: (target) => this.launchNightmareTarget(target),
      onStartFinale: (scene) => this.startFinaleScene(scene),
      onClockPuzzleSolved: () => this.handleClockPuzzleSolved(),
      onClockPuzzleTick: () => this.audio.playClockTick(),
      onKeypadPuzzleSolved: () => this.handleHostelKeypadSolved(),
      onCircuitPuzzleSolved: () => this.handleLabCircuitSolved(),
      onStagePuzzleSolved: () => this.handleTheatreStageSolved(),
      onMemoryPuzzleSolved: () => this.handleMemoryPuzzleSolved(),
      onAdminPuzzleSolved: () => this.handleAdminPuzzleSolved(),
      onFinalTruthSolved: () => this.handleFinalTruthSolved(),
      onFinalChoiceSelected: (choice) => this.handleFinalChoice(choice),
      onCampusBuildingPuzzleSolved: (kind) => this.handleCampusBuildingPuzzleSolved(kind),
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
    this.releaseSceneShadows();
    this.player.flashlight.dispose();
    this.activeScene?.dispose();
    this.gatekeeper.dispose(this.scene);
    this.abilities.dispose();
    this.audio.dispose();
    this.envLighting.dispose();
    this.sharedPbr.dispose();
    this.disposePostProcessing();
    this.renderer.dispose();
  }

  private clearActiveBoss(): void {
    if (this.activeBoss) {
      this.activeBoss.dispose();
      this.activeBoss = null;
    }
    if (this.lastStudentBoss) {
      this.lastStudentBoss.dispose();
      this.lastStudentBoss = null;
    }
    if (this.wardenBoss) {
      this.wardenBoss.dispose();
      this.wardenBoss = null;
    }
    if (this.drownedBoss) {
      this.drownedBoss.dispose();
      this.drownedBoss = null;
    }
    if (this.puppetBoss) {
      this.puppetBoss.dispose();
      this.puppetBoss = null;
    }
    if (this.memoryEaterBoss) {
      this.memoryEaterBoss.dispose();
      this.memoryEaterBoss = null;
    }
    if (this.headmasterBoss) {
      this.headmasterBoss.dispose();
      this.headmasterBoss = null;
    }
    if (this.finalBoss) {
      this.finalBoss.dispose();
      this.finalBoss = null;
    }
    if (this.campusGuardian) {
      this.campusGuardian.dispose();
      this.campusGuardian = null;
    }
    this.finalTruthSolved = false;
    this.objectiveErased = false;
    this.ui.updateBossHud(null);
  }

  private getObjective(id: string): ObjectiveData {
    return (
      CAMPUS_BUILDING_OBJECTIVES[id] ??
      NIGHTMARE_OBJECTIVES[id] ??
      OBJECTIVES[id] ??
      OBJECTIVES.explore_campus
    );
  }

  private loadScene(id: SceneId, showPlayer = true): void {
    this.restoreRenderVisibility();
    this.visibilityChunks.length = 0;
    this.scaleTimer = this.scaleFrames = this.headroom = 0;
    this.clearActiveBoss();
    this.releaseSceneShadows();
    clearVolumetricBeamRegistry();
    if (this.activeScene) {
      this.activeScene.dispose();
      this.activeScene = null;
      this.campusRef = null;
      this.busRideRef = null;
      this.auditoriumRef = null;
      this.dimensionRef = null;
      this.hospitalRef = null;
      this.examBlockRef = null;
      this.hostelRef = null;
      this.floodedLabRef = null;
      this.theatreRef = null;
      this.infLibRef = null;
      this.adminTowerRef = null;
      this.finalSceneRef = null;
      this.campusBuildingRef = null;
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
    } else if (id === 'nightmare_hub') {
      this.activeScene = new NightmareHubScene(
        this.scene,
        this.collision,
        {
          onTalkAria: () => this.handleTalkAriaHub(),
          onInteractDoor: (doorId, unlocked, implemented) =>
            this.handleInteractNightmareDoor(doorId, unlocked, implemented),
          onReturnSurface: () => this.handleReturnToSurfaceCampus()
        },
        this.nightmareDefeated
      );
      this.player.setState(0, 0, 8.2, Math.PI);
      this.player.setFlashlight(true);
    } else if (id === 'exam_block') {
      const exam = new ExamBlockScene(
        this.scene,
        this.collision,
        {
          onPickupSheet1: () => this.handleExamSheet1(),
          onPickupSheet2: () => this.handleExamSheet2(),
          onPickupFinalSheet: () => this.handleExamFinalSheet(),
          onOpenClockPuzzle: () => this.handleOpenClockPuzzle(),
          onInspectSecretPhoto: () => this.handleExamSecretPhoto(),
          onInspectSecretTape: () => this.handleExamSecretTape(),
          onInspectDeskClue: () => this.startDialogue(NIGHTMARE_DIALOGUES.exam_empty_desk_clue),
          onToggleHide: (spot) => this.handleToggleHide(spot),
          onTearCorruptedSheet: () => this.handleTearCorruptedSheet(),
          onExitExamBlock: () => this.enterNightmareHub(false)
        },
        {
          hasSheet1: this.completedIds.has('exam_sheet_1'),
          hasSheet2: this.completedIds.has('exam_sheet_2'),
          safeUnlocked: this.completedIds.has('exam_clock_solved'),
          bossDefeated: this.nightmareDefeated.has('last_student')
        }
      );
      this.activeScene = exam;
      this.examBlockRef = exam;
      this.lastStudentBoss = new LastStudentBoss(this.scene);
      if (this.nightmareDefeated.has('last_student')) {
        this.lastStudentBoss.setAlreadyDefeated();
      }
      this.player.setState(0, 0, 14.0, Math.PI);
      this.player.setFlashlight(true);
    } else if (id === 'hostel_block') {
      const hostel = new HostelScene(
        this.scene,
        this.collision,
        {
          onPickupKey102: () => this.handleHostelKey102(),
          onUnlockRoom102: () => this.handleHostelUnlock102(),
          onRescueStudent: () => this.handleHostelRescueStudent(),
          onRestorePower: () => this.handleHostelRestorePower(),
          onOpenSecurityKeypad: () => this.handleOpenHostelKeypad(),
          onInspectSecretDiary: () => this.handleHostelSecretDiary(),
          onInspectSecretTape: () => this.handleHostelSecretTape(),
          onToggleHide: (spot) => this.handleToggleHide(spot),
          onSmashRelay: (idx) => this.handleSmashHostelRelay(idx),
          onExitHostel: () => this.enterNightmareHub(false)
        },
        {
          hasKey102: this.completedIds.has('hostel_key_102'),
          room102Unlocked: this.completedIds.has('hostel_102_open'),
          studentRescued: this.completedIds.has('hostel_student_rescued'),
          powerRestored: this.completedIds.has('hostel_power_on'),
          bossDefeated: this.nightmareDefeated.has('warden')
        }
      );
      this.activeScene = hostel;
      this.hostelRef = hostel;
      this.wardenBoss = new WardenBoss(this.scene);
      if (this.nightmareDefeated.has('warden')) {
        this.wardenBoss.setAlreadyDefeated();
      }
      this.player.setState(0, 0, 14.0, Math.PI);
      this.player.setFlashlight(true);
    } else if (id === 'flooded_lab') {
      const lab = new FloodedLabScene(
        this.scene,
        this.collision,
        {
          onActivatePumpA: () => this.handleLabPump('A'),
          onActivatePumpB: () => this.handleLabPump('B'),
          onOpenCircuitPuzzle: () => this.handleOpenLabCircuit(),
          onReadNote1: () => {
            this.addInventoryItem(NIGHTMARE_ITEMS.lab_notes_1);
            this.startDialogue(NIGHTMARE_DIALOGUES.lab_note_1);
          },
          onReadNote2: () => {
            this.addInventoryItem(NIGHTMARE_ITEMS.lab_notes_2);
            this.startDialogue(NIGHTMARE_DIALOGUES.lab_note_2);
          },
          onInspectSecretTape: () => {
            this.secretsFound.add('lab_tape');
            this.addInventoryItem(NIGHTMARE_ITEMS.secret_lab_tape);
            this.startDialogue(NIGHTMARE_DIALOGUES.lab_secret_tape);
          },
          onInspectSecretMemo: () => {
            this.secretsFound.add('lab_memo');
            this.addInventoryItem(NIGHTMARE_ITEMS.secret_hod_memo);
            this.startDialogue(NIGHTMARE_DIALOGUES.lab_secret_memo);
          },
          onPullDrainValve: () => this.handleLabDrainValve(),
          onTriggerOverload: () => this.handleLabOverload(),
          onLurkerHit: () => {
            this.audio.playWaterSurge();
            this.handlePlayerHit(20, 'Water Lurker grabbed you! Use dry steel platforms or [2] Pulse Break!');
          },
          onExitLab: () => this.enterNightmareHub(false)
        },
        {
          pumpA: this.completedIds.has('lab_pump_a'),
          pumpB: this.completedIds.has('lab_pump_b'),
          circuitSolved: this.completedIds.has('lab_circuit_solved'),
          bossDefeated: this.nightmareDefeated.has('drowned_professor')
        }
      );
      this.activeScene = lab;
      this.floodedLabRef = lab;
      this.drownedBoss = new DrownedProfessorBoss(this.scene);
      if (this.nightmareDefeated.has('drowned_professor')) {
        this.drownedBoss.setAlreadyDefeated();
      }
      this.player.setState(0, 0.55, 11.4, Math.PI);
      this.player.setFlashlight(true);
    } else if (id === 'theatre_workshop') {
      const cutList: number[] = [];
      [0, 1, 2].forEach((n) => {
        if (this.completedIds.has(`th_string_${n}`)) cutList.push(n);
      });
      const theatre = new TheatreScene(
        this.scene,
        this.collision,
        {
          onInspectFakePuppet: () => {
            this.audio.playPuppetClatter();
            this.player.stats.stress = Math.min(100, this.player.stats.stress + 12);
            this.startDialogue(NIGHTMARE_DIALOGUES.theatre_fake_puppet);
          },
          onInspectRealMemory: () => {
            this.audio.playRitualChime();
            this.addInventoryItem(NIGHTMARE_ITEMS.theatre_script);
            this.startDialogue(NIGHTMARE_DIALOGUES.theatre_real_memory);
          },
          onCutString: (idx) => this.handleTheatreCutString(idx),
          onOpenStageConsole: () => this.handleOpenTheatreConsole(),
          onInspectSecretLedger: () => {
            this.secretsFound.add('th_ledger');
            this.addInventoryItem(NIGHTMARE_ITEMS.secret_carver_ledger);
            this.startDialogue(NIGHTMARE_DIALOGUES.theatre_secret_ledger);
          },
          onInspectSecretScript: () => {
            this.secretsFound.add('th_script');
            this.addInventoryItem(NIGHTMARE_ITEMS.secret_act_iv);
            this.startDialogue(NIGHTMARE_DIALOGUES.theatre_secret_script);
          },
          onDestroyWinch: (idx) => this.handleDestroyTheatreWinch(idx),
          onPatrolHit: () => {
            this.audio.playPuppetClatter();
            this.handlePlayerHit(20, 'Wooden Puppet struck you! Use [2] Pulse Break II to stun patrols!');
          },
          onExitTheatre: () => this.enterNightmareHub(false)
        },
        {
          cutStrings: cutList,
          stagePuzzleSolved: this.completedIds.has('th_stage_solved'),
          bossDefeated: this.nightmareDefeated.has('puppet_master')
        }
      );
      this.activeScene = theatre;
      this.theatreRef = theatre;
      this.puppetBoss = new PuppetMasterBoss(this.scene);
      if (this.nightmareDefeated.has('puppet_master')) {
        this.puppetBoss.setAlreadyDefeated();
      }
      this.player.setState(0, 0, 13.5, Math.PI);
      this.player.setFlashlight(true);
    } else if (id === 'infinite_library') {
      const gens: number[] = [];
      [0, 1, 2].forEach((n) => {
        if (this.completedIds.has(`il_gen_${n}`)) gens.push(n);
      });
      const inf = new InfiniteLibraryScene(
        this.scene,
        this.collision,
        {
          onCollectGenuine: (idx) => this.handleInfLibGenuine(idx),
          onTouchFakeMemory: () => {
            this.audio.playMemoryGlitch();
            this.handlePlayerHit(18, 'False memory burned your mind! Use [1] Echo Sense II!');
            this.startDialogue(NIGHTMARE_DIALOGUES.memlib_fake_memory);
          },
          onOpenReconstructAltar: () => this.handleOpenMemoryAltar(),
          onInspectSecretRedacted: () => {
            this.secretsFound.add('il_redacted');
            this.addInventoryItem(NIGHTMARE_ITEMS.secret_redacted_vol);
            this.startDialogue(NIGHTMARE_DIALOGUES.memlib_secret_redacted);
          },
          onInspectSecretAria: () => {
            this.secretsFound.add('il_aria_book');
            this.addInventoryItem(NIGHTMARE_ITEMS.secret_aria_book);
            this.startDialogue(NIGHTMARE_DIALOGUES.memlib_secret_aria);
          },
          onIgniteTrueBeacon: (idx) => this.handleIgniteMemoryBeacon(idx),
          onExitLibrary: () => this.enterNightmareHub(false)
        },
        {
          genuineIds: gens,
          reconstructed: this.completedIds.has('il_reconstructed'),
          bossDefeated: this.nightmareDefeated.has('memory_eater')
        }
      );
      this.activeScene = inf;
      this.infLibRef = inf;
      this.memoryEaterBoss = new MemoryEaterBoss(this.scene);
      if (this.nightmareDefeated.has('memory_eater')) {
        this.memoryEaterBoss.setAlreadyDefeated();
      }
      this.player.setState(0, 0, 13.8, Math.PI);
      this.player.setFlashlight(true);
    } else if (id === 'admin_tower') {
      const docs: number[] = [];
      [0, 1, 2].forEach((n) => {
        if (this.completedIds.has(`at_doc_${n}`)) docs.push(n);
      });
      const brks: number[] = [];
      [0, 1].forEach((n) => {
        if (this.completedIds.has(`at_breaker_${n}`)) brks.push(n);
      });
      const at = new AdminTowerScene(
        this.scene,
        this.collision,
        {
          onCollectDoc: (idx) => this.handleAdminDoc(idx),
          onFlipBreaker: (idx) => this.handleAdminBreaker(idx),
          onOpenExecutiveTerminal: () => this.handleOpenAdminTerminal(),
          onInspectSecretTape: () => {
            this.secretsFound.add('at_tape');
            this.addInventoryItem(NIGHTMARE_ITEMS.secret_headmaster_tape);
            this.startDialogue(NIGHTMARE_DIALOGUES.admin_secret_tape);
          },
          onInspectSecretIntake: () => {
            this.secretsFound.add('at_intake');
            this.addInventoryItem(NIGHTMARE_ITEMS.secret_dev_intake);
            this.startDialogue(NIGHTMARE_DIALOGUES.admin_secret_intake);
          },
          onHackOverrideConsole: (idx) => this.handleAdminOverrideConsole(idx),
          onExitTower: () => this.enterNightmareHub(false)
        },
        {
          docIds: docs,
          breakerIds: brks,
          terminalSolved: this.completedIds.has('at_terminal_solved'),
          bossDefeated: this.nightmareDefeated.has('headmaster')
        }
      );
      this.activeScene = at;
      this.adminTowerRef = at;
      this.headmasterBoss = new HeadmasterBoss(this.scene);
      if (this.nightmareDefeated.has('headmaster')) {
        this.headmasterBoss.setAlreadyDefeated();
      }
      this.player.setState(0, 0, 14.2, Math.PI);
      this.player.setFlashlight(true);
    } else if (id === 'final_nightmare') {
      const cleared: number[] = [];
      for (let i = 0; i < 7; i++) {
        if (this.completedIds.has(`fn_shrine_${i}`)) cleared.push(i);
      }
      const fn = new FinalNightmareScene(
        this.scene,
        this.collision,
        {
          onCompleteShrine: (idx) => this.handleFinalShrine(idx),
          onTalkShiftingNpc: (who) => this.handleFinalShiftingNpc(who),
          onInspectAriaNote: () => {
            this.secretsFound.add('fn_aria_note');
            this.addInventoryItem(NIGHTMARE_ITEMS.secret_aria_truth);
            this.startDialogue(NIGHTMARE_DIALOGUES.final_aria_shift);
          },
          onConfrontWaiting: () => this.handleConfrontWaiting(),
          onAlignTruthSeal: (idx) => this.handleAlignTruthSeal(idx),
          onExitFinal: () => this.enterNightmareHub(false)
        },
        {
          shrineIds: cleared,
          bossDefeated: this.nightmareDefeated.has('the_one_waiting')
        }
      );
      this.activeScene = fn;
      this.finalSceneRef = fn;
      this.finalBoss = new TheOneWaitingBoss(this.scene);
      if (this.nightmareDefeated.has('the_one_waiting')) {
        this.finalBoss.setAlreadyDefeated();
      }
      this.player.setState(0, 0, 14.8, Math.PI);
      this.player.setFlashlight(true);
    } else if (
      id === 'campus_lab' ||
      id === 'campus_hostel' ||
      id === 'campus_admin' ||
      id === 'campus_library'
    ) {
      const kind: CampusBuildingKind = id;
      const bossIdMap = {
        campus_lab: 'lab_specimen',
        campus_hostel: 'curfew_shadow',
        campus_admin: 'archive_auditor',
        campus_library: 'silent_librarian'
      } as const;
      const bossDone = this.completedIds.has(`bldg_boss_${kind}`);
      const puzzleDone = this.completedIds.has(`bldg_puzzle_${kind}`);
      const bScene = new CampusBuildingScene(
        this.scene,
        this.collision,
        kind,
        {
          onInspectClue: (clueIdx) => this.handleCampusBuildingClue(kind, clueIdx),
          onOpenPuzzle: () => {
            this.audio.playUiClick();
            this.input.setPointerLockEnabled(false);
            this.ui.openCampusBuildingPuzzle(kind);
          },
          onTriggerBossNode: (nodeIdx) => this.handleCampusBuildingBossNode(kind, nodeIdx),
          onToggleHide: (spot) => this.handleToggleHide(spot),
          onExitBuilding: () => this.exitCampusBuilding()
        },
        { puzzleSolved: puzzleDone, bossDefeated: bossDone }
      );
      this.activeScene = bScene;
      this.campusBuildingRef = bScene;
      this.campusGuardian = new CampusGuardianBoss(
        this.scene,
        bossIdMap[kind],
        new THREE.Vector3(0, 0, -6.2)
      );
      if (bossDone) {
        this.campusGuardian.setAlreadyDefeated();
      } else if (puzzleDone) {
        this.campusGuardian.activate();
        bScene.setBossCombatActive(true);
      }
      this.player.setState(0, 0, 9.6, Math.PI);
      this.player.setFlashlight(true);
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
        onEnterAuditorium: () => this.enterAuditoriumNextBoss(),
        onEnterScienceLab: () => this.enterCampusBuilding('campus_lab'),
        onEnterHostelBlock: () => this.enterCampusBuilding('campus_hostel'),
        onEnterAdminBlock: () => this.enterCampusBuilding('campus_admin'),
        onEnterCentralLibrary: () => this.enterCampusBuilding('campus_library'),
        onInspectCourtSecret: () => this.handleInspectCourtSecret(),
        onInspectParkingSecret: () => this.handleInspectParkingSecret()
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

    // Apply surface detail once when the scene is constructed.
    this.activeWetFloors = [];
    if (this.activeScene.group) {
      this.activeWetFloors = decorateBossEnvironmentRealism(id, this.activeScene.group);
      if (this.campusRef) {
        this.activeWetFloors.push(...this.campusRef.getWetFloorMaterials());
      }
      const envKind =
        id === 'bedroom' || id === 'bus_stop' || id === 'bus_ride' || id === 'hospital'
          ? 'day'
          : id === 'campus'
            ? this.atmosphere
            : 'subterranean';
      applyPbrDetailPass(this.activeScene.group, this.sharedPbr, envKind);
    }
    this.rebuildVisibilityChunks();
    this.syncEnvironmentLighting();
    this.applyQualityPreset();
  }

  private syncEnvironmentLighting(): void {
    const mode =
      this.currentSceneId === 'bedroom' ||
      this.currentSceneId === 'bus_stop' ||
      this.currentSceneId === 'bus_ride' ||
      this.currentSceneId === 'hospital'
        ? 'day'
        : this.currentSceneId === 'campus'
          ? this.atmosphere
          : 'subterranean';
    this.scene.environment = this.envLighting.getEnvTexture(mode);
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
    if (this.currentSceneId === 'exam_block') {
      this.player.stats.health = 100;
      this.player.stats.stress = 20;
      this.activeHideSpot = null;
      this.ui.setHidingOverlay(false);
      this.player.root.visible = true;
      const inCombat = this.lastStudentBoss?.mode === 'combat';
      if (inCombat && this.lastStudentBoss && this.examBlockRef) {
        this.player.setState(0, 0, -5.0, 0);
        this.lastStudentBoss.startCombat();
        this.examBlockRef.setBossFightMode(true);
        this.abilities.resetCooldowns();
        this.resumeGame();
        this.ui.showToast('Retrying battle against The Last Student!');
      } else {
        this.player.setState(0, 0, 13.5, Math.PI);
        this.resumeGame();
      }
      return;
    }
    if (this.currentSceneId === 'hostel_block') {
      this.player.stats.health = 100;
      this.player.stats.stress = 20;
      this.activeHideSpot = null;
      this.ui.setHidingOverlay(false);
      this.player.root.visible = true;
      const inCombat = this.wardenBoss?.mode === 'combat';
      if (inCombat && this.wardenBoss && this.hostelRef) {
        this.player.setState(0, 0, -10.8, 0);
        this.wardenBoss.startCombat();
        this.hostelRef.setBossFightMode(true);
        this.hostelRef.setRelaysActive(true);
        this.abilities.resetCooldowns();
        this.resumeGame();
        this.ui.showToast('Retrying battle against The Warden!');
      } else {
        this.player.setState(0, 0, 13.8, Math.PI);
        this.resumeGame();
      }
      return;
    }
    if (this.currentSceneId === 'flooded_lab') {
      this.player.stats.health = 100;
      this.player.stats.stress = 20;
      const inCombat = this.drownedBoss?.mode === 'combat';
      if (inCombat && this.drownedBoss && this.floodedLabRef) {
        this.player.setState(0, 0.55, 11.0, Math.PI);
        this.drownedBoss.startCombat();
        this.floodedLabRef.setBossFightMode(true);
        this.floodedLabRef.setDrainValveReady(true);
        this.floodedLabRef.setWaterTarget(0.55);
        this.abilities.resetCooldowns();
        this.resumeGame();
        this.ui.showToast('Retrying battle against The Drowned Professor!');
      } else {
        this.player.setState(0, 0.55, 11.4, Math.PI);
        this.resumeGame();
      }
      return;
    }
    if (this.currentSceneId === 'theatre_workshop') {
      this.player.stats.health = 100;
      this.player.stats.stress = 20;
      const inCombat = this.puppetBoss?.mode === 'combat';
      if (inCombat && this.puppetBoss && this.theatreRef) {
        this.player.setState(0, 0, 6.0, Math.PI);
        this.puppetBoss.startCombat();
        this.theatreRef.setBossFightMode(true);
        this.theatreRef.setWinchesActive(true);
        this.abilities.resetCooldowns();
        this.resumeGame();
        this.ui.showToast('Retrying battle against The Puppet Master!');
      } else {
        this.player.setState(0, 0, 13.5, Math.PI);
        this.resumeGame();
      }
      return;
    }
    if (this.currentSceneId === 'infinite_library') {
      this.player.stats.health = 100;
      this.player.stats.stress = 20;
      this.objectiveErased = false;
      const inCombat = this.memoryEaterBoss?.mode === 'combat';
      if (inCombat && this.memoryEaterBoss && this.infLibRef) {
        this.player.setState(0, 0, 10.5, Math.PI);
        this.memoryEaterBoss.startCombat();
        this.infLibRef.setBossFightMode(true);
        this.infLibRef.setBeaconsActive(true);
        this.abilities.resetCooldowns();
        this.resumeGame();
        this.ui.showToast('Retrying battle against The Memory Eater!');
      } else {
        this.player.setState(0, 0, 13.8, Math.PI);
        this.resumeGame();
      }
      return;
    }
    if (this.currentSceneId === 'admin_tower') {
      this.player.stats.health = 100;
      this.player.stats.stress = 20;
      const inCombat = this.headmasterBoss?.mode === 'combat';
      if (inCombat && this.headmasterBoss && this.adminTowerRef) {
        this.player.setState(0, 0, 9.5, Math.PI);
        this.headmasterBoss.startCombat();
        this.adminTowerRef.setBossFightMode(true);
        this.adminTowerRef.setOverridesActive(true);
        this.abilities.resetCooldowns();
        this.resumeGame();
        this.ui.showToast('Retrying battle against The Headmaster!');
      } else {
        this.player.setState(0, 0, 14.2, Math.PI);
        this.resumeGame();
      }
      return;
    }
    if (this.currentSceneId === 'final_nightmare') {
      this.player.stats.health = 100;
      this.player.stats.stress = 20;
      this.finalTruthSolved = false;
      const inCombat = this.finalBoss?.mode === 'combat';
      if (inCombat && this.finalBoss && this.finalSceneRef) {
        this.player.setState(0, 0, 9.5, Math.PI);
        this.finalSceneRef.resetArenaFragments();
        this.finalSceneRef.setBossFightMode(true);
        this.finalBoss.startCombat();
        this.abilities.resetCooldowns();
        this.resumeGame();
        this.ui.showToast('Retrying final battle against The One Who Was Waiting!');
      } else {
        this.player.setState(0, 0, 14.8, Math.PI);
        this.resumeGame();
      }
      return;
    }
    if (
      this.currentSceneId === 'campus_lab' ||
      this.currentSceneId === 'campus_hostel' ||
      this.currentSceneId === 'campus_admin' ||
      this.currentSceneId === 'campus_library'
    ) {
      const kind = this.currentSceneId;
      this.player.stats.health = this.player.stats.maxHealth;
      this.player.stats.stress = 15;
      this.loadScene(kind, true);
      this.abilities.resetCooldowns();
      this.resumeGame();
      this.ui.showToast('Retrying building encounter!');
      return;
    }
    this.continueSavedGame();
  }

  private launchNightmareTarget(target: 'hub' | NightmareBossId): void {
    this.audio.unlock();
    this.abilitiesUnlocked = true;
    this.abilities.unlockAll(true);
    this.abilities.applyUpgrades(this.upgrades);
    this.player.setStaminaUpgraded(this.upgrades.staminaUpgraded);
    this.atmosphere = 'horror';
    if (target === 'hub') {
      this.enterNightmareHub(true);
    } else if (target === 'last_student') {
      this.enterExamBlock();
    } else if (target === 'warden') {
      this.enterHostelBlock();
    } else if (target === 'drowned_professor') {
      this.enterFloodedLab();
    } else if (target === 'puppet_master') {
      this.enterTheatreWorkshop();
    } else if (target === 'memory_eater') {
      this.enterInfiniteLibrary();
    } else if (target === 'headmaster') {
      this.enterAdminTower();
    } else if (target === 'the_one_waiting') {
      this.enterFinalNightmare();
    }
  }

  private enterNightmareHub(showIntro: boolean): void {
    this.currentObjectiveId = this.nightmareDefeated.has('the_one_waiting')
      ? 'hub_all_cleared'
      : this.nightmareDefeated.has('headmaster')
        ? 'hub_door6_cleared'
      : this.nightmareDefeated.has('memory_eater')
        ? 'hub_door5_cleared'
      : this.nightmareDefeated.has('puppet_master')
        ? 'hub_door4_cleared'
        : this.nightmareDefeated.has('drowned_professor')
          ? 'hub_door3_cleared'
          : this.nightmareDefeated.has('warden')
            ? 'hub_door2_cleared'
            : this.nightmareDefeated.has('last_student')
              ? 'hub_door1_cleared'
              : this.completedIds.has('hub_met_aria')
                ? 'hub_enter_door1'
                : 'hub_speak_aria';

    this.transitionTo('nightmare_hub', {
      atmosphere: 'horror',
      spawn: { x: 0, y: 0, z: 8.2, yaw: Math.PI },
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
        this.saveCheckpoint('Sanctum of Seven Doors');
        if (showIntro && !this.completedIds.has('hub_met_aria')) {
          this.completedIds.add('hub_met_aria');
          this.currentObjectiveId = 'hub_enter_door1';
          this.startDialogue(NIGHTMARE_DIALOGUES.hub_wakeup);
        }
      }
    });
  }

  private handleTalkAriaHub(): void {
    this.audio.playInteract();
    this.completedIds.add('hub_met_aria');
    if (!this.nightmareDefeated.has('last_student')) {
      this.currentObjectiveId = 'hub_enter_door1';
    }
    this.startDialogue(NIGHTMARE_DIALOGUES.hub_wakeup);
  }

  private handleInteractNightmareDoor(doorId: NightmareBossId, unlocked: boolean, implemented: boolean): void {
    if (!unlocked) {
      this.audio.playGateSlam();
      this.startDialogue(NIGHTMARE_DIALOGUES.hub_door_locked);
      return;
    }
    if (!implemented) {
      this.audio.playBellRing();
      this.startDialogue(NIGHTMARE_DIALOGUES.hub_door_coming_soon);
      return;
    }
    if (doorId === 'last_student') {
      this.enterExamBlock();
    } else if (doorId === 'warden') {
      this.enterHostelBlock();
    } else if (doorId === 'drowned_professor') {
      this.enterFloodedLab();
    } else if (doorId === 'puppet_master') {
      this.enterTheatreWorkshop();
    } else if (doorId === 'memory_eater') {
      this.enterInfiniteLibrary();
    } else if (doorId === 'headmaster') {
      this.enterAdminTower();
    } else if (doorId === 'the_one_waiting') {
      this.enterFinalNightmare();
    }
  }

  private handleReturnToSurfaceCampus(): void {
    this.audio.playRitualChime();
    this.transitionTo('campus', {
      atmosphere: 'horror',
      spawn: { x: -12.6, y: 0, z: 3.8, yaw: Math.PI * 0.5 },
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
      }
    });
  }

  private enterExamBlock(): void {
    this.audio.playDoorCreak();
    // If replaying after defeating boss, reset exam puzzle flags so Boss 1 is replayable cleanly!
    if (this.nightmareDefeated.has('last_student')) {
      this.completedIds.delete('exam_sheet_1');
      this.completedIds.delete('exam_sheet_2');
      this.completedIds.delete('exam_clock_solved');
      this.nightmareDefeated.delete('last_student');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
    }
    this.currentObjectiveId = this.completedIds.has('exam_clock_solved')
      ? 'exam_take_final_sheet'
      : 'exam_explore';

    this.transitionTo('exam_block', {
      atmosphere: 'horror',
      spawn: { x: 0, y: 0, z: 14.0, yaw: Math.PI },
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
        this.saveCheckpoint('Door I — Examination Block');
        this.startDialogue(NIGHTMARE_DIALOGUES.exam_intro);
      }
    });
  }

  private handleExamSheet1(): void {
    this.completedIds.add('exam_sheet_1');
    this.addInventoryItem(NIGHTMARE_ITEMS.sheet_1);
    if (this.completedIds.has('exam_sheet_2')) {
      this.currentObjectiveId = 'exam_clock_puzzle';
    }
    this.startDialogue(NIGHTMARE_DIALOGUES.exam_found_sheet_1, () => {
      this.resumeGame();
      this.saveCheckpoint('Exam Block — Sheet I');
    });
  }

  private handleExamSheet2(): void {
    this.completedIds.add('exam_sheet_2');
    this.addInventoryItem(NIGHTMARE_ITEMS.sheet_2);
    if (this.completedIds.has('exam_sheet_1')) {
      this.currentObjectiveId = 'exam_clock_puzzle';
    }
    this.startDialogue(NIGHTMARE_DIALOGUES.exam_found_sheet_2, () => {
      this.resumeGame();
      this.saveCheckpoint('Exam Block — Sheet II');
    });
  }

  private handleExamSecretPhoto(): void {
    this.secretsFound.add('exam_photo');
    this.addInventoryItem(NIGHTMARE_ITEMS.secret_photo);
    this.startDialogue(NIGHTMARE_DIALOGUES.exam_secret_photo);
  }

  private handleExamSecretTape(): void {
    this.secretsFound.add('exam_tape');
    this.addInventoryItem(NIGHTMARE_ITEMS.secret_confession);
    this.startDialogue(NIGHTMARE_DIALOGUES.exam_secret_tape);
  }

  private handleOpenClockPuzzle(): void {
    this.audio.playClockTick();
    this.setMode('paused');
    this.ui.openClockPuzzle();
  }

  private handleClockPuzzleSolved(): void {
    this.audio.playKeyUnlock();
    this.completedIds.add('exam_clock_solved');
    this.examBlockRef?.unlockSafe();
    this.currentObjectiveId = 'exam_take_final_sheet';
    this.saveCheckpoint('Exam Block — Safe Unlocked');
    this.startDialogue(NIGHTMARE_DIALOGUES.exam_clock_unlocked);
  }

  private handleExamFinalSheet(): void {
    this.addInventoryItem(NIGHTMARE_ITEMS.sheet_3);
    this.audio.playGateSlam();
    this.audio.playBossIntro();
    this.currentObjectiveId = 'exam_boss_fight';
    this.examBlockRef?.setBossFightMode(true);
    this.lastStudentBoss?.startCombat();
    this.abilities.resetCooldowns();
    this.player.stats.health = Math.max(this.player.stats.health, 90);
    this.saveCheckpoint('Boss I — The Last Student');
    this.startDialogue(NIGHTMARE_DIALOGUES.exam_boss_intro);
  }

  private handleTearCorruptedSheet(): void {
    if (!this.lastStudentBoss || this.lastStudentBoss.mode !== 'combat') return;
    this.audio.playWoodCrash();
    this.examBlockRef?.setCorruptedSheetExposed(false);
    this.damageLastStudent(65, 3.2, 0, true, 'TORE CORRUPTED SHEET!');
  }

  private damageLastStudent(
    baseDamage: number,
    stunSec = 0,
    exposeSec = 0,
    bypassExposure = false,
    customToast?: string
  ): void {
    if (!this.lastStudentBoss || this.lastStudentBoss.mode !== 'combat') return;
    if (exposeSec > 0) {
      this.lastStudentBoss.expose(exposeSec);
      this.examBlockRef?.setCorruptedSheetExposed(true);
    }
    if (stunSec > 0) this.lastStudentBoss.stun(stunSec);

    const res = this.lastStudentBoss.takeDamage(baseDamage, bypassExposure);
    this.audio.playBossHit(res.critical);
    if (res.dealt > 0) {
      this.ui.showToast(
        customToast
          ? `${customToast} (-${res.dealt} HP)`
          : `${res.critical ? 'IDENTITY EXPOSED ' : ''}-${res.dealt} HP to The Last Student!`
      );
    }

    if (res.justDefeated) {
      this.audio.playBossDefeat();
      this.examBlockRef?.setBossFightMode(false);
      this.ui.updateBossHud(null);
      this.nightmareDefeated.add('last_student');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
      this.upgrades.echoSenseUpgraded = true;
      this.abilities.applyUpgrades(this.upgrades);
      this.player.stats.health = 100;
      this.player.stats.stress = 12;
      this.currentObjectiveId = 'exam_exit';
      this.saveCheckpoint('Defeated The Last Student — Echo Sense II');
      this.startDialogue(NIGHTMARE_DIALOGUES.exam_boss_defeat);
    }
  }

  // --- BOSS 2: THE WARDEN (ABANDONED COLLEGE HOSTEL) ---

  private enterHostelBlock(): void {
    this.audio.playDoorCreak();
    if (this.nightmareDefeated.has('warden')) {
      this.completedIds.delete('hostel_key_102');
      this.completedIds.delete('hostel_102_open');
      this.completedIds.delete('hostel_student_rescued');
      this.completedIds.delete('hostel_power_on');
      this.nightmareDefeated.delete('warden');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
    }
    this.currentObjectiveId = 'hostel_explore';
    this.transitionTo('hostel_block', {
      atmosphere: 'horror',
      spawn: { x: 0, y: 0, z: 14.0, yaw: Math.PI },
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
        this.saveCheckpoint('Door II — Abandoned Hostel');
        this.audio.playIntercomStatic();
        this.startDialogue(NIGHTMARE_DIALOGUES.hostel_intro);
      }
    });
  }

  private handleHostelKey102(): void {
    this.completedIds.add('hostel_key_102');
    this.addInventoryItem(NIGHTMARE_ITEMS.hostel_key_102);
    this.currentObjectiveId = 'hostel_rescue';
    this.startDialogue(NIGHTMARE_DIALOGUES.hostel_found_key_102, () => {
      this.resumeGame();
      this.saveCheckpoint('Hostel — Found Room 102 Key');
    });
  }

  private handleHostelUnlock102(): void {
    if (!this.completedIds.has('hostel_key_102')) {
      this.audio.playGateSlam();
      this.startDialogue(NIGHTMARE_DIALOGUES.hostel_room_102_locked);
      return;
    }
    this.audio.playKeyUnlock();
    this.completedIds.add('hostel_102_open');
    this.hostelRef?.unlockRoom102();
    this.ui.showToast('Unlocked Room 102!');
  }

  private handleHostelRescueStudent(): void {
    this.audio.playRitualChime();
    this.completedIds.add('hostel_student_rescued');
    if (this.completedIds.has('hostel_power_on')) {
      this.currentObjectiveId = 'hostel_keypad';
    }
    this.startDialogue(NIGHTMARE_DIALOGUES.hostel_rescue_student, () => {
      this.resumeGame();
      this.saveCheckpoint('Hostel — Student Memory Freed');
    });
  }

  private handleHostelRestorePower(): void {
    this.audio.playPowerSwitch();
    this.audio.playIntercomStatic();
    this.completedIds.add('hostel_power_on');
    this.hostelRef?.restorePower();
    this.currentObjectiveId = 'hostel_keypad';
    this.startDialogue(NIGHTMARE_DIALOGUES.hostel_power_restored, () => {
      this.resumeGame();
      this.saveCheckpoint('Hostel — Electricity Restored');
    });
  }

  private handleHostelSecretDiary(): void {
    this.secretsFound.add('hostel_diary');
    this.addInventoryItem(NIGHTMARE_ITEMS.secret_warden_diary);
    this.startDialogue(NIGHTMARE_DIALOGUES.hostel_secret_diary);
  }

  private handleHostelSecretTape(): void {
    this.secretsFound.add('hostel_tape');
    this.audio.playIntercomStatic();
    this.addInventoryItem(NIGHTMARE_ITEMS.secret_curfew_tape);
    this.startDialogue(NIGHTMARE_DIALOGUES.hostel_secret_tape);
  }

  private handleOpenHostelKeypad(): void {
    if (!this.hostelRef?.isPowerRestored()) {
      this.audio.playClockTick();
      this.startDialogue(NIGHTMARE_DIALOGUES.hostel_console_no_power);
      return;
    }
    this.audio.playClockTick();
    this.setMode('paused');
    this.ui.openKeypadPuzzle();
  }

  private handleHostelKeypadSolved(): void {
    this.audio.playKeyUnlock();
    this.audio.playWardenWhistle();
    this.audio.playBossIntro();
    this.addInventoryItem(NIGHTMARE_ITEMS.hostel_records);
    this.currentObjectiveId = 'hostel_boss';
    this.hostelRef?.setBossFightMode(true);
    this.hostelRef?.setRelaysActive(true);
    this.wardenBoss?.startCombat();
    this.abilities.resetCooldowns();
    this.player.stats.health = Math.max(this.player.stats.health, 95);
    this.saveCheckpoint('Boss II — The Warden');
    this.startDialogue(NIGHTMARE_DIALOGUES.hostel_boss_intro);
  }

  private handleSmashHostelRelay(idx: number): void {
    if (!this.wardenBoss || this.wardenBoss.mode !== 'combat') return;
    this.audio.playPowerSwitch();
    this.audio.playWoodCrash();
    this.hostelRef?.disableRelay(idx);
    this.hostelRef?.setLockdownBarrier(false);
    this.hostelRef?.setBlackout(false);
    this.damageWarden(58, 3.2, 6.5, true, 'OVERLOADED SECURITY RELAY!');
  }

  private damageWarden(
    baseDamage: number,
    stunSec = 0,
    exposeSec = 0,
    bypassExposure = false,
    customToast?: string
  ): void {
    if (!this.wardenBoss || this.wardenBoss.mode !== 'combat') return;
    if (exposeSec > 0) this.wardenBoss.expose(exposeSec);
    if (stunSec > 0) this.wardenBoss.stun(stunSec);

    const res = this.wardenBoss.takeDamage(baseDamage, bypassExposure);
    this.audio.playBossHit(res.critical);
    if (res.dealt > 0) {
      this.ui.showToast(
        customToast
          ? `${customToast} (-${res.dealt} HP)`
          : `${res.critical ? 'SECURITY BREACHED ' : ''}-${res.dealt} HP to The Warden!`
      );
    }

    if (res.justDefeated) {
      this.audio.playBellRing();
      this.audio.playBossDefeat();
      this.hostelRef?.setBossFightMode(false);
      this.ui.updateBossHud(null);
      this.nightmareDefeated.add('warden');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
      this.upgrades.staminaUpgraded = true;
      this.player.setStaminaUpgraded(true);
      this.player.stats.health = 100;
      this.player.stats.stress = 12;
      this.currentObjectiveId = 'hostel_exit';
      this.saveCheckpoint('Defeated The Warden — Sprint Stamina II');
      this.startDialogue(NIGHTMARE_DIALOGUES.hostel_boss_defeat);
    }
  }

  // --- BOSS 3: THE DROWNED PROFESSOR (FLOODED SCIENCE LABORATORY) ---

  private enterFloodedLab(): void {
    this.audio.playDoorCreak();
    if (this.nightmareDefeated.has('drowned_professor')) {
      this.completedIds.delete('lab_pump_a');
      this.completedIds.delete('lab_pump_b');
      this.completedIds.delete('lab_circuit_solved');
      this.nightmareDefeated.delete('drowned_professor');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
    }
    this.currentObjectiveId = 'lab_pumps';
    this.transitionTo('flooded_lab', {
      atmosphere: 'horror',
      spawn: { x: 0, y: 0.55, z: 11.4, yaw: Math.PI },
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
        this.saveCheckpoint('Door III — Flooded Lab');
        this.audio.playWaterSurge();
        this.startDialogue(NIGHTMARE_DIALOGUES.lab_intro);
      }
    });
  }

  private handleLabPump(which: 'A' | 'B'): void {
    this.audio.playPowerSwitch();
    this.audio.playWaterSurge();
    this.completedIds.add(which === 'A' ? 'lab_pump_a' : 'lab_pump_b');
    if (this.floodedLabRef?.areBothPumpsOn()) {
      this.currentObjectiveId = 'lab_circuit';
      this.startDialogue(NIGHTMARE_DIALOGUES.lab_all_pumps_done, () => {
        this.resumeGame();
        this.saveCheckpoint('Flooded Lab — Drainage Online');
      });
    } else {
      this.startDialogue(NIGHTMARE_DIALOGUES.lab_pump_done);
    }
  }

  private handleOpenLabCircuit(): void {
    if (!this.floodedLabRef?.areBothPumpsOn()) {
      this.audio.playElectricZap();
      this.startDialogue(NIGHTMARE_DIALOGUES.lab_circuit_locked);
      return;
    }
    this.audio.playClockTick();
    this.setMode('paused');
    this.ui.openCircuitPuzzle();
  }

  private handleLabCircuitSolved(): void {
    this.audio.playPowerSwitch();
    this.audio.playGlassShatter();
    this.audio.playWaterSurge();
    this.audio.playBossIntro();
    this.completedIds.add('lab_circuit_solved');
    this.currentObjectiveId = 'lab_boss';
    this.floodedLabRef?.shatterGlassTank();
    this.floodedLabRef?.setBossFightMode(true);
    this.floodedLabRef?.setWaterTarget(0.58);
    this.floodedLabRef?.setDrainValveReady(true);
    this.drownedBoss?.startCombat();
    this.abilities.resetCooldowns();
    this.player.stats.health = Math.max(this.player.stats.health, 95);
    this.saveCheckpoint('Boss III — The Drowned Professor');
    this.startDialogue(NIGHTMARE_DIALOGUES.lab_boss_intro);
  }

  private handleLabDrainValve(): void {
    if (!this.floodedLabRef || !this.drownedBoss || this.drownedBoss.mode !== 'combat') return;
    this.audio.playPowerSwitch();
    this.audio.playWaterSurge();
    this.floodedLabRef.setWaterTarget(0.08);
    this.floodedLabRef.setDrainValveReady(false);
    this.floodedLabRef.setOverloadReady(true);
    this.ui.showToast('Water drained! Hit the OVERLOAD MACHINE [E] on the North Deck!');
  }

  private handleLabOverload(): void {
    if (!this.floodedLabRef || !this.drownedBoss || this.drownedBoss.mode !== 'combat') return;
    this.audio.playElectricZap();
    this.audio.playPowerSwitch();
    this.floodedLabRef.setOverloadReady(false);
    this.damageDrownedBoss(72, 3.6, 6.5, true, 'EXPERIMENT MACHINE OVERLOADED!');
  }

  private damageDrownedBoss(
    baseDamage: number,
    stunSec = 0,
    exposeSec = 0,
    bypassExposure = false,
    customToast?: string
  ): void {
    if (!this.drownedBoss || this.drownedBoss.mode !== 'combat') return;
    if (exposeSec > 0) this.drownedBoss.expose(exposeSec);
    if (stunSec > 0) this.drownedBoss.stun(stunSec);

    const res = this.drownedBoss.takeDamage(baseDamage, bypassExposure);
    this.audio.playBossHit(res.critical);
    if (res.dealt > 0) {
      this.ui.showToast(
        customToast
          ? `${customToast} (-${res.dealt} HP)`
          : `${res.critical ? 'OVERLOAD CRIT ' : ''}-${res.dealt} HP to The Drowned Professor!`
      );
    }

    if (res.justDefeated) {
      this.audio.playBossDefeat();
      this.floodedLabRef?.setBossFightMode(false);
      this.ui.updateBossHud(null);
      this.nightmareDefeated.add('drowned_professor');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
      this.upgrades.pulseBreakUpgraded = true;
      this.abilities.applyUpgrades(this.upgrades);
      this.player.stats.health = 100;
      this.player.stats.stress = 12;
      this.currentObjectiveId = 'lab_exit';
      this.saveCheckpoint('Defeated The Drowned Professor — Pulse Break II');
      this.startDialogue(NIGHTMARE_DIALOGUES.lab_boss_defeat);
    }
  }

  // --- BOSS 4: THE PUPPET MASTER (ABANDONED THEATRE & PUPPET WORKSHOP) ---

  private enterTheatreWorkshop(): void {
    this.audio.playDoorCreak();
    if (this.nightmareDefeated.has('puppet_master')) {
      this.completedIds.delete('th_string_0');
      this.completedIds.delete('th_string_1');
      this.completedIds.delete('th_string_2');
      this.completedIds.delete('th_stage_solved');
      this.nightmareDefeated.delete('puppet_master');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
    }
    this.currentObjectiveId = 'theatre_strings';
    this.transitionTo('theatre_workshop', {
      atmosphere: 'horror',
      spawn: { x: 0, y: 0, z: 13.5, yaw: Math.PI },
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
        this.saveCheckpoint('Door IV — Abandoned Theatre');
        this.audio.playPuppetClatter();
        this.startDialogue(NIGHTMARE_DIALOGUES.theatre_intro);
      }
    });
  }

  private handleTheatreCutString(idx: number): void {
    this.audio.playStringSnap();
    this.completedIds.add(`th_string_${idx}`);
    if (this.theatreRef?.allStringsCut()) {
      this.currentObjectiveId = 'theatre_stage_puzzle';
      this.startDialogue(NIGHTMARE_DIALOGUES.theatre_all_strings_cut, () => {
        this.resumeGame();
        this.saveCheckpoint('Theatre — All 3 Strings Cut');
      });
    } else {
      this.startDialogue(NIGHTMARE_DIALOGUES.theatre_string_cut);
    }
  }

  private handleOpenTheatreConsole(): void {
    if (!this.theatreRef?.allStringsCut()) {
      this.audio.playStringSnap();
      this.startDialogue(NIGHTMARE_DIALOGUES.theatre_console_locked);
      return;
    }
    this.audio.playClockTick();
    this.setMode('paused');
    this.ui.openStagePuzzle();
  }

  private handleTheatreStageSolved(): void {
    this.audio.playStringSnap();
    this.audio.playBossIntro();
    this.completedIds.add('th_stage_solved');
    this.currentObjectiveId = 'theatre_boss';
    this.theatreRef?.raiseCurtain();
    this.theatreRef?.setBossFightMode(true);
    this.theatreRef?.setWinchesActive(true);
    this.puppetBoss?.startCombat();
    this.abilities.resetCooldowns();
    this.player.stats.health = Math.max(this.player.stats.health, 95);
    this.saveCheckpoint('Boss IV — The Puppet Master');
    this.startDialogue(NIGHTMARE_DIALOGUES.theatre_boss_intro);
  }

  private handleDestroyTheatreWinch(idx: number): void {
    if (!this.puppetBoss || this.puppetBoss.mode !== 'combat') return;
    this.audio.playStringSnap();
    this.audio.playWoodCrash();
    this.theatreRef?.disableWinch(idx);
    this.damagePuppetBoss(70, 3.6, 7.0, true, 'DESTROYED STAGE WINCH!');
  }

  private damagePuppetBoss(
    baseDamage: number,
    stunSec = 0,
    exposeSec = 0,
    bypassExposure = false,
    customToast?: string
  ): void {
    if (!this.puppetBoss || this.puppetBoss.mode !== 'combat') return;
    if (exposeSec > 0) this.puppetBoss.expose(exposeSec);
    if (stunSec > 0) this.puppetBoss.stun(stunSec);

    const res = this.puppetBoss.takeDamage(baseDamage, bypassExposure);
    this.audio.playBossHit(res.critical);
    if (res.dealt > 0) {
      this.ui.showToast(
        customToast
          ? `${customToast} (-${res.dealt} HP)`
          : `${res.critical ? 'STRINGS SEVERED ' : ''}-${res.dealt} HP to The Puppet Master!`
      );
    }

    if (res.justDefeated) {
      this.audio.playStringSnap();
      this.audio.playBossDefeat();
      this.theatreRef?.setBossFightMode(false);
      this.theatreRef?.showLoneEndingPuppet(true);
      this.ui.updateBossHud(null);
      this.nightmareDefeated.add('puppet_master');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
      this.upgrades.mindflareMastered = true;
      this.abilities.applyUpgrades(this.upgrades);
      this.player.stats.health = 100;
      this.player.stats.stress = 14;
      this.currentObjectiveId = 'theatre_exit';
      this.saveCheckpoint('Defeated The Puppet Master — Mindflare II');
      this.startDialogue(NIGHTMARE_DIALOGUES.theatre_boss_defeat);
    }
  }

  // --- BOSS 5: THE MEMORY EATER (INFINITE LIBRARY OF MEMORIES) ---

  private enterInfiniteLibrary(): void {
    this.audio.playDoorCreak();
    if (this.nightmareDefeated.has('memory_eater')) {
      this.completedIds.delete('il_gen_0');
      this.completedIds.delete('il_gen_1');
      this.completedIds.delete('il_gen_2');
      this.completedIds.delete('il_reconstructed');
      this.nightmareDefeated.delete('memory_eater');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
    }
    this.currentObjectiveId = 'memlib_collect';
    this.transitionTo('infinite_library', {
      atmosphere: 'horror',
      spawn: { x: 0, y: 0, z: 13.8, yaw: Math.PI },
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
        this.saveCheckpoint('Door V — Infinite Library');
        this.audio.playShelfShift();
        this.startDialogue(NIGHTMARE_DIALOGUES.memlib_intro);
      }
    });
  }

  private handleInfLibGenuine(idx: number): void {
    this.audio.playRitualChime();
    this.completedIds.add(`il_gen_${idx}`);
    const item =
      idx === 0
        ? NIGHTMARE_ITEMS.genuine_mem_1
        : idx === 1
          ? NIGHTMARE_ITEMS.genuine_mem_2
          : NIGHTMARE_ITEMS.genuine_mem_3;
    this.addInventoryItem(item);
    if (this.infLibRef?.allGenuineFound()) {
      this.currentObjectiveId = 'memlib_reconstruct';
      this.startDialogue(NIGHTMARE_DIALOGUES.memlib_all_genuine_found, () => {
        this.resumeGame();
        this.saveCheckpoint('Infinite Library — 3 Genuine Memories');
      });
    } else {
      this.startDialogue(NIGHTMARE_DIALOGUES.memlib_genuine_found);
    }
  }

  private handleOpenMemoryAltar(): void {
    if (!this.infLibRef?.allGenuineFound()) {
      this.audio.playMemoryGlitch();
      this.startDialogue(NIGHTMARE_DIALOGUES.memlib_altar_locked);
      return;
    }
    this.audio.playClockTick();
    this.setMode('paused');
    this.ui.openMemoryPuzzle();
  }

  private handleMemoryPuzzleSolved(): void {
    this.audio.playRitualChime();
    this.audio.playBossIntro();
    this.completedIds.add('il_reconstructed');
    this.currentObjectiveId = 'memlib_boss';
    this.objectiveErased = false;
    this.infLibRef?.setBossFightMode(true);
    this.infLibRef?.setBeaconsActive(true);
    this.memoryEaterBoss?.startCombat();
    this.abilities.resetCooldowns();
    this.player.stats.health = Math.max(this.player.stats.health, 95);
    this.saveCheckpoint('Boss V — The Memory Eater');
    this.startDialogue(NIGHTMARE_DIALOGUES.memlib_boss_intro);
  }

  private handleIgniteMemoryBeacon(idx: number): void {
    if (!this.memoryEaterBoss || this.memoryEaterBoss.mode !== 'combat') return;
    this.audio.playRitualChime();
    this.infLibRef?.disableBeacon(idx);
    this.objectiveErased = false;
    this.ui.setObjective(this.getObjective(this.currentObjectiveId));
    this.damageMemoryEater(78, 3.6, 7.5, true, 'GENUINE MEMORY BEACON IGNITED!');
  }

  private damageMemoryEater(
    baseDamage: number,
    stunSec = 0,
    exposeSec = 0,
    bypassExposure = false,
    customToast?: string
  ): void {
    if (!this.memoryEaterBoss || this.memoryEaterBoss.mode !== 'combat') return;
    if (exposeSec > 0) this.memoryEaterBoss.expose(exposeSec);
    if (stunSec > 0) this.memoryEaterBoss.stun(stunSec);

    const res = this.memoryEaterBoss.takeDamage(baseDamage, bypassExposure);
    this.audio.playBossHit(res.critical);
    if (res.dealt > 0) {
      this.ui.showToast(
        customToast
          ? `${customToast} (-${res.dealt} HP)`
          : `${res.critical ? 'MEMORY EXPOSED ' : ''}-${res.dealt} HP to The Memory Eater!`
      );
    }

    if (res.justDefeated) {
      this.audio.playBossDefeat();
      this.objectiveErased = false;
      this.infLibRef?.setBossFightMode(false, true);
      this.ui.updateBossHud(null);
      this.nightmareDefeated.add('memory_eater');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
      this.upgrades.memoryResistAdvanced = true;
      this.abilities.applyUpgrades(this.upgrades);
      this.player.stats.health = 100;
      this.player.stats.stress = 10;
      this.currentObjectiveId = 'memlib_exit';
      this.saveCheckpoint('Defeated The Memory Eater — Memory Resist II');
      this.startDialogue(NIGHTMARE_DIALOGUES.memlib_boss_defeat);
    }
  }

  // --- BOSS 6: THE HEADMASTER (THE BURIED ADMINISTRATIVE TOWER) ---

  private enterAdminTower(): void {
    this.audio.playDoorCreak();
    if (this.nightmareDefeated.has('headmaster')) {
      this.completedIds.delete('at_doc_0');
      this.completedIds.delete('at_doc_1');
      this.completedIds.delete('at_doc_2');
      this.completedIds.delete('at_breaker_0');
      this.completedIds.delete('at_breaker_1');
      this.completedIds.delete('at_terminal_solved');
      this.nightmareDefeated.delete('headmaster');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
    }
    this.currentObjectiveId = 'admin_explore';
    this.transitionTo('admin_tower', {
      atmosphere: 'horror',
      spawn: { x: 0, y: 0, z: 14.2, yaw: Math.PI },
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
        this.saveCheckpoint('Door VI — Buried Admin Tower');
        this.audio.playCameraAlarm();
        this.startDialogue(NIGHTMARE_DIALOGUES.admin_intro);
      }
    });
  }

  private handleAdminDoc(idx: number): void {
    this.audio.playItemPickup();
    this.completedIds.add(`at_doc_${idx}`);
    const item =
      idx === 0
        ? NIGHTMARE_ITEMS.admin_doc_1
        : idx === 1
          ? NIGHTMARE_ITEMS.admin_doc_2
          : NIGHTMARE_ITEMS.admin_doc_3;
    const seq =
      idx === 0
        ? NIGHTMARE_DIALOGUES.admin_doc_1
        : idx === 1
          ? NIGHTMARE_DIALOGUES.admin_doc_2
          : NIGHTMARE_DIALOGUES.admin_doc_3;
    this.addInventoryItem(item);

    if (this.adminTowerRef?.isReadyForTerminal()) {
      this.currentObjectiveId = 'admin_password';
      this.startDialogue(seq, () => {
        this.startDialogue(NIGHTMARE_DIALOGUES.admin_all_ready, () => {
          this.resumeGame();
          this.saveCheckpoint('Admin Tower — Terminal Ready');
        });
      });
    } else {
      this.startDialogue(seq);
    }
  }

  private handleAdminBreaker(idx: number): void {
    this.audio.playPowerSwitch();
    this.completedIds.add(`at_breaker_${idx}`);
    if (this.adminTowerRef?.isReadyForTerminal()) {
      this.currentObjectiveId = 'admin_password';
      this.startDialogue(NIGHTMARE_DIALOGUES.admin_all_ready, () => {
        this.resumeGame();
        this.saveCheckpoint('Admin Tower — Surveillance Disabled');
      });
    } else {
      this.startDialogue(NIGHTMARE_DIALOGUES.admin_breaker_off);
    }
  }

  private handleOpenAdminTerminal(): void {
    if (!this.adminTowerRef?.isReadyForTerminal()) {
      const c = this.adminTowerRef?.getProgressCounts() ?? { docs: 0, breakers: 0 };
      this.audio.playCameraAlarm();
      this.ui.showToast(`Need 3 Files (${c.docs}/3) & 2 Security Breakers (${c.breakers}/2)!`);
      this.startDialogue(NIGHTMARE_DIALOGUES.admin_terminal_locked);
      return;
    }
    this.audio.playClockTick();
    this.setMode('paused');
    this.ui.openAdminPuzzle();
  }

  private handleAdminPuzzleSolved(): void {
    this.audio.playKeyUnlock();
    this.audio.playBossIntro();
    this.completedIds.add('at_terminal_solved');
    this.currentObjectiveId = 'admin_boss';
    this.adminTowerRef?.setBossFightMode(true);
    this.adminTowerRef?.setOverridesActive(true);
    this.headmasterBoss?.startCombat();
    this.abilities.resetCooldowns();
    this.player.stats.health = Math.max(this.player.stats.health, 100);
    this.saveCheckpoint('Boss VI — The Headmaster');
    this.startDialogue(NIGHTMARE_DIALOGUES.admin_boss_intro);
  }

  private handleAdminOverrideConsole(idx: number): void {
    if (!this.headmasterBoss || this.headmasterBoss.mode !== 'combat') return;
    this.audio.playPowerSwitch();
    this.adminTowerRef?.disableOverride(idx);
    this.adminTowerRef?.shatterLockdowns();
    this.damageHeadmaster(85, 3.8, 8.0, true, 'SECURITY OVERRIDE HACKED!');
  }

  private damageHeadmaster(
    baseDamage: number,
    stunSec = 0,
    exposeSec = 0,
    bypassExposure = false,
    customToast?: string
  ): void {
    if (!this.headmasterBoss || this.headmasterBoss.mode !== 'combat') return;
    if (exposeSec > 0) this.headmasterBoss.expose(exposeSec);
    if (stunSec > 0) this.headmasterBoss.stun(stunSec);

    const res = this.headmasterBoss.takeDamage(baseDamage, bypassExposure);
    this.audio.playBossHit(res.critical);
    if (res.dealt > 0) {
      this.ui.showToast(
        customToast
          ? `${customToast} (-${res.dealt} HP)`
          : `${res.critical ? 'EXPOSED ' : ''}-${res.dealt} HP to The Headmaster!`
      );
    }

    if (res.justDefeated) {
      this.audio.playBossDefeat();
      this.adminTowerRef?.setBossFightMode(false, true);
      this.ui.updateBossHud(null);
      this.nightmareDefeated.add('headmaster');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
      this.upgrades.finalUpgrade = true;
      this.abilities.applyUpgrades(this.upgrades);
      this.player.stats.health = 100;
      this.player.stats.stress = 8;
      this.currentObjectiveId = 'admin_exit';
      this.saveCheckpoint('Defeated The Headmaster — Final Ability Upgrade');
      this.startDialogue(NIGHTMARE_DIALOGUES.admin_boss_defeat);
    }
  }

  // --- BOSS 7: THE ONE WHO WAS WAITING (FINAL NIGHTMARE + CLINIC ENDING) ---

  private enterFinalNightmare(): void {
    this.audio.playDoorCreak();
    if (!this.upgrades.finalUpgrade && this.nightmareDefeated.has('headmaster')) {
      this.upgrades.finalUpgrade = true;
      this.abilities.applyUpgrades(this.upgrades);
    }
    if (this.nightmareDefeated.has('the_one_waiting')) {
      for (let i = 0; i < 7; i++) this.completedIds.delete(`fn_shrine_${i}`);
      this.nightmareDefeated.delete('the_one_waiting');
      this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
    }
    this.finalTruthSolved = false;
    this.currentObjectiveId = 'final_challenges';
    this.transitionTo('final_nightmare', {
      atmosphere: 'horror',
      spawn: { x: 0, y: 0, z: 14.8, yaw: Math.PI },
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
        this.saveCheckpoint('Door VII — Final Nightmare');
        this.audio.playMirrorShatter();
        this.startDialogue(NIGHTMARE_DIALOGUES.final_intro);
      }
    });
  }

  private handleFinalShrine(idx: number): void {
    this.audio.playRitualChime();
    this.completedIds.add(`fn_shrine_${idx}`);
    const count = this.finalSceneRef?.getShrineCount() ?? 0;
    if (idx === 6) {
      this.addInventoryItem(NIGHTMARE_ITEMS.pond_truth_shard);
    }
    if (this.finalSceneRef?.allShrinesCleared()) {
      this.currentObjectiveId = 'final_confront';
      this.audio.playMirrorShatter();
      this.startDialogue(NIGHTMARE_DIALOGUES.final_all_shrines, () => {
        this.resumeGame();
        this.saveCheckpoint('Final Nightmare — All 7 Challenges Complete');
      });
    } else {
      this.ui.showToast(`Memory Challenges Awakened: ${count} / 7`);
      if (count === 1 || count === 4) {
        this.startDialogue(NIGHTMARE_DIALOGUES.final_shrine_cleared);
      }
    }
  }

  private handleFinalShiftingNpc(who: 'kunal' | 'ishan' | 'shetal' | 'aria'): void {
    this.audio.playMemoryGlitch();
    const seq =
      who === 'kunal'
        ? NIGHTMARE_DIALOGUES.final_kunal_shift
        : who === 'ishan'
          ? NIGHTMARE_DIALOGUES.final_ishan_shift
          : who === 'shetal'
            ? NIGHTMARE_DIALOGUES.final_shetal_shift
            : NIGHTMARE_DIALOGUES.final_aria_shift;
    this.startDialogue(seq);
  }

  private handleConfrontWaiting(): void {
    if (!this.finalSceneRef?.allShrinesCleared()) {
      const count = this.finalSceneRef?.getShrineCount() ?? 0;
      this.audio.playGateSlam();
      this.ui.showToast(`Complete all 7 Memory Challenges first (${count}/7)!`);
      this.startDialogue(NIGHTMARE_DIALOGUES.final_confront_locked);
      return;
    }
    this.audio.playBossIntro();
    this.audio.playMirrorShatter();
    this.finalTruthSolved = false;
    this.currentObjectiveId = 'final_boss';
    this.finalSceneRef.setBossFightMode(true);
    this.finalBoss?.startCombat();
    this.abilities.resetCooldowns();
    this.player.stats.health = 100;
    this.player.stats.stress = 15;
    this.saveCheckpoint('Boss VII — The One Who Was Waiting');
    this.startDialogue(NIGHTMARE_DIALOGUES.final_boss_intro);
  }

  private handleAlignTruthSeal(_idx: number): void {
    if (!this.finalBoss || this.finalBoss.mode !== 'combat') return;
    this.audio.playRitualChime();
    const aligned = this.finalSceneRef?.getAlignedTruthSealCount() ?? 0;
    this.damageFinalBoss(65, 2.8, 6.0, true, `TRUTH SEAL ALIGNED (${aligned}/3)!`);

    if (aligned >= 3 && !this.finalTruthSolved) {
      this.audio.playClockTick();
      this.setMode('paused');
      this.ui.openFinalTruthPuzzle();
    }
  }

  private handleFinalTruthSolved(): void {
    this.finalTruthSolved = true;
    this.audio.playMirrorShatter();
    this.audio.playBossDefeat();
    this.finalBoss?.enterChoiceClimax();
    this.ui.updateBossHud(this.finalBoss?.getHudState() ?? null);
    this.startDialogue(NIGHTMARE_DIALOGUES.final_boss_phase4_choice, () => {
      this.setMode('paused');
      this.ui.openFinalChoiceModal();
    });
  }

  private handleFinalChoice(choice: 'truth' | 'aria'): void {
    this.audio.playRitualChime();
    this.nightmareDefeated.add('the_one_waiting');
    this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
    this.ui.updateBossHud(null);
    this.saveCheckpoint('Conquered All Seven Nightmares');

    const seq = choice === 'truth' ? NIGHTMARE_DIALOGUES.final_choice_truth : NIGHTMARE_DIALOGUES.final_choice_aria;
    this.startDialogue(
      seq,
      () => {
        this.enterNightmareClinicEnding();
      },
      true
    );
  }

  // =========================================================================
  // CAMPUS BUILDING CHRONICLES — Enterable Buildings, Puzzles & Mini-Bosses
  // =========================================================================
  private enterCampusBuilding(kind: CampusBuildingKind): void {
    const porchReturnMap: Record<CampusBuildingKind, { x: number; z: number; yaw: number }> = {
      campus_lab: { x: -32.2, z: -10.0, yaw: Math.PI / 2 },
      campus_hostel: { x: -34.0, z: -31.2, yaw: 0 },
      campus_admin: { x: 34.0, z: -31.2, yaw: 0 },
      campus_library: { x: 32.2, z: -10.0, yaw: -Math.PI / 2 }
    };
    const objExploreMap: Record<CampusBuildingKind, string> = {
      campus_lab: 'bldg_lab_explore',
      campus_hostel: 'bldg_hostel_explore',
      campus_admin: 'bldg_admin_explore',
      campus_library: 'bldg_library_explore'
    };
    const objBossMap: Record<CampusBuildingKind, string> = {
      campus_lab: 'bldg_lab_boss',
      campus_hostel: 'bldg_hostel_boss',
      campus_admin: 'bldg_admin_boss',
      campus_library: 'bldg_library_boss'
    };
    const introDialogueMap: Record<CampusBuildingKind, DialogueSequence> = {
      campus_lab: CAMPUS_BUILDING_DIALOGUES.lab_intro,
      campus_hostel: CAMPUS_BUILDING_DIALOGUES.hostel_intro,
      campus_admin: CAMPUS_BUILDING_DIALOGUES.admin_intro,
      campus_library: CAMPUS_BUILDING_DIALOGUES.library_intro
    };

    this.campusReturnPos = porchReturnMap[kind];
    if (
      !this.currentObjectiveId.startsWith('bldg_')
    ) {
      this.campusSavedObjectiveId = this.currentObjectiveId;
    }

    const bossDone = this.completedIds.has(`bldg_boss_${kind}`);
    const puzzleDone = this.completedIds.has(`bldg_puzzle_${kind}`);
    if (!bossDone) {
      this.currentObjectiveId = puzzleDone ? objBossMap[kind] : objExploreMap[kind];
    }

    this.audio.playDoorCreak();
    this.transitionTo(kind, {
      after: () => {
        this.setMode('playing');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
        if (!this.completedIds.has(`bldg_intro_${kind}`)) {
          this.completedIds.add(`bldg_intro_${kind}`);
          this.startDialogue(introDialogueMap[kind]);
        }
      }
    });
  }

  private exitCampusBuilding(): void {
    if (this.campusGuardian && this.campusGuardian.isActive()) {
      this.ui.showToast('The doors are sealed! Defeat the building guardian to escape!');
      this.audio.playDoorCreak();
      return;
    }
    this.audio.playDoorCreak();
    if (this.campusSavedObjectiveId) {
      this.currentObjectiveId = this.campusSavedObjectiveId;
      this.campusSavedObjectiveId = null;
    }
    const ret = this.campusReturnPos;
    this.transitionTo('campus', {
      atmosphere: this.atmosphere,
      after: () => {
        this.player.setState(ret.x, 0, ret.z, ret.yaw);
        this.setMode('playing');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
        this.checkAllCampusBuildingsComplete();
      }
    });
  }

  private handleCampusBuildingClue(kind: CampusBuildingKind, clueIndex: number): void {
    this.audio.playItemPickup();
    const map: Record<CampusBuildingKind, DialogueSequence[]> = {
      campus_lab: [CAMPUS_BUILDING_DIALOGUES.lab_log_1, CAMPUS_BUILDING_DIALOGUES.lab_log_2],
      campus_hostel: [
        CAMPUS_BUILDING_DIALOGUES.hostel_clue_1,
        CAMPUS_BUILDING_DIALOGUES.hostel_clue_2,
        CAMPUS_BUILDING_DIALOGUES.hostel_clue_3
      ],
      campus_admin: [
        CAMPUS_BUILDING_DIALOGUES.admin_ledger_1,
        CAMPUS_BUILDING_DIALOGUES.admin_ledger_2,
        CAMPUS_BUILDING_DIALOGUES.admin_ledger_3
      ],
      campus_library: [
        CAMPUS_BUILDING_DIALOGUES.library_folio_1,
        CAMPUS_BUILDING_DIALOGUES.library_folio_2,
        CAMPUS_BUILDING_DIALOGUES.library_folio_3
      ]
    };
    const seq = map[kind][clueIndex];
    if (seq) this.startDialogue(seq);
  }

  private handleCampusBuildingPuzzleSolved(kind: CampusBuildingKind): void {
    this.completedIds.add(`bldg_puzzle_${kind}`);
    this.audio.playRitualChime();
    this.audio.playBossIntro();

    const bossObjMap: Record<CampusBuildingKind, string> = {
      campus_lab: 'bldg_lab_boss',
      campus_hostel: 'bldg_hostel_boss',
      campus_admin: 'bldg_admin_boss',
      campus_library: 'bldg_library_boss'
    };
    const solvedDialogueMap: Record<CampusBuildingKind, DialogueSequence> = {
      campus_lab: CAMPUS_BUILDING_DIALOGUES.lab_puzzle_solved,
      campus_hostel: CAMPUS_BUILDING_DIALOGUES.hostel_puzzle_solved,
      campus_admin: CAMPUS_BUILDING_DIALOGUES.admin_puzzle_solved,
      campus_library: CAMPUS_BUILDING_DIALOGUES.library_puzzle_solved
    };

    this.currentObjectiveId = bossObjMap[kind];
    this.ui.setObjective(this.getObjective(this.currentObjectiveId));

    this.campusBuildingRef?.setBossCombatActive(true);
    this.campusGuardian?.activate();

    this.startDialogue(solvedDialogueMap[kind], () => {
      this.resumeGame();
    });
  }

  private handleCampusBuildingBossNode(kind: CampusBuildingKind, nodeIdx: number): void {
    if (!this.campusBuildingRef || !this.campusGuardian || !this.campusGuardian.isActive()) return;
    if (!this.campusBuildingRef.markBossNodeTriggered(nodeIdx)) return;

    if (kind === 'campus_lab') this.audio.playElectricZap();
    else if (kind === 'campus_hostel') this.audio.playPowerSwitch();
    else if (kind === 'campus_admin') this.audio.playAttendanceStamp();
    else this.audio.playRitualChime();
    this.audio.playBossHit(true);

    // 2 switches in Science Lab (155 dmg each -> 310), 3 nodes in Hostel/Admin/Library (115 dmg each -> 345)
    const nodeDamage = kind === 'campus_lab' ? 155 : 115;
    const msgMap: Record<CampusBuildingKind, string> = {
      campus_lab: 'GROUNDING OVERLOAD! -155 HP to Echo-047!',
      campus_hostel: 'HALLWAY LIGHTS FLOODED! -115 HP to The Curfew Shadow!',
      campus_admin: 'CURSED LEDGER SHATTERED! -115 HP to The Archive Auditor!',
      campus_library: 'BRASS READING LAMP IGNITED! -115 HP to The Silent Librarian!'
    };
    this.damageCampusGuardian(nodeDamage, 3.2, 5.5, msgMap[kind]);
  }

  private damageCampusGuardian(
    baseDamage: number,
    stunSec: number,
    exposeSec: number,
    customToast?: string
  ): void {
    if (!this.campusGuardian || !this.campusGuardian.isActive()) return;
    if (exposeSec > 0) this.campusGuardian.expose(exposeSec);
    if (stunSec > 0) this.campusGuardian.stun(stunSec);

    const res = this.campusGuardian.takeDamage(baseDamage, 1.0);
    this.audio.playBossHit(res.critical);
    if (res.dealt > 0) {
      this.ui.showToast(customToast ?? `-${res.dealt} HP to Building Guardian!`);
    }

    if (res.defeatedNow && this.campusBuildingRef) {
      const kind = this.campusBuildingRef.kind;
      this.completedIds.add(`bldg_boss_${kind}`);
      this.campusBuildingRef.setBossCombatActive(false);
      this.ui.updateBossHud(null);
      this.audio.playBossDefeat();
      this.audio.playRitualChime();

      if (kind === 'campus_lab') {
        this.addInventoryItem(CAMPUS_BUILDING_ITEMS.lab_resonance_vial);
        this.player.stats.maxHealth = Math.max(this.player.stats.maxHealth, 115);
        this.player.stats.health = this.player.stats.maxHealth;
        this.ui.showToast('Reward: Pond Resonance Vial (+15 Max Health!)');
        this.startDialogue(CAMPUS_BUILDING_DIALOGUES.lab_boss_defeated);
      } else if (kind === 'campus_hostel') {
        this.addInventoryItem(CAMPUS_BUILDING_ITEMS.hostel_raghav_diary);
        this.player.stats.maxStamina = Math.max(this.player.stats.maxStamina, 120);
        this.player.stats.stamina = this.player.stats.maxStamina;
        this.ui.showToast("Reward: Raghav's Hostel Diary (+20 Max Stamina!)");
        this.startDialogue(CAMPUS_BUILDING_DIALOGUES.hostel_boss_defeated);
      } else if (kind === 'campus_admin') {
        this.addInventoryItem(CAMPUS_BUILDING_ITEMS.admin_roll047_file);
        this.player.stats.stress = 0;
        this.ui.showToast('Reward: Redacted Roll 047 File (-30% Stress Gain!)');
        this.startDialogue(CAMPUS_BUILDING_DIALOGUES.admin_boss_defeated);
      } else {
        this.addInventoryItem(CAMPUS_BUILDING_ITEMS.library_aria_ribbon);
        this.abilities.resetCooldowns();
        this.ui.showToast("Reward: Aria's Velvet Bookmark (Faster Cooldowns!)");
        this.startDialogue(CAMPUS_BUILDING_DIALOGUES.library_boss_defeated);
      }
      this.saveCheckpoint(`Cleared ${kind}`);
    }
  }

  private checkAllCampusBuildingsComplete(): void {
    if (this.completedIds.has('campus_all_4_done')) return;
    const allDone =
      this.completedIds.has('bldg_boss_campus_lab') &&
      this.completedIds.has('bldg_boss_campus_hostel') &&
      this.completedIds.has('bldg_boss_campus_admin') &&
      this.completedIds.has('bldg_boss_campus_library');
    if (allDone) {
      this.completedIds.add('campus_all_4_done');
      this.player.stats.maxHealth = Math.max(this.player.stats.maxHealth, 130);
      this.player.stats.health = this.player.stats.maxHealth;
      this.player.stats.stress = 0;
      this.audio.playRitualChime();
      this.ui.showToast('ALL 4 CAMPUS ANCHORS BROKEN! True Memory Resonance Awakened!');
      this.startDialogue(CAMPUS_BUILDING_DIALOGUES.all_four_buildings_complete);
    }
  }

  private handleInspectCourtSecret(): void {
    this.audio.playItemPickup();
    this.secretsFound.add('campus_court');
    this.addInventoryItem(CAMPUS_BUILDING_ITEMS.court_kunal_band);
    this.startDialogue(CAMPUS_BUILDING_DIALOGUES.court_secret);
  }

  private handleInspectParkingSecret(): void {
    this.audio.playItemPickup();
    this.secretsFound.add('campus_parking');
    this.addInventoryItem(CAMPUS_BUILDING_ITEMS.parking_wb047_tag);
    this.startDialogue(CAMPUS_BUILDING_DIALOGUES.parking_secret);
  }

  private enterNightmareClinicEnding(): void {
    this.currentObjectiveId = 'final_clinic';
    this.transitionTo('hospital', {
      atmosphere: 'day',
      showPlayer: false,
      after: () => {
        this.hospitalRef?.setCameraFocus('friends');
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
        this.startDialogue(
          NIGHTMARE_DIALOGUES.final_clinic_wakeup,
          () => {
            this.hospitalRef?.setCameraFocus('id_card');
            this.audio.playHorrorSting();
            this.startDialogue(
              NIGHTMARE_DIALOGUES.final_clinic_id_twist,
              () => {
                this.hospitalRef?.setCameraFocus('hod');
                this.audio.playHorrorSting();
                this.startDialogue(
                  NIGHTMARE_DIALOGUES.final_clinic_hod_smile,
                  () => {
                    this.audio.playAttendanceStamp();
                    this.ui.setAttendanceEnding(true);
                    this.setMode('ending');
                  },
                  true
                );
              },
              true
            );
          },
          true
        );
      }
    });
  }

  private damageFinalBoss(
    baseDamage: number,
    stunSec = 0,
    exposeSec = 0,
    bypassExposure = false,
    customToast?: string
  ): void {
    if (!this.finalBoss || this.finalBoss.mode !== 'combat') return;
    if (exposeSec > 0) this.finalBoss.expose(exposeSec);
    if (stunSec > 0) this.finalBoss.stun(stunSec);

    const res = this.finalBoss.takeDamage(baseDamage, bypassExposure, this.finalTruthSolved);
    this.audio.playBossHit(res.critical);
    if (res.dealt > 0) {
      this.ui.showToast(
        customToast
          ? `${customToast} (-${res.dealt} HP)`
          : `${res.critical ? 'MIRROR CRACKED ' : ''}-${res.dealt} HP to The One Who Was Waiting!`
      );
    }

    if (res.readyForChoice) {
      this.handleFinalTruthSolved();
    }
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
    this.nightmareDefeated = new Set(Array.isArray(save.nightmareDefeated) ? save.nightmareDefeated : []);
    this.ui.setNightmareDefeated(Array.from(this.nightmareDefeated));
    this.secretsFound = new Set(Array.isArray(save.secretsFound) ? save.secretsFound : []);
    if (save.upgrades) {
      this.upgrades = { ...this.upgrades, ...save.upgrades };
    }
    this.inventory = Array.isArray(save.inventory) ? [...save.inventory] : [];
    this.abilitiesUnlocked = Boolean(save.abilitiesUnlocked);
    this.abilities.unlockAll(this.abilitiesUnlocked);
    this.abilities.applyUpgrades(this.upgrades);
    this.player.setStaminaUpgraded(this.upgrades.staminaUpgraded);
    this.ui.setInventory(this.inventory);

    const validScenes: SceneId[] = [
      'bedroom',
      'bus_stop',
      'campus',
      'library',
      'auditorium',
      'dimension',
      'hospital',
      'nightmare_hub',
      'exam_block',
      'hostel_block',
      'flooded_lab',
      'theatre_workshop',
      'infinite_library',
      'admin_tower',
      'final_nightmare'
    ];
    const targetScene: SceneId = validScenes.includes(save.sceneId) ? save.sceneId : 'campus';

    this.currentObjectiveId =
      NIGHTMARE_OBJECTIVES[save.objectiveId] || OBJECTIVES[save.objectiveId]
        ? save.objectiveId
        : 'campus_meet_friends';
    this.atmosphere = save.atmosphere ?? 'day';
    this.player.stats = {
      ...save.stats,
      health: Math.max(70, save.stats.health || 100)
    };
    this.player.setFlashlight(
      this.atmosphere === 'horror' &&
        (targetScene === 'campus' ||
          targetScene === 'exam_block' ||
          targetScene === 'nightmare_hub' ||
          targetScene === 'hostel_block' ||
          targetScene === 'flooded_lab' ||
          targetScene === 'theatre_workshop' ||
          targetScene === 'infinite_library' ||
          targetScene === 'admin_tower' ||
          targetScene === 'final_nightmare')
    );
    this.activeHideSpot = null;
    this.ui.setHidingOverlay(false);

    if (targetScene === 'hospital') {
      this.enterHospitalFinale();
      return;
    }

    this.transitionTo(targetScene, {
      atmosphere: this.atmosphere,
      spawn: save.player,
      after: () => {
        if (targetScene === 'auditorium') {
          this.enterAuditoriumNextBoss();
        } else {
          this.setMode('playing');
          this.ui.setObjective(this.getObjective(this.currentObjectiveId));
          this.ui.showToast(`Loaded: ${save.checkpointName || 'Saved Checkpoint'}`);
        }
      }
    });
  }

  private resumeGame(): void {
    this.input.reset();
    this.setMode('playing');
    this.ui.setObjective(this.getObjective(this.currentObjectiveId));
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
      this.ui.setObjective(this.getObjective(this.currentObjectiveId));
      this.ui.setAtmosphereVisual(this.atmosphere);
    } else {
      this.input.setPointerLockEnabled(false);
    }
  }

  private updateSettings(patch: Partial<GameSettings>): void {
    this.settings = this.settingsManager.update(patch);
    this.audio.setVolume(this.settings.volume);
    this.ui.setSettings(this.settings);
    if ('quality' in patch || 'renderScale' in patch || 'adaptiveResolution' in patch) {
      this.adaptiveScale = 1;
      this.scaleTimer = this.scaleFrames = this.headroom = 0;
    }
    if ('quality' in patch || 'renderScale' in patch || 'adaptiveResolution' in patch ||
        'shadowQuality' in patch || 'viewDistance' in patch || 'postProcessing' in patch ||
        'bloom' in patch || 'ambientOcclusion' in patch || 'screenSpaceReflections' in patch) {
      this.applyQualityPreset();
    }
  }

  private releaseSceneShadows(): void {
    this.scene.traverse(light => {
      if (light instanceof THREE.DirectionalLight) {
        light.shadow.dispose();
        light.shadow.map = null;
      }
    });
  }

  private configureShadows(): void {
    const quality = this.settings.shadowQuality;
    const enabled = quality !== 'off';
    const size = Math.min(this.renderer.capabilities.maxTextureSize,
      { off: 512, low: 512, medium: 1024, high: 2048, ultra: 3072 }[quality]);
    this.renderer.shadowMap.enabled = enabled;
    this.activeScene?.setShadowMapSize?.(size, enabled);
    this.player.setFlashlightShadows(quality === 'high' || quality === 'ultra', quality === 'ultra' ? 1024 : 512);
    const campus = this.currentSceneId === 'campus';
    const halfWidth = campus ? 52 : this.currentSceneId === 'bedroom' ? 5.6 :
      this.currentSceneId === 'bus_stop' ? 26 : 22;
    this.scene.traverse(light => {
      if (!(light instanceof THREE.DirectionalLight)) return;
      light.castShadow = enabled;
      const shadow = light.shadow;
      if (!enabled || shadow.mapSize.x !== size) {
        shadow.map?.dispose();
        shadow.map = null;
        shadow.mapSize.set(size, size);
      }
      if (!enabled) return;
      // Moving the directional source along its axis increases depth coverage
      // without changing the angle of light or moving shadows with the camera.
      light.position.setLength(halfWidth * 1.6);
      const camera = shadow.camera;
      camera.left = camera.bottom = -halfWidth;
      camera.right = camera.top = halfWidth;
      camera.near = 0.25;
      camera.far = halfWidth * 3.25;
      camera.updateProjectionMatrix();
      shadow.bias = -0.00014;
      shadow.normalBias = THREE.MathUtils.clamp(halfWidth * 1.2 / size, 0.009, 0.065);
      shadow.needsUpdate = true;
    });
  }

  private disposePostProcessing(): void {
    if (!this.composer) return;
    for (const pass of this.composer.passes) pass.dispose();
    this.composer.dispose();
    this.composer = null;
    this.gradePass = null;
  }

  private applyQualityPreset(): void {
    const s = this.settings;
    this.configureShadows();
    this.camera.far = THREE.MathUtils.clamp(s.viewDistance, 75, 180);
    this.camera.updateProjectionMatrix();
    const key = [s.postProcessing, s.quality, s.bloom, s.ambientOcclusion, s.screenSpaceReflections].join('/');
    if (this.postKey !== key) {
      this.postKey = key;
      this.disposePostProcessing();
      if (s.postProcessing && (this.renderer.extensions.has('EXT_color_buffer_float') ||
          this.renderer.extensions.has('EXT_color_buffer_half_float'))) {
        const composer = this.composer = new EffectComposer(this.renderer);
        composer.setPixelRatio(1); // Pass exact drawing buffer sizes, including fractional display scaling.
        composer.addPass(new RenderPass(this.scene, this.camera));
        this.gradePass = createHorrorGradePass();
        if (s.ambientOcclusion || s.screenSpaceReflections) {
          // All intermediate passes are in-place or use a private target.
          // Only the final colour grade writes to the screen.
          const source = composer.readBuffer;
          source.depthTexture = new THREE.DepthTexture(source.width, source.height, THREE.UnsignedIntType);
          const lighting = new ScreenSpacePass(this.camera, s);
          composer.addPass(lighting);
          this.gradePass.uniforms.tLighting.value = lighting.texture;
          this.gradePass.uniforms.uUseLighting.value = true;
        }
        if (s.bloom) {
          const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), s.quality === 'ultra' ? 0.28 : 0.21, 0.4, 0.84);
          composer.addPass(bloom);
        }
        composer.addPass(this.gradePass);
      }
    }
    this.resizeBuffers();
  }

  private resizeBuffers(): void {
    // Avoid multiplying the preset's supersampling by Windows DPI scaling.
    const cap = 1;
    const ratio = Math.min(window.devicePixelRatio || 1, cap) * this.settings.renderScale * this.adaptiveScale;
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const pixelRatio = Math.max(0.6, ratio);
    const rect = this.renderer.getSize(this.bufferSize);
    if (rect.x !== w || rect.y !== h || pixelRatio !== this.renderer.getPixelRatio()) {
      this.renderer.setDrawingBufferSize(w, h, pixelRatio);
    }
    this.renderer.getDrawingBufferSize(this.bufferSize);
    if (this.composer && (this.composer.readBuffer.width !== this.bufferSize.x ||
        this.composer.readBuffer.height !== this.bufferSize.y)) {
      this.composer.setSize(this.bufferSize.x, this.bufferSize.y);
    }
  }

  private adaptToFrameTime(seconds: number): void {
    if (!this.settings.adaptiveResolution || this.isTransitioning || this.mode !== 'playing' ||
        document.hidden || seconds <= 0 || seconds > 0.2) return;
    this.scaleTimer += seconds;
    this.scaleFrames++;
    if (this.scaleTimer < 1.6) return;
    const frameMs = this.scaleTimer * 1000 / this.scaleFrames;
    this.scaleFrames = this.scaleTimer = 0;
    // Fast decreases and slow recovery prevent constant reallocations near 60 Hz.
    this.headroom = frameMs < 17.3 ? this.headroom + 1 : 0;
    const floor = Math.max(0.62, 0.6 / this.settings.renderScale);
    const scale = frameMs > 18.25 ? Math.max(floor, this.adaptiveScale - (frameMs > 30 ? 0.15 : 0.08))
      : this.headroom >= 4 ? Math.min(1, this.adaptiveScale + 0.05) : this.adaptiveScale;
    if (Math.abs(scale - this.adaptiveScale) > 0.001) {
      this.adaptiveScale = scale;
      this.headroom = 0;
      this.resizeBuffers();
    }
  }

  private rebuildVisibilityChunks(): void {
    this.visibilityChunks.length = 0;
    const root = this.activeScene?.group;
    if (!root) return;

    // Only known static decorative groups and explicitly marked static
    // visual chunks are eligible. Player, NPCs, bosses, lights, interactive
    // meshes, collision data and shadow casters remain untouched.
    const candidates = new Set<THREE.Object3D>();
    const decor = root.getObjectByName('aaa_realism_decor');
    if (decor) {
      for (const child of decor.children) {
        if (child instanceof THREE.Group) candidates.add(child);
      }
    }
    root.traverse((object) => {
      if (object instanceof THREE.Group && object.userData.performanceStatic === true) {
        candidates.add(object);
      }
    });
    root.updateWorldMatrix(true, true);
    for (const object of candidates) {
      let meshCount = 0;
      let safe = object !== root;
      object.traverse((child) => {
        if (child instanceof THREE.Light || child instanceof THREE.SkinnedMesh ||
            child.castShadow || child.userData.performanceStatic === false) {
          safe = false;
        }
        if (child instanceof THREE.Mesh) {
          meshCount++;
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          if (materials.some((material) => material instanceof THREE.ShaderMaterial)) safe = false;
          if (!child.frustumCulled) safe = false;
        }
      });
      if (!safe || meshCount < 3) continue;

      // Box computed at scene load, stored in local coordinates. This remains
      // conservative if the static group itself is rotated or translated.
      const bounds = new THREE.Box3().setFromObject(object);
      if (bounds.isEmpty()) continue;
      this.inverseChunkMatrix.copy(object.matrixWorld).invert();
      bounds.applyMatrix4(this.inverseChunkMatrix);
      bounds.expandByScalar(0.75);
      this.visibilityChunks.push({ object, localBounds: bounds });
    }
    console.debug('[Day Scholar] Static visual chunks:', this.visibilityChunks.length);
  }

  private applyRenderVisibility(): void {
    if (this.visibilityChunks.length === 0) return;
    this.camera.updateMatrixWorld(true);
    this.viewProjection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.cameraFrustum.setFromProjectionMatrix(this.viewProjection);
    for (const chunk of this.visibilityChunks) {
      if (!chunk.object.visible || !chunk.object.parent) continue;
      chunk.object.updateWorldMatrix(true, false);
      this.worldChunkBounds.copy(chunk.localBounds).applyMatrix4(chunk.object.matrixWorld);
      if (!this.cameraFrustum.intersectsBox(this.worldChunkBounds)) {
        chunk.object.visible = false;
        this.hiddenRenderChunks.push(chunk.object);
      }
    }
  }

  private restoreRenderVisibility(): void {
    for (const object of this.hiddenRenderChunks) object.visible = true;
    this.hiddenRenderChunks.length = 0;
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
      version: 5,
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
      nightmareDefeated: Array.from(this.nightmareDefeated),
      upgrades: { ...this.upgrades },
      secretsFound: Array.from(this.secretsFound),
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
    if (this.campusRef) this.configureShadows();
    this.audio.setAtmosphere(mode);
    this.ui.setAtmosphereVisual(mode);
    this.syncEnvironmentLighting();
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
    const examBoss =
      this.lastStudentBoss && this.lastStudentBoss.mode === 'combat' ? this.lastStudentBoss : null;
    const warden = this.wardenBoss && this.wardenBoss.mode === 'combat' ? this.wardenBoss : null;
    const drowned = this.drownedBoss && this.drownedBoss.mode === 'combat' ? this.drownedBoss : null;
    const puppet = this.puppetBoss && this.puppetBoss.mode === 'combat' ? this.puppetBoss : null;
    const memEater =
      this.memoryEaterBoss && this.memoryEaterBoss.mode === 'combat' ? this.memoryEaterBoss : null;
    const headmaster =
      this.headmasterBoss && this.headmasterBoss.mode === 'combat' ? this.headmasterBoss : null;
    const finalEntity =
      this.finalBoss && this.finalBoss.mode === 'combat' ? this.finalBoss : null;
    const guardian =
      this.campusGuardian && this.campusGuardian.isActive() ? this.campusGuardian : null;
    const bossDist = boss
      ? Math.hypot(boss.position.x - this.player.position.x, boss.position.z - this.player.position.z)
      : Infinity;
    const examBossDist = examBoss
      ? Math.hypot(examBoss.position.x - this.player.position.x, examBoss.position.z - this.player.position.z)
      : Infinity;
    const wardenDist = warden
      ? Math.hypot(warden.position.x - this.player.position.x, warden.position.z - this.player.position.z)
      : Infinity;
    const drownedDist = drowned
      ? Math.hypot(drowned.position.x - this.player.position.x, drowned.position.z - this.player.position.z)
      : Infinity;
    const puppetDist = puppet
      ? Math.hypot(puppet.position.x - this.player.position.x, puppet.position.z - this.player.position.z)
      : Infinity;
    const memDist = memEater
      ? Math.hypot(memEater.position.x - this.player.position.x, memEater.position.z - this.player.position.z)
      : Infinity;
    const headDist = headmaster
      ? Math.hypot(headmaster.position.x - this.player.position.x, headmaster.position.z - this.player.position.z)
      : Infinity;
    const finalDist = finalEntity
      ? Math.hypot(finalEntity.position.x - this.player.position.x, finalEntity.position.z - this.player.position.z)
      : Infinity;
    const isWeak = boss?.def.weakness === id;
    const echoBonus = this.upgrades.finalUpgrade ? 1.5 : this.abilities.isEchoUpgraded() ? 1.25 : 1.0;
    const pulseBonus = this.upgrades.finalUpgrade ? 1.65 : this.upgrades.pulseBreakUpgraded ? 1.4 : 1.0;
    const mindBonus = this.upgrades.finalUpgrade ? 1.75 : this.upgrades.mindflareMastered ? 1.45 : 1.0;

    if (id === 'echo_sense') {
      this.audio.playEchoSense();
      if (this.objectiveErased) {
        this.objectiveErased = false;
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
      }
      if (finalEntity) {
        this.damageFinalBoss(Math.round(22 * echoBonus), 1.6, 8.0, true, 'REFLECTION EXPOSED!');
        finalEntity.reactToPlayerAbility('echo_sense', this.player.position);
      } else if (headmaster) {
        this.damageHeadmaster(Math.round(20 * echoBonus), 1.6, 8.0, true, 'RECORDS EXPOSED — SHIELD BROKEN!');
      } else if (memEater) {
        this.damageMemoryEater(Math.round(18 * echoBonus), 1.6, 7.5, true, 'PIERCED MEMORY DISGUISE!');
      } else if (puppet) {
        this.damagePuppetBoss(Math.round(16 * echoBonus), 1.4, 7.0, true, 'TRUE PUPPET MASTER EXPOSED!');
      } else if (drowned) {
        this.damageDrownedBoss(Math.round(16 * echoBonus), 1.4, 7.0, true, 'TRUE PROFESSOR EXPOSED!');
      } else if (warden) {
        this.damageWarden(Math.round(16 * echoBonus), 1.4, 7.0, true, 'ECHO SENSE REVEALED THE WARDEN!');
      } else if (examBoss) {
        this.damageLastStudent(Math.round(18 * echoBonus), 1.8, 7.5, true, 'CALLED OUT RAGHAV SEN (ROLL 047)!');
      } else if (boss) {
        this.damageActiveBoss(Math.round((isWeak ? 22 : 12) * echoBonus), isWeak ? 2.0 : 0, 6.5, isWeak);
      } else if (guardian) {
        this.damageCampusGuardian(Math.round(36 * echoBonus), 1.6, 6.5, 'GUARDIAN EXPOSED!');
      } else {
        this.ui.showToast(
          this.upgrades.finalUpgrade
            ? 'Echo Sense III activated!'
            : this.abilities.isEchoUpgraded()
              ? 'Echo Sense II activated!'
              : 'Echo Sense activated'
        );
      }
    } else if (id === 'pulse_break') {
      this.audio.playPulseBreak();
      if (finalEntity && finalDist < 19.0) {
        const shattered = finalEntity.shatterEchoes();
        this.damageFinalBoss(
          Math.round(32 * pulseBonus),
          2.2,
          0,
          shattered > 0,
          shattered > 0 ? `SHATTERED ${shattered} FORGOTTEN BOSS ECHOES!` : undefined
        );
        finalEntity.reactToPlayerAbility('pulse_break', this.player.position);
      } else if (headmaster) {
        const brokeWalls = this.adminTowerRef?.shatterLockdowns() ?? false;
        const shatteredFac = headmaster.shatterFaculty();
        this.adminTowerRef?.blindCamerasAndStunFaculty(this.player.position, 14.0);
        if (headDist < 17.0 || brokeWalls || shatteredFac > 0) {
          this.damageHeadmaster(
            Math.round(30 * pulseBonus),
            2.4,
            0,
            brokeWalls || shatteredFac > 0,
            brokeWalls
              ? 'SHATTERED LOCKDOWN BARRIERS!'
              : shatteredFac > 0
                ? `DISPERSED ${shatteredFac} FACULTY ENFORCERS!`
                : undefined
          );
        }
      } else if (this.adminTowerRef && this.adminTowerRef.blindCamerasAndStunFaculty(this.player.position, 12.0) > 0) {
        this.ui.showToast('Pulse Break blinded cameras & stunned Faculty!');
      } else if (memEater && memDist < 15.5) {
        this.damageMemoryEater(Math.round(30 * pulseBonus), 2.5, 0);
      } else if (puppet && puppetDist < 15) {
        const shattered = puppet.shatterFriendClones();
        this.damagePuppetBoss(Math.round(30 * pulseBonus), 2.5, 0, shattered > 0);
      } else if (this.theatreRef && this.theatreRef.stunPatrols(this.player.position, 10.5)) {
        this.ui.showToast('Pulse Break stunned the Puppet Patrols!');
      } else if (drowned && drownedDist < 14.5) {
        this.damageDrownedBoss(Math.round(30 * pulseBonus), 2.5, 0);
      } else if (this.floodedLabRef && this.floodedLabRef.disperseLurkers(this.player.position, 10.5)) {
        this.ui.showToast('Pulse Break dispersed the Water Lurkers!');
      } else if (warden && wardenDist < 12.5) {
        this.damageWarden(Math.round(28 * pulseBonus), 2.4, 0);
      } else if (examBoss && examBossDist < 13.5) {
        this.damageLastStudent(Math.round(28 * pulseBonus), 2.2, 0);
      } else if (boss && bossDist < 12.5) {
        this.damageActiveBoss(Math.round(30 * pulseBonus), 2.4, 0, isWeak);
      } else if (guardian) {
        this.damageCampusGuardian(Math.round(52 * pulseBonus), 2.4, 3.0, 'PULSE BREAK SHOCKWAVE!');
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
      if (finalEntity && finalDist < 28) {
        const shattered = finalEntity.shatterEchoes();
        this.damageFinalBoss(
          Math.round((shattered > 0 ? 44 : 30) * mindBonus),
          2.6,
          shattered > 0 ? 5.5 : 0,
          shattered > 0,
          shattered > 0 ? `ERASED ${shattered} FORGOTTEN BOSS ECHOES!` : undefined
        );
        finalEntity.reactToPlayerAbility('mindflare', this.player.position);
      } else if (headmaster && headDist < 26) {
        const shatteredDevs = headmaster.shatterFalseDevs();
        this.damageHeadmaster(
          Math.round((shatteredDevs > 0 ? 40 : 28) * mindBonus),
          2.6,
          shatteredDevs > 0 ? 5.5 : 0,
          shatteredDevs > 0,
          shatteredDevs > 0 ? `SHATTERED ${shatteredDevs} FALSE DEV CLONES!` : undefined
        );
      } else if (this.adminTowerRef && this.adminTowerRef.blindCamerasAndStunFaculty(this.player.position, 14.0) > 0) {
        this.ui.showToast('Mindflare dazzled nearby Faculty & Cameras!');
      } else if (memEater && memDist < 24) {
        const shattered = memEater.shatterCopies();
        this.damageMemoryEater(
          Math.round((shattered > 0 ? 38 : 26) * mindBonus),
          2.6,
          shattered > 0 ? 5.0 : 0,
          shattered > 0,
          shattered > 0 ? `SHATTERED ${shattered} FALSE CHARACTER COPIES!` : undefined
        );
      } else if (puppet && puppetDist < 22) {
        const shattered = puppet.shatterFriendClones();
        this.damagePuppetBoss(
          Math.round((shattered > 0 ? 38 : 26) * mindBonus),
          2.8,
          shattered > 0 ? 5.0 : 0,
          shattered > 0,
          shattered > 0 ? `SHATTERED ${shattered} FAKE FRIEND PUPPETS!` : undefined
        );
      } else if (drowned && drownedDist < 22) {
        const shattered = drowned.shatterClones();
        this.damageDrownedBoss(
          Math.round((shattered > 0 ? 36 : 26) * mindBonus),
          2.6,
          shattered > 0 ? 4.5 : 0,
          shattered > 0,
          shattered > 0 ? `SHATTERED ${shattered} WATER CLONES!` : undefined
        );
      } else if (warden && wardenDist < 18.5) {
        this.damageWarden(Math.round(25 * mindBonus), 2.6, 0);
      } else if (examBoss && examBossDist < 20) {
        this.damageLastStudent(Math.round(24 * mindBonus), 2.5, 0);
      } else if (boss && bossDist < 20) {
        this.damageActiveBoss(Math.round(26 * mindBonus), 2.8, isWeak ? 4.0 : 0, isWeak);
      } else if (guardian) {
        this.damageCampusGuardian(Math.round(58 * mindBonus), 2.8, 3.5, 'MINDFLARE BURN!');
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
      this.player.stats.stress = Math.max(0, this.player.stats.stress - 45);
      if (this.objectiveErased) {
        this.objectiveErased = false;
        this.ui.setObjective(this.getObjective(this.currentObjectiveId));
      }
      const healAmt = this.upgrades.finalUpgrade ? 34 : this.upgrades.memoryResistAdvanced ? 26 : 16;
      if (boss || examBoss || warden || drowned || puppet || memEater || headmaster || finalEntity || guardian) {
        this.player.stats.health = Math.min(this.player.stats.maxHealth, this.player.stats.health + healAmt);
        if (boss && isWeak) {
          this.damageActiveBoss(20, 1.5, 5.5, true);
        } else {
          this.ui.showToast(`Memory Resist shield + heal (+${healAmt} HP)`);
        }
      } else {
        this.ui.showToast(
          this.upgrades.finalUpgrade
            ? 'Memory Resist III active (11s)'
            : this.upgrades.memoryResistAdvanced
              ? 'Advanced Memory Resist active (9s)'
              : 'Memory Resist shield active (6s)'
        );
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
    this.audio.playHorrorSting();
    this.completedIds.add('pond_ritual_done');
    this.addInventoryItem(ITEMS.pond_vessel);
    this.currentObjectiveId = 'hub_speak_aria';
    this.syncHorrorState();
    this.startDialogue(
      NIGHTMARE_DIALOGUES.pond_ritual_collapse,
      () => {
        this.enterNightmareHub(true);
      },
      true
    );
  }

  private handlePlayerHit(baseDmg = 34, toastMsg = 'You took damage!'): void {
    if (this.mode !== 'playing') return;
    this.audio.playDamageHit();
    this.ui.triggerDamageFlash();
    this.damagePostPulse = 1.0;
    const resistMult = this.upgrades.finalUpgrade ? 0.35 : this.upgrades.memoryResistAdvanced ? 0.4 : 0.48;
    const dmg = Math.round(this.abilities.isResistActive() ? baseDmg * resistMult : baseDmg);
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
      'mem_shetal',
      'exam_tear_corrupted_sheet',
      'exam_sheet_1',
      'exam_sheet_2',
      'exam_sheet_3',
      'exam_master_clock',
      'hostel_key_102',
      'hostel_unlock_102',
      'hostel_rescue_student',
      'hostel_fuse_box',
      'hostel_security_console',
      'hostel_relay_0',
      'hostel_relay_1',
      'lab_pump_a',
      'lab_pump_b',
      'lab_circuit_puzzle',
      'lab_drain_valve',
      'lab_overload_switch',
      'th_real_memory',
      'th_string_0',
      'th_string_1',
      'th_string_2',
      'th_stage_console',
      'th_winch_0',
      'th_winch_1',
      'il_reconstruct_altar',
      'il_gen_0',
      'il_gen_1',
      'il_gen_2',
      'il_beacon_0',
      'il_beacon_1',
      'il_beacon_2',
      'at_exec_terminal',
      'at_doc_0',
      'at_doc_1',
      'at_doc_2',
      'at_breaker_0',
      'at_breaker_1',
      'at_override_0',
      'at_override_1',
      'fn_confront_waiting',
      'fn_truth_seal_0',
      'fn_truth_seal_1',
      'fn_truth_seal_2',
      'fn_shrine_0',
      'fn_shrine_1',
      'fn_shrine_2',
      'fn_shrine_3',
      'fn_shrine_4',
      'fn_shrine_5',
      'fn_shrine_6'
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
    this.resizeBuffers();
  };

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsed += dt;

    this.adaptToFrameTime(rawDt);
    // Physics uses a clamped delta; FPS must use the real elapsed time.
    if (rawDt > 0 && !document.hidden) {
      if (rawDt > 2) {
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      } else {
        this.fpsAccum += rawDt;
        this.fpsFrames += 1;
        if (this.fpsAccum >= 0.4) {
          this.fpsDisplay = this.fpsFrames / this.fpsAccum;
          this.fpsAccum = 0;
          this.fpsFrames = 0;
        }
      }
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
    } else if (this.currentSceneId === 'infinite_library' && this.infLibRef) {
      this.infLibRef.update(dt, this.elapsed, this.player.position, () => {
        this.audio.playShelfShift();
        this.ui.showToast('The towering bookshelves shift around you...');
      });
    } else if (this.currentSceneId === 'admin_tower' && this.adminTowerRef) {
      this.adminTowerRef.update(dt, this.elapsed, this.player.position, {
        onCameraSpot: () => {
          this.audio.playCameraAlarm();
          this.handlePlayerHit(16, 'EXPOSED BY SECURITY CAMERA! Blind it with [2] Pulse Break or dodge!');
        },
        onFacultyHit: () => {
          this.audio.playEnemyAlert();
          this.handlePlayerHit(20, 'Caught by patrolling Faculty! Stun with [2] Pulse Break II!');
        }
      });
    } else {
      this.activeScene?.update(dt, this.elapsed, this.player.position);
    }
    this.abilities.update(dt, this.elapsed, this.player.position);
    this.gatekeeper.setEchoHighlighted(this.abilities.isEchoActive());

    if (this.mode === 'menu') {
      const t = this.elapsed * 0.14;
      this.camera.position.set(
        Math.sin(t) * 1.5 + 6.9,
        5.9 + Math.sin(t * 0.7) * 0.24,
        13.0 + Math.cos(t * 0.6) * 0.45
      );
      this.camera.lookAt(-4.6, 4.2, -4.5);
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
        cameraMotion: this.settings.cameraMotion,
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

    // Active Exam Block Boss I — The Last Student
    if (this.mode === 'playing' && this.currentSceneId === 'exam_block' && this.examBlockRef && this.lastStudentBoss) {
      if (this.examBlockRef.checkOrbPickup(this.player.position)) {
        this.audio.playOrbCollect();
        this.player.stats.health = Math.min(100, this.player.stats.health + 22);
        this.player.stats.stress = Math.max(0, this.player.stats.stress - 18);
        this.abilities.resetCooldowns();
        this.ui.showToast('Memory Orb: +22 HP & cooldowns reset!');
      }

      this.lastStudentBoss.update({
        dt,
        elapsed: this.elapsed,
        playerPos: this.player.position,
        playerHidden: Boolean(this.activeHideSpot),
        playerCrouching: this.player.isCrouching,
        collision: this.collision,
        onPenScratch: (scale) => this.audio.playPenScratch(scale),
        onPenStoppedAlert: (stopped) => {
          if (stopped) {
            this.audio.playEnemyAlert();
            this.ui.showToast('The pen stopped scratching... HIDE UNDER A DESK [E]!');
          } else {
            this.ui.showToast('He went back to writing...');
          }
        },
        onPlayerHit: (dmg, msg) => this.handlePlayerHit(dmg, msg),
        onWoodCrash: () => this.audio.playWoodCrash(),
        onPaperStormSfx: () => this.audio.playPaperStorm(),
        onPhaseTwo: () => {
          this.audio.playHorrorSting();
          this.examBlockRef?.setLoopIllusion(true);
          this.startDialogue(NIGHTMARE_DIALOGUES.exam_boss_phase2);
        }
      });

      if (this.lastStudentBoss.mode === 'combat') {
        this.examBlockRef.setCorruptedSheetExposed(this.lastStudentBoss.isExposed());
        this.ui.updateBossHud(this.lastStudentBoss.getHudState());
      } else {
        this.ui.updateBossHud(null);
      }
    } else if (
      this.mode === 'playing' &&
      this.currentSceneId === 'hostel_block' &&
      this.hostelRef &&
      this.wardenBoss
    ) {
      this.wardenBoss.setEchoHighlighted(this.abilities.isEchoActive());
      if (this.hostelRef.checkOrbPickup(this.player.position)) {
        this.audio.playOrbCollect();
        this.player.stats.health = Math.min(100, this.player.stats.health + 22);
        this.player.stats.stress = Math.max(0, this.player.stats.stress - 18);
        this.abilities.resetCooldowns();
        this.ui.showToast('Memory Orb: +22 HP & cooldowns reset!');
      }

      this.wardenBoss.update({
        dt,
        elapsed: this.elapsed,
        playerPos: this.player.position,
        playerHidden: Boolean(this.activeHideSpot),
        playerCrouching: this.player.isCrouching,
        playerFlashlightOn: this.player.flashlightOn,
        collision: this.collision,
        onPlayerHit: (dmg, msg) => this.handlePlayerHit(dmg, msg),
        onIntercomFake: (msg, px, pz) => {
          this.audio.playIntercomStatic();
          this.hostelRef?.triggerFakeAlert(px, pz);
          this.ui.showToast(msg);
        },
        onWhistle: () => this.audio.playWardenWhistle(),
        onBlackoutToggle: (active) => {
          this.audio.playPowerSwitch();
          this.hostelRef?.setBlackout(active);
        },
        onLockdownToggle: (active) => {
          this.audio.playGateSlam();
          this.hostelRef?.setLockdownBarrier(active);
        },
        onPhaseTwo: () => {
          this.audio.playWardenWhistle();
          this.hostelRef?.setSiren(true);
          this.startDialogue(NIGHTMARE_DIALOGUES.hostel_boss_phase2);
        },
        onSpawnRelays: () => {
          this.hostelRef?.setRelaysActive(true);
        }
      });

      if (this.wardenBoss.mode === 'combat') {
        this.ui.updateBossHud(this.wardenBoss.getHudState());
      } else {
        this.ui.updateBossHud(null);
      }
    } else if (
      this.mode === 'playing' &&
      this.currentSceneId === 'flooded_lab' &&
      this.floodedLabRef &&
      this.drownedBoss
    ) {
      if (this.floodedLabRef.checkOrbPickup(this.player.position)) {
        this.audio.playOrbCollect();
        this.player.stats.health = Math.min(100, this.player.stats.health + 22);
        this.player.stats.stress = Math.max(0, this.player.stats.stress - 18);
        this.abilities.resetCooldowns();
        this.ui.showToast('Memory Orb: +22 HP & cooldowns reset!');
      }

      this.drownedBoss.update({
        dt,
        elapsed: this.elapsed,
        playerPos: this.player.position,
        playerGrounded: this.player.isGrounded,
        playerInWater: this.floodedLabRef.isPlayerInWater(this.player.position),
        waterElectrified: this.floodedLabRef.isWaterElectrified(),
        onPlayerHit: (dmg, msg) => this.handlePlayerHit(dmg, msg),
        onWaterSurgeSfx: () => this.audio.playWaterSurge(),
        onElectricZapSfx: () => this.audio.playElectricZap(),
        onFloodCommand: (level) => {
          this.floodedLabRef?.setWaterTarget(level);
          this.ui.showToast('Water level rising! Climb onto dry steel platforms!');
        },
        onElectrifyWater: (dur) => {
          this.floodedLabRef?.triggerWaterElectrified(dur);
          this.ui.showToast('WARNING: Lab water electrified! Get to dry platforms!');
        },
        onOpenDrainValve: () => {
          this.floodedLabRef?.setDrainValveReady(true);
        },
        onPhaseTwo: () => {
          this.audio.playHorrorSting();
          this.startDialogue(NIGHTMARE_DIALOGUES.lab_boss_phase2);
        }
      });

      if (this.drownedBoss.mode === 'combat') {
        this.ui.updateBossHud(this.drownedBoss.getHudState());
      } else {
        this.ui.updateBossHud(null);
      }
    } else if (
      this.mode === 'playing' &&
      this.currentSceneId === 'theatre_workshop' &&
      this.theatreRef &&
      this.puppetBoss
    ) {
      if (this.theatreRef.checkOrbPickup(this.player.position)) {
        this.audio.playOrbCollect();
        this.player.stats.health = Math.min(100, this.player.stats.health + 22);
        this.player.stats.stress = Math.max(0, this.player.stats.stress - 18);
        this.abilities.resetCooldowns();
        this.ui.showToast('Memory Orb: +22 HP & cooldowns reset!');
      }

      this.puppetBoss.update({
        dt,
        elapsed: this.elapsed,
        playerPos: this.player.position,
        onPlayerHit: (dmg, msg) => this.handlePlayerHit(dmg, msg),
        onStringSnapSfx: () => this.audio.playStringSnap(),
        onClatterSfx: () => this.audio.playPuppetClatter(),
        onSpawnWinches: () => this.theatreRef?.setWinchesActive(true),
        onPhaseTwo: () => {
          this.audio.playHorrorSting();
          this.startDialogue(NIGHTMARE_DIALOGUES.theatre_boss_phase2);
        }
      });

      if (this.puppetBoss.mode === 'combat') {
        this.ui.updateBossHud(this.puppetBoss.getHudState());
      } else {
        this.ui.updateBossHud(null);
      }
    } else if (
      this.mode === 'playing' &&
      this.currentSceneId === 'infinite_library' &&
      this.infLibRef &&
      this.memoryEaterBoss
    ) {
      const echoOn = this.abilities.isEchoActive();
      this.infLibRef.setEchoSenseActive(echoOn);

      if (this.infLibRef.checkOrbPickup(this.player.position)) {
        this.audio.playOrbCollect();
        this.player.stats.health = Math.min(100, this.player.stats.health + 22);
        this.player.stats.stress = Math.max(0, this.player.stats.stress - 18);
        this.abilities.resetCooldowns();
        this.ui.showToast('Memory Orb: +22 HP & cooldowns reset!');
      }

      this.memoryEaterBoss.update({
        dt,
        elapsed: this.elapsed,
        playerPos: this.player.position,
        echoActive: echoOn,
        onPlayerHit: (dmg, msg) => this.handlePlayerHit(dmg, msg),
        onGlitchSfx: () => this.audio.playMemoryGlitch(),
        onShiftShelves: () => {
          this.audio.playShelfShift();
          this.infLibRef?.toggleShelfLayout();
          this.ui.showToast('The library walls rearrange!');
        },
        onEraseObjective: (erased) => {
          if (erased && !this.abilities.isResistActive()) {
            this.objectiveErased = true;
            this.ui.setObjective(NIGHTMARE_OBJECTIVES.memlib_erased);
            this.player.stats.stress = Math.min(100, this.player.stats.stress + 16);
            this.ui.showToast('Objective erased! Cast [4] Memory Resist or [1] Echo Sense II!');
          }
        },
        onSpawnBeacons: () => this.infLibRef?.setBeaconsActive(true),
        onPhaseTwo: () => {
          this.audio.playHorrorSting();
          this.startDialogue(NIGHTMARE_DIALOGUES.memlib_boss_phase2);
        }
      });

      if (this.memoryEaterBoss.mode === 'combat') {
        this.ui.updateBossHud(this.memoryEaterBoss.getHudState());
      } else {
        this.ui.updateBossHud(null);
      }
    } else if (
      this.mode === 'playing' &&
      this.currentSceneId === 'admin_tower' &&
      this.adminTowerRef &&
      this.headmasterBoss
    ) {
      if (this.adminTowerRef.checkOrbPickup(this.player.position)) {
        this.audio.playOrbCollect();
        this.player.stats.health = Math.min(100, this.player.stats.health + 24);
        this.player.stats.stress = Math.max(0, this.player.stats.stress - 20);
        this.abilities.resetCooldowns();
        this.ui.showToast('Memory Orb: +24 HP & cooldowns reset!');
      }

      this.headmasterBoss.update({
        dt,
        elapsed: this.elapsed,
        playerPos: this.player.position,
        echoActive: this.abilities.isEchoActive(),
        resistActive: this.abilities.isResistActive(),
        onPlayerHit: (dmg, msg) => this.handlePlayerHit(dmg, msg),
        onCameraAlarm: () => this.audio.playCameraAlarm(),
        onLockdownTrigger: () => {
          this.audio.playLaserLockdown();
          this.adminTowerRef?.triggerLockdownZones(8.0);
          this.ui.showToast('LOCKED COMBAT ZONE! Shatter laser walls with [2] Pulse Break II!');
        },
        onRealityDistortion: () => {
          this.audio.playRealityWarp();
          this.adminTowerRef?.triggerDistortionVisual(1.0);
          this.ui.showToast('REALITY DISTORTION! Cast [4] Memory Resist II or jump the wave!');
        },
        onSpawnOverrides: () => this.adminTowerRef?.setOverridesActive(true),
        onPhaseTwo: () => {
          this.audio.playHorrorSting();
          this.startDialogue(NIGHTMARE_DIALOGUES.admin_boss_phase2);
        },
        onPhaseThree: () => {
          this.audio.playHorrorSting();
          this.startDialogue(NIGHTMARE_DIALOGUES.admin_boss_phase3);
        }
      });

      if (this.headmasterBoss.mode === 'combat') {
        this.ui.updateBossHud(this.headmasterBoss.getHudState());
      } else {
        this.ui.updateBossHud(null);
      }
    } else if (
      this.mode === 'playing' &&
      this.currentSceneId === 'final_nightmare' &&
      this.finalSceneRef &&
      this.finalBoss
    ) {
      if (this.finalSceneRef.checkOrbPickup(this.player.position)) {
        this.audio.playOrbCollect();
        this.player.stats.health = Math.min(100, this.player.stats.health + 26);
        this.player.stats.stress = Math.max(0, this.player.stats.stress - 22);
        this.abilities.resetCooldowns();
        this.ui.showToast('Memory Orb: +26 HP & cooldowns reset!');
      }

      this.voidFallCooldown = Math.max(0, this.voidFallCooldown - dt);
      if (this.finalSceneRef.isPlayerInFracturedVoid(this.player.position) && this.voidFallCooldown <= 0) {
        this.voidFallCooldown = 1.6;
        this.audio.playMirrorShatter();
        this.player.setState(0, 0, 0, Math.PI);
        this.handlePlayerHit(20, 'Fell into the fractured void! Stay on the central cross-bridges!');
      }

      this.finalBoss.update({
        dt,
        elapsed: this.elapsed,
        playerPos: this.player.position,
        echoActive: this.abilities.isEchoActive(),
        resistActive: this.abilities.isResistActive(),
        truthPuzzleSolved: this.finalTruthSolved,
        onPlayerHit: (dmg, msg) => this.handlePlayerHit(dmg, msg),
        onMirrorSfx: () => this.audio.playMirrorShatter(),
        onPhaseTwo: () => {
          this.audio.playHorrorSting();
          this.startDialogue(NIGHTMARE_DIALOGUES.final_boss_phase2);
        },
        onPhaseThree: () => {
          this.audio.playMirrorShatter();
          this.audio.playHorrorSting();
          this.finalSceneRef?.triggerArenaFracture();
          this.startDialogue(NIGHTMARE_DIALOGUES.final_boss_phase3);
        },
        onPhaseFourChoice: () => {
          this.handleFinalTruthSolved();
        }
      });

      if (this.finalBoss.mode === 'combat' || this.finalBoss.mode === 'choice') {
        this.ui.updateBossHud(this.finalBoss.getHudState());
      } else {
        this.ui.updateBossHud(null);
      }
    } else if (this.mode === 'playing' && this.currentSceneId === 'auditorium' && this.auditoriumRef) {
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
      } else if (this.mode === 'playing' && this.campusBuildingRef && this.campusGuardian) {
      if (this.campusGuardian.isActive()) {
        const res = this.campusGuardian.update(
          dt,
          this.elapsed,
          this.player.position,
          this.activeHideSpot !== null,
          this.player.isCrouching,
          this.player.isSprinting ? 6.5 : this.player.isCrouching ? 2.0 : 3.9,
          this.campusBuildingRef.arenaBounds
        );
        const stressMult = this.completedIds.has('bldg_boss_campus_admin') ? 0.7 : 1.0;
        if (res.stressDelta > 0) {
          this.player.stats.stress = Math.min(100, this.player.stats.stress + res.stressDelta * stressMult);
        }
        if (res.soundCue === 'shock') this.audio.playBossAttack();
        if (res.soundCue === 'lunge') this.audio.playHorrorSting();
        if (res.playerDamaged > 0) {
          this.handlePlayerHit(res.playerDamaged, res.damageMessage ?? 'Guardian attacked you!');
        }
        this.ui.updateBossHud(this.campusGuardian.getHudState());
      } else {
        this.ui.updateBossHud(null);
      }
    } else if (this.mode === 'playing') {
      this.ui.updateBossHud(null);
    }

    if (this.mode !== 'menu') {
      this.audio.update(dt, this.player.stats.stress);
    }

    // Rock-steady camera (zero shake!)

    // Global mute shortcut [M] works anytime
    if (this.input.wasPressed('KeyM')) {
      const muted = this.audio.toggleMute();
      this.ui.showToast(muted ? 'Audio muted [M]' : 'Audio unmuted [M]');
    }

    if (this.mode === 'playing') {
      const showStealth =
        this.gatekeeper.active ||
        (this.currentSceneId === 'exam_block' &&
          (this.lastStudentBoss?.mode === 'writing' || this.lastStudentBoss?.mode === 'scanning')) ||
        (this.currentSceneId === 'hostel_block' && this.wardenBoss?.mode === 'patrol') ||
        (this.currentSceneId === 'infinite_library' && this.memoryEaterBoss?.mode === 'stalking');
      const det = this.activeHideSpot
        ? 'hidden'
        : this.currentSceneId === 'exam_block' && this.lastStudentBoss
          ? this.lastStudentBoss.detection
          : this.currentSceneId === 'hostel_block' && this.wardenBoss
            ? this.wardenBoss.detection
            : this.currentSceneId === 'infinite_library' && this.memoryEaterBoss
              ? this.memoryEaterBoss.detection
              : this.gatekeeper.detection;

      this.ui.updateHUD(
        this.player.stats,
        this.nearestInteract,
        this.fpsDisplay,
        this.player.isCrouching,
        this.player.isSprinting,
        this.player.flashlightOn,
        det,
        showStealth
      );
      this.ui.updateAbilities(this.abilities.getList(), this.abilities.isResistActive());
    }

    updateVolumetricBeams(this.elapsed);

    if (this.activeWetFloors.length > 0) {
      const fPos = this.player.flashlight.position;
      const fDir = this.flashDirection.subVectors(this.player.flashlightTarget.position, fPos).normalize();
      for (let i = 0; i < this.activeWetFloors.length; i++) {
        updateWetFloorUniforms(this.activeWetFloors[i], this.elapsed, fPos, fDir, this.player.flashlightOn);
      }
    }

    if (this.damagePostPulse > 0) {
      this.damagePostPulse = Math.max(0, this.damagePostPulse - dt * 1.9);
    }

    if (this.gradePass) {
      const u = this.gradePass.uniforms;
      u.uTime.value = this.elapsed;
      u.uResolution.value.copy(this.bufferSize);
      const horrorAmt =
        this.currentSceneId === 'bedroom' ||
        this.currentSceneId === 'bus_stop' ||
        this.currentSceneId === 'bus_ride' ||
        this.currentSceneId === 'hospital'
          ? 0.0
          : this.atmosphere === 'horror'
            ? 1.0
            : this.atmosphere === 'dusk'
              ? 0.45
              : 0.0;
      u.uHorrorAmount.value = horrorAmt;
      u.uStress.value = Math.min(1, this.player.stats.stress / 100);
      u.uDamagePulse.value = this.damagePostPulse;
      u.uGrainIntensity.value = this.settings.fogQuality === 'low' ? 0.008 : 0.016;
    }

    this.campusRef?.updateLightVisibility(this.camera, { low: 3, medium: 5, high: 8, ultra: 12 }[this.settings.quality]);

    // Last operation before rendering: camera visibility only. Restore every
    // object's original visible state before the next gameplay update.
    try {
      this.applyRenderVisibility();
      this.campusRef?.applyDecorativeOcclusion(this.camera);
      if (this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    } finally {
      this.campusRef?.restoreDecorativeOcclusion();
      this.restoreRenderVisibility();
    }

    this.input.endFrame();
  };
}
