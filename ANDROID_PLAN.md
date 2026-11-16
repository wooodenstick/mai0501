# MAI for Android — Architecture Plan

> Status: **proposal, not started.** Desktop MAI (`mai0501`) is untouched by this
> document. Decision on which path to take is still open.

Goal: MAI living on top of your phone's screen with **the same mechanics** —
edge-strict walking, edge rotation, the behaviour FSM, physics, animation and
the synthesized soundbox — as a separate Android project.

---

## 1. Why this is mostly a port of glue, not a port of logic

Electron-specific code is exactly two places:

| File | Role | Android equivalent |
|---|---|---|
| `src/desktop/main.js` | window, tray, settings store, auto-restart watcher | Android service + `WindowManager` + SharedPreferences |
| `src/renderer/app.js` (bridge calls) | `window.maiDesktop.*` IPC | `window.maiAndroid.*` JS bridge |

Everything else is platform-neutral and reuses **verbatim**:

| Module | Reuse | Notes |
|---|---|---|
| `src/behaviour/BehaviourEngine.js` | 100% | FSM, 75/15/10 weights, energy, YAWN/SCRATCHING |
| `src/movement/MovementSystem.js` | 100% | perimeter walk, corner turns, rotation maths |
| `src/physics/PhysicsEngine.js` | 100% | throw ballistics, bounce, landing |
| `src/animation/AnimationController.js` | 100% | clip resolution incl. climb/yawn/scratch |
| `src/audio/FelineAudio.js` | 100% | WebAudio runs in a WebView; master gain included |
| `src/interaction/InteractionController.js` | ~95% | already Pointer Events → touch works natively |
| `src/renderer/PixelRenderer.js` | ~95% | canvas + dirty rect; add a window-origin offset |
| `assets/mai/**` (spritesheet, 32 clips, palette) | 100% | pixel art is platform-agnostic |
| `test/verify_systems.js` (11 parts) | 100% | pure Node logic — keeps gating the port |

**Single source of truth:** the Android project must not fork the cat. A build
step (`npm run sync:android`) copies `src/` + `assets/` into the Android app's
`app/src/main/assets/www/`. Edit desktop → run sync → same cat on both.

---

## 2. The genuinely hard parts (all overlay, none cat)

### 2.1 Permission
`SYSTEM_ALERT_WINDOW` ("Display over other apps") must be granted manually:
`Settings.ACTION_MANAGE_OVERLAY_PERMISSION` intent → user toggle → return.
The app must degrade gracefully to "normal app screen" if denied (this is
option C from the discussion, and doubles as the fallback).

### 2.2 Touch model — the core architectural constraint
Electron gives us `setIgnoreMouseEvents(true, { forward: true })`: a
full-screen transparent window that passes clicks through *except* over the
cat. **Android has no such flag.** A window is either touchable (it swallows
every touch in its bounds) or not (it receives none).

Chosen strategy — **small window, moved every frame**:

- One overlay window sized to the cat's bounding box (+ padding).
- Every frame the JS reports its position; native calls
  `WindowManager.updateViewLayout()` to move/resize the window there.
- Touches inside the window → MAI (pointer events fire in the WebView).
  Touches anywhere else → fall through to the app beneath, untouched.

Rejected alternatives (revisit only if `updateViewLayout` janks):
- **Two windows**: full-screen `FLAG_NOT_TOUCHABLE` window for drawing + a
  second small touchable window for input. Two Surfaces, more sync problems.
- **Full-screen touchable window**: blocks the whole phone. Unacceptable.

### 2.3 Coordinate systems (the one real code change)
Movement/behaviour stay in **screen coordinates** — unchanged. The window
origin is tracked and subtracted at the render/hit-test boundary:

```
renderer.render(x - origin.x, y - origin.y, frame, dt, rotation)
hitTest: screenX = clientX + origin.x
```

That is the entire patch surface in `app.js`: an `origin` variable that is
`{0,0}` on desktop. Everything else (edge detection, rotation, physics) keeps
working because it never learns about windows.

### 2.4 Screen bounds: what counts as an "edge"?
- Status bar, cutout, and gesture-nav bar are all drawable-over.
- Decide once: bottom edge = physical screen bottom (she walks *over* the nav
  bar — visually correct, matches desktop) **or** above the nav inset (safer
  for gesture conflicts). Recommendation: physical bottom, since the window
  only exists where she is anyway.
- Bounds come from `WindowMetrics` and must update on rotation/fold.

### 2.5 Rotation & foldables
Lock portrait for v1 (simplest, no re-layout mid-walk). Landscape/fold support
later: recompute `bounds`, `movement.setBounds()`, clamp — the code already
handles bounds changes (`setBounds` + `clampToScreen`).

---

## 3. Battery & performance plan (the #1 risk)

A 60 fps transparent overlay costs battery; OEM task killers are the #1 reason
overlay pets die on Android.

