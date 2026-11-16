# MAI0501 — Memory & Resource Optimisation

> **Standing engineering rule:** memory efficiency is a mandatory requirement for every
> change to this project — desktop (Windows/macOS/Linux) and any future port (Android,
> etc.). No feature, refactor or port may introduce unbounded growth, retention, leaked
> listeners/timers, unnecessary background work or continuous rendering when nothing
> changes. This document is the audit, plan and result record.

Status: **complete** — Phases 1–6 done; measured results in §5.

---

## 1. Architecture (as audited)

| Layer | File(s) | Notes |
|---|---|---|
| Entry | `src/main.js` → `src/desktop/main.js` | Single Electron instance (single-instance lock) |
| Window | one fullscreen (1920×1080) transparent, always-on-top, click-through `BrowserWindow` | Overlay = the whole screen so she can walk every edge |
| Tray | `Tray` + `Menu.buildFromTemplate` built on demand | size / volume / sound / pause / exit |
| Dev watcher | 3 recursive `fs.watch` (src, scripts, assets/mai) → debounced auto-restart | closed on restart/quit; workflow-critical |
| Bridge | `preload.js` → `window.maiDesktop` (4 `ipcRenderer.on` + 1 `invoke`, registered once) | contextIsolation on, nodeIntegration off |
| Renderer | `index.html` loads 7 plain scripts + `app.js` | one `DOMContentLoaded` boot, no framework |
| Loop | `app.js tick()` via `requestAnimationFrame` at 60 fps, **unconditionally** | the central resource finding |
| Draw | `PixelRenderer` dirty-rect clear + `drawImage` from one 576×288 spritesheet (0.6 MB decoded) | damage → fullscreen compositing every frame |
| Logic | Behaviour/Movement/Physics/Interaction/Animation/Audio | pure JS, no DOM, covered by `npm test` (11 parts) |
| Storage | `SettingsManager` — whole-JSON write on `set()` (tray-rate, rare) | renderer never writes settings |

Runtime npm dependencies: **none** (Electron built-ins only). `scripts/` generators are
dev-time only and never loaded by the app.

---

## 2. Baseline measurements (Windows, Electron 45, 1920×1080)

Conditions: single instance, ~2 min warm-up, 10–12 s samples, `--enable-precise-memory-info`
for heap figures. Interaction soak = CDP-driven pet/throw cycles (harness:
`cdp_soak.js`, allocates ~83 KB/cycle for cat location).

### RAM (steady state)

| Process | Working Set | Private |
|---|---|---|
| main | ~119 MB | ~32 MB |
| renderer | ~105–117 MB | ~40–50 MB |
| gpu | ~177–181 MB | ~114 MB |
| utility ×2 | ~83–85 MB each | ~10–12 MB each |
| **total (5 procs)** | **~570–605 MB** | **~197–217 MB** |

- Renderer **JS heap: 1.37 MB** after GC (true steady state).
- During heavy interaction churn the heap sawtooths 8→36 MB (transient garbage);
  `HeapProfiler.collectGarbage` drops 35.1 MB → **1.37 MB** ⇒ **no retained objects, no JS leak**.
- 400+ driven interaction cycles (pet, pickup, drag, throw, land): private memory creeps
  ~0.15 MB/cycle during churn (instrument readbacks + Chromium readback caches) and the
  JS heap fully reclaims when churn stops.

### CPU

| State | gpu | renderer | main | util | total |
|---|---|---|---|---|---|
| **Idle** (cat resting, no input) | 25.3 % | 13.8 % | 0.2 % | 1.1 % | **≈ 39 % of one core** |
| **Active** (continuous pet/throw) | 26.8 % | 15.5 % | 1.4 % | 0.7 % | **≈ 44 % of one core** |

⇒ Interaction adds only ~5 %; **the fixed 60 fps loop + repaint dominates both states.**
A desktop pet that is idle half the time should not cost ~40 % of a core while idle.

---

## 3. Findings

### Inefficiencies (in priority order)

1. **Unconditional 60 fps loop** (`app.js tick`): behaviour, movement, animation,
   sound dispatch and rendering run every frame forever — including when paused
   (paused skips logic but still animates + repaints at 60 fps).
2. **Repaint every frame even when nothing changes** (`PixelRenderer.render` always
   clear + draw): each repaint damages the layer ⇒ Chromium re-uploads and re-composites
   the fullscreen transparent window at 60 fps — this is the GPU process's 25 % idle cost.
