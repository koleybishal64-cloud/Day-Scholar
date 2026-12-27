import type { SaveData } from '../types';

const SAVE_KEY = 'day_scholar_save_v1';

export class SaveManager {
  public hasSave(): boolean {
    return this.load() !== null;
  }

  public save(data: SaveData): boolean {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  public load(): SaveData | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      if (
        !parsed ||
        typeof parsed.version !== 'number' ||
        !parsed.player ||
        typeof parsed.player.x !== 'number' ||
        typeof parsed.player.y !== 'number' ||
        typeof parsed.player.z !== 'number'
      ) {
        return null;
      }
      return parsed as SaveData;
    } catch {
      return null;
    }
  }

  public clear(): void {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // ignore
    }
  }
}
