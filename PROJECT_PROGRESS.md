# DAY SCHOLAR — Development Progress Tracker

> **Status:** Phase 1 (Foundation) actively in development.
> **Story Script Status:** Waiting for the user to attach or paste the full DAY SCHOLAR story script into the workspace so all exact dialogues, events, characters, bosses, and narrative beats can be implemented faithfully.

## Technology Stack
- **3D Engine:** Three.js (WebGL2)
- **Language:** TypeScript
- **Build Tool:** Vite
- **Audio:** Web Audio API (procedural ambience, footsteps, UI & horror cues)
- **UI:** Responsive HTML5 + CSS3 overlay (zero runtime framework overhead)
- **Target Performance:** 1080p ~60 FPS on NVIDIA RTX 3050 / 16 GB RAM (Chrome & Edge) with scalable graphics presets (Low / Medium / High / Ultra)

## Architecture
- `src/core/` — Engine loop, settings, save/load, input, Web Audio soundscape, collision world
- `src/entities/` — Playable 3D Dev character, animations, third-person camera, NPC base
- `src/environments/` — Procedural Indian engineering college campus (warm daytime & horror night atmosphere support), procedural PBR canvas textures
- `src/ui/` — Main menu, settings, pause menu, HUD (Health/Stamina/Stress/Objective/Interact prompt), dialogue box, controls guide
- `src/data/` — Story & dialogue hooks (ready for full DAY SCHOLAR script integration)
- `src/game/` — High-level `Game` controller tying engine, player, world, interactions, objectives, and UI together

## Phase Roadmap
- [~] **Phase 1 — Foundation**
  - [x] Project setup (Vite + TypeScript + Three.js)
  - [x] Core 3D renderer, scalable quality presets, post-processing
  - [x] Procedural Web Audio soundscape & footsteps
  - [x] Save/Load & Checkpoint manager (`localStorage`)
  - [x] Playable 3D Dev character (walk, run, crouch, jump, interact, animated limbs)
  - [x] Smooth third-person camera with mouse orbit & collision pullback
  - [x] First Indian engineering college 3D environment (gate, courtyard, academic block, corridor, classroom, canteen pavilion, pond hint, watchman cabin)
  - [x] Interactive props (doors, notice board, classroom blackboard, watchman cabin, canteen, pond, Day/Dusk/Horror bell)
  - [x] Main menu over live 3D campus camera, Settings, Pause menu, HUD, Objectives
  - [x] Clean TypeScript & Vite production build verified (`dist/` builds in ~1.7s)
  - [ ] Live browser visual test (Chrome remote debugging not enabled yet; dev server running at `http://127.0.0.1:5173`)
- [x] **Phase 2 — Normal College Life** *(uses modular narrative hooks ready for exact script swaps)*
  - [x] Dev's 3D Bedroom (bed, study desk, morning window, ceiling fan, College ID & Bus Pass pickups, exit door)
  - [x] Morning Bus Stop scene with waiting commuter and Route 14B College Bus
  - [x] Crowded Route 14B Bus Ride cinematic sequence (swaying straps, scrolling scenery, passengers, horn & engine audio)
  - [x] On-demand scene loader with smooth fade transitions & full scene/light disposal
  - [x] Backpack / Inventory system (`[I]` / `[Tab]` & Pause menu)
  - [x] Reusable 3D NPC actor system with breathing, look-at, seated/standing poses, and quest markers
  - [x] Kunal & Ishan courtyard encounter
  - [x] Shetal academic block encounter (gives Physics Notebook)
  - [x] Watchman standing at cabin with dialogue
  - [x] Professor Verma & seated students inside Room 104 (plus Dusk bell transition & NPC disappearance in Horror Night)
  - [x] Updated save/load (`version: 2` with `sceneId` and `inventory`, backward-compatible with Phase 1 saves)
- [x] **Phase 3 — Horror Transformation**
  - [x] Full nighttime horror transformation (slammed & padlocked wrought-iron main gate, flickering veranda bulbs, drifting night fog/ash particles, college clock frozen near 6:30 PM, NPC disappearance)
  - [x] **Gatekeeper Enemy AI** (`src/entities/EnemyAI.ts`) — tall hunched silhouette with glowing swinging lantern, vision cone scaled by crouch & flashlight, hearing system (sprinting/doors/locked gate), patrol/investigate/chase/search state machine
  - [x] **Stealth & Hiding Spots** — 4 physical 3D hiding spots (Room 104 steel almirah, Watchman locker, Canteen alcove, Pond shrubs) with peek-out camera & slit vignette overlay; Gatekeeper spots players who enter while watched!
  - [x] **Phase 3 Survival Loop** — retrieve the Heavy Brass Gate Key from Room 104's podium while evading the Gatekeeper, then unlock the main iron gate
  - [x] **Stealth HUD & Game Over** — live `UNSEEN` / `HIDDEN` / `CAUTION` / `HUNTED!` badge, damage flash, knockback, health loss, and `CAUGHT AFTER 6:30 PM` Game Over / Retry Checkpoint screen
  - [x] New procedural Web Audio horror SFX (gate slam, enemy alert, hit impact, hiding rustle, key unlock)
