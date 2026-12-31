import { BOSS_DEFINITIONS, BOSS_ORDER } from '../data/bossData';
import { NIGHTMARE_DOORS } from '../data/nightmareData';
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
  NightmareBossId,
  ObjectiveData,
  PlayerStats,
  SceneId,
  ShadowQuality
} from '../types';
import { settingsForQualityPreset } from '../core/SettingsManager';

export interface UIActions {
  onNewGame: () => void;
  onContinue: () => void;
  onResume: () => void;
  onSaveGame: () => void;
  onReturnToMenu: () => void;
  onRetryCheckpoint: () => void;
  onSelectBoss: (bossId: BossId) => void;
  onSelectNightmare: (target: 'hub' | NightmareBossId) => void;
  onStartFinale: (scene: 'dimension' | 'hospital') => void;
  onClockPuzzleSolved: () => void;
  onClockPuzzleTick: () => void;
  onKeypadPuzzleSolved: () => void;
  onCircuitPuzzleSolved: () => void;
  onStagePuzzleSolved: () => void;
  onMemoryPuzzleSolved: () => void;
  onAdminPuzzleSolved: () => void;
  onFinalTruthSolved: () => void;
  onFinalChoiceSelected: (choice: 'truth' | 'aria') => void;
  onCampusBuildingPuzzleSolved: (
    kind: 'campus_lab' | 'campus_hostel' | 'campus_admin' | 'campus_library'
  ) => void;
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
  private subModal: 'none' | 'settings' | 'controls' | 'inventory' | 'bosses' | 'clock_puzzle' | 'keypad_puzzle' | 'circuit_puzzle' | 'stage_puzzle' | 'memory_puzzle' | 'admin_puzzle' | 'final_truth_puzzle' | 'final_choice' | 'campus_building_puzzle' = 'none';
  private campusPuzzleKind: 'campus_lab' | 'campus_hostel' | 'campus_admin' | 'campus_library' = 'campus_lab';
  private campusDials: [number, number, number] = [0, 0, 0];
  private campusPuzzleFeedback = '';
  private toastTimer: number | null = null;
  private bossesDefeated = new Set<BossId>();
  private nightmareDefeated = new Set<NightmareBossId>();
  private clockHour = 12;
  private clockMinute = 0;
  private clockFeedback = '';
  private keypadCode = '';
  private keypadFeedback = '';
  private circuitNodes: boolean[] = [false, true, false, false];
  private stageLights: number[] = [3, 3, 3]; // 0=RED, 1=GOLD, 2=VIOLET, 3=BLUE
  private stageFeedback = '';
  private memSelected = new Set<number>();
  private memFeedback = '';
  private adminNameIdx = 0;
  private adminRollIdx = 0;
  private adminPassIdx = 0;
  private adminFeedback = '';
  private truthPondIdx = 0;
  private truthNameIdx = 0;
  private truthWaitIdx = 0;
  private truthFeedback = '';
  private attendanceEnding = false;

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

  public setNightmareDefeated(list: NightmareBossId[]): void {
    this.nightmareDefeated = new Set(list);
    if (this.subModal === 'bosses') this.render();
  }

  public openClockPuzzle(): void {
    this.clockHour = 12;
    this.clockMinute = 0;
    this.clockFeedback = '';
    this.subModal = 'clock_puzzle';
    this.render();
  }

  public openKeypadPuzzle(): void {
    this.keypadCode = '';
    this.keypadFeedback = '';
    this.subModal = 'keypad_puzzle';
    this.render();
  }

  public openCircuitPuzzle(): void {
    this.circuitNodes = [false, true, false, false];
    this.subModal = 'circuit_puzzle';
    this.render();
  }

  public openStagePuzzle(): void {
    this.stageLights = [3, 3, 3];
    this.stageFeedback = '';
    this.subModal = 'stage_puzzle';
    this.render();
  }

  public openMemoryPuzzle(): void {
    this.memSelected.clear();
    this.memFeedback = '';
    this.subModal = 'memory_puzzle';
    this.render();
  }

  public openAdminPuzzle(): void {
    this.adminNameIdx = 0;
    this.adminRollIdx = 0;
    this.adminPassIdx = 0;
    this.adminFeedback = '';
    this.subModal = 'admin_puzzle';
    this.render();
  }

  public openFinalTruthPuzzle(): void {
    this.truthPondIdx = 0;
    this.truthNameIdx = 0;
    this.truthWaitIdx = 0;
    this.truthFeedback = '';
    this.subModal = 'final_truth_puzzle';
    this.render();
  }

  public openFinalChoiceModal(): void {
    this.subModal = 'final_choice';
    this.render();
  }

  public openCampusBuildingPuzzle(
    kind: 'campus_lab' | 'campus_hostel' | 'campus_admin' | 'campus_library'
  ): void {
    this.campusPuzzleKind = kind;
    this.campusDials = [0, 0, 0];
    this.campusPuzzleFeedback = '';
    this.subModal = 'campus_building_puzzle';
    this.render();
  }

