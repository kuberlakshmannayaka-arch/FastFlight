# Aether Drift — Project Architecture & Context Report

> **Purpose:** Single-source technical handoff for future AI/developer sessions working in this repository (`C:\Users\kuber\OneDrive\Desktop\Prompt`). Reading this file provides complete context on architecture, invariants, coordinate conventions, UI bindings, design evolution, and verification without re-scanning every source file.

---

## 1. Project Overview

**Aether Drift** (`package.json` name: `zen-drone-flight`) is a self-contained browser-based 3D flight demonstration web application inspired by the minimalist, procedural zen aesthetic of `slowroads.io`.

- **Stack:** Vite (`^6.2.0`) + Vanilla ES Modules (`"type": "module"`), `three` (`^0.174.0`, `r174`), and `simplex-noise` (`^4.0.3`).
- **Zero External Assets:** All 3D terrain, props, 6 selectable aircraft, sky shaders, CSS glassmorphism HUD, favicon SVG, and Web Audio synthesis are procedurally generated in code. No TypeScript, no external CDN fetches, and no runtime asset downloads.
- **Core Capabilities:**
  - Infinite 7×7 chunked procedural terrain with elevation/slope vertex coloring, instanced low-poly pine trees, boulders, centered water plane, and repeatable glowing waypoint loops (`PTS` score).
  - Horizon-stabilized flight physics with ground-effect air cushion, smooth **Chase Cam ↔ FPV Cockpit** blending (`C`), and terrain-contouring **Zen Autopilot** (`F`).
  - **6 selectable procedural aircraft**: Quadcopter, Airbus A380-800, Dassault Rafale, Bombardier Global 7500, Bell 407, and Wright Flyer (1903) (`V` key or HUD pill bar).
  - **4 atmospheres** (**Alpine Morning**, **Golden Hour**, **Misty Highlands**, **Off-World Dunes**) that **automatically and continuously cross-fade** over wall-clock time (`4.0s` hold + `4.0s` smooth transition), with manual selection (`1–4`) and `Auto` toggle.
  - Optional procedural Web Audio synthesizer (`M`) adapting across `rotor`, `jet`, and `prop` profiles plus ring-pass chimes.

---

## 2. Project Evolution & Key Design Decisions

Understanding the chronological changes explains why the code is structured as it is today:

1. **Phase 1 — Core Zen Drone Demo Scaffold**
   - Created `package.json`, `index.html`, `style.css`, `src/main.js`, `src/terrain.js`, `src/drone.js`, `src/environments.js`, and `src/audio.js`.
   - **Critical Fix Discovered During Headless Chrome Verification:** `requestAnimationFrame(now)` passes a frame-start timestamp that can be slightly earlier than `performance.now()` captured at the end of synchronous initialization. On frame 1, `now - lastTime < 0` produced negative `dt`, causing `1 - Math.exp(-6.8 * dt)` in camera lerp to extrapolate camera position to ~26 km away. Fixed by initializing `let lastTime = null` (setting `lastTime = now` on the first callback) and clamping `dt >= 0.001`.
   - **Favicon Fix:** Added an inline SVG `data:image/svg+xml` favicon in `index.html` to eliminate `/favicon.ico` 404 console errors.

2. **Phase 2 — Loop Scoring (`PTS`) & Camera Experiment**
   - Added the `PTS` telemetry counter (`#hud-points`) with a compositor pop animation (`.is-popped`) and repeatable segment-based ring fly-through detection (`distPointToSegmentSq` + `wasInside` edge flag + `3.0s` cooldown) so fast passes never tunnel, hovering inside a loop does not double-count, and loops stay in the world to be flown through repeatedly.
   - Temporarily decoupled camera control to mouse drag/wheel.

3. **Phase 3 — Keybind Remapping & Restoration of Drone-Fixed Camera**
   - Per user feedback, mouse camera control was removed and cameras were locked back onto aircraft movement and heading (Chase Cam follows behind aircraft yaw; FPV Cockpit tracks nose heading with gentle pitch/roll tilt).
   - Remapped flight keys: **`A` / `D`** now rotate yaw left/right, and **`ArrowLeft` / `ArrowRight`** slide (strafe) left/right.

