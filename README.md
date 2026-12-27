# DAY SCHOLAR — 3D Browser-Based Psychological Horror

A complete, playable **3D psychological horror survival adventure** built with **Three.js, TypeScript, Vite, and the Web Audio API**, running directly in Google Chrome or Microsoft Edge.

---

## How to Play (Zero Coding Required)

### Option 1 — Double-Click Launcher (Windows)
Double-click **`PLAY_DAY_SCHOLAR.bat`** in this folder. It opens your browser automatically and starts the game.

### Option 2 — Terminal Command
```bash
npm install
npm run dev
```
Then open **http://127.0.0.1:5173** in Chrome or Edge.

### Production Build / Hosting
```bash
npm run build
```
The compiled, ready-to-deploy web app is generated in **`dist/`** (compatible with Netlify, Vercel, GitHub Pages, or Cloudflare Pages).

---

## Controls

| Key | Action |
|---|---|
| `WASD` / `Arrows` | Move Dev |
| `Mouse` | Look around (click canvas or drag) |
| `Shift` | Sprint (uses Stamina; alerts enemies nearby) |
| `C` / `Ctrl` | Crouch / Stealth walk (quieter, harder to spot) |
| `Space` | Jump (also jumps over boss shockwave rings!) |
| `E` | Interact / Hide / Open doors / Advance dialogue |
| `F` | Toggle Flashlight |
| `1` | **Echo Sense** — reveals threats & exposes boss weaknesses |
| `2` | **Pulse Break** — shockwave burst that stuns & damages |
| `3` | **Mindflare** — blinding flash that interrupts chases & bosses |
| `4` | **Memory Resist** — calms Stress, heals vs bosses, halves damage |
| `I` / `Tab` | Open Backpack / Inventory |
| `M` | Mute / Unmute Audio |
| `Esc` | Pause Menu / Save Checkpoint |

---

## Complete Story & Phases Included

1. **Phase 1 — Foundation:** Scalable 3D renderer (`Low` / `Medium` / `High` / `Ultra` tuned for RTX 3050 at 1080p), smooth third-person camera with wall collision pullback, procedural PBR textures, Web Audio soundscape, and checkpoint saving.
2. **Phase 2 — Normal College Life:** Dev's **Bedroom** (pick up College ID & Bus Pass), **Morning Bus Stop**, crowded **Route 14B Bus Ride**, **College Entrance**, **Watchman**, **Kunal & Ishan**, **Shetal**, **Room 104** with **Professor Verma**, and the **Dusk** bell shift.
3. **Phase 3 — Horror Transformation:** Nighttime campus lockdown, slammed & padlocked main gate, **Gatekeeper AI** (vision cone, hearing, patrol/investigate/chase/search), **4 hiding spots** with peek-out slits, Brass Gate Key objective, stealth HUD, and Game Over / Retry.
4. **Phase 4 — Story & Abilities:** **Aria**, the **Restricted Library** 3D scene, the glowing **Pond Ritual**, and all **4 special abilities** (`[1]`–`[4]`) with live HUD cooldowns & 3D VFX.
5. **Phase 5 — Boss Battles:** Grand **College Auditorium** arena with cover pillars, respawning golden **Memory Orbs**, Phase I / Phase II boss fights, and all **7 bosses**:
   - Roll Caller
   - Mirror Bride
   - Sheela's Mask
   - Prakash the Whisperer
   - Kabir the Puppet Son
   - The HOD
   - The Principal
6. **Phase 6 — Final Story:** Surreal **Other Dimension** (reclaim Kunal, Ishan & Shetal's Memory Fragments), **Aria's Revelation**, **Hospital Room** with live ECG heart-rate monitor, **the HOD's Final Smile**, and **Ending Credits**.
7. **Phase 7 — Polish:** Full GPU memory disposal on every scene switch, tab-safe input reset, `[M]` quick mute, impact screen-shake, inline favicon, and complete production build verification.

> **Customizing Dialogues:** Every story line and boss intro/defeat dialogue lives cleanly inside `src/data/storyData.ts` and `src/data/bossData.ts` so you can paste or edit your exact script text anytime without touching any 3D code.

> **Tip:** To jump straight to any boss or the final chapters, click **Boss Arena (7 Bosses)** from either the **Main Menu** or **Pause Menu**.