  public setAttendanceEnding(active: boolean): void {
    this.attendanceEnding = active;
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
    } else if (this.sceneId === 'nightmare_hub') {
      this.atmospherePill.textContent = 'Beneath the Pond • Seven Doors';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'exam_block') {
      this.atmospherePill.textContent = 'Door I • Abandoned Exam Block';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'hostel_block') {
      this.atmospherePill.textContent = 'Door II • Abandoned Hostel';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'flooded_lab') {
      this.atmospherePill.textContent = 'Door III • Flooded Science Lab';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'theatre_workshop') {
      this.atmospherePill.textContent = 'Door IV • Abandoned Theatre';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'infinite_library') {
      this.atmospherePill.textContent = 'Door V • Infinite Library';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'admin_tower') {
      this.atmospherePill.textContent = 'Door VI • Buried Admin Tower';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'final_nightmare') {
      this.atmospherePill.textContent = 'Door VII • The Final Nightmare';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'campus_lab') {
      this.atmospherePill.textContent = 'Science & Lab Block • B-12';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'campus_hostel') {
      this.atmospherePill.textContent = 'Hostel Block • Room 204';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'campus_admin') {
      this.atmospherePill.textContent = 'Exam & Admin • Registrar Vault';
      this.atmospherePill.classList.add('horror');
    } else if (this.sceneId === 'campus_library') {
      this.atmospherePill.textContent = 'Central Library • Reading Hall';
      this.atmospherePill.classList.add('horror');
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

  private lastBoss = '';
  private lastAbilities = '';

  private render(): void {
    this.lastBoss = this.lastAbilities = '';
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
    } else if (this.subModal === 'clock_puzzle') {
      this.renderClockPuzzleModal();
    } else if (this.subModal === 'keypad_puzzle') {
      this.renderKeypadPuzzleModal();
    } else if (this.subModal === 'circuit_puzzle') {
      this.renderCircuitPuzzleModal();
    } else if (this.subModal === 'stage_puzzle') {
      this.renderStagePuzzleModal();
    } else if (this.subModal === 'memory_puzzle') {
      this.renderMemoryPuzzleModal();
    } else if (this.subModal === 'admin_puzzle') {
      this.renderAdminPuzzleModal();
    } else if (this.subModal === 'final_truth_puzzle') {
      this.renderFinalTruthPuzzleModal();
    } else if (this.subModal === 'final_choice') {
      this.renderFinalChoiceModal();
    } else if (this.subModal === 'campus_building_puzzle') {
      this.renderCampusBuildingPuzzleModal();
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
    const phaseRoman = state.phase === 4 ? 'IV' : state.phase === 3 ? 'III' : state.phase === 2 ? 'II' : 'I';
    const signature = [state.name, pct, status, phaseRoman, state.weaknessHint, state.accentHex].join('|');
    if (this.lastBoss === signature) return;
    this.lastBoss = signature;
    this.bossHudEl.innerHTML = `
      <div class="boss-hud-top">
        <span class="boss-name">${this.escape(state.name)}</span>
        <span class="boss-meta">Boss ${state.index + 1}/${state.total} • Phase ${phaseRoman}</span>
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

    const signature = abilities.map(a => a.name + a.cooldown.toFixed(1) + (a.activeTimer > 0)).join('|');
    if (this.lastAbilities === signature) return;
    this.lastAbilities = signature;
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
        <span class="phase-badge">The Seven Nightmares • Complete (All 7 Bosses)</span>
        <span>WASD Move • C Crouch • [1-4] Abilities • M Mute • E Interact</span>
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
      <div class="panel" style="width:min(540px,95vw);max-height:88vh;overflow-y:auto;">
        <h2>GRAPHICS &amp; SETTINGS</h2>
        <div class="setting-row">
          <label for="opt-quality">Graphics Preset</label>
          <select id="opt-quality">
            <option value="low" ${this.settings.quality === 'low' ? 'selected' : ''}>Low (Fastest)</option>
            <option value="medium" ${this.settings.quality === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="high" ${this.settings.quality === 'high' ? 'selected' : ''}>High (Balanced)</option>
            <option value="ultra" ${this.settings.quality === 'ultra' ? 'selected' : ''}>Ultra (Max Realism)</option>
          </select>
        </div>
        <div class="setting-row">
          <label for="opt-scale">Render Scale Limit (<span id="opt-scale-val">${Math.round(this.settings.renderScale * 100)}%</span>)</label>
          <input id="opt-scale" type="range" min="0.6" max="1.25" step="0.05" value="${this.settings.renderScale}" />
        </div>
        <div class="setting-row">
          <label for="opt-adaptive">Adaptive Resolution (target 60 FPS)</label>
          <input id="opt-adaptive" type="checkbox" ${this.settings.adaptiveResolution ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <label for="opt-shadows">Shadow Quality</label>
          <select id="opt-shadows">
            <option value="off" ${this.settings.shadowQuality === 'off' ? 'selected' : ''}>Off</option>
            <option value="low" ${this.settings.shadowQuality === 'low' ? 'selected' : ''}>Low (512)</option>
            <option value="medium" ${this.settings.shadowQuality === 'medium' ? 'selected' : ''}>Medium (1024)</option>
            <option value="high" ${this.settings.shadowQuality === 'high' ? 'selected' : ''}>High (2048 + Flashlight Shadows)</option>
            <option value="ultra" ${this.settings.shadowQuality === 'ultra' ? 'selected' : ''}>Ultra (3072 + Flashlight Shadows)</option>
          </select>
        </div>
        <div class="setting-row">
          <label for="opt-post">Post-Processing (AO, SSR, Bloom &amp; Grading)</label>
          <input id="opt-post" type="checkbox" ${this.settings.postProcessing ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <label for="opt-ao">Screen-Space Ambient Occlusion (AO)</label>
          <input id="opt-ao" type="checkbox" ${this.settings.ambientOcclusion ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <label for="opt-ssr">Screen-Space Reflections (SSR)</label>
          <input id="opt-ssr" type="checkbox" ${this.settings.screenSpaceReflections ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <label for="opt-bloom">Bloom Glow</label>
          <input id="opt-bloom" type="checkbox" ${this.settings.bloom ? 'checked' : ''} />
        </div>
        <div class="setting-row">
          <label for="opt-fog">Atmosphere &amp; Fog Quality</label>
          <select id="opt-fog">
            <option value="low" ${this.settings.fogQuality === 'low' ? 'selected' : ''}>Low</option>
            <option value="medium" ${this.settings.fogQuality === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="high" ${this.settings.fogQuality === 'high' ? 'selected' : ''}>High (Volumetric)</option>
          </select>
        </div>
        <div class="setting-row">
          <label for="opt-dist">View Distance (<span id="opt-dist-val">${Math.round(this.settings.viewDistance)}m</span>)</label>
          <input id="opt-dist" type="range" min="75" max="180" step="5" value="${this.settings.viewDistance}" />
        </div>
        <div class="setting-row">
          <label for="opt-motion">Cinematic Camera Motion (Head-Bob &amp; Sway)</label>
          <input id="opt-motion" type="checkbox" ${this.settings.cameraMotion ? 'checked' : ''} />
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
      this.actions.onSettingsChange(settingsForQualityPreset(val));
      this.render();
    });
    backdrop.querySelector('#opt-scale')?.addEventListener('input', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      const span = backdrop.querySelector('#opt-scale-val');
      if (span) span.textContent = `${Math.round(val * 100)}%`;
      this.actions.onSettingsChange({ renderScale: val });
    });
    backdrop.querySelector('#opt-shadows')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value as ShadowQuality;
      this.actions.onSettingsChange({ shadowQuality: val });
    });
    const syncPostOptions = () => {
      for (const id of ['ao', 'ssr', 'bloom']) {
        const control = backdrop.querySelector<HTMLInputElement>('#opt-' + id)!;
        control.disabled = !this.settings.postProcessing;
        control.parentElement!.style.opacity = control.disabled ? '0.5' : '1';
      }
    };
    syncPostOptions();
    const switches = {
      post: 'postProcessing', adaptive: 'adaptiveResolution', ao: 'ambientOcclusion',
      ssr: 'screenSpaceReflections', bloom: 'bloom'
    } as const;
    for (const [id, key] of Object.entries(switches)) {
      backdrop.querySelector('#opt-' + id)?.addEventListener('change', (e) => {
        this.actions.onSettingsChange({ [key]: (e.target as HTMLInputElement).checked });
        syncPostOptions();
      });
    }
    backdrop.querySelector('#opt-fog')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value as 'low' | 'medium' | 'high';
      this.actions.onSettingsChange({ fogQuality: val });
    });
    backdrop.querySelector('#opt-dist')?.addEventListener('input', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      const span = backdrop.querySelector('#opt-dist-val');
      if (span) span.textContent = `${Math.round(val)}m`;
      this.actions.onSettingsChange({ viewDistance: val });
    });
    backdrop.querySelector('#opt-motion')?.addEventListener('change', (e) => {
      this.actions.onSettingsChange({ cameraMotion: (e.target as HTMLInputElement).checked });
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

    const nightmareHtml = NIGHTMARE_DOORS.map((d) => {
      const done = this.nightmareDefeated.has(d.id);
      const tag = done
        ? `<span class="boss-defeated-tag">Cleared</span>`
        : d.implemented
          ? `<span style="color:${d.accentHex};font-size:0.72rem;">PLAY (${d.difficulty})</span>`
          : `<span style="color:var(--text-muted);font-size:0.7rem;">NEXT</span>`;
      return `
        <button class="boss-select-btn" data-nightmare="${d.id}" ${d.implemented ? '' : 'disabled style="opacity:0.45;cursor:not-allowed;"'}>
          <span>Door ${d.numeral}: ${this.escape(d.bossName)} <span style="font-weight:400;color:var(--text-muted);font-size:0.74rem;">— ${this.escape(d.location)}</span></span>
          ${tag}
        </button>
      `;
    }).join('');

    backdrop.innerHTML = `
      <div class="panel" style="width:min(580px,95vw);">
        <h2>THE SEVEN NIGHTMARES & CHAPTERS</h2>
        <div class="boss-select-grid">
          <button class="boss-select-btn" data-nightmare="hub" style="border-color:rgba(114,230,255,0.55);">
            <span>Sanctum of Seven Doors <span style="font-weight:400;color:var(--text-muted);font-size:0.76rem;">— Hidden World Beneath the Pond</span></span>
            <span style="color:#72e6ff;font-size:0.72rem;">ENTER HUB</span>
          </button>
          ${nightmareHtml}
          <div style="font-size:0.7rem;letter-spacing:0.14em;text-transform:uppercase;color:var(--text-muted);margin:8px 0 2px;">Classic Auditorium & Finale Chapters</div>
          ${buttonsHtml}
          <button class="boss-select-btn" data-finale="dimension" style="border-color:rgba(168,128,255,0.5);">
            <span>Other Dimension <span style="font-weight:400;color:var(--text-muted);font-size:0.76rem;">— Reclaim Memories & Aria’s Truth</span></span>
            <span style="color:#c9a6ff;font-size:0.72rem;">FINALE</span>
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

    backdrop.querySelectorAll('[data-nightmare]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-nightmare') as 'hub' | NightmareBossId;
        this.actions.onUiClick();
        this.subModal = 'none';
        this.actions.onSelectNightmare(target);
      });
    });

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

  private renderClockPuzzleModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    const hh = String(this.clockHour).padStart(2, '0');
    const mm = String(this.clockMinute).padStart(2, '0');
    backdrop.innerHTML = `
      <div class="panel">
        <h2>MASTER HALL CLOCK</h2>
        <p style="color:var(--text-muted);font-size:0.86rem;line-height:1.5;">
          Align the clock hands to the exact examination halt time frozen across the block to unlock the Invigilator’s Safe.
        </p>
        <div class="clock-puzzle-display">${hh} : ${mm}</div>
        <div class="clock-controls">
          <div class="clock-col">
            <span class="clock-col-label">Hours</span>
            <div class="clock-btn-row">
              <button class="clock-btn" data-dh="-1">-1</button>
              <button class="clock-btn" data-dh="1">+1</button>
            </div>
          </div>
          <div class="clock-col">
            <span class="clock-col-label">Minutes</span>
            <div class="clock-btn-row">
              <button class="clock-btn" data-dm="-5">-5</button>
              <button class="clock-btn" data-dm="-1">-1</button>
              <button class="clock-btn" data-dm="1">+1</button>
              <button class="clock-btn" data-dm="5">+5</button>
            </div>
          </div>
        </div>
        <div class="clock-feedback">${this.escape(this.clockFeedback)}</div>
        <div class="panel-actions">
          <button class="btn" data-action="cancel" style="text-align:center;">Cancel</button>
          <button class="btn btn-primary" data-action="submit" style="text-align:center;">Set Clock</button>
        </div>
      </div>
    `;

    backdrop.querySelectorAll('[data-dh]').forEach((b) => {
      b.addEventListener('click', () => {
        const delta = parseInt(b.getAttribute('data-dh') || '0', 10);
        this.clockHour = ((this.clockHour - 1 + delta + 12) % 12) + 1;
        this.clockFeedback = '';
        this.actions.onClockPuzzleTick();
        this.render();
      });
    });
    backdrop.querySelectorAll('[data-dm]').forEach((b) => {
      b.addEventListener('click', () => {
        const delta = parseInt(b.getAttribute('data-dm') || '0', 10);
        this.clockMinute = (this.clockMinute + delta + 60) % 60;
        this.clockFeedback = '';
        this.actions.onClockPuzzleTick();
        this.render();
      });
    });
    backdrop.querySelector('[data-action="cancel"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.actions.onResume();
    });
    backdrop.querySelector('[data-action="submit"]')?.addEventListener('click', () => {
      if (this.clockHour === 3 && this.clockMinute === 17) {
        this.subModal = 'none';
        this.actions.onClockPuzzleSolved();
      } else {
        this.actions.onClockPuzzleTick();
        this.clockFeedback = 'The gears grind and refuse to turn. Check the stopped clocks & exam board (HH:MM).';
        this.render();
      }
    });

    this.root.appendChild(backdrop);
  }

  private renderKeypadPuzzleModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    const display = this.keypadCode.padEnd(3, '_').split('').join(' ');
    const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];

    backdrop.innerHTML = `
      <div class="panel" style="width:min(380px,92vw);">
        <h2>HOSTEL SECURITY CONSOLE</h2>
        <p style="color:var(--text-muted);font-size:0.84rem;line-height:1.45;">
          Enter the 3-digit cursed room number to disable Wing B’s security system and expose the Warden’s hidden records.
        </p>
        <div class="clock-puzzle-display" style="font-size:2.4rem;">${display}</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
          ${digits.map((d) => `<button class="clock-btn" data-key="${d}" style="padding:12px;font-size:1rem;">${d}</button>`).join('')}
        </div>
        <div class="clock-feedback">${this.escape(this.keypadFeedback)}</div>
        <div class="panel-actions">
          <button class="btn" data-action="cancel" style="text-align:center;">Cancel</button>
        </div>
      </div>
    `;

    backdrop.querySelectorAll('[data-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-key') || '';
        this.actions.onClockPuzzleTick();
        if (k === 'C') {
          this.keypadCode = '';
          this.keypadFeedback = '';
          this.render();
        } else if (k === 'OK') {
          if (this.keypadCode === '104') {
            this.subModal = 'none';
            this.actions.onKeypadPuzzleSolved();
          } else {
            this.keypadFeedback = 'ACCESS DENIED. Rescue the student in Room 102 for the cursed room number.';
            this.keypadCode = '';
            this.render();
          }
        } else if (this.keypadCode.length < 3) {
          this.keypadCode += k;
          this.keypadFeedback = '';
          this.render();
        }
      });
    });

    backdrop.querySelector('[data-action="cancel"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.actions.onResume();
    });

    this.root.appendChild(backdrop);
  }

  private renderCircuitPuzzleModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    const switchesHtml = this.circuitNodes
      .map(
        (on, i) => `
          <button class="clock-btn" data-sw="${i}" style="padding:16px 10px;display:flex;flex-direction:column;align-items:center;gap:6px;border-color:${on ? '#4ef29c' : 'rgba(240,100,90,0.55)'};color:${on ? '#7affb8' : '#ff988c'};background:${on ? 'rgba(20,58,42,0.85)' : 'rgba(44,20,22,0.85)'};">
            <span style="font-size:0.7rem;letter-spacing:0.12em;">CONDUIT ${i + 1}</span>
            <span style="font-size:1.1rem;font-weight:800;">${on ? 'ON' : 'OFF'}</span>
          </button>
        `
      )
      .join('');

    backdrop.innerHTML = `
      <div class="panel" style="width:min(460px,94vw);">
        <h2>LAB ELECTRICAL CIRCUIT</h2>
        <p style="color:var(--text-muted);font-size:0.84rem;line-height:1.5;margin-bottom:16px;">
          Each switch toggles itself and its neighboring conduits. Energize all <strong>4 conduits ON (GREEN)</strong> to restore lab power and unlock the Experiment Machine.
        </p>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;">
          ${switchesHtml}
        </div>
        <div class="panel-actions">
          <button class="btn" data-action="reset" style="text-align:center;">Reset</button>
          <button class="btn" data-action="cancel" style="text-align:center;">Cancel</button>
        </div>
      </div>
    `;

    backdrop.querySelectorAll('[data-sw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-sw') || '0', 10);
        this.actions.onClockPuzzleTick();
        if (idx > 0) this.circuitNodes[idx - 1] = !this.circuitNodes[idx - 1];
        this.circuitNodes[idx] = !this.circuitNodes[idx];
        if (idx < 3) this.circuitNodes[idx + 1] = !this.circuitNodes[idx + 1];

        if (this.circuitNodes.every(Boolean)) {
          this.subModal = 'none';
          this.actions.onCircuitPuzzleSolved();
        } else {
          this.render();
        }
      });
    });

    backdrop.querySelector('[data-action="reset"]')?.addEventListener('click', () => {
      this.actions.onClockPuzzleTick();
      this.circuitNodes = [false, true, false, false];
      this.render();
    });
    backdrop.querySelector('[data-action="cancel"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.actions.onResume();
    });

    this.root.appendChild(backdrop);
  }

  private renderStagePuzzleModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    const names = ['RED', 'GOLD', 'VIOLET', 'BLUE'];
    const colors = ['#ff5a68', '#f2c26b', '#b388ff', '#5be3f0'];

    const cols = this.stageLights
      .map(
        (cIdx, i) => `
          <button class="clock-btn" data-sl="${i}" style="padding:18px 10px;display:flex;flex-direction:column;align-items:center;gap:8px;border-color:${colors[cIdx]};color:${colors[cIdx]};">
            <span style="font-size:0.7rem;letter-spacing:0.12em;color:var(--text-muted);">SPOTLIGHT ${i + 1}</span>
            <span style="font-size:1.05rem;font-weight:800;">${names[cIdx]}</span>
          </button>
        `
      )
      .join('');

    backdrop.innerHTML = `
      <div class="panel" style="width:min(460px,94vw);">
        <h2>STAGE CONTROL BOARD</h2>
        <p style="color:var(--text-muted);font-size:0.84rem;line-height:1.5;margin-bottom:16px;">
          Cycle the 3 stage spotlight levers to match the true cue sequence and drop the main curtain.
        </p>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;">
          ${cols}
        </div>
        <div class="clock-feedback">${this.escape(this.stageFeedback)}</div>
        <div class="panel-actions">
          <button class="btn" data-action="cancel" style="text-align:center;">Cancel</button>
          <button class="btn btn-primary" data-action="submit" style="text-align:center;">Raise Curtain</button>
        </div>
      </div>
    `;

    backdrop.querySelectorAll('[data-sl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-sl') || '0', 10);
        this.actions.onClockPuzzleTick();
        this.stageLights[idx] = (this.stageLights[idx] + 1) % 4;
        this.stageFeedback = '';
        this.render();
      });
    });

    backdrop.querySelector('[data-action="submit"]')?.addEventListener('click', () => {
      if (this.stageLights[0] === 0 && this.stageLights[1] === 1 && this.stageLights[2] === 2) {
        this.subModal = 'none';
        this.actions.onStagePuzzleSolved();
      } else {
        this.actions.onClockPuzzleTick();
        this.stageFeedback = 'Incorrect lighting cue. Speak with the glowing real Kunal memory on stage!';
        this.render();
      }
    });

    backdrop.querySelector('[data-action="cancel"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.actions.onResume();
    });

    this.root.appendChild(backdrop);
  }

  private renderMemoryPuzzleModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    const cards = [
      { id: 0, text: 'Morning Route 14B bus commute with Kunal & Ishan', real: true },
      { id: 1, text: 'Dev never attended this engineering college', real: false },
      { id: 2, text: 'Headlights cutting through rain outside the college gate', real: true },
      { id: 3, text: 'Shetal warning Dev not to stay past 6:30 PM in the canteen', real: true },
      { id: 4, text: 'Aria was only a hostel security recording', real: false }
    ];

    const listHtml = cards
      .map((c) => {
        const sel = this.memSelected.has(c.id);
        return `
          <button class="boss-select-btn" data-mem="${c.id}" style="border-color:${sel ? '#5be3f0' : 'var(--border-subtle)'};background:${sel ? 'rgba(40,95,120,0.45)' : 'rgba(22,26,36,0.85)'};text-align:left;">
            <span>${this.escape(c.text)}</span>
            <span style="color:${sel ? '#7ae2ff' : 'var(--text-muted)'};font-size:0.72rem;">${sel ? 'SELECTED' : 'SELECT'}</span>
          </button>
        `;
      })
      .join('');

    backdrop.innerHTML = `
      <div class="panel" style="width:min(540px,94vw);">
        <h2>RECONSTRUCT TRUE MEMORIES</h2>
        <p style="color:var(--text-muted);font-size:0.84rem;line-height:1.5;margin-bottom:14px;">
          Select the <strong>3 genuine memories</strong> from Dev’s real life (reject the implanted lies!) to expose The Memory Eater.
        </p>
        <div class="boss-select-grid">${listHtml}</div>
        <div class="clock-feedback">${this.escape(this.memFeedback)}</div>
        <div class="panel-actions">
          <button class="btn" data-action="cancel" style="text-align:center;">Cancel</button>
          <button class="btn btn-primary" data-action="submit" style="text-align:center;">Reconstruct</button>
        </div>
      </div>
    `;

    backdrop.querySelectorAll('[data-mem]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.getAttribute('data-mem') || '0', 10);
        this.actions.onClockPuzzleTick();
        if (this.memSelected.has(id)) this.memSelected.delete(id);
        else if (this.memSelected.size < 3) this.memSelected.add(id);
        this.memFeedback = '';
        this.render();
      });
    });

    backdrop.querySelector('[data-action="submit"]')?.addEventListener('click', () => {
      if (
        this.memSelected.size === 3 &&
        this.memSelected.has(0) &&
        this.memSelected.has(2) &&
        this.memSelected.has(3)
      ) {
        this.subModal = 'none';
        this.actions.onMemoryPuzzleSolved();
      } else {
        this.actions.onClockPuzzleTick();
        this.memFeedback = 'One of those is an implanted lie! Select the 3 true memories you recovered.';
        this.render();
      }
    });

    backdrop.querySelector('[data-action="cancel"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.actions.onResume();
    });

    this.root.appendChild(backdrop);
  }

  private renderAdminPuzzleModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    const names = ['KUNAL', 'DEV', 'ISHAN', 'ARIA'];
    const rolls = ['014', '047', '104', '317'];
    const passes = ['CURFEW', 'ATTENDANCE', 'MNEMOSYNE', 'PUPPET'];

    backdrop.innerHTML = `
      <div class="panel" style="width:min(520px,94vw);">
        <h2>EXECUTIVE IDENTITY &amp; PASSWORD TERMINAL</h2>
        <p style="color:var(--text-muted);font-size:0.84rem;line-height:1.5;margin-bottom:16px;">
          Match the <strong>Subject Name</strong>, <strong>File Number</strong>, and <strong>Project Password</strong> recovered from the 3 Confidential Files to override the Headmaster’s office security.
        </p>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;">
          <button class="clock-btn" data-fld="name" style="padding:16px 8px;display:flex;flex-direction:column;align-items:center;gap:8px;border-color:#e09a43;color:#f5c878;">
            <span style="font-size:0.68rem;letter-spacing:0.12em;color:var(--text-muted);">SUBJECT NAME</span>
            <span style="font-size:1.05rem;font-weight:800;">${names[this.adminNameIdx]}</span>
          </button>
          <button class="clock-btn" data-fld="roll" style="padding:16px 8px;display:flex;flex-direction:column;align-items:center;gap:8px;border-color:#e09a43;color:#f5c878;">
            <span style="font-size:0.68rem;letter-spacing:0.12em;color:var(--text-muted);">FILE NUMBER</span>
            <span style="font-size:1.05rem;font-weight:800;">#${rolls[this.adminRollIdx]}</span>
          </button>
          <button class="clock-btn" data-fld="pass" style="padding:16px 8px;display:flex;flex-direction:column;align-items:center;gap:8px;border-color:#e09a43;color:#f5c878;">
            <span style="font-size:0.68rem;letter-spacing:0.12em;color:var(--text-muted);">PASSWORD</span>
            <span style="font-size:0.95rem;font-weight:800;">${passes[this.adminPassIdx]}</span>
          </button>
        </div>
        <div class="clock-feedback">${this.escape(this.adminFeedback)}</div>
        <div class="panel-actions">
          <button class="btn" data-action="cancel" style="text-align:center;">Cancel</button>
          <button class="btn btn-primary" data-action="submit" style="text-align:center;">Override Security</button>
        </div>
      </div>
    `;

    backdrop.querySelector('[data-fld="name"]')?.addEventListener('click', () => {
      this.actions.onClockPuzzleTick();
      this.adminNameIdx = (this.adminNameIdx + 1) % names.length;
      this.adminFeedback = '';
      this.render();
    });
    backdrop.querySelector('[data-fld="roll"]')?.addEventListener('click', () => {
      this.actions.onClockPuzzleTick();
      this.adminRollIdx = (this.adminRollIdx + 1) % rolls.length;
      this.adminFeedback = '';
      this.render();
    });
    backdrop.querySelector('[data-fld="pass"]')?.addEventListener('click', () => {
      this.actions.onClockPuzzleTick();
      this.adminPassIdx = (this.adminPassIdx + 1) % passes.length;
      this.adminFeedback = '';
      this.render();
    });

    backdrop.querySelector('[data-action="submit"]')?.addEventListener('click', () => {
      if (this.adminNameIdx === 1 && this.adminRollIdx === 1 && this.adminPassIdx === 2) {
        this.subModal = 'none';
        this.actions.onAdminPuzzleSolved();
      } else {
        this.actions.onClockPuzzleTick();
        this.adminFeedback = 'AUTHENTICATION FAILED. Check the 3 Confidential Files in your Backpack [I]!';
        this.render();
      }
    });

    backdrop.querySelector('[data-action="cancel"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.actions.onResume();
    });

    this.root.appendChild(backdrop);
  }

  private renderFinalTruthPuzzleModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    const ponds = ['AN ESCAPE', 'THE BEGINNING OF THE CYCLE', 'A BROKEN DRAIN'];
    const names = ['DEV SHARMA', 'RAGHAV SEN (047)', 'UNKNOWN'];
    const waiters = ['THE HEADMASTER', 'DEV’S REFLECTION', 'THE GATEKEEPER'];

    backdrop.innerHTML = `
      <div class="panel" style="width:min(560px,95vw);">
        <h2>PHASE III — THE FINAL MEMORY TRUTH</h2>
        <p style="color:var(--text-muted);font-size:0.84rem;line-height:1.5;margin-bottom:16px;">
          Unite the three truths you uncovered across all seven nightmares to shatter the Reflection’s final barrier!
        </p>
        <div style="display:grid;grid-template-columns:1fr;gap:10px;">
          <button class="clock-btn" data-tr="pond" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center;border-color:#5be3f0;color:#c9f6ff;">
            <span style="font-size:0.72rem;letter-spacing:0.1em;color:var(--text-muted);">WHAT WAS THE POND RITUAL?</span>
            <span style="font-weight:800;">${ponds[this.truthPondIdx]}</span>
          </button>
          <button class="clock-btn" data-tr="name" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center;border-color:#5be3f0;color:#c9f6ff;">
            <span style="font-size:0.72rem;letter-spacing:0.1em;color:var(--text-muted);">THE ERASED NAME ON YOUR FILE</span>
            <span style="font-weight:800;">${names[this.truthNameIdx]}</span>
          </button>
          <button class="clock-btn" data-tr="wait" style="padding:12px 14px;display:flex;justify-content:space-between;align-items:center;border-color:#5be3f0;color:#c9f6ff;">
            <span style="font-size:0.72rem;letter-spacing:0.1em;color:var(--text-muted);">WHO WAS WAITING AT THE END?</span>
            <span style="font-weight:800;">${waiters[this.truthWaitIdx]}</span>
          </button>
        </div>
        <div class="clock-feedback">${this.escape(this.truthFeedback)}</div>
        <div class="panel-actions">
          <button class="btn btn-primary" data-action="submit" style="text-align:center;min-width:180px;">SPEAK THE TRUTH</button>
        </div>
      </div>
    `;

    backdrop.querySelector('[data-tr="pond"]')?.addEventListener('click', () => {
      this.actions.onClockPuzzleTick();
      this.truthPondIdx = (this.truthPondIdx + 1) % ponds.length;
      this.truthFeedback = '';
      this.render();
    });
    backdrop.querySelector('[data-tr="name"]')?.addEventListener('click', () => {
      this.actions.onClockPuzzleTick();
      this.truthNameIdx = (this.truthNameIdx + 1) % names.length;
      this.truthFeedback = '';
      this.render();
    });
    backdrop.querySelector('[data-tr="wait"]')?.addEventListener('click', () => {
      this.actions.onClockPuzzleTick();
      this.truthWaitIdx = (this.truthWaitIdx + 1) % waiters.length;
      this.truthFeedback = '';
      this.render();
    });
    backdrop.querySelector('[data-action="submit"]')?.addEventListener('click', () => {
      if (this.truthPondIdx === 1 && this.truthNameIdx === 1 && this.truthWaitIdx === 1) {
        this.subModal = 'none';
        this.actions.onFinalTruthSolved();
      } else {
        this.actions.onClockPuzzleTick();
        this.truthFeedback = 'The mirror trembles — remember what the Pond, Roll 047, and the Reflection truly are!';
        this.render();
      }
    });

    this.root.appendChild(backdrop);
  }

  private renderFinalChoiceModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';
    backdrop.innerHTML = `
      <div class="panel" style="width:min(540px,95vw);border-color:rgba(255,90,104,0.55);">
        <h2>PHASE IV — THE FINAL CHOICE</h2>
        <p style="color:var(--text-muted);font-size:0.88rem;line-height:1.55;margin-bottom:18px;">
          The reflection of Dev kneels before you as the college pond shatters into morning light. Choose how this cycle ends:
        </p>
        <div style="display:flex;flex-direction:column;gap:12px;">
          <button class="btn btn-primary" data-choice="truth" style="padding:16px 18px;text-align:left;line-height:1.45;">
            <strong>1. Break the Cycle &amp; Remember Everything</strong><br/>
            <span style="font-size:0.8rem;opacity:0.85;">Accept the truth of Roll 047 and force yourself awake from the nightmare.</span>
          </button>
          <button class="btn" data-choice="aria" style="padding:16px 18px;text-align:left;line-height:1.45;border-color:rgba(91,227,240,0.55);">
            <strong>2. Hold On to Aria’s Hand &amp; Step Through the Pond</strong><br/>
            <span style="font-size:0.8rem;opacity:0.85;">Refuse to let them erase Kunal, Ishan, Shetal, or Aria as you return to morning.</span>
          </button>
        </div>
      </div>
    `;
    backdrop.querySelector('[data-choice="truth"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.actions.onFinalChoiceSelected('truth');
    });
    backdrop.querySelector('[data-choice="aria"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.actions.onFinalChoiceSelected('aria');
    });
    this.root.appendChild(backdrop);
  }

  private renderCampusBuildingPuzzleModal(): void {
    const backdrop = document.createElement('div');
    backdrop.className = 'overlay-backdrop';

    const kind = this.campusPuzzleKind;
    let title = '';
    let subtitle = '';
    let accent = '#4ef2ff';
    let labels: [string, string, string] = ['DIAL I', 'DIAL II', 'DIAL III'];
    let options: [string[], string[], string[]];
    let target: [number, number, number];
    let failHint = '';

    if (kind === 'campus_lab') {
      title = 'OSCILLOSCOPE RESONANCE LOCK';
      subtitle = 'Tune the containment tank to the exact Pond Water frequency recorded in Dr. Menon’s Lab Logs (XX.X Hz).';
      accent = '#4ef2ff';
      labels = ['TENS (Hz)', 'ONES (Hz)', 'TENTH (.X)'];
      const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
      options = [digits, digits, digits];
      target = [4, 7, 0];
      failHint = 'Frequency mismatch! Read both Lab Logs on the benches (Roll 047 → 47.0 Hz).';
    } else if (kind === 'campus_hostel') {
      title = 'ROOM 204 — CURFEW LOCKBOX';
      subtitle = 'Enter the 3-digit curfew combination pieced together from the Hostel Notice, Bunk #204-B, and Static Radio.';
      accent = '#ff6b52';
      labels = ['DIGIT I', 'DIGIT II', 'DIGIT III'];
      const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
      options = [digits, digits, digits];
      target = [6, 3, 0];
      failHint = 'The padlock refuses to budge. Remember the cursed curfew time: 6:30 PM (6 - 3 - 0).';
    } else if (kind === 'campus_admin') {
      title = 'HOD SEALED ATTENDANCE VAULT';
      subtitle = 'Authenticate the Registrar Cipher using the 3 open Attendance Ledgers across the examination desks.';
      accent = '#ff4060';
      labels = ['ENROLLMENT ROLL', 'CURFEW MINUTE', 'HOD DIRECTIVE'];
      options = [
        ['ROLL 042', 'ROLL 047', 'ROLL 104'],
        ['5:00 PM', '6:30 PM', '9:00 PM'],
        ['CLASS DISMISSED', 'EXAM PASSED', 'ATTENDANCE MARKED']
      ];
      target = [1, 1, 2];
      failHint = 'ACCESS DENIED. Inspect all 3 Attendance Ledgers on the exam benches!';
    } else {
      title = 'CENTRAL LIBRARY — TRUE TIMELINE';
      subtitle = 'Restore PIT College’s buried chronology from the 3 Golden Folios Aria hid across the Reading Hall.';
      accent = '#f5c76b';
      labels = ['YEAR 1 (FIRST)', 'YEAR 2 (SECOND)', 'YEAR 3 (THIRD)'];
      const events = ['THE MEMORY WIPE', 'THE POND EXPERIMENT', '6:30 PM DISAPPEARANCE'];
      options = [events, events, events];
      target = [1, 2, 0];
      failHint = 'The pedestal stays dark. Check the 3 Golden Folios (Experiment → 6:30 PM Disappearance → Memory Wipe).';
    }

    backdrop.innerHTML = `
      <div class="panel" style="width:min(540px,95vw);border-color:${accent}66;">
        <h2 style="color:${accent};">${title}</h2>
        <p style="color:var(--text-muted);font-size:0.86rem;line-height:1.5;margin-bottom:16px;">${subtitle}</p>
        <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px;">
          ${[0, 1, 2]
            .map(
              (idx) => `
            <div style="display:flex;align-items:center;justify-content:space-between;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.12);border-radius:10px;padding:10px 14px;">
              <span style="font-size:0.78rem;letter-spacing:0.12em;color:var(--text-muted);">${labels[idx]}</span>
              <button class="btn" data-dial="${idx}" style="min-width:210px;font-weight:700;color:${accent};border-color:${accent}55;">
                ${options[idx][this.campusDials[idx]]} ▸
              </button>
            </div>
          `
            )
            .join('')}
        </div>
        ${
          this.campusPuzzleFeedback
            ? `<div style="color:#ff7e8a;font-size:0.84rem;margin-bottom:12px;">${this.escape(this.campusPuzzleFeedback)}</div>`
            : ''
        }
        <div style="display:flex;gap:10px;justify-content:flex-end;">
          <button class="btn" data-action="close">Step Back</button>
          <button class="btn btn-primary" data-action="submit">Unlock</button>
        </div>
      </div>
    `;

    [0, 1, 2].forEach((idx) => {
      backdrop.querySelector(`[data-dial="${idx}"]`)?.addEventListener('click', () => {
        this.actions.onClockPuzzleTick();
        this.campusDials[idx] = (this.campusDials[idx] + 1) % options[idx].length;
        this.campusPuzzleFeedback = '';
        this.render();
      });
    });

    backdrop.querySelector('[data-action="submit"]')?.addEventListener('click', () => {
      if (
        this.campusDials[0] === target[0] &&
        this.campusDials[1] === target[1] &&
        this.campusDials[2] === target[2]
      ) {
        this.subModal = 'none';
        this.actions.onCampusBuildingPuzzleSolved(kind);
      } else {
        this.actions.onClockPuzzleTick();
        this.campusPuzzleFeedback = failHint;
        this.render();
      }
    });

    backdrop.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.subModal = 'none';
      this.actions.onResume();
    });

    this.root.appendChild(backdrop);
  }

  private renderEnding(): void {
    const wrap = document.createElement('div');
    wrap.className = 'ending-screen';
    if (this.attendanceEnding) {
      wrap.style.background = '#000000';
      wrap.innerHTML = `
        <div style="letter-spacing:0.34em;font-size:0.82rem;color:#c9424e;text-transform:uppercase;margin-bottom:14px;">
          Roll No. 047 • Day Scholar
        </div>
        <h1 class="ending-title" style="letter-spacing:0.22em;color:#ffffff;text-shadow:0 0 28px rgba(230,60,75,0.65);font-size:clamp(2.2rem,6vw,4.4rem);">
          ATTENDANCE MARKED.
        </h1>
        <p class="ending-tagline" style="margin-top:18px;color:#b8b2bc;">
          DAY SCHOLAR — THE SEVEN NIGHTMARES
        </p>
        <div class="ending-credits" style="margin-top:26px;opacity:0.82;">
          The Last Student • The Warden • The Drowned Professor<br/>
          The Puppet Master • The Memory Eater • The Headmaster • The One Who Was Waiting<br/><br/>
          Starring Dev, Kunal, Ishan, Shetal, Aria &amp; The HOD<br/>
          Built in 3D for the Browser with Three.js, TypeScript &amp; Web Audio API
        </div>
        <div class="ending-actions" style="margin-top:28px;">
          <button class="btn btn-primary" data-action="replay" style="text-align:center;min-width:170px;">Play Again</button>
          <button class="btn" data-action="menu" style="text-align:center;min-width:170px;">Main Menu</button>
        </div>
      `;
    } else {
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
    }
    wrap.querySelector('[data-action="replay"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.attendanceEnding = false;
      this.actions.onNewGame();
    });
    wrap.querySelector('[data-action="menu"]')?.addEventListener('click', () => {
      this.actions.onUiClick();
      this.attendanceEnding = false;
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
