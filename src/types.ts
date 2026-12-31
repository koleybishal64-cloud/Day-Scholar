export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type AtmosphereMode = 'day' | 'dusk' | 'horror';

export type SceneId =
  | 'bedroom'
  | 'bus_stop'
  | 'bus_ride'
  | 'campus'
  | 'library'
  | 'auditorium'
  | 'dimension'
  | 'hospital'
  | 'nightmare_hub'
  | 'exam_block'
  | 'hostel_block'
  | 'flooded_lab'
  | 'theatre_workshop'
  | 'infinite_library'
  | 'admin_tower'
  | 'final_nightmare'
  | 'campus_lab'
  | 'campus_hostel'
  | 'campus_admin'
  | 'campus_library';

export type GameMode = 'menu' | 'playing' | 'dialogue' | 'paused' | 'cinematic' | 'gameover' | 'ending';

export type SurfaceType = 'concrete' | 'grass' | 'tile' | 'wood';

export type EnemyState = 'patrol' | 'investigate' | 'chase' | 'search';

export type DetectionLevel = 'unseen' | 'hidden' | 'caution' | 'hunted';

export type AbilityId = 'echo_sense' | 'pulse_break' | 'mindflare' | 'memory_resist';

export type BossId =
  | 'roll_caller'
  | 'mirror_bride'
  | 'sheela_mask'
  | 'prakash_whisperer'
  | 'kabir_puppet'
  | 'hod'
  | 'principal';

export type NightmareBossId =
  | 'last_student'
  | 'warden'
  | 'drowned_professor'
  | 'puppet_master'
  | 'memory_eater'
  | 'headmaster'
  | 'the_one_waiting';

export type CampusBossId =
  | 'lab_specimen'
  | 'curfew_shadow'
  | 'archive_auditor'
  | 'silent_librarian';

export interface PlayerUpgrades {
  echoSenseUpgraded: boolean;
  staminaUpgraded: boolean;
  pulseBreakUpgraded: boolean;
  mindflareMastered: boolean;
  memoryResistAdvanced: boolean;
  finalUpgrade: boolean;
}

export interface BossHudState {
  visible: boolean;
  id: BossId | NightmareBossId | CampusBossId;
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3 | 4;
  exposed: boolean;
  stunned: boolean;
  weaknessHint: string;
  accentHex: string;
  index: number;
  total: number;
}

export interface AbilityState {
  id: AbilityId;
  name: string;
  key: string;
  unlocked: boolean;
  cooldown: number;
  maxCooldown: number;
  activeTimer: number;
}

export type ShadowQuality = 'off' | 'low' | 'medium' | 'high' | 'ultra';

export interface GameSettings {
  quality: GraphicsQuality;
  renderScale: number; // 0.6 to 1.25
  shadowQuality: ShadowQuality;
  postProcessing: boolean;
  bloom: boolean;
  ambientOcclusion: boolean;
  screenSpaceReflections: boolean;
  adaptiveResolution: boolean;
  fogQuality: 'low' | 'medium' | 'high';
  viewDistance: number; // 75 to 180
  cameraMotion: boolean;
  volume: number; // 0 to 1
  sensitivity: number; // 0.3 to 2.5
  invertY: boolean;
  showFps: boolean;
}

export interface PlayerStats {
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  stress: number; // 0 to 100
}

export interface InventoryItem {
  id: string;
  name: string;
  description: string;
}

export interface HidingSpot {
  id: string;
  label: string;
  position: { x: number; y: number; z: number };
  lookTarget: { x: number; y: number; z: number };
  exitPos: { x: number; y: number; z: number };
}

export interface DialogueLine {
  speaker: string;
  role?: string;
  text: string;
}

export interface DialogueSequence {
  id: string;
  lines: DialogueLine[];
}

export interface Interactable {
  id: string;
  label: string;
  promptKey?: string;
  position: { x: number; y: number; z: number };
  radius: number;
  enabled: boolean;
  onInteract: () => void;
}

export interface ObjectiveData {
  id: string;
  title: string;
  hint: string;
}

export interface SaveData {
  version: number;
  timestamp: number;
  sceneId: SceneId;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
  };
  stats: PlayerStats;
  atmosphere: AtmosphereMode;
  objectiveId: string;
  completedIds: string[];
  inventory: InventoryItem[];
  abilitiesUnlocked: boolean;
  bossesDefeated: BossId[];
  nightmareDefeated?: NightmareBossId[];
  upgrades?: Partial<PlayerUpgrades>;
  secretsFound?: string[];
  checkpointName: string;
}

export interface QualityPreset {
  pixelRatioCap: number;
  shadows: boolean;
  shadowMapSize: number;
  usePostProcessing: boolean;
  bloomStrength: number;
  fogDensityScale: number;
  antialias: boolean;
  envDetail: 'low' | 'medium' | 'high';
}

export const QUALITY_PRESETS: Record<GraphicsQuality, QualityPreset> = {
  low: {
    pixelRatioCap: 1,
    shadows: false,
    shadowMapSize: 512,
    usePostProcessing: false,
    bloomStrength: 0,
    fogDensityScale: 1.1,
    antialias: false,
    envDetail: 'low'
  },
  medium: {
    pixelRatioCap: 1.25,
    shadows: true,
    shadowMapSize: 1024,
    usePostProcessing: false,
    bloomStrength: 0,
    fogDensityScale: 1.0,
    antialias: true,
    envDetail: 'medium'
  },
  high: {
    pixelRatioCap: 1.5,
    shadows: true,
    shadowMapSize: 2048,
    usePostProcessing: true,
    bloomStrength: 0.28,
    fogDensityScale: 1.0,
    antialias: true,
    envDetail: 'high'
  },
  ultra: {
    pixelRatioCap: 2.0,
    shadows: true,
    shadowMapSize: 3072,
    usePostProcessing: true,
    bloomStrength: 0.36,
    fogDensityScale: 0.95,
    antialias: true,
    envDetail: 'high'
  }
};
