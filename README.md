# Mai for Windows, macOS and Android

[Installation, home sync and builds](DEVICES.md) · [MIT license](LICENSE)

# MAI (mai0501)
### An autonomous pixel-art Indian cat living on the desktop

MAI is a complete desktop companion application featuring an independently behaving, full-body, animated pixel-art Indian domestic cat (Indian Indie / Desi cat).

She is designed to feel like a real living digital entity living inside your computer — wandering along screen edges, napping, grooming, watching your cursor, responding affectionately to gentle petting, and letting you pick her up, carry her across your workspace, and softly toss her towards any corner.

---

## 🐾 Identity & Art Direction

- **Character**: Female Indian domestic shorthair cat (Desi cat).
- **Portrait**: Silver tabby kitten with short ears, compact cheeks, tiny eyes, ivory bib, socks and tail tip. The approved pose is sit_left frame 0.
- **Four opaque colours**: Charcoal #282732, silver #9295A0, soft ivory #FFFDF4 and baby pink #EEA5A2. Transparency is separate.
- **Art Style**: Authentic, crisp 2D pixel art on a 36×36 logical grid, rendered at 2.3× default scale (~83×83px) with `image-rendering: pixelated`.

---

## Life with Mai

The original seated portrait pairs with a raised-chin side profile. Standing,
walking, trotting, running, stalking, climbing, jumping and landing share a
single set of joints in `scripts/approved_poses.js`. The twelve-frame walk
plants one paw every three pixels. The trot pairs opposite paws, and the
run groups the front and back feet into a bound. Open
[Little rituals](assets/mai/sprites/preview.html) to play or step through all 294 frames.
A slow pass over her head or back counts as a stroke. Repeated strokes deepen her purr.
She can greet you after a break, walk to your nearest edge, look back after a dash,
or settle into a familiar spot. Her pace and sound follow local time and her learned routine.

Right-click the tray icon and open **Life with Mai**. Choose **Come sit nearby**,
**Remember this spot** or **Go to favourite spot**. **Little things** offers one
temporary toy or scene at a time. Turn off **Occasional surprises** for manual use.
Rain is a local animation. Optional fullscreen hiding uses a hidden Windows PowerShell
helper to check the shell notification state while the option is on.

Mai stores her identity, last resting position, preferences, activity by hour and up
to 128 diary events in Electron's user data folder, in mai-memory.json. The tray
shows the ten latest entries. Uncheck **Keep diary entries** to stop adding entries.
She uses the Windows idle duration and pointer activity without reading keystrokes,
window titles or screen contents. Unpaired use works offline. Pairing shares this data with your private Windows host.
**Save a copy of Mai** exports this private data as plain JSON. **Restore Mai**
loads it on another installation, preserving one previous copy on the destination.

## 🎮 Interactions

### 1. Petting (Gentle Affection)
- **Cursor**: Hovering over MAI shows the established grab (pick-her-up) hand; while she is held it becomes a closed grab.
- **Action**: Quickly click on MAI and release without dragging — every press on her plays a tiny synthesized "mip".
- **Reaction**: MAI arches her head towards your touch, tilts her ears, closes her eyes into contented smiling crescents (`^ . ^`), curls her tail high, vibrates with a soft gentle purr, and releases tiny warm heart particles that drift along with wherever she is moving and fade away within about a second.
- **Repeated Petting**: Triggers a sequence of increasingly relaxed feline postures (deep purring squint, stretching front paws, curling up).

### 2. Picking Up & Carrying
- **Action**: Click and hold the left mouse button on MAI's body.
- **Reaction**: MAI transitions into a carried posture. Her legs and paws dangle with natural organic inertia, her tail hangs loosely, and she follows your cursor with a soft spring delay (feels like a living creature, not glued rigidly to the pointer).
- **Click-Through**: While carried, pointer capture remains firmly engaged so she never drops accidentally.

### 3. Soft Throwing & Landing
- **Action**: Move the cursor and release the mouse button while carrying MAI.
- **Reaction**: MAI is launched softly through the air in the direction of your cursor movement.
- **Physics**:
  - 2D trajectory tracking with gravity (880 px/s²) and air resistance.
  - Soft bounce damping on screen boundaries (collides gently with walls, ceiling, and taskbar).
  - Landing squash and elastic recovery when paws touch down.
  - After landing, MAI settles back into natural autonomous feline life.

---

## 🧠 Autonomous Behaviour Engine