| Measure | Detail |
|---|---|
| Frame cap | 30 fps (skip alternate `requestAnimationFrame` ticks). Desktop is 60 — mobile needs the headroom. |
| Dirty-rect | Already implemented; only the cat's rect + heart rects invalidate. Never full-screen invalidate. |
| Pause rules | Screen off → stop rAF. App in foreground fullscreen → keep (that's the point). |
| Foreground service | Persistent notification ("MAI is resting/watching") so the process isn't reclaimed. Honest UX cost: a permanent notification. |
| No wake locks | She must not keep the CPU awake; screen-off pauses her. |
| Sound | WebAudio → Android *media* stream, so the phone's volume keys control her. |
| OEM advice | In-app note for Xiaomi/Huawei/Samsung: disable battery optimisation for MAI. |

---

## 4. Project shape

```
mai-android/                        # new, separate repo/folder
├── app/src/main/
│   ├── assets/www/                 # ← copied from mai0501/src + assets
│   │   ├── index.html              # same, minus Electron bridge guards
│   │   ├── src/…                   # verbatim JS modules
│   │   └── assets/mai/…            # spritesheet + manifest + palette
│   ├── java/…/MaiOverlayService.kt # foreground service + WindowManager
│   ├── java/…/MaiBridge.kt         # @JavascriptInterface
│   └── AndroidManifest.xml         # SYSTEM_ALERT_WINDOW, FOREGROUND_SERVICE
├── sync-from-desktop.mjs           # npm run sync:android
└── gradle…
```

Min SDK 26, target SDK 35, WebView (Chromium) — not Capacitor/Cordova, to
avoid a dependency that mostly wraps what we need in one class.

### Bridge API (`window.maiAndroid`)

```js
maiAndroid.getInitialData()            -> { bounds, settings, origin, meta }
maiAndroid.setWindowRect(x, y, w, h)   // per frame: move the overlay window
maiAndroid.saveSettings(json)          // SharedPreferences (single writer —
                                       //   the desktop settings-clobber bug
                                       //   cannot happen here)
maiAndroid.openOverlayPermission()     // fire the system settings intent
maiAndroid.isOverlayGranted()          -> bool
maiAndroid.setClickThroughPassthrough() // (no-op in the small-window model;
                                        //   kept for the two-window fallback)
```

Desktop parity: `settings-updated` push becomes a `WebView.evaluateJavascript`
call from native when a setting changes (only the volume/size tray actions).

---

## 5. Touch → existing gestures

| Desktop | Android |
|---|---|
| hover → `grab` cursor | first touch → press feedback (brief scale/lift of the sprite); no cursor exists |
| quick click → pet + hearts + "mip" | tap |
| press-hold → pickup (`pickupThresholdMs` 180 ms) | long-press (same constant) |
| drag + release → throw | fling (same velocity-from-history maths, in px/s) |

`InteractionController` needs **zero changes** — it already consumes pointer
events with `clientX/clientY`; only the origin offset (§2.3) is added.

---

## 6. Testing & dev workflow

- `npm test` stays the logic gate for both platforms (it never touches DOM or
  Electron). Add section 12 only if the bridge grows logic worth testing.
- Dev loop: `adb reverse tcp:8080 tcp:8080` + WebView loading from the local
  server for live reload; production loads `file:///android_asset/www/`.
- Manual test matrix: permission deny/grant, screen off/on, rotation (if
  unlocked), throw into other apps, petting while another app is focused.

---

## 7. Phases

| # | Deliverable | Est. |
|---|---|---|
| 1 | Android shell: overlay window, permission flow, WebView loads desktop build, cat visible & walking on screen | 1–2 days |
| 2 | Bridge: settings, window positioning, origin offset → petting/pickup/throw working | 1 day |
| 3 | Sound + lifecycle (foreground service, screen-off pause, 30 fps cap) | 1 day |
| 4 | Hardening: OEM notes, insets/edges, rotation lock, fallback app screen | 1 day |

**Total ≈ 4–5 days** for parity, with the behaviour code untouched.

---

## 8. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| `updateViewLayout` every frame janks on low-end phones | Medium | Two-window fallback (§2.2), or move the window only when she crosses a quantised grid |
| OEM kills the service | High (certain brands) | Foreground notification + in-app battery-optimisation guidance |
| Transparent WebView compositing artifacts | Low | `android:hardwareAccelerated`, transparent window background, verify on API 26 + 34 |
| Battery complaints | Medium | 30 fps cap, dirty rect, pause rules (§3) |
| Settings divergence desktop ↔ mobile | Medium | One sync script; settings schema shared as JSON |
| Play Store policy (overlay + persistent service) | Medium | Sideload/APK first (it's your phone), Play later if wanted |

---

## 9. Open questions before any code is written

1. **Distribution**: sideload an APK on your own phone, or Play Store later?
   (Changes policy constraints and the notification wording.)
2. **Portrait lock for v1** — agree?
3. **Bottom edge**: over the gesture bar or above it?
4. **Does she need to react to other apps** (e.g. pause when a video is
   fullscreen), or is "always on top, always walking" fine?
5. Project location: sibling folder `../mai-android` or a subfolder?
