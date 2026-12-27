import type { GameSettings } from '../types';

const STORAGE_KEY = 'day_scholar_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'high',
  volume: 0.7,
  sensitivity: 1.0,
  invertY: false,
  showFps: false
};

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
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      return {
        quality:
          parsed.quality === 'low' ||
          parsed.quality === 'medium' ||
          parsed.quality === 'high' ||
          parsed.quality === 'ultra'
            ? parsed.quality
            : DEFAULT_SETTINGS.quality,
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