MAI has her own independent will and does not demand constant user attention:
- **Territory**:
  - **75% Edge Activities**: Walking along the bottom taskbar, climbing vertical screen borders, resting, napping.
  - **15% Exploration**: Picking a fresh spot and strolling the perimeter to reach it, then settling there.
  - **10% Playful Actions**: Zoomies, playful pounces, batting invisible specks, stalking the cursor, stretching.
- **Quiet time** — After 20 seconds without pointer or inferred keyboard activity, MAI folds her paws and closes her eyes over six seconds. She stays asleep until input resumes, then raises her head over five seconds. Moving during the descent reverses the pose. This uses the existing overlay input events and idle scheduler.
- **Playful dash** — During a patrol she sometimes pauses with one paw lifted, lowers her shoulders, then springs forward along the edge and eases back to a walk. A cooldown keeps these little hunts occasional.
- **Attention** — Nearby pointer motion can interrupt a patrol. MAI looks along her edge, takes a few careful steps, then bats once if close enough. She resumes patrol if the pointer moves away. A cooldown prevents repeated interruptions.
- **Feline Pace**: MAI changes what she is doing every few seconds — walking, running, jumping, pouncing, chasing her tail, grooming, looking around, stretching, yawning, scratching the wall, sitting for a moment, and taking short naps before she is off again.

---

## 🧭 Perimeter Locomotion & Orientation

- **Perimeter only**: Walking, running and climbing follow the screen border exactly — one axis at a time, turning corners instead of ever cutting diagonally across the desktop. From the centre she pads back to the nearest edge along a single axis.
- **Paw clearance** — Her walk and trot use the border as the paw contact line. She lifts clear during a bound and settles back down to rest. Her sprite rotates to whatever edge she is on — upright on the floor (0°), sideways against the right wall (−90°), upside-down on the ceiling (180°), sideways against the left wall (+90°) — and her nose always points the way she is travelling.
- **Edge recovery**: Only carrying and throwing can take MAI off the perimeter. A gentle interior drop starts an uninterrupted walk to the nearest edge. A throw uses gravity and lands above the taskbar. Autonomous jumps animate a small hop while travelling along the edge.

---

## 🔊 Feline Soundbox

All audio is synthesized live in `src/audio/FelineAudio.js` — there are no sound files to ship:

| Moment | Cue |
|---|---|
| Click on her | tiny "mip" |
| Picking her up / thrown / falling | mew / air whoosh + chirp / descending chirp |
| Landing | soft thud + scuff |
| Walking & exploring | gentle paw-falls |
| Running | rising zoomies chirp + quick patter |
| Climbing | soft wall scuffs |
| Scratching the wall | gritty shredding burst |
| Sleeping / waking | low rumbling snore / sleepy yawn |
| Sitting, stretching, grooming, playing | soft plop, stretch sweep, licks, double chirp |
| Petting | slow purr (3rd pet adds a chirp) |

- Every cue is rate-limited and passes through a single **master gain** (`soundVolume`, default `0.3`) so the whole soundbox sits just at the edge of hearing — you mostly notice it only when you focus on it.
- Sound is **on by default**; toggle it, and pick **Whisper (0.15×) / Barely-there (0.3×) / Gentle (0.6×)** from the tray menu.

---

## ⚙️ Architecture

The codebase is built with strict modular decoupling:

```
mai0501/
├── assets/
│   └── mai/
│       ├── palettes/        # Color schemes & breed profiles
│       ├── references/      # Anatomical documentation
│       ├── sprites/         # Spritesheet PNG, manifest JSON, preview.html
│       └── animations/      # Individual PNG frame sequences (40 clips)
├── src/
│   ├── behaviour/           # Autonomous FSM & weighted decision engine
│   ├── movement/            # Strict edge-only locomotion, corner turns, edge rotation
│   ├── physics/             # 2D ballistics, gravity, bounce damping, landing
│   ├── interaction/         # Hit-testing, click-through toggling, petting & drag
│   ├── animation/           # Frame sequencers, clip mapping, timing
│   ├── audio/               # Synthesized feline soundbox (no audio files)
│   ├── renderer/            # Pixel-art canvas renderer with dirty-rect optimization
│   ├── desktop/             # Electron transparent overlay, tray menu, IPC
│   ├── settings/            # User settings store & file persistence
│   └── main.js              # Application entry point
├── scripts/
│   ├── generate_sprites.js  # Zero-dependency PNG encoder
│   ├── baby_mai.js             # Four-colour poses and frame sequences
│   └── build_all_animations.js  # Complete asset generator
└── test/
    └── verify_systems.js    # Automated 11-part test suite
```

