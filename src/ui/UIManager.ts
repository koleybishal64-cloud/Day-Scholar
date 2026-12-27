import { BOSS_DEFINITIONS, BOSS_ORDER } from '../data/bossData';
import type {
  AbilityState,
  AtmosphereMode,
  BossHudState,
  BossId,
  DetectionLevel,
  DialogueLine,
  GameMode,
  GameSettings,
  GraphicsQuality,
  Interactable,
  InventoryItem,
  ObjectiveData,
  PlayerStats,
  SceneId
} from '../types';

export interface UIActions {
  onNewGame: () => void;
  onContinue: () => void;
  onResume: () => void;
  onSaveGame: () => void;
  onReturnToMenu: () => void;
  onRetryCheckpoint: () => void;
  onSelectBoss: (bossId: BossId) => void;
  onStartFinale: (scene: 'dimension' | 'hospital') => void;
  onSettingsChange: (patch: Partial<GameSettings>) => void;
  onAdvanceDialogue: () => void;
  onUiClick: () => void;
}

export class UIManager {
  private readonly root: HTMLElement;
  private readonly vignette: HTMLElement;
  private readonly fadeEl: HTMLElement | null;
  private readonly damageFlashEl: HTMLElement | null;
  private readonly hideOverlayEl: HTMLElement | null;
  private readonly actions: UIActions;
  private subModal: 'none' | 'settings' | 'controls' | 'inventory' | 'bosses' = 'none';
  private toastTimer: number | null = null;
  private bossesDefeated = new Set<BossId>();

  private mode: GameMode = 'menu';
  private sceneId: SceneId = 'campus';
  private atmosphere: AtmosphereMode = 'day';
  private hasSave = false;
  private settings: GameSettings;
  private inventory: InventoryItem[] = [];
  private activeDialogue: DialogueLine | null = null;
  private dialogueIndex = 0;
  private dialogueTotal = 0;

  // Dynamic HUD element refs
  private healthFill: HTMLElement | null = null;
  private staminaFill: HTMLElement | null = null;
  private stressFill: HTMLElement | null = null;
  private healthVal: HTMLElement | null = null;
  private staminaVal: HTMLElement | null = null;
  private stressVal: HTMLElement | null = null;
  private interactEl: HTMLElement | null = null;
  private interactText: HTMLElement | null = null;
  private objTitleEl: HTMLElement | null = null;
  private objHintEl: HTMLElement | null = null;
  private atmospherePill: HTMLElement | null = null;
  private fpsPill: HTMLElement | null = null;
  private stancePill: HTMLElement | null = null;
  private stealthPill: HTMLElement | null = null;
  private abilityBar: HTMLElement | null = null;
  private bossHudEl: HTMLElement | null = null;
  private flashHintEl: HTMLElement | null = null;
  private toastEl: HTMLElement | null = null;

  constructor(root: HTMLElement, vignette: HTMLElement, settings: GameSettings, actions: UIActions) {
    this.root = root;
    this.vignette = vignette;
    this.fadeEl = document.getElementById('scene-fade');
    this.damageFlashEl = document.getElementById('damage-flash');
    this.hideOverlayEl = document.getElementById('hide-overlay');
    this.settings = settings;
    this.actions = actions;
    this.render();
  }

  public triggerDamageFlash(): void {
    if (!this.damageFlashEl) return;
    this.damageFlashEl.classList.add('active');
    window.setTimeout(() => {
      this.damageFlashEl?.classList.remove('active');
    }, 280);
  }

  public setHidingOverlay(active: boolean): void {
    if (this.hideOverlayEl) {
      this.hideOverlayEl.classList.toggle('active', active);
    }
  }

  public setFade(visible: boolean): void {
    if (this.fadeEl) {
      this.fadeEl.classList.toggle('visible', visible);
    }
  }

  public setBossesDefeated(list: BossId[]): void {
    this.bossesDefeated = new Set(list);
    if (this.subModal === 'bosses') this.render();
  }

  public setHasSave(hasSave: boolean): void {
    this.hasSave = hasSave;
    if (this.mode === 'menu') this.render();
  }

  public setSettings(settings: GameSettings): void {
    this.settings = settings;
    if (this.fpsPill) {
      this.fpsPill.style.display = settings.showFps ? 'block' : 'none';
    }
  }