3. **Idle states pay full rate**: a sleeping cat changes frames every 500–650 ms, a
   sitting cat every 400 ms — yet both repaint 60×/s.
4. Per-tick garbage: `env`, `currentBState`, `animResult`, `getStatePayload()`,
   `getCatBounds()`, `dirtyRect`, `prevParticleRects[]` — small, transient, GC-churn only
   (no retention). Volume drops ~6× automatically once the loop is event-driven.
5. Cosmetic dead state (`_lastCursorPos`, blink fields never consumed by the renderer,
   unused settings keys) — zero memory impact; **left alone** (removal risk > gain).

### Already efficient — preserve (do not "optimise" away)

- Dirty-rect clearing model; single spritesheet + manifest (one decode, 0.6 MB).
- Bounded collections everywhere: hearts ≤ 40, cursor history ≤ 150 ms window,
  sound gates per key, `prevParticleRects` rebuilt per frame.
- Lazy `AudioContext` (created on first cue), one master gain, one noise buffer (192 KB).
- All event listeners/timers registered once with clear lifecycles; watchers closed on
  restart; single instance lock; no runtime npm deps; no per-frame DOM creation.
- Heap audit: **no leaks found** (verified by forced-GC before/after interaction soaks).

---

## 4. Plan (prioritised by RAM/CPU reduction × risk)

| # | Change | Files | Expected effect |
|---|---|---|---|
| **P1a** | **Render-on-change**: skip clear+draw when (frame, position, rotation, particles, scale) are unchanged; `invalidate()` on resize/scale | `PixelRenderer.js` | GPU idle cost → ~0 during static poses |
| **P1b** | **Adaptive scheduling**: fast = `requestAnimationFrame` only while (physics active ∥ carrying ∥ velocity ≠ 0 ∥ particles ∥ clip period < 200 ms ∥ pointer down); otherwise **idle = `setTimeout(tick, 100 ms)`**; paused ⇒ idle. Interaction events boost immediately (no drag lag). Delta clamp 100→250 ms so 100 ms ticks don't slow behaviour clocks | `app.js` | Idle JS+paint+composite stops; §6 satisfied |
| **P2** | Renderer internal object reuse (dirtyRect, particle-rect array), lazy `getCatBounds()` | `PixelRenderer.js`, `app.js` | less GC churn (secondary) |
| **P3** | Verify + benchmark: `npm test` ×3, clean restart (kill → settings → start), per-process CPU idle/active, forced-GC heap, 80-cycle soak, console-error scan, visual state checks | — | proof, no regressions |
| **P4** | Second full pass over every modified file + whole repo for anything missed | — | completeness (§11) |
| **P5** | Final before/after report; README standing-rule section | `README.md` | policy made permanent |

**Deliberately NOT done** (documented, not justified now): shrinking the fullscreen
canvas/window (architecture change), 30 fps locomotion cap (visual quality), touching
Chromium process count/utility services (risk > gain), dependency changes (none exist).

**Expected honest outcome:** idle CPU ≈ 39 % → low single digits; JS heap unchanged
(~1.4 MB, already minimal); total RAM ~unchanged (Chromium's 5-process floor dominates;
possible modest WS reduction from idle texture trimming). Behaviour, animation timing,
sounds, physics and every interaction remain identical.

---

## 5. Results (measured, before vs after)

Conditions for both runs: Windows, Electron 45, single instance, 1920×1080 @125 %
scaling, ~2 min warm-up, per-second process-CPU sampling joined with state-resolved
loop counters (rAF ticks + real overlay paint ops, injected at runtime for
measurement only), 10–12 s CPU samples for baseline, 45 s joined samples after.
Interaction tests are CDP-driven pet / pickup / drag / throw / land cycles.

### CPU (the headline result)

| State | Baseline | After | Change |
|---|---|---|---|
| **Idle** (cat resting, no input) | **39.4 %** of one core (gpu 25.3 + renderer 13.8 + other 1.3) | **4.3 %** avg / 3.2 % median (gpu 2.8 + renderer 1.2 + other 0.2) | **−35 points, ≈9× lower** |
| **Locomotion** (walking, 60 fps) | not separately metered; idle floor alone was 39.4 %, pet/throw active 44.2 % | **24.5 %** avg (gpu 16.2 + renderer 7.8 + other 0.5) | below baseline *idle* |
| Idle rAF ticks | 60/s (continuous) | **0/s** | loop stops entirely |
| Idle paint ops | ~85–106/s (every frame repainted) | **5.6/s** (frame changes only) | ≈95 % fewer paints |
| Paused state | animated + repainted at 60 fps | same visuals at 10 Hz idle ticks + render-on-change | no behaviour change |