---

## 🧠 Memory Discipline (standing rule — all future work)

Memory efficiency is a **permanent, mandatory engineering constraint** for this
project. It applies to **every** future change and **every** platform — Windows,
macOS, Android, or anything else — no exceptions, regardless of how the project
expands. Full audit, rationale and measured before/after figures live in
[`MEMORY_OPTIMISATION.md`](./MEMORY_OPTIMISATION.md).

When you touch this codebase, you must:

1. **Never add per-frame or per-tick allocations** in hot paths (renderer loop,
   behaviour tick, physics, interaction handlers). Reuse objects/arrays/strings;
   hoist constants out of loops.
2. **Never add work that runs when nothing is happening.** The overlay must stay
   at **0 rAF ticks and near-zero CPU while the cat is idle** — use the existing
   adaptive scheduler (`scheduleNext` / `boostToFast` in `src/renderer/app.js`)
   and render-on-change (`invalidate()` / `_lastDrawKey` in
   `src/renderer/PixelRenderer.js`) instead of unconditional loops.
3. **No unbounded growth**: listeners, timers, arrays, caches and IPC channels
   must be bounded, cleared, or registered exactly once (guard like
   `__statInstalled`-style flags for anything runtime-injected).
4. **No new runtime npm dependencies** without explicit approval — Chromium's
   process floor is already the dominant RAM cost; each dependency adds bytes and
   risk for zero benefit here.
5. **Measure, never assume.** Any change claiming a memory/CPU improvement must
   be benchmarked before/after with actual numbers (state-resolved CPU join,
   post-GC heap, soak-test private-memory growth — harness documented in
   `MEMORY_OPTIMISATION.md` §5), and `npm test` must stay 11/11 green. Report
   only measured figures; if it wasn't measured, don't claim it.

---

## 🚀 Running MAI

### Prerequisites
- Node.js (v18+)
- Windows (macOS/Linux compatible architecture)

### Start MAI on Desktop
```bash
npm start
```

### 🖥️ Desktop Icon (runs without a terminal)
MAI installs (and repairs) a **MAI (mai0501)** shortcut on your desktop every time she starts, so a fresh clone gets the icon automatically:

- **Double-click the icon** → MAI starts hidden and detached from any terminal, and keeps running until you pick **Exit MAI** from the tray.
- The installer (`install_desktop_icon.ps1`) is idempotent and path-independent — it exits immediately when the shortcut already points at this checkout.
- Run it by hand if you prefer: `powershell -NoProfile -ExecutionPolicy Bypass -File install_desktop_icon.ps1`

### Run Automated System Verification Tests
```bash
npm test
```

### Rebuild Sprites and Animations
```bash
npm run build:sprites
```

### 🔄 Auto Restart & Rebuild (Live Reload)
MAI watches its own files while running and updates itself automatically — no more manual close/restart to see changes:

| Change in | What happens |
|---|---|
| `src/**` (app code) | MAI relaunches itself with the new code |
| `scripts/**` (sprite generators) | Sprites/animations are rebuilt, then MAI relaunches |
| `assets/mai/**` (generated art) | MAI relaunches to show the new art |

- Changes are debounced (400 ms) so a burst of saves causes a single restart.
- A toast appears on screen showing which build is running (e.g. `↻ MAI reloaded — auto-restart #3 • 14:32:05`).
- Restart counters are persisted in `mai_settings.json` (`launchCount`, `autoRestartCount`).
- Disable the watcher (for normal/end-user use) by setting the environment variable `MAI_AUTO_WATCH=0` before launching.

### Inspect Sprite Sheet in Browser
Open [the animated gallery](assets/mai/sprites/preview.html) in any browser to inspect all 38 animated clips side-by-side!

---

## 🎛️ System Tray Menu

Right-click the MAI cat icon in the Windows notification tray to:
- **Resume / Pause MAI**: Temporarily halt autonomous actions.
- **Character Size**: Choose between Small (1× / 36px), Petite (1.5× / 54px), Compact (1.75× / 63px), Snug (1.90× / 68px), Medium (2× / 72px), Cozy (2.1× / 76px), Natural (2.3× / ~83px, default), Roomy (2.5× / 90px), or Large (3× / 108px).
- **Sound**: Enable/disable the synthesized soundbox (purr, mew, and a subtle cue for every action).
- **Reset Position**: Bring MAI immediately back to the bottom center of your screen.
- **Exit MAI**: Safely close the overlay.