4. **Phase 4 — Multi-Aircraft Hangar (`src/aircraft.js`)**
   - Extracted procedural 3D model construction out of `src/drone.js` into `src/aircraft.js` with `createAircraft(id)` and `AIRCRAFT_CONFIGS`.
   - Added **Airbus A380-800**, **Dassault Rafale**, **Bombardier Global 7500**, **Bell 407**, and **Wright Flyer (1903)** alongside the original **Quadcopter**, each with custom animations, Chase framing, ground clearance, FPV cockpit offsets, handling scaling, and audio profile (`rotor` / `jet` / `prop`).
   - Added bottom-left aircraft switcher pills and `V` hotkey, plus `DroneController.dispose()` cleanup.

5. **Phase 5 — Automatic Frequent Atmosphere Cycling**
   - Upgraded `EnvironmentController` from instant snaps to continuous smoothstep interpolation (`holdDuration = 4.0s`, `transitionDuration = 4.0s`) across sky shaders, sun vector/color/intensity, `THREE.FogExp2`, lights, water opacity/color, tree opacity/color, prop tints, terrain vertex colors, and CSS `--accent`.
   - Inlined RGB interpolation in `TerrainManager._recolorChunk` (~1.87 ms across all 49 chunks) and separated `envDt = Math.min(rawDt, 0.5)` from physics `dt = Math.min(rawDt, 0.05)` so atmosphere cycling runs on true wall-clock time regardless of render framerate.
   - Added the `Auto` toggle pill (`#btn-env-auto`) in the top-right switcher.

---

## 3. Repository Structure & Module Responsibilities

```text
Prompt/
├── index.html          # Viewport canvas, FPV reticle, glassmorphic HUD markup, inline SVG icon
├── style.css           # Glassmorphism, oklab color-mix, HUD layout, responsive & reduced-motion rules
├── package.json        # Vite + Three.js + simplex-noise dependencies and npm scripts
├── package-lock.json   # Locked npm dependency tree
├── report.md           # This architectural and contextual reference
├── dist/               # Generated Vite production bundle (from `npm run build`)
└── src/
    ├── main.js         # Renderer/scene bootstrap, input handling, animation loop, HUD sync
    ├── terrain.js      # Infinite 7x7 chunked simplex terrain, instanced props, water, ring scoring
    ├── drone.js        # Flight physics, ground cushion, Zen Autopilot, Chase/FPV camera blending
    ├── aircraft.js     # 6 procedural 3D aircraft builders, configs, per-aircraft animations & disposal
    ├── environments.js # ShaderMaterial sky dome, 4 atmosphere presets, auto-cycling interpolator
    └── audio.js        # Lazy Web Audio synthesizer (rotor / jet / prop profiles + ring chime)
```

---

## 4. Deep Dive by Module

### `src/main.js` — Application Entry & Render Loop
- **Renderer:** `THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })`, pixel ratio capped at `min(devicePixelRatio, 2)`, `PCFSoftShadowMap`, `ACESFilmicToneMapping` (`exposure: 1.04`), `SRGBColorSpace`.
- **Camera:** `THREE.PerspectiveCamera(56, aspect, 0.25, 2400)`.
- **Lighting:**
  - `sun`: `DirectionalLight` with `2048×2048` shadow map, frustum `[-170, 170]`, `near: 10, far: 560`, `bias: -0.0005`, `normalBias: 0.04`. Snaps target to `4m` grid increments (`Math.round(drone.position.x / 4) * 4`) every frame to eliminate shadow shimmering.
  - `hemi`: `HemisphereLight`, `ambient`: `AmbientLight`.
- **Sky Dome Tracking:** `skyDome.mesh.position.copy(camera.position)` every frame.
- **Timing Split:**
  - `rawDt = Math.max(0.001, (now - lastTime) / 1000)`
  - `dt = Math.min(rawDt, 0.05)` (clamped for physics/terrain/audio stability)
  - `envDt = Math.min(rawDt, 0.5)` (wall-clock delta for `envController.update(envDt)`)