### RAM

| Metric | Baseline | After |
|---|---|---|
| Total Working Set, warm idle (5 procs) | 570–605 MB | 561–578 MB (359 MB freshly started) |
| Total Private, warm idle | 197–217 MB | 195–207 MB |
| Renderer JS heap after forced GC | 1.37 MB | **1.43–1.50 MB** |
| 240-cycle interaction soak: private growth | **+37.6 MB** (215.0 → 252.6) | **+10.3 MB** (194.6 → 204.9) |
| 240-cycle soak: Working Set growth | +35.0 MB | +34.0 MB |
| Heap at end of 240 cycles | 35.6 MB → 1.37 MB after forced GC | 20.7 MB → **2.76 MB natural GC during the run** → 1.50 MB forced |

Honest interpretation: total RAM is dominated by Chromium's five-process floor and is
essentially **unchanged** (differences within run-to-run noise). The real retention
metric — private-memory growth across 240 heavy interaction cycles — improved 3.6×
(10.3 vs 37.6 MB), and the JS heap still returns to ~1.4 MB after GC in both builds
(no leak before, no leak after). The large wins are CPU and idle wake-ups, exactly
where an always-available desktop companion should be optimised.

### Verification (Phase 6)

- `npm test` → **11/11 green, 4 runs** (pure-Node suite; app.js/PixelRenderer are
  DOM-only and verified at runtime instead).
- Interaction soak: **80/80 and 240/240 cycles hit** — pet, pickup, drag, throw,
  flight, bounce, landing timer, hearts, purr/click cues all exercised; **0 console
  errors** in the renderer log throughout.
- Loop behaviour joined per second: walking = rAF 60–62/s + ~100 paint ops/s (smooth,
  unchanged quality); resting = rAF 0 + 4–8 paint ops/s (animation cadence preserved:
  sit 400 ms, sleep 500–650 ms frames still advance on schedule).
- Resize invalidation: `Emulation.setDeviceMetricsOverride` 1920×1080 → 1280×720 →
  restore — canvas resized and the cat **repainted immediately every time** (no
  blank/ghost frames).
- Behaviour clocks: idle ticks measure real elapsed time (250 ms clamp) so state
  durations do not drift at 10 Hz.
- Launch flow: `Launch_MAI.bat` / `Launch_MAI.vbs` / `package.json` untouched;
  auto-restart watcher and settings persistence verified (settings file intact
  through every restart; kill → write → clean-start ritual respected).
- Pre-existing quirk (not introduced, not changed): at startup the window content is
  work-area sized (1536×816) while the canvas backing is initialised from display
  bounds (1536×864, `app.js` line 59 ← `main.js` line 352), so the first real resize
  event realigns them. Identical in baseline and after; noted for a future
  non-memory fix.

### Files modified

| File | Change |
|---|---|
| `src/renderer/app.js` | Adaptive fast/idle scheduler (`scheduleNext`, `boostToFast`, 100 ms idle timer, 250 ms delta clamp), interaction-event boosts, `getCatBounds()` lazy in the carried branch only |
| `src/renderer/PixelRenderer.js` | Render-on-change (`_lastDrawKey`, `_forceDraw`, `invalidate()`), reused `dirtyRect` object, in-place `prevParticleRects` clearing, `invalidate()` hooked into `resize()`/`setScale()` |
| `MEMORY_OPTIMISATION.md` | This document (new) |
| `README.md` | Standing memory-discipline rule (new section) |

Dependencies added or removed: **none** (the project has no runtime npm dependencies).

Deliberately left alone (with reason): fullscreen canvas/window architecture,
per-frame small-object allocations in untouched modules (GC-churn only, no
retention), dead-but-harmless state fields (`_lastCursorPos`, blink fields,
unused settings keys) — removal risk exceeds their zero-byte benefit, fs watchers
(workflow-critical, closed on restart), Chromium process count (floor, high risk).