- [x] **Phase 4 — Story and Abilities**
  - [x] **Aria** appearing near the Academic Block veranda & guiding Dev inside the Restricted Library
  - [x] **Restricted Library** 3D scene (`src/environments/LibraryScene.ts`) — towering bookshelves, flickering emerald/amber reading lamps, dust motes, Restricted Register clue, and glowing Archive Tome pedestal
  - [x] **Pond Ritual** on the College Pond edge — glowing cyan ritual ring, floating pond light, Aria's revelation dialogue, and **Moonwater Memory Seal**
  - [x] **4 Playable Special Abilities** (`src/core/AbilitySystem.ts` + bottom-center hotbar `[1]`–`[4]`):
    - `[1]` **Echo Sense** — expanding sonar rings & highlights the Gatekeeper through the fog
    - `[2]` **Pulse Break** — kinetic shockwave ring that stuns & pushes back nearby enemies
    - `[3]` **Mindflare** — blinding flash burst that breaks enemy chase and stuns pursuers
    - `[4]` **Memory Resist** — calms Stress, cuts incoming damage, and surrounds Dev in a glowing shield ring
  - [x] New procedural Web Audio SFX for all 4 abilities and the Pond Ritual chime
  - [x] Updated save/load (`version: 3` storing `abilitiesUnlocked` alongside `sceneId` and `inventory`)
- [x] **Phase 5 — Boss Battles**
  - [x] Grand 3D **College Auditorium** boss arena (`src/environments/AuditoriumScene.ts`) — raised wooden stage, velvet curtains, proscenium arch, cover pillars, dynamic per-boss spotlights, embers, and respawning **Memory Orbs** (heal + reset ability cooldowns)
  - [x] All **7 distinct 3D bosses** (`src/entities/BossEntity.ts`, `src/data/bossData.ts`) with custom silhouettes, Phase I & Phase II enraged states, jumpable shockwave rings, seeking orbs, warning blast zones, and lunge dashes:
    1. **Roll Caller** (glowing attendance register & cap)
    2. **Mirror Bride** (orbiting shattered mirror shards & crimson veil)
    3. **Sheela's Mask** (levitating dual-faced porcelain mask & dark ribbons)
    4. **Prakash the Whisperer** (hooded cloak & orbiting whisper orbs)
    5. **Kabir the Puppet Son** (glowing crimson puppet strings to ceiling)
    6. **The HOD** (golden disciplinary seal halo & cold smile)
    7. **The Principal** (towering 7-seal rotating crimson crown ring)
  - [x] Centered top **Boss Health Bar** with Phase indicator, `EXPOSED`/`STUNNED` status, and weakness counter hint
  - [x] **Boss Arena (7 Bosses)** selector available from both **Main Menu** and **Pause Menu** (plus story portal door on the right veranda wing after Pond Ritual)
  - [x] New procedural Web Audio boss SFX (intro horn, hit/critical impact, attack telegraph, defeat chord, Memory Orb pickup)
  - [x] Updated save/load (`version: 4` storing `bossesDefeated`)
- [x] **Phase 6 — Final Story**
  - [x] **Other Dimension** (`src/environments/DimensionScene.ts`) — surreal fractured bridge, floating college debris, colossal rotating broken clock, 3 glowing Memory Fragments (**Kunal**, **Ishan**, **Shetal**), and radiant light column around **Aria**
  - [x] **Aria's Revelation** emotional finale scene bridging the void directly into the waking world
  - [x] **Hospital Room Scene** (`src/environments/HospitalScene.ts`) — sterile pale-white Indian ward, hospital bed, IV drip stand, live animated **ECG heart-rate monitor** with procedural beep audio, and **Kunal**, **Ishan**, and **Shetal** at Dev's bedside
  - [x] **The HOD's Final Smile** — chilling zoom toward the glass-windowed corridor door revealing the **HOD** smiling motionless behind the glass, followed by the **DAY SCHOLAR Ending & Credits** screen (`Play Again` / `Main Menu`)
  - [x] Seamless story flow from defeating **The Principal** → **Other Dimension** → **Hospital Finale** → **Ending**, plus quick-launch buttons in **Auditorium & Final Chapters**
- [x] **Phase 7 — Polish**
  - [x] Recursive GPU geometry & material disposal helper (`src/core/disposeUtils.ts`) wired across all 8 scenes & `BossEntity`
  - [x] Tab-switch safe input reset (`visibilitychange`) so movement keys never stick
  - [x] Instant audio mute toggle (`[M]`) across all screens
  - [x] Impact micro screen-shake on damage and critical boss hits
  - [x] Inline SVG favicon, `theme-color`, and `v1.0 • Complete Edition` UI badge
  - [x] Beginner-friendly `README.md` & double-click Windows launcher `PLAY_DAY_SCHOLAR.bat`
  - [x] Final strict TypeScript check & production Vite build verified (`dist/`)