  public setInventory(items: InventoryItem[]): void {
    this.inventory = items;
    if (this.subModal === 'inventory') {
      this.render();
    }
  }

  public toggleInventory(): void {
    if (this.subModal === 'inventory') {
      this.subModal = 'none';
    } else {
      this.subModal = 'inventory';
    }
    this.render();
  }

  public setSceneLabel(sceneId: SceneId): void {
    this.sceneId = sceneId;
    this.syncAtmospherePill();
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    if (mode === 'playing' || mode === 'cinematic') {
      this.subModal = 'none';
    }
    this.render();
  }

  public setAtmosphereVisual(mode: AtmosphereMode): void {
    this.atmosphere = mode;
    this.vignette.classList.toggle('horror', mode === 'horror' && this.sceneId === 'campus');
    this.syncAtmospherePill();
  }

  public setObjective(obj: ObjectiveData): void {
    if (this.objTitleEl) this.objTitleEl.textContent = obj.title;
    if (this.objHintEl) this.objHintEl.textContent = obj.hint;
  }

  public showDialogue(line: DialogueLine | null, index = 0, total = 0): void {
    this.activeDialogue = line;
    this.dialogueIndex = index;
    this.dialogueTotal = total;
    this.render();
  }

  public showToast(message: string): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.style.opacity = '1';
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      if (this.toastEl) this.toastEl.style.opacity = '0';
    }, 2800);
  }

  public updateHUD(
    stats: PlayerStats,
    nearestInteract: Interactable | null,
    fps: number,
    isCrouching: boolean,
    isSprinting: boolean,
    flashlightOn: boolean,
    detection: DetectionLevel,
    showStealth: boolean
  ): void {
    if (this.healthFill) {
      const pct = Math.round((stats.health / stats.maxHealth) * 100);
      this.healthFill.style.width = `${pct}%`;
      if (this.healthVal) this.healthVal.textContent = `${pct}`;
    }
    if (this.staminaFill) {
      const pct = Math.round((stats.stamina / stats.maxStamina) * 100);
      this.staminaFill.style.width = `${pct}%`;
      if (this.staminaVal) this.staminaVal.textContent = `${pct}`;
    }
    if (this.stressFill) {
      const pct = Math.round(stats.stress);
      this.stressFill.style.width = `${pct}%`;
      if (this.stressVal) this.stressVal.textContent = `${pct}%`;
    }
    if (this.interactEl && this.interactText) {
      if (nearestInteract && this.mode === 'playing') {
        this.interactEl.style.display = 'inline-flex';
        this.interactText.textContent = nearestInteract.label;
      } else {
        this.interactEl.style.display = 'none';
      }
    }
    if (this.fpsPill && this.settings.showFps) {
      this.fpsPill.textContent = `${Math.round(fps)} FPS`;
    }
    if (this.stancePill) {
      this.stancePill.textContent = detection === 'hidden' ? 'Hidden' : isCrouching ? 'Crouching' : isSprinting ? 'Sprinting' : 'Standing';
    }
    if (this.stealthPill) {
      this.stealthPill.style.display = showStealth ? 'block' : 'none';
      this.stealthPill.className = `hud-pill stealth-${detection}`;
      this.stealthPill.textContent =
        detection === 'hidden'
          ? 'Hidden'
          : detection === 'hunted'
            ? 'Hunted!'
            : detection === 'caution'
              ? 'Caution'
              : 'Unseen';
    }
    if (this.flashHintEl) {
      this.flashHintEl.textContent = `[F] Flashlight ${flashlightOn ? 'ON' : 'OFF'}`;
    }
  }

  private syncAtmospherePill(): void {
    if (!this.atmospherePill) return;
    if (this.sceneId === 'bedroom') {
      this.atmospherePill.textContent = '7:40 AM • Dev’s Bedroom';
      this.atmospherePill.classList.remove('horror');
    } else if (this.sceneId === 'bus_stop') {
      this.atmospherePill.textContent = '8:05 AM • Morning Bus Stop';
      this.atmospherePill.classList.remove('horror');
    } else if (this.sceneId === 'bus_ride') {
      this.atmospherePill.textContent = '8:15 AM • Route 14B Bus';
      this.atmospherePill.classList.remove('horror');
    } else if (this.sceneId === 'library') {
      this.atmospherePill.textContent = 'After Hours • Restricted Library';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'auditorium') {
      this.atmospherePill.textContent = 'Seven Seals • Auditorium';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'dimension') {
      this.atmospherePill.textContent = 'Other Dimension • Memory Void';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'hospital') {
      this.atmospherePill.textContent = 'Ward 04 • Morning Hospital';
      this.atmospherePill.classList.remove('horror');
    } else {
      this.atmospherePill.textContent =
        this.atmosphere === 'day'
          ? 'Morning • Campus'
          : this.atmosphere === 'dusk'
            ? 'Dusk • 6:15 PM'
            : 'After Hours • Horror';
      this.atmospherePill.classList.toggle('horror', this.atmosphere === 'horror');
    }
  }

  private render(): void {
    this.clearHudRefs();
    this.root.innerHTML = '';

    if (this.mode === 'menu') {
      this.renderMainMenu();
    } else if (this.mode === 'gameover') {
      this.renderGameOver();
    } else if (this.mode === 'ending') {
      this.renderEnding();
    } else {
      this.renderHUD();
      if ((this.mode === 'dialogue' || this.mode === 'cinematic') && this.activeDialogue) {
        this.renderDialogue();
      } else if (this.mode === 'paused') {
        this.renderPauseMenu();
      }
    }

    if (this.subModal === 'settings') {
      this.renderSettingsModal();
    } else if (this.subModal === 'controls') {
      this.renderControlsModal();
    } else if (this.subModal === 'inventory') {
      this.renderInventoryModal();
    } else if (this.subModal === 'bosses') {
      this.renderBossSelectModal();
    }
  }

  public updateBossHud(state: BossHudState | null): void {
    if (!this.bossHudEl) return;
    if (!state || !state.visible) {
      this.bossHudEl.style.display = 'none';
      return;
    }
    this.bossHudEl.style.display = 'block';
    const pct = Math.max(0, Math.min(100, (state.hp / state.maxHp) * 100));
    const status = state.stunned ? 'STUNNED!' : state.exposed ? 'EXPOSED (1.85× DMG)' : state.title;
    this.bossHudEl.innerHTML = `
      <div class="boss-hud-top">
        <span class="boss-name">${this.escape(state.name)}</span>
        <span class="boss-meta">Boss ${state.index + 1}/${state.total} • Phase ${state.phase === 2 ? 'II' : 'I'}</span>
      </div>
      <div class="boss-hp-track">
        <div class="boss-hp-fill" style="width:${pct}%;background:linear-gradient(90deg,${state.accentHex},#ffffffcc);"></div>
      </div>
      <div class="boss-hud-bottom">
        <span class="boss-status-chip">${this.escape(status)}</span>
        <span>${this.escape(state.weaknessHint)}</span>
      </div>
    `;
  }

  public updateAbilities(abilities: AbilityState[], resistActive: boolean): void {
    this.vignette.classList.toggle('resist', resistActive);
    if (!this.abilityBar) return;
    const anyUnlocked = abilities.some((a) => a.unlocked);
    this.abilityBar.style.display = anyUnlocked ? 'flex' : 'none';
    if (!anyUnlocked) return;

    this.abilityBar.innerHTML = abilities
      .map((a) => {
        const readyPct = a.cooldown > 0 ? Math.max(0, 100 - (a.cooldown / a.maxCooldown) * 100) : 100;
        const cls = `ability-slot ${a.activeTimer > 0 ? 'active' : a.cooldown > 0 ? 'cooldown' : ''}`;
        return `
          <div class="${cls}">
            <div class="ability-key">[${a.key}] ${a.cooldown > 0 ? `${a.cooldown.toFixed(1)}s` : 'READY'}</div>
            <div class="ability-name">${this.escape(a.name)}</div>
            <div class="ability-cd-track"><div class="ability-cd-fill" style="width:${readyPct}%"></div></div>
          </div>
        `;
      })
      .join('');
  }

  private renderMainMenu(): void {
    const wrap = document.createElement('div');
    wrap.className = 'menu-screen';
    wrap.innerHTML = `
      <div>
        <div class="menu-brand">
          <div class="menu-eyebrow">3D Psychological Horror</div>
          <h1 class="menu-title">DAY<br/>SCHOLAR</h1>
          <p class="menu-subtitle">
            From an ordinary morning commute to an empty engineering campus after 6:30 PM.
          </p>
        </div>
        <div class="menu-actions">
          <button class="btn btn-primary" data-action="new">New Game</button>
          <button class="btn" data-action="continue" ${this.hasSave ? '' : 'disabled'}>Continue</button>
          <button class="btn" data-action="bosses">Boss Arena (7 Bosses)</button>
          <button class="btn" data-action="settings">Settings</button>
          <button class="btn" data-action="controls">Controls</button>
        </div>
      </div>
      <div class="menu-footer">
        <span class="phase-badge">v1.0 • Complete Edition</span>
        <span>WASD Move • Space Jump • [1-4] Abilities • M Mute • E Interact</span>
      </div>
    `;

    wrap.querySelector('[data-action="new"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onNewGame();
    });
    wrap.querySelector('[data-action="continue"]')?.addEventListener('click', () => {
      if (!this.hasSave) return;
      this.actions.onUiClick();
      this.actions.onContinue();
    });
    wrap.querySelector('[data-action="bosses"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'bosses';
      this.render();
    });
    wrap.querySelector('[data-action="settings"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'settings';
      this.render();
    });
    wrap.querySelector('[data-action="controls"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'controls';
      this.render();
    });

    this.root.appendChild(wrap);
  }

  private renderHUD(): void {
    const hud = document.createElement('div');
    hud.className = 'hud-root';
    hud.innerHTML = `
      <div class="hud-top-left">
        <div class="hud-obj-label">Objective</div>
        <div class="hud-obj-title" id="hud-obj-title">Get Ready for College</div>
        <div class="hud-obj-hint" id="hud-obj-hint">Explore and follow your objectives.</div>
      </div>

      <div class="hud-top-right">
        <div class="hud-pill" id="hud-atmosphere">Morning • Campus</div>
        <div class="hud-pill stealth-unseen" id="hud-stealth" style="display:none">Unseen</div>
        <div class="hud-pill" id="hud-stance">Standing</div>
        <div class="hud-pill" id="hud-fps" style="display:${this.settings.showFps ? 'block' : 'none'}">60 FPS</div>
      </div>

      <div class="boss-hud" id="hud-boss-bar" style="display:none"></div>
      <div class="toast" id="hud-toast" style="opacity:0"></div>
      <div class="center-dot"></div>

      <div class="interact-prompt" id="hud-interact" style="display:none">
        <span class="interact-key">E</span>
        <span id="hud-interact-text">Interact</span>
      </div>

      <div class="hud-bottom-left">
        <div class="stat-row">
          <div class="stat-header"><span>Health</span><span id="stat-health-val">100</span></div>
          <div class="stat-track"><div class="stat-fill health" id="stat-health-fill" style="width:100%"></div></div>
        </div>
        <div class="stat-row">
          <div class="stat-header"><span>Stamina</span><span id="stat-stamina-val">100</span></div>
          <div class="stat-track"><div class="stat-fill stamina" id="stat-stamina-fill" style="width:100%"></div></div>
        </div>
        <div class="stat-row">
          <div class="stat-header"><span>Stress</span><span id="stat-stress-val">10%</span></div>
          <div class="stat-track"><div class="stat-fill stress" id="stat-stress-fill" style="width:10%"></div></div>
        </div>
      </div>

      <div class="ability-bar" id="hud-ability-bar" style="display:none"></div>

      <div class="hud-bottom-right">
        <div class="hud-key-hint" id="hud-flash-hint">[F] Flashlight OFF</div>
        <div class="hud-key-hint">[I] Bag (${this.inventory.length})</div>
        <div class="hud-key-hint">[Esc] Pause</div>
      </div>
    `;

    this.root.appendChild(hud);

    this.healthFill = hud.querySelector('#stat-health-fill');
    this.staminaFill = hud.querySelector('#stat-stamina-fill');
    this.stressFill = hud.querySelector('#stat-stress-fill');
    this.healthVal = hud.querySelector('#stat-health-val');
    this.staminaVal = hud.querySelector('#stat-stamina-val');
    this.stressVal = hud.querySelector('#stat-stress-val');
    this.interactEl = hud.querySelector('#hud-interact');
    this.interactText = hud.querySelector('#hud-interact-text');
    this.objTitleEl = hud.querySelector('#hud-obj-title');
    this.objHintEl = hud.querySelector('#hud-obj-hint');
    this.atmospherePill = hud.querySelector('#hud-atmosphere');
    this.fpsPill = hud.querySelector('#hud-fps');
    this.stancePill = hud.querySelector('#hud-stance');
    this.stealthPill = hud.querySelector('#hud-stealth');
    this.abilityBar = hud.querySelector('#hud-ability-bar');
    this.bossHudEl = hud.querySelector('#hud-boss-bar');
    this.flashHintEl = hud.querySelector('#hud-flash-hint');
    this.toastEl = hud.querySelector('#hud-toast');
    this.syncAtmospherePill();
  }

  private renderDialogue(): void {
    if (!this.activeDialogue) return;
    const box = document.createElement('div');
    box.className = 'dialogue-box';
    const isLast = this.dialogueIndex >= this.dialogueTotal - 1;
    box.innerHTML = `
      <div class="dialogue-speaker">
        <span class="dialogue-name">${this.escape(this.activeDialogue.speaker)}</span>
        ${this.activeDialogue.role ? `<span class="dialogue-role">${this.escape(this.activeDialogue.role)}</span>` : ''}
      </div>
      <div class="dialogue-text">${this.escape(this.activeDialogue.text)}</div>
      <div class="dialogue-next">${isLast ? '[E / Click] Continue' : `[E / Click] Next (${this.dialogueIndex + 1}/${this.dialogueTotal})`}</div>
    `;
    box.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onAdvanceDialogue();
    });
    this.root.appendChild(box);
  }

  private renderPauseMenu(): void {
    if (this.subModal !== 'none') return;
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    backdrop.innerHTML = `
      <div class="panel">
        <h2>PAUSED</h2>
        <div class="menu-actions" style="width:100%;margin-top:8px;">
          <button class="btn btn-primary" data-action="resume">Resume</button>
          <button class="btn" data-action="bosses">Boss Arena (7 Bosses)</button>
          <button class="btn" data-action="inventory">Backpack (${this.inventory.length})</button>
          <button class="btn" data-action="save">Save Checkpoint</button>
          <button class="btn" data-action="settings">Settings</button>
          <button class="btn" data-action="controls">Controls</button>
          <button class="btn" data-action="menu">Main Menu</button>
        </div>
      </div>
    `;

    backdrop.querySelector('[data-action="resume"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onResume();
    });
    backdrop.querySelector('[data-action="bosses"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'bosses';
      this.render();
    });
    backdrop.querySelector('[data-action="inventory"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'inventory';
      this.render();
    });
    backdrop.querySelector('[data-action="save"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onSaveGame();
    });
    backdrop.querySelector('[data-action="settings"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'settings';
      this.render();
    });
    backdrop.querySelector('[data-action="controls"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'controls';
      this.render();
    });
    backdrop.querySelector('[data-action="menu"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onReturnToMenu();
    });

    this.root.appendChild(backdrop);
  }

  private renderInventoryModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    const itemsHtml =
      this.inventory.length === 0
        ? `<p style="color:var(--text-muted);font-size:0.9rem;">Your backpack is empty right now.</p>`
        : this.inventory
            .map(
              (item) => `
            <div class="inventory-item">
              <div class="inventory-item-name">${this.escape(item.name)}</div>
              <div class="inventory-item-desc">${this.escape(item.description)}</div>
            </div>
          `
            )
            .join('');

    backdrop.innerHTML = `
      <div class="panel">
        <h2>BACKPACK</h2>
        <div class="inventory-list">${itemsHtml}</div>
        <div class="panel-actions">
          <button class="btn btn-primary" data-action="close" style="text-align:center;min-width:120px;">Close</button>
        </div>
      </div>
    `;
    backdrop.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      if (this.mode === 'paused') {
        this.render();
      } else {
        this.actions.onResume();
      }
    });
    this.root.appendChild(backdrop);
  }

  private renderSettingsModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    backdrop.innerHTML = `
      <div class="panel">
        <h2>SETTINGS</h2>
        <div class="setting-row">
          <label for="opt-quality">Graphics Quality</label>
          <select id="opt-quality">
            <option value="low" ${this.settings.quality === 'low' ? 'selected' : ''}>Low (Fastest)</option>
            <option value="medium" ${this.settings.quality === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="high" ${this.settings.quality === 'high' ? 'selected' : ''}>High (RTX 3050 Recommended)</option>
            <option value="ultra" ${this.settings.quality === 'ultra' ? 'selected' : ''}>Ultra</option>
          </select>
        </div>
        <div class="setting-row">
          <label for="opt-volume">Master Volume (<span id="opt-volume-val">${Math.round(this.settings.volume * 100)}%</span>)</label>
          <input id="opt-volume" type="range" min="0" max="1" step="0.05" value="${this.settings.volume}" />
        </div>
        <div class="setting-row">
          <label for="opt-sens">Mouse Sensitivity (<span id="opt-sens-val">${this.settings.sensitivity.toFixed(1)}</span>)</label>
          <input id="opt-sens" type="range" min="0.3" max="2.5" step="0.1" value="${this.settings.sensitivity}" />
        </div>
        <div class="setting-row">
          <label for="opt-inverty">Invert Camera Y</label>
          <input id="opt-inverty" type="checkbox" ${this.settings.invertY ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <label for="opt-fps">Show FPS Counter</label>
          <input id="opt-fps" type="checkbox" ${this.settings.showFps ? 'checked' : ''} />
        </div>
        <div class="panel-actions">
          <button class="btn btn-primary" data-action="close" style="text-align:center;min-width:120px;">Done</button>
        </div>
      </div>
    `;

    backdrop.querySelector('#opt-quality')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value as GraphicsQuality;
      this.actions.onSettingsChange({ quality: val });
    });
    backdrop.querySelector('#opt-volume')?.addEventListener('input', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      const span = backdrop.querySelector('#opt-volume-val');
      if (span) span.textContent = `${Math.round(val * 100)}%`;
      this.actions.onSettingsChange({ volume: val });
    });
    backdrop.querySelector('#opt-sens')?.addEventListener('input', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      const span = backdrop.querySelector('#opt-sens-val');
      if (span) span.textContent = val.toFixed(1);
      this.actions.onSettingsChange({ sensitivity: val });
    });
    backdrop.querySelector('#opt-inverty')?.addEventListener('change', (e) => {
      this.actions.onSettingsChange({ invertY: (e.target as HTMLInputElement).checked });
    });
    backdrop.querySelector('#opt-fps')?.addEventListener('change', (e) => {
      this.actions.onSettingsChange({ showFps: (e.target as HTMLInputElement).checked });
    });
    backdrop.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.render();
    });

    this.root.appendChild(backdrop);
  }

  private renderControlsModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    backdrop.innerHTML = `
      <div class="panel">
        <h2>CONTROLS</h2>
        <div class="controls-grid">
          <span class="keycap">WASD</span><span>Move Dev (or Arrow Keys)</span>
          <span class="keycap">Mouse</span><span>Look Around (click canvas or drag)</span>
          <span class="keycap">Shift</span><span>Sprint (uses stamina)</span>
          <span class="keycap">C / Ctrl</span><span>Crouch / Stealth walk</span>
          <span class="keycap">Space</span><span>Jump</span>
          <span class="keycap">E</span><span>Interact / Advance Dialogue</span>
          <span class="keycap">F</span><span>Toggle Flashlight</span>
          <span class="keycap">I / Tab</span><span>Open Backpack / Inventory</span>
          <span class="keycap">M</span><span>Mute / Unmute Audio</span>
          <span class="keycap">Esc</span><span>Pause Menu</span>
        </div>
        <div class="panel-actions">
          <button class="btn btn-primary" data-action="close" style="text-align:center;min-width:120px;">Got It</button>
        </div>
      </div>
    `;
    backdrop.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.render();
    });
    this.root.appendChild(backdrop);
  }

  private renderGameOver(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    backdrop.innerHTML = `
      <div class="panel" style="text-align:center;">
        <h2 class="gameover-title">CAUGHT AFTER 6:30 PM</h2>
        <p style="color:var(--text-muted);font-size:0.92rem;line-height:1.55;margin-bottom:22px;">
          The Gatekeeper’s lantern closes in around you. Stay crouched, keep your light off near him, and slip into lockers before he spots you.
        </p>
        <div class="menu-actions" style="width:100%;margin-top:8px;">
          <button class="btn btn-primary" data-action="retry" style="text-align:center;">Retry Checkpoint</button>
          <button class="btn" data-action="menu" style="text-align:center;">Main Menu</button>
        </div>
      </div>
    `;
    backdrop.querySelector('[data-action="retry"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onRetryCheckpoint();
    });
    backdrop.querySelector('[data-action="menu"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onReturnToMenu();
    });
    this.root.appendChild(backdrop);
  }

  private renderBossSelectModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    const buttonsHtml = BOSS_ORDER.map((id, idx) => {
      const def = BOSS_DEFINITIONS[id];
      const defeated = this.bossesDefeated.has(id);
      return `
        <button class="boss-select-btn" data-boss="${id}">
          <span>${idx + 1}. ${this.escape(def.name)} <span style="font-weight:400;color:var(--text-muted);font-size:0.76rem;">— ${this.escape(def.title)}</span></span>
          ${defeated ? `<span class="boss-defeated-tag">Defeated</span>` : `<span style="color:${def.accentHex};font-size:0.72rem;">FIGHT</span>`}
        </button>
      `;
    }).join('');

    backdrop.innerHTML = `
      <div class="panel" style="width:min(540px,94vw);">
        <h2>AUDITORIUM & FINAL CHAPTERS</h2>
        <div class="boss-select-grid">
          ${buttonsHtml}
          <button class="boss-select-btn" data-finale="dimension" style="border-color:rgba(168,128,255,0.5);">
            <span>Other Dimension <span style="font-weight:400;color:var(--text-muted);font-size:0.76rem;">— Reclaim Memories & Aria’s Truth</span></span>
            <span style="color:#c9a6ff;font-size:0.72rem;">PHASE 6</span>
          </button>
          <button class="boss-select-btn" data-finale="hospital" style="border-color:rgba(140,220,255,0.5);">
            <span>Hospital Finale <span style="font-weight:400;color:var(--text-muted);font-size:0.76rem;">— Wake Up & HOD’s Final Smile</span></span>
            <span style="color:#9ad8ff;font-size:0.72rem;">ENDING</span>
          </button>
        </div>
        <div class="panel-actions">
          <button class="btn" data-action="close" style="text-align:center;min-width:120px;">Back</button>
        </div>
      </div>
    `;

    backdrop.querySelectorAll('[data-boss]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-boss') as BossId;
        this.actions.onUiClick();
        this.subModal = 'none';
        this.actions.onSelectBoss(id);
      });
    });
    backdrop.querySelectorAll('[data-finale]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-finale') as 'dimension' | 'hospital';
        this.actions.onUiClick();
        this.subModal = 'none';
        this.actions.onStartFinale(target);
      });
    });
    backdrop.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.render();
    });

    this.root.appendChild(backdrop);
  }

  private renderEnding(): void {
    const wrap = document.createElement('div');
    wrap.className = 'ending-screen';
    wrap.innerHTML = `
      <div class="menu-eyebrow">End of Story</div>
      <h1 class="ending-title">DAY SCHOLAR</h1>
      <p class="ending-tagline">“I trust you’ll be on time for roll call tomorrow.”</p>
      <div class="ending-credits">
        Starring Dev, Kunal, Ishan, Shetal, Aria, the Watchman & the HOD<br/>
        Featuring the 7 Seals: Roll Caller • Mirror Bride • Sheela’s Mask<br/>
        Prakash the Whisperer • Kabir the Puppet Son • The HOD • The Principal<br/><br/>
        Built in 3D for the Browser with Three.js, TypeScript & Web Audio API
      </div>
      <div class="ending-actions">
        <button class="btn btn-primary" data-action="replay" style="text-align:center;min-width:160px;">Play Again</button>
        <button class="btn" data-action="menu" style="text-align:center;min-width:160px;">Main Menu</button>
      </div>
    `;
    wrap.querySelector('[data-action="replay"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onNewGame();
    });
    wrap.querySelector('[data-action="menu"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.actions.onReturnToMenu();
    });
    this.root.appendChild(wrap);
  }

  private clearHudRefs(): void {
    this.healthFill = null;
    this.staminaFill = null;
    this.stressFill = null;
    this.healthVal = null;
    this.staminaVal = null;
    this.stressVal = null;
    this.interactEl = null;
    this.interactText = null;
    this.objTitleEl = null;
    this.objHintEl = null;
    this.atmospherePill = null;
    this.fpsPill = null;
    this.stancePill = null;
    this.stealthPill = null;
    this.abilityBar = null;
    this.bossHudEl = null;
    this.flashHintEl = null;
    this.toastEl = null;
  }

  private escape(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