- **Telemetry Throttling:** DOM text (`#hud-alt`, `#hud-spd`, `#hud-hdg`, `#hud-cardinal`) updates at ~16 Hz (`now - lastHudUpdate > 60`) and only writes when formatted strings change.
- **Important UI Focus Rule:** Every HUD button calls `.blur()` inside its click handler, and `PREVENT_SCROLL_CODES` (`Space`, `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight`) calls `e.preventDefault()` on `keydown` so `Space` always ascends instead of scrolling or re-activating a focused button. Pressed keys clear on window `blur` and `visibilitychange`.
- **Seed & Reset:** Default `currentSeed = 4219`. `R` or `#btn-seed` generates a random 4-digit seed (`1000–9999`), rebuilds terrain around `(drone.position.x, drone.position.z)`, and resets the aircraft smoothly at `floor + 26m`.

### `src/terrain.js` — Infinite Terrain, Instanced Props & Ring Scoring
- **Constants:** `CHUNK_SIZE = 160` meters, `CHUNK_SEGMENTS = 44` (`45×45 = 2025` vertices/chunk), `GRID_RADIUS = 3` (`7×7 = 49` active chunks = `1120m × 1120m`).
- **Deterministic Noise (`mulberry32` + `createNoise2D`):** Five independent 2D Simplex generators (`continentalNoise`, `hillNoise`, `ridgeNoise`, `detailNoise`, `forestNoise`) with domain warping (`detailNoise * 52`) so valleys stay broad, lakes form when `continentalNoise < -0.18`, and ridged peaks (`1 - |n|` squared) rise up to ~85–95m.
- **Seamless Chunk Borders:** `getTerrainNormal(x, z)` uses central finite differences (`eps = 1.4`) directly on `getTerrainHeight()`, guaranteeing identical positions and lighting normals across adjacent chunk seams without neighbor lookups.
- **Vertex Coloring & Fast Recolor:**
  - Each chunk retains typed arrays `heights`, `slopes` (`1 - normal.y`), and `jitters`.
  - Elevation stops (`sand < 2.2`, `grass 2.2–14.5`, `forest 14.5–33.5`, `rock 33.5–53.0`, `snow 53.0–72.0`) plus steep slope rock blending (`slope > 0.16`).
  - `_recolorChunk` uses pure inlined scalar RGB math (~1.87 ms across all 49 chunks) for smooth 60fps palette cross-fades.
- **Instanced Props (`THREE.InstancedMesh`):**
  - **Pine Trees:** Shared `treeFoliageGeo` (3 merged 7-sided cones via `mergeGeometries`) + `treeTrunkGeo` (6-sided cylinder), placed up to 56 samples/chunk where `3.0 < h < 41.0` and `normal.y >= 0.8`. Supports smooth alpha fade when transitioning to/from `dunes` (`showTrees: false`).
  - **Boulders:** Shared perturbed `DodecahedronGeometry(1.0, 0)`, up to 20 samples/chunk where `h >= 0.2` and `normal.y >= 0.65`, embedded slightly into the ground.
  - **Floating Waypoint Loops:** Shared `TorusGeometry(4.4, 0.22, 8, 28)`, 1–2 per chunk hovering `16–30m` above ground, bobbing and rotating smoothly.
- **Loop Pass Detection (`update`):**
  - Tracks `_prevDronePos` and computes `distPointToSegmentSq` from ring center to `[prevPos, dronePos]` so fast aircraft never tunnel past a loop.
  - Pass radius `4.65m` (`passRadiusSq = 4.65 * 4.65`).
  - Fires `onRingPass(ring)` when `isInside && !ring.wasInside && ring.cooldown <= 0`, sets `ring.cooldown = 3.0` seconds and `ring.flash = 1.0` (elastic swell animation `1 + sin((1 - flash) * PI) * 0.36`).
  - `getNearestRingAhead` ignores rings with `ring.cooldown > 0` so Zen Autopilot flies onward rather than circling the loop it just cleared.
- **Water:** Single `2000×2000` `PlaneGeometry` at `y = 0.0`, snapped to `40m` grid increments around the aircraft.
- **Memory Management:** `_disposeChunk` removes chunk group, disposes per-chunk `terrainGeo`, and calls `.dispose()` on each `InstancedMesh` (releasing per-chunk instance buffers without touching shared geometries/materials). `TerrainManager.dispose()` frees shared assets.

### `src/aircraft.js` — Procedural 3D Aircraft Fleet
Exports `AIRCRAFT_ORDER`, `AIRCRAFT_CONFIGS`, and `createAircraft(id)`:

