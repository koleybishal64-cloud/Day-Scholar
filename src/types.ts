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
  | 'hospital';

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

export interface BossHudState {
  visible: boolean;
  id: BossId;
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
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

export interface GameSettings {
  quality: GraphicsQuality;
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
    shadowMapSize: 2048,
    usePostProcessing: true,
    bloomStrength: 0.36,
    fogDensityScale: 0.95,
    antialias: true,
    envDetail: 'high'
  }
};
