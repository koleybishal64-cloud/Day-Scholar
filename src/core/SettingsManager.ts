import type { GameSettings, GraphicsQuality, ShadowQuality } from '../types';

const STORAGE_KEY = 'day_scholar_settings_v2';

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'high',
  renderScale: 1.0,
  shadowQuality: 'high',
  postProcessing: true,
  bloom: true,
  ambientOcclusion: true,
  screenSpaceReflections: true,
  adaptiveResolution: true,
  fogQuality: 'high',
  viewDistance: 150,
  cameraMotion: true,
  volume: 0.7,
  sensitivity: 1.0,
  invertY: false,
  showFps: false
};

export function settingsForQualityPreset(quality: GraphicsQuality): Partial<GameSettings> {
  if (quality === 'low') {
    return {
      quality,
      renderScale: 0.75,
      ambientOcclusion: false,
      screenSpaceReflections: false,
      adaptiveResolution: true,
      shadowQuality: 'off',
      postProcessing: false,
      bloom: false,
      fogQuality: 'low',
      viewDistance: 95
    };
  }
  if (quality === 'medium') {
    return {
      quality,
      renderScale: 0.9,
      ambientOcclusion: true,
      screenSpaceReflections: false,
      adaptiveResolution: true,
      shadowQuality: 'medium',
      postProcessing: true,
      bloom: false,
      fogQuality: 'medium',
      viewDistance: 125
    };
  }
  if (quality === 'ultra') {
    return {
      quality,
      renderScale: 1.15,
      ambientOcclusion: true,
      screenSpaceReflections: true,
      adaptiveResolution: true,
      shadowQuality: 'ultra',
      postProcessing: true,
      bloom: true,
      fogQuality: 'high',
      viewDistance: 180
    };
  }
  return {
    quality: 'high',
    renderScale: 1.0,
    shadowQuality: 'high',
    postProcessing: true,
    bloom: true,
    ambientOcclusion: true,
    screenSpaceReflections: true,
    adaptiveResolution: true,
    fogQuality: 'high',
    viewDistance: 150
  };
}

export class SettingsManager {
  private settings: GameSettings;

  constructor() {
    this.settings = this.load();
  }

  public get(): GameSettings {
    return { ...this.settings };
  }

  public update(patch: Partial<GameSettings>): GameSettings {
    this.settings = { ...this.settings, ...patch };
    this.save();
    return this.get();
  }

  private load(): GameSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('day_scholar_settings_v1');
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      const validShadows: ShadowQuality[] = ['off', 'low', 'medium', 'high', 'ultra'];
      return {
        quality:
          parsed.quality === 'low' ||
          parsed.quality === 'medium' ||
          parsed.quality === 'high' ||
          parsed.quality === 'ultra'
            ? parsed.quality
            : DEFAULT_SETTINGS.quality,
        renderScale:
          typeof parsed.renderScale === 'number'
            ? Math.min(1.25, Math.max(0.6, parsed.renderScale))
            : DEFAULT_SETTINGS.renderScale,
        shadowQuality:
          parsed.shadowQuality && validShadows.includes(parsed.shadowQuality)
            ? parsed.shadowQuality
            : DEFAULT_SETTINGS.shadowQuality,
        postProcessing:
          typeof parsed.postProcessing === 'boolean' ? parsed.postProcessing : DEFAULT_SETTINGS.postProcessing,
        ambientOcclusion: typeof parsed.ambientOcclusion === 'boolean' ? parsed.ambientOcclusion : parsed.quality !== 'low',
        screenSpaceReflections: typeof parsed.screenSpaceReflections === 'boolean'
          ? parsed.screenSpaceReflections : parsed.quality !== 'low' && parsed.quality !== 'medium',
        adaptiveResolution: parsed.adaptiveResolution !== false,
        bloom: typeof parsed.bloom === 'boolean' ? parsed.bloom : DEFAULT_SETTINGS.bloom,
        fogQuality:
          parsed.fogQuality === 'low' || parsed.fogQuality === 'medium' || parsed.fogQuality === 'high'
            ? parsed.fogQuality
            : DEFAULT_SETTINGS.fogQuality,
        viewDistance:
          typeof parsed.viewDistance === 'number'
            ? Math.min(180, Math.max(75, parsed.viewDistance))
            : DEFAULT_SETTINGS.viewDistance,
        cameraMotion:
          typeof parsed.cameraMotion === 'boolean' ? parsed.cameraMotion : DEFAULT_SETTINGS.cameraMotion,
        volume:
          typeof parsed.volume === 'number'
            ? Math.min(1, Math.max(0, parsed.volume))
            : DEFAULT_SETTINGS.volume,
        sensitivity:
          typeof parsed.sensitivity === 'number'
            ? Math.min(2.5, Math.max(0.3, parsed.sensitivity))
            : DEFAULT_SETTINGS.sensitivity,
        invertY: Boolean(parsed.invertY),
        showFps: Boolean(parsed.showFps)
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
}
