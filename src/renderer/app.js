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
  const mobile = window.MaiPhone;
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

  if(mobile) initialData=JSON.parse(mobile.initial());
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
  canvas.width = mobile ? window.innerWidth : screenBounds.width;
  canvas.height = mobile ? window.innerHeight : screenBounds.height;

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

  const keepsake=new Keepsake();
  const life=behaviour.life=new Companion(behaviour,movement,initialData.memory,
    memory=>mobile ? mobile.save(JSON.stringify(memory)) : window.maiDesktop?.saveMemory(memory));
  window.receiveMai=raw=>{
    const incoming=Companion.memory(raw);
    if(incoming.id!==life.mem.id) return;
    const newer=incoming.touched>life.mem.touched;
    for(const key of ['spots','toys','hours']) incoming[key]=incoming[key].map((v,i)=>Math.max(v,life.mem[key][i]));
    const diary=new Map();
    for(const e of [...life.mem.diary,...incoming.diary]) diary.set(e.time+e.event,e);
    life.mem.diary=[...diary.values()].sort((a,b)=>a.time-b.time).slice(-128);
    for(const key of ['spots','toys','hours','comfort','play','familiarity','touched'])
      life.mem[key]=Array.isArray(incoming[key])?incoming[key]:Math.max(incoming[key],life.mem[key]);
    if(newer) {
      behaviour.affection=incoming.affection;
      behaviour.curiosity=incoming.curiosity;
      behaviour.energy=incoming.energy;
    }
  };
  window.maiDesktop?.onMemory?.(window.receiveMai);
  let presence=null, lastReport=0, locallyBusyUntil=0;
  const report=(claim=false)=>{
    const b=behaviour;
    const data={epoch:presence?.epoch,claim,frame:{
      state:b.currentState,intent:b.intent,facing:b.facing,elapsed:b.stateTimer,
      duration:Number.isFinite(b.stateDuration)?b.stateDuration:null,
      energy:b.energy,affection:b.affection,curiosity:b.curiosity
    }};
    if(mobile)mobile.pose?.(JSON.stringify(data));
    else window.maiDesktop?.reportPose?.(data);
  };
  function takeFocus(){
    locallyBusyUntil=Date.now()+2200;
    report(true);
  }
  document.body.style.transition='opacity 350ms ease, transform 350ms ease';
  window.receivePresence=next=>{
    if(!next)return;
    const old=presence;
    presence=next;
    if(!old||old.visible!==next.visible) {
      document.body.style.opacity=next.visible?'1':'0';
      const edge=movement.currentEdge;
      const slide=edge==='bottom'?'0,24px':edge==='top'?'0,-24px':edge==='right'?'24px,0':'-24px,0';
      document.body.style.transform=next.visible?'none':'translate('+slide+')';
      if(!next.visible) {
        window.maiDesktop?.setIgnoreMouseEvents(true,true);
        interaction.isPointerOver=false;
        life.afterPet=0;
      }
    }
    const f=next.frame;
    const arriving=next.lead && old && !old.lead;
    if(f && (!next.lead||arriving) && Date.now()>locallyBusyUntil &&
       !interaction.isCarrying && !physics.isActive && !interaction.isMouseDown) {
      behaviour.isLockedByInteraction=false;
      behaviour.energy=f.energy;
      behaviour.affection=f.affection;
      behaviour.curiosity=f.curiosity;
      behaviour.facing=f.facing;
      // Never import another device's trip target or drag/physics lock.
      const held=f.state==='BEING_PETTED'||f.state==='DEEPLY_RELAXED';
      if(held && arriving)behaviour.setInteractionState(f.state,{duration:f.duration||1800});
      else behaviour.transitionTo(f.state,f.duration||Infinity,f.intent==='return_to_edge'?null:f.intent);
      behaviour.stateTimer=Math.min(f.elapsed,behaviour.stateDuration);
      if(arriving){
        life.reunion=false;
        life.nextLook=Date.now()+6000;
        if(!f.duration && f.state==='WALKING')behaviour.stateDuration=behaviour.stateTimer+1800;
        lastInputAt=performance.now()-(['DOZING','NAPPING','SLEEPING'].includes(f.state)?22000:0);
      }
    }
  };
  window.checkpointMai=()=>life.snapshot(Date.now());
  life.automatic=initialData.automatic!==false;
  life.diaryEnabled=initialData.settings.diary!==false;
  let normalVolume=felineAudio.volume;
  let nightMode=false;
  let lastCheckpoint=Date.now();
  window.addEventListener('beforeunload',()=>life.snapshot(Date.now()));

  // Load Sprite Manifest & Spritesheet
  const manifestUrl = '../../assets/mai/sprites/sprite_manifest.json';
  const spritesheetUrl = '../../assets/mai/sprites/spritesheet.png';

  const manifest = window.maiAssets?.manifest || await (await fetch(manifestUrl)).json();

  animation.setManifest(manifest);
  await renderer.loadSpritesheet(window.maiAssets?.image || spritesheetUrl);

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
    life.pet(Date.now(),consecutivePets);
    takeFocus();
    felineAudio.playPurr(1.8);
    if (consecutivePets % 3 === 0) {
      felineAudio.playGentleChirp();
    }

    // Register the pet with the behaviour engine: this drives the escalation
    // (BEING_PETTED -> DEEPLY_RELAXED after 5+ pets) and raises affection.
    behaviour.registerPet(consecutivePets);
    life.snapshot(Date.now());

    // Spawn tiny heart particles that drift along with wherever she is moving
    renderer.addAffectionParticle(mobile?0:movement.x, mobile?0:movement.y, { x: movement.vx, y: movement.vy });
  };

  interaction.onPickup = (startX, startY) => {
    document.body.classList.remove('hover-cat');
    document.body.classList.add('carrying-cat');

    if (window.maiDesktop) {
      window.maiDesktop.setIgnoreMouseEvents(false);
    }

    takeFocus();
    if(life.carry(Date.now())) felineAudio.playGentleChirp();
    physics.stop();
    behaviour.setInteractionState('BEING_CARRIED', {
      facing: behaviour.facing
    });
  };

  interaction.onThrow = (releaseX, releaseY, vx, vy) => {
    document.body.classList.remove('carrying-cat');

    life.dropped=true;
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
      behaviour.releaseInteraction();

      const bounds = getCatBounds();
      interaction.handlePointerMove(interaction.currentCursorPos.x, interaction.currentCursorPos.y, bounds);
    }
  };

  function onCatLanded(landX, landY) {
    movement.setPosition(landX, landY);
    behaviour.setInteractionState('LANDING', {
      duration: 360,
      facing: behaviour.facing
    });

    setTimeout(() => {
      if (behaviour.currentState !== 'LANDING') return;
      behaviour.releaseInteraction();
      const bounds = getCatBounds();
      interaction.handlePointerMove(interaction.currentCursorPos.x, interaction.currentCursorPos.y, bounds);
    }, 360);
  }

  function getCatBounds() {
    return {
      x: movement.x,
      y: movement.y,
      width: catSize.width,
      height: catSize.height
    };
  }

  // Forwarded mouse events can repeat the same coordinates when MAI
  // crosses a stationary pointer. Only actual motion resets the quiet time.
  let lastInputAt = performance.now();
  window.maiDesktop?.onPresence?.(window.receivePresence);
  window.receivePresence(initialData.presence);
  let screenX = NaN, screenY = NaN;
  function noteMotion(e) {
    if (screenX !== e.screenX || screenY !== e.screenY) {
      screenX = e.screenX;
      screenY = e.screenY;
      lastInputAt = performance.now();
    }
  }
  window.addEventListener('mousemove', noteMotion);

  // --- WINDOW EVENT LISTENERS ---

  let stroke=0,strokeTime=0,lastStroke=0,px=0,py=0;
  window.addEventListener('pointermove', (e) => {
    if(presence && !presence.visible)return;
    noteMotion(e);
    const bounds = getCatBounds();
    interaction.handlePointerMove(e.clientX, e.clientY, bounds);
    const dt=e.timeStamp-strokeTime;
    const distance=Math.hypot(e.clientX-px,e.clientY-py);
    px=e.clientX;
    py=e.clientY;
    strokeTime=e.timeStamp;
    if(!isPaused && (!behaviour.isLockedByInteraction || behaviour.currentState==='BEING_PETTED') && !interaction.isMouseDown && !interaction.isCarrying && !physics.isActive && dt>0 && dt<180) {
      const r=catSize.width/2;
      const x=px-bounds.x-r,y=py-bounds.y-r;
      const angle=MovementSystem.rotationForEdge(movement.currentEdge);
      const localY=y*Math.cos(angle)-x*Math.sin(angle);
      if(distance/dt>1.1 && Math.hypot(x,y)<r*6) life.fastUntil=Date.now()+450;
      if(interaction.isPointerOver && localY>-r*0.6 && localY<r*0.5 && distance/dt<0.65) {
        stroke+=distance;
        if(stroke>r*0.7 && e.timeStamp-lastStroke>650) {
          interaction.triggerPetting(px,py,bounds);
          stroke=0;
          lastStroke=e.timeStamp;
        }
      } else stroke=0;
    } else stroke=0;
    // Holding or dragging her: stay on the fast path so the carried sprite
    // tracks the cursor without up to one idle tick (100ms) of lag.
    if (interaction.isCarrying || interaction.isMouseDown) boostToFast();
  });

  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    lastInputAt = performance.now();
    const bounds = getCatBounds();
    if(presence && !presence.visible)return;
    if (interaction.handlePointerDown(e.clientX, e.clientY, bounds)) {
      felineAudio.playClick(); // tiny "mip" the moment you press on her
      boostToFast();           // pickup/hold must feel immediate
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (e.button !== 0) return;
    lastInputAt = performance.now();
    const bounds = getCatBounds();
    interaction.handlePointerUp(e.clientX, e.clientY, bounds);
    boostToFast();             // a fresh throw (physics flight) starts now
  });

  window.addEventListener('resize', () => {
    if(mobile) {
      const bounds=JSON.parse(mobile.initial()).bounds;
      Object.assign(screenBounds,bounds);
      movement.setBounds(screenBounds);
      renderer.resize(window.innerWidth,window.innerHeight);
      return;
    }
    screenBounds.width = window.innerWidth;
    screenBounds.height = window.innerHeight;
    canvas.width = screenBounds.width;
    canvas.height = screenBounds.height;
    movement.setBounds(screenBounds);
    renderer.resize(screenBounds.width, screenBounds.height);
  });

  // --- IPC SETTINGS LISTENERS ---

  if (window.maiDesktop) {
    window.maiDesktop.onLifeCommand(action=>{
      if(action==='save') return life.snapshot(Date.now());
      if(action==='automatic'||action==='manual') {
        life.automatic=action==='automatic';
        return;
      }
      if(action!=='active' && action!=='diary' && action!=='private') lastInputAt=performance.now();
      life.command(action,Date.now());
    });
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
        normalVolume=newSettings.soundVolume;
        felineAudio.setVolume(normalVolume*(nightMode?0.35:1));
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
        life.snapshot(Date.now());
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
      const quietLook=behaviour.intent==='eye_contact'||behaviour.intent==='thank_you';
      if (!quietLook && cue && typeof felineAudio[cue] === 'function') felineAudio[cue]();
    }

    const stepCue = FelineAudio.STEP_SOUNDS[state];
    if (animation.pawContact && stepCue && typeof felineAudio[stepCue] === 'function' &&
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

    const wall=Date.now();
    if(presence && !presence.visible && !interaction.isCarrying && !physics.isActive) {
      scheduleNext(false);
      return;
    }
    const following=presence && !presence.lead && wall>locallyBusyUntil;
    if(!isPaused && !following && wall-lastReport>=600){
      lastReport=wall;
      if(presence || mobile || window.maiDesktop?.reportPose)report();
    }
    if(!isPaused && !following && wall-lastCheckpoint>=1000) {
      lastCheckpoint=wall;
      life.clock(wall);
      if(nightMode!==life.night) {
        nightMode=life.night;
        felineAudio.setVolume(normalVolume*(nightMode?0.35:1));
      }
      if(wall>=life.nextSave && behaviour.currentState==='NAPPING') {
        life.nextSave=wall+60000;
        life.snapshot(wall);
      }
      if(now-lastInputAt>300000) life.reunion=true;
    }
    if(!isPaused && life.afterPet && wall>=life.afterPet) {
      life.afterPet=0;
      felineAudio.playPurr(1.5);
    }
    let travelPixels = 0;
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
          cursorIdleMs: interaction.isMouseDown || wall<life.busyUntil ? 0 : Math.max(0, now - lastInputAt),
          catSize
        };

        if(following)behaviour.stateTimer=Math.min(behaviour.stateDuration,behaviour.stateTimer+deltaMs);
        const bState = following?behaviour.getStatePayload(env):behaviour.update(deltaMs, env);
        const prevX = movement.x, prevY = movement.y;
        movement.update(deltaSec, bState);
        travelPixels = (Math.abs(movement.x-prevX) + Math.abs(movement.y-prevY)) * 36 / catSize.width;

        // Keep the sprite oriented the way she is actually travelling: her
        // nose (and legs) always point along the edge she is moving on, so
        // she never moonwalks up a wall or slides backwards along a border.
        const travelFacing = MovementSystem.facingForTravel(
          movement.currentEdge, movement.vx, movement.vy
        );
        if (travelFacing) behaviour.facing = travelFacing;
      }
    }

    const currentBState = {
      state: behaviour.currentState,
      facing: behaviour.facing,
      shouldBlink: behaviour.shouldBlink,
      travelPixels,
      stateProgress: behaviour.stateTimer / Math.max(1, behaviour.stateDuration),
      intent: behaviour.intent
    };

    if(!isPaused) life.animate(currentBState,wall);
    const animResult = animation.update(isPaused ? 0 : deltaMs, currentBState);
    if (!isPaused && !following) dispatchActionSounds();

    // Rotate the local path and paw clearance with the edge: 0° on the floor,
    // ±90° on the walls, 180° on the ceiling. Upright while thrown, carried
    // or mid-flight (physics owns the pose then).
    const rotation = (physics.isActive || interaction.isCarrying)
      ? 0
      : MovementSystem.rotationForEdge(movement.currentEdge);

    if(life.item && behaviour.intent!=='object') life.item=null;
    if(!isPaused) keepsake.render(life.item,movement,behaviour.facing,rotation,wall);
    if(mobile) mobile.move(Math.round(movement.x),Math.round(movement.y));
    renderer.render(mobile?0:movement.x, mobile?0:movement.y, animResult.frameData, deltaSec, rotation);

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

  if(mobile) {
    window.maiTouch=(type,x,y)=>window.dispatchEvent(new PointerEvent(type,{clientX:x,clientY:y,screenX:x,screenY:y,button:0}));
    window.maiAction=action=>{
      lastInputAt=performance.now();
      takeFocus();
      life.command(action,Date.now());
    };
    mobile.ready();
  }
  requestAnimationFrame(tick);
}

window.addEventListener('DOMContentLoaded', startApp);