| ID | Label | Wingspan / Scale Notes | `chaseDistance` | `chaseHeight` | `clearance` | `fpvOffset` | `accelScale` / `turnScale` | `audioProfile` | Animated Parts |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `drone` | Quadcopter | Compact X-frame quadcopter | `8.4` | `2.9` | `2.0` | `[0, 0.14, -0.55]` | `1.0` / `1.0` | `rotor` | 4 counter-rotating blades + discs + strobe |
| `a380` | Airbus A380-800 | Double-deck hull, wingtip fences, 4 engines | `19.2` | `5.4` | `3.4` | `[0, 0.78, -5.0]` | `1.15` / `0.78` | `jet` | 4 intake fan spinners + beacon |
| `rafale` | Dassault Rafale | Delta wings, canards, gold canopy | `11.8` | `3.4` | `2.3` | `[0, 0.56, -1.7]` | `1.35` / `1.24` | `jet` | Twin speed-scaled afterburner cones + strobe |
| `global7500` | Bombardier Global 7500 | Slender jet, blended winglets, T-tail | `14.5` | `4.0` | `2.7` | `[0, 0.52, -3.9]` | `1.2` / `0.92` | `jet` | 2 rear turbofan spinners + beacon |
| `bell407` | Bell 407 | Teardrop cabin, skids, H-stab endplates | `11.4` | `3.5` | `2.6` | `[0, 0.36, -1.35]` | `1.02` / `1.06` | `rotor` | 4-blade main rotor + blur disc + port tail rotor |
| `wright` | Wright Flyer (1903) | Biplane wings, struts, forward canard, skids | `12.2` | `3.6` | `2.5` | `[0, 0.38, -1.6]` | `0.82` / `0.84` | `prop` | Twin counter-rotating rear pusher propellers |

**Geometry Convention Invariant:** Every aircraft in `src/aircraft.js` is built facing **`-Z` = Nose/Forward**, **`+Z` = Tail**, **`-X` = Port (Red LED)**, **`+X` = Starboard (Green LED)**, **`+Y` = Up**.
- `extrudeFlatPlanform(points, thickness)` uses `rotateX(-Math.PI / 2)` so 2D shape `+Y` maps to `-Z` (forward).
- `extrudeVerticalFin(points, thickness)` uses `rotateY(-Math.PI / 2)` so 2D shape `+X` maps to `+Z` (aft).
- Every `createAircraft()` returns `{ group, config, update(dt, speed, climbRate, elapsed), dispose() }`. `dispose()` traverses the group and disposes all unique geometries and materials.

### `src/drone.js` — Physics, Autopilot & Cameras (`DroneController`)
- **Coordinate & Attitude Separation:**
  - `this.group.position = this.position`, `this.group.rotation.y = this.yaw`.
  - `this.tiltGroup` (`rotation.order = 'YXZ'`) holds `this.aircraft.group` and applies `rotation.x = visualPitch`, `rotation.z = visualRoll`, plus gentle idle hover bob `sin(elapsed * 2.1) * 0.07`.
  - Basis vectors: `fwd = (-sin(yaw), 0, -cos(yaw))`, `right = (cos(yaw), 0, -sin(yaw))`.
  - Navigation heading in degrees: `((-yaw * 180 / Math.PI) % 360 + 360) % 360` (`0° = -Z North`, `90° = +X East`).
- **Horizon-Stabilized Flight Physics:**
  - `yawAccel = 4.4 * cfg.turnScale`, `yawDrag = 3.4`
  - `hAccel = 36.0 * cfg.accelScale`, `hDrag = 1.65`
  - `vAccel = 26.0`, `vDrag = 2.6`
  - Exponential damping smoothly brings velocity and visual pitch/roll back to a calm hover on key release.
  - Turning imparts coordinated roll banking (`+yawVelocity * 0.24`).
- **Ground-Effect Cushion & Ceiling:**
  - Samples 5 points (`center` + `±sampleOffset` N/S/E/W) via `terrain.getGroundFloorHeight()`.
  - `minY = maxFloor + cfg.clearance`. Applies upward cushion force within `1.6m` above `minY`, clamps smoothly at `minY`, and caps ceiling at `MAX_ALTITUDE = 260.0`.
