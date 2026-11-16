/**
 * MAI (mai0501) - Main Renderer Application (Kitten Edition)
 * Ties together Behaviour, Movement, Physics, Interaction, Animation, and Pixel Art Rendering.
 */

// Shows a small on-screen toast so it's obvious which build is running
function showReloadToast(html, durationMs = 3000) {
  const toast = document.getElementById('maiReloadToast');
  if (!toast) return;
  toast.innerHTML = html;
  toast.classList.add('show');
  clearTimeout(showReloadToast._timer);
  showReloadToast._timer = setTimeout(() => toast.classList.remove('show'), durationMs);
}

// Main App Controller
async function startApp() {
  const canvas = document.getElementById('overlayCanvas');

  // Load modules from window
  const BehaviourEngine = window.BehaviourEngine || (typeof require !== 'undefined' ? require('../behaviour/BehaviourEngine') : null);
  const MovementSystem = window.MovementSystem || (typeof require !== 'undefined' ? require('../movement/MovementSystem') : null);
  const PhysicsEngine = window.PhysicsEngine || (typeof require !== 'undefined' ? require('../physics/PhysicsEngine') : null);
  const InteractionController = window.InteractionController || (typeof require !== 'undefined' ? require('../interaction/InteractionController') : null);
  const AnimationController = window.AnimationController || (typeof require !== 'undefined' ? require('../animation/AnimationController') : null);
  const PixelRenderer = window.PixelRenderer || (typeof require !== 'undefined' ? require('../renderer/PixelRenderer') : null);
  const FelineAudio = window.FelineAudio || (typeof require !== 'undefined' ? require('../audio/FelineAudio') : null);

  // Fetch initial desktop bounds and settings
  let initialData = {
    bounds: { width: window.innerWidth, height: window.innerHeight },
    settings: { scale: 2.3, soundEnabled: true, paused: false, throwStrength: 0.85 }
  };

  if (window.maiDesktop) {
    try {
      initialData = await window.maiDesktop.getInitialData();
    } catch (e) {
      console.warn('Could not get initial data from desktop bridge', e);
    }
  }

  const screenBounds = {
    width: (initialData.bounds && initialData.bounds.width) || window.innerWidth,
    height: (initialData.bounds && initialData.bounds.height) || window.innerHeight
  };

  // Showcase the running version after an auto restart / relaunch
  const meta = initialData.meta || {};
  if (meta.autoRestartCount > 0 || meta.launchCount > 1) {
    const stamp = new Date().toLocaleTimeString();
    const label = meta.autoRestartCount > 0
      ? `auto-restart <span class="accent">#${meta.autoRestartCount}</span>`
      : `launch <span class="accent">#${meta.launchCount}</span>`;
    showReloadToast(`↻ MAI reloaded — ${label} • ${stamp}`);
  }

  // Setup Canvas
  canvas.width = screenBounds.width;
  canvas.height = screenBounds.height;

  // Sound system (every action she performs has a subtle cue)
  const felineAudio = new FelineAudio();
  felineAudio.enabled = !initialData.settings || initialData.settings.soundEnabled !== false;
  felineAudio.setVolume(
    initialData.settings && initialData.settings.soundVolume !== undefined
      ? initialData.settings.soundVolume
      : 0.3
  );

  // Scale (logical kitten is 36x36)
  let scale = (initialData.settings && initialData.settings.scale) || 2.3;
  let catSize = { width: Math.round(36 * scale), height: Math.round(36 * scale) };

  // Initialize Systems
  const behaviour = new BehaviourEngine(initialData.settings);
  const movement = new MovementSystem(screenBounds, catSize);
  const physics = new PhysicsEngine({ throwMultiplier: (initialData.settings && initialData.settings.throwStrength) || 0.85 });
  const interaction = new InteractionController({ soundEnabled: !initialData.settings || initialData.settings.soundEnabled !== false });
  const animation = new AnimationController();
  const renderer = new PixelRenderer(canvas, { scale });

  // Load Sprite Manifest & Spritesheet
  const manifestUrl = '../../assets/mai/sprites/sprite_manifest.json';
  const spritesheetUrl = '../../assets/mai/sprites/spritesheet.png';

  const manifestResponse = await fetch(manifestUrl);
  const manifest = await manifestResponse.json();

  animation.setManifest(manifest);
  await renderer.loadSpritesheet(spritesheetUrl);

  console.log('MAI Kitten initialized with', Object.keys(manifest.animations).length, 'animations.');

  // Current cat state
  let isPaused = (initialData.settings && initialData.settings.paused) || false;

  // --- CONNECT INTERACTION CALLBACKS ---

  interaction.onHoverChange = (isOver) => {
    if (isOver) {
      document.body.classList.add('hover-cat');
      if (window.maiDesktop) {
        window.maiDesktop.setIgnoreMouseEvents(false);
      }
    } else {
      document.body.classList.remove('hover-cat');
      if (!interaction.isCarrying && window.maiDesktop) {
        window.maiDesktop.setIgnoreMouseEvents(true, true);
      }
    }
  };

  interaction.onPet = ({ isNearHead, consecutivePets }) => {
    felineAudio.playPurr(1.8);
    if (consecutivePets % 3 === 0) {
      felineAudio.playGentleChirp();
    }

    // Register the pet with the behaviour engine: this drives the escalation
    // (BEING_PETTED -> DEEPLY_RELAXED after 5+ pets) and raises affection.
    behaviour.registerPet(consecutivePets);

    // Spawn tiny heart particles that drift along with wherever she is moving
    renderer.addAffectionParticle(movement.x, movement.y, { x: movement.vx, y: movement.vy });
  };

  interaction.onPickup = (startX, startY) => {
    document.body.classList.remove('hover-cat');
    document.body.classList.add('carrying-cat');

    if (window.maiDesktop) {
      window.maiDesktop.setIgnoreMouseEvents(false);
    }

    physics.stop();
    behaviour.setInteractionState('BEING_CARRIED', {
      facing: behaviour.facing
    });
  };

  interaction.onThrow = (releaseX, releaseY, vx, vy) => {
    document.body.classList.remove('carrying-cat');

    const throwSpeed = Math.hypot(vx, vy);

    if (throwSpeed > 80) {
      // Meaningful throw velocity: launch into 2D physics flight
      const facing = vx >= 0 ? 'right' : 'left';
      behaviour.setInteractionState('BEING_THROWN', { facing });

      physics.launch(releaseX, releaseY, vx, vy, (landX, landY) => {
        onCatLanded(landX, landY);
      });
    } else {
      // Soft release without throw
      movement.setPosition(releaseX, releaseY);
      behaviour.transitionTo('SITTING', 2500, 'gentle_release');
      behaviour.releaseInteraction();

      const bounds = getCatBounds();
      interaction.handlePointerMove(interaction.currentCursorPos.x, interaction.currentCursorPos.y, bounds);
    }
  };

  function onCatLanded(landX, landY) {
    movement.setPosition(landX, landY);
    behaviour.setInteractionState('LANDING', {
      duration: 700,
      facing: behaviour.facing
    });

    setTimeout(() => {
      behaviour.releaseInteraction();
      const bounds = getCatBounds();
      interaction.handlePointerMove(interaction.currentCursorPos.x, interaction.currentCursorPos.y, bounds);
    }, 700);
  }

  function getCatBounds() {
    return {
      x: movement.x,
      y: movement.y,
      width: catSize.width,
      height: catSize.height
    };
  }

  // --- WINDOW EVENT LISTENERS ---

  window.addEventListener('pointermove', (e) => {
    const bounds = getCatBounds();
    interaction.handlePointerMove(e.clientX, e.clientY, bounds);
    // Holding or dragging her: stay on the fast path so the carried sprite
    // tracks the cursor without up to one idle tick (100ms) of lag.
    if (interaction.isCarrying || interaction.isMouseDown) boostToFast();
  });

  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const bounds = getCatBounds();
    if (interaction.handlePointerDown(e.clientX, e.clientY, bounds)) {
      felineAudio.playClick(); // tiny "mip" the moment you press on her
      boostToFast();           // pickup/hold must feel immediate
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (e.button !== 0) return;
    const bounds = getCatBounds();
    interaction.handlePointerUp(e.clientX, e.clientY, bounds);
    boostToFast();             // a fresh throw (physics flight) starts now
  });

  window.addEventListener('resize', () => {
    screenBounds.width = window.innerWidth;
    screenBounds.height = window.innerHeight;
    canvas.width = screenBounds.width;
    canvas.height = screenBounds.height;
    movement.setBounds(screenBounds);
    renderer.resize(screenBounds.width, screenBounds.height);
  });

  // --- IPC SETTINGS LISTENERS ---

  if (window.maiDesktop) {
    window.maiDesktop.onSettingsUpdate((newSettings) => {
      if (newSettings.scale !== undefined && newSettings.scale !== scale) {
        scale = newSettings.scale;
        catSize = { width: Math.round(36 * scale), height: Math.round(36 * scale) };
        movement.setCatSize(catSize);
        renderer.setScale(scale);
      }
      if (newSettings.soundEnabled !== undefined) {
        felineAudio.enabled = newSettings.soundEnabled;
      }
      if (newSettings.soundVolume !== undefined) {
        felineAudio.setVolume(newSettings.soundVolume);
      }
      if (newSettings.paused !== undefined) {
        isPaused = newSettings.paused;
      }
    });

    window.maiDesktop.onResetPosition(() => {
      physics.stop();
      movement.setPosition((screenBounds.width - catSize.width) / 2, screenBounds.height - catSize.height);
      behaviour.transitionTo('IDLE', 3000);
      behaviour.releaseInteraction();
    });

    if (window.maiDesktop.onRestarting) {
      window.maiDesktop.onRestarting(({ build, count }) => {
        const action = build ? '🛠 rebuilding sprites & restarting' : '↻ restarting with changes';
        showReloadToast(`${action} <span class="accent">#${count}</span>`, 5000);
      });
    }
  }

  // --- ACTION SOUND DISPATCH ---
  // A cue whenever she changes what she is doing, plus soft footsteps while
  // she is actually travelling. Every cue is rate-limited inside FelineAudio.
  let lastSoundState = null;

  function dispatchActionSounds() {
    const state = behaviour.currentState;

    if (state !== lastSoundState) {
      lastSoundState = state;
      const cue = FelineAudio.ENTER_SOUNDS[state];
      if (cue && typeof felineAudio[cue] === 'function') felineAudio[cue]();
    }

    const stepCue = FelineAudio.STEP_SOUNDS[state];
    if (stepCue && typeof felineAudio[stepCue] === 'function' &&
        Math.abs(movement.vx) + Math.abs(movement.vy) > 1) {
      felineAudio[stepCue]();
    }
  }

  // --- MAIN ANIMATION & UPDATE LOOP ---
  // Adaptive scheduling (see MEMORY_OPTIMISATION.md §4 P1b):
  //   fast — requestAnimationFrame at full rate, but only while something
  //          genuinely needs it (physics flight, carrying, walking velocity,
  //          heart particles, sub-200ms animation clips).
  //   idle — a 10 Hz timer keeps behaviour/animation clocks running while she
  //          sits or sleeps; the renderer only repaints when the picture
  //          actually changes (PixelRenderer render-on-change).
  // An idle or sleeping MAI therefore stops burning a core, without changing
  // a single behaviour, duration or animation.

  let lastTime = performance.now();
  let schedMode = 'fast';      // 'fast' | 'idle'
  let idleTimer = null;
  const IDLE_TICK_MS = 100;    // idle wake-up granularity (behaviour accuracy ≤100ms)

  function scheduleNext(active) {
    if (active) {
      schedMode = 'fast';
      requestAnimationFrame(tick);
    } else {
      schedMode = 'idle';
      idleTimer = setTimeout(() => {
        idleTimer = null;
        tick(performance.now());
      }, IDLE_TICK_MS);
    }
  }

  // Pointer input happens OUTSIDE the loop, so boost immediately: dragging or
  // holding her must never wait up to 100ms for the next idle tick.
  function boostToFast() {
    if (schedMode === 'idle') {
      if (idleTimer !== null) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      schedMode = 'fast';
      requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    // 250ms clamp: guards against stalls (suspend/debugger) while letting the
    // 100ms idle ticks keep exact wall-clock behaviour timing (100ms would
    // systematically slow every state duration down at idle rate).
    const deltaMs = Math.min(250, now - lastTime);
    const deltaSec = deltaMs / 1000;
    lastTime = now;

    if (!isPaused) {
      if (physics.isActive) {
        const physResult = physics.update(deltaSec, screenBounds, catSize);
        if (physResult) {
          movement.setPosition(physResult.x, physResult.y);
          if (Math.abs(physResult.vx) > 30) {
            behaviour.facing = physResult.vx >= 0 ? 'right' : 'left';
          }
        }
      } else if (interaction.isCarrying) {
        const bounds = getCatBounds();
        const carriedPos = interaction.updateCarried(deltaSec, bounds);
        if (carriedPos) {
          movement.setPosition(carriedPos.x, carriedPos.y);
          if (interaction.carriedVelocity.x > 30) behaviour.facing = 'right';
          else if (interaction.carriedVelocity.x < -30) behaviour.facing = 'left';
        }
      } else {
        const env = {
          x: movement.x,
          y: movement.y,
          currentEdge: movement.currentEdge,
          cursorPos: interaction.currentCursorPos,
          catSize
        };

        const bState = behaviour.update(deltaMs, env);
        movement.update(deltaSec, bState);

        // Keep the sprite oriented the way she is actually travelling: her
        // nose (and legs) always point along the edge she is moving on, so
        // she never moonwalks up a wall or slides backwards along a border.
        const travelFacing = MovementSystem.facingForTravel(
          movement.currentEdge, movement.vx, movement.vy
        );
        if (travelFacing) behaviour.facing = travelFacing;
      }

      dispatchActionSounds();
    }

    const currentBState = {
      state: behaviour.currentState,
      facing: behaviour.facing,
      intent: behaviour.intent
    };

    const animResult = animation.update(deltaMs, currentBState);

    // Her legs stick to whatever edge she is standing on: 0° on the floor,
    // ±90° on the walls, 180° on the ceiling. Upright while thrown, carried
    // or mid-flight (physics owns the pose then).
    const rotation = (physics.isActive || interaction.isCarrying)
      ? 0
      : MovementSystem.rotationForEdge(movement.currentEdge);

    renderer.render(movement.x, movement.y, animResult.frameData, deltaSec, rotation);

    // Decide how urgently the next tick is needed. Fast whenever motion,
    // flight, carrying, hearts or a quick clip (<200ms: run, jump, landing,
    // petted, scratch…) are on screen; otherwise drop to the idle timer.
    const clipMs = animation.getClipFrameDuration(animation.currentClip);
    const active = !isPaused && (
      physics.isActive ||
      interaction.isCarrying ||
      movement.vx !== 0 ||
      movement.vy !== 0 ||
      renderer.particles.length > 0 ||
      clipMs < 200
    );
    scheduleNext(active);
  }

  requestAnimationFrame(tick);
}

window.addEventListener('DOMContentLoaded', startApp);