- **Zen Autopilot (`F`):**
  - Cruises forward (`pitchInput = 0.86`) while probing ground elevation at `[16, 36, 62, 92]m` ahead and lateral probes (`±28°` at `52m` and `84m`) to steer around tall ridges toward lower valleys.
  - Gently steers toward `terrain.getNearestRingAhead(pos, fwd, 96)` and adjusts altitude smoothly (`maxAheadGround + 16` / `avgAheadGround + 21` + slow scenic wave).
- **Camera Modes (`C`, Fixed to Aircraft Movement):**
  - Smoothly blends `cameraBlend` (`0 = Chase`, `1 = FPV`) with exponential smoothing (`1 - exp(-7.5 * dt)`).
  - **Chase Cam:** Smoothly interpolates `_chaseDist` and `_chaseHeight` when switching aircraft, tracks directly behind `(fwdX, fwdZ)` with ground floor clamp `camGround + 1.8`, and looks ahead (`pos + fwd * 7.5 + (0, 0.65, 0)`).
  - **FPV Cockpit:** Uses `cfg.fpvOffset` along `(fwdX, fwdZ)` and `Euler(visualPitch * 0.62, yaw, visualRoll * 0.48, 'YXZ')`.
  - Dynamic FOV (`56°–63°` Chase, `74°–79°` FPV) and hides `this.group.visible` when `cameraBlend >= 0.72` so aircraft hulls never clip cockpit view.

### `src/environments.js` — Sky Dome & Auto-Cycling Atmospheres
- **`createSkyDome()`:** BackSide `SphereGeometry(1850, 32, 20)` with `depthWrite: false`, `fog: false`. Fragment shader blends `uSkyHorizon → uSkyMid → uSkyTop` plus sun halo/corona/disc, and explicitly includes `#include <tonemapping_fragment>` and `#include <colorspace_fragment>` so horizon pixels match `THREE.FogExp2` under `ACESFilmicToneMapping`.
- **Presets (`ENVIRONMENT_ORDER = ['alpine', 'golden', 'misty', 'dunes']`):**
  1. **Alpine Morning (`alpine`)**: Clear blue sky (`#245ea3 → #d3e7f5`), green valleys, snow peaks, turquoise lake (`waterEnabled: true`, `showTrees: true`, accent `#7ad7ff`).
  2. **Golden Hour (`golden`)**: Deep indigo-magenta-amber sunset sky (`#24294f → #f0a367`), low sun (`y = 0.17`), twilight-slate water (`#565a73`), warm sunlit slopes (accent `#ffb56b`).
  3. **Misty Highlands (`misty`)**: Overcast slate sky (`#52616f → #b9c5cd`), dense mist (`fogDensity: 0.00265`), muted heather/spruce/granite palette (accent `#9adbc9`).
  4. **Off-World Dunes (`dunes`)**: Dusty violet-terracotta-peach sky (`#4c3244 → #e5ac88`), Martian rust/ochre/basalt terrain, `waterEnabled: false`, `showTrees: false` (accent `#ff9c66`).
- **`EnvironmentController`:**
  - Starts on `alpine` with `autoCycle = true`, `holdDuration = 4.0`, `transitionDuration = 4.0`.
  - `transitionTo(envId)` snapshots current `this.blended` state into `this._from` so clicking presets mid-fade never snaps or pops.
  - `update(dt)` smoothstep-interpolates all colors, directions, densities, water/tree opacities, and `--accent` CSS custom property, advancing automatically around `ENVIRONMENT_ORDER`.

### `src/audio.js` — Procedural Web Audio (`DroneAudio`)
- Initializes `AudioContext` lazily on first enable (`M` or `#btn-audio`) to avoid browser autoplay warnings.
- Signal chain: `oscA` + `oscB` + `oscSub` → `rotorFilter` (lowpass) → `rotorGain` → `masterGain`; plus 2-second procedural pink-noise `windSource` → `windFilter` (lowpass) → `windGain` → `masterGain`.
- `setProfile(profile)` switches synthesis character between `'rotor'` (Drone/Bell 407), `'jet'` (A380/Rafale/Global 7500), and `'prop'` (Wright Flyer).
- `playRingChime()` plays a soft C5 + G5 sine fifth (`523.25 Hz`, `783.99 Hz`) when audio is running.

---

## 5. Controls & HUD Reference

### Key Bindings (`src/main.js`)
| Key | Action |
| :--- | :--- |
| `W` / `S` or `ArrowUp` / `ArrowDown` | Pitch forward / backward |
| `A` / `D` | Rotate (yaw) left / right |
| `ArrowLeft` / `ArrowRight` | Slide (strafe) left / right |
| `Space` / `Shift` | Ascend / descend |
| `V` | Cycle through all 6 aircraft |
| `1` – `4` | Transition to Alpine Morning / Golden Hour / Misty Highlands / Off-World Dunes |
| `C` | Toggle Chase Camera ↔ FPV Cockpit |
| `F` | Toggle Zen Autopilot |
| `M` | Toggle procedural Web Audio |
| `H` | Hide / show entire HUD (for clean screen recordings) |
| `R` | Generate random 4-digit terrain seed and reposition above terrain |

### Key DOM IDs & Selectors (`index.html` & `style.css`)
- **Canvas & Overlays:** `#scene-canvas`, `#fpv-reticle`, `#hud`, `#toast`
- **Telemetry:** `#hud-seed`, `#btn-seed`, `#hud-alt`, `#hud-spd`, `#hud-hdg`, `#hud-cardinal`, `#hud-points`
- **Atmosphere Bar:** `.env-pill[data-env]` (`alpine`, `golden`, `misty`, `dunes`), `#btn-env-auto`
- **Aircraft Bar:** `.aircraft-pill[data-aircraft]` (`drone`, `a380`, `rafale`, `global7500`, `bell407`, `wright`)
- **Mode Toolbar & Legend:** `#btn-camera` (`#label-camera`), `#btn-autopilot` (`#label-autopilot`), `#btn-audio` (`#label-audio`), `#btn-hide-ui`, `#legend-card`, `#btn-legend-toggle`, `#legend-body`

---

## 6. Build, Launch & Verification Status

### Commands
```powershell
npm install      # Install dependencies (three, simplex-noise, vite)
npm run dev      # Start Vite dev server
npm run build    # Build production bundle into dist/
npm run preview  # Serve built dist/ locally
```

### Observed Verification Checks
- **Production Build (`npm run build`):** Built cleanly in `3.45s` (`13 modules transformed`: `dist/index.html` `9.55 kB`, `dist/assets/index-Bep5uj_m.css` `9.02 kB`, `dist/assets/index-B-tCouRV.js` `573.92 kB`). Note: Vite emits an informational >500 kB chunk notice because `three` is bundled into the main chunk.
- **49-Chunk Recoloring Benchmark (Node):** `TerrainManager.setEnvironment()` averaged `1.87 ms` across all 49 active chunks.
- **Loop Pass Logic Test (Node):** Verified segment distance + cooldown scoring (`2` points across two passes with cooldown spacing).
- **Headless Browser Verification (`vite preview` + headless Chrome via CDP):**
  - Verified all 6 aircraft render cleanly (`drone`, `a380`, `rafale`, `global7500`, `bell407`, `wright`) via visual inspection.
  - Verified `A`/`D` yaw rotation, `ArrowLeft`/`ArrowRight` sliding, Chase/FPV toggle (`C`), Zen Autopilot (`F`), UI hide (`H`), and automatic atmosphere progression (`alpine` → mid-transition → `golden` on wall-clock timing) with **`0` console errors, exceptions, or failed requests**.

---

## 7. Quick Guide for Future Extensions

- **Adding a New Aircraft:** Add its metadata to `AIRCRAFT_ORDER` and `AIRCRAFT_CONFIGS` in `src/aircraft.js`, write a builder facing **`-Z` forward** returning `{ group, config, update, dispose }`, add a matching `<button class="aircraft-pill" data-aircraft="...">` pill in `index.html`, and add its `case` in `createAircraft(id)`. `DroneController` and `main.js` pick up config, camera framing, clearance, and audio profile automatically.
- **Adding or Tuning Atmospheres:** Add a preset entry to `ENVIRONMENTS` and `ENVIRONMENT_ORDER` in `src/environments.js`, add a matching `.env-pill[data-env]` button in `index.html`, and extend the `Digit` key cases in `src/main.js` if desired. Adjust `holdDuration` and `transitionDuration` in `EnvironmentController`'s constructor to change auto-cycle pacing.
- **Adjusting Ring Scoring:** Tune pass radius (`4.65 * 4.65`), `cooldown` (`3.0s`), or spawn density (`ringCount`) in `src/terrain.js`.
