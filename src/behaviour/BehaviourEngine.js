/**
 * MAI Behaviour Engine  v2 — Phase 5 Polish
 * Autonomous decision-making system using a weighted finite-state machine.
 * New in v2:
 *   - Mid-walk random stop chance (feels natural)
 *   - Spontaneous blink triggers exposed via `shouldBlink`
 *   - TAIL_CHASING playful action
 *   - Natural jitter on state durations (±20%)
 *   - Richer petting escalation: DEEPLY_RELAXED after 5+ pets
 *   - Internal energy / mood rhythms influence decisions
 *   - Cursor-aware WATCHING: exposes `watchingCursorAngle`
 */

class BehaviourEngine {
  constructor(config = {}) {
    this.config = Object.assign({
      edgeActivityWeight:      75,
      centerExplorationWeight: 15,
      playfulWeight:           10,
      cursorSleepMs:          20000,
      actionFrequency:         1.0,
      enableSound:             false
    }, config);

    // Current State
    this.currentState  = 'IDLE';
    this.facing        = 'right';
    this.stateTimer    = 0;
    this.stateDuration = 4000;
    this.intent        = null;

    // Feline internal rhythms  (0–100)
    this.energy    = 80;
    this.affection = 50;
    this.curiosity = 60;

    // Priority lock
    this.isLockedByInteraction = false;

    // --- New v2 state ---
    this.shouldBlink           = false;   // Set true briefly to trigger blink frame
    this.blinkTimer            = 0;
    this.blinkInterval         = 3500 + Math.random() * 4000;
    this.blinkDuration         = 120;     // ms eyes stay closed
    this.isBlinking            = false;

    this.midWalkStopChance     = 0.00015; // per-ms chance to stop mid walk (kept low so she actually covers ground)
    this.consecutivePets       = 0;
    this.deepRelaxedThreshold  = 5;      // pets needed for deeply relaxed

    this.watchingCursorAngle   = 0;      // radians, updated when WATCHING
    this.lastCursorX = NaN;
    this.lastCursorY = NaN;
    this.attentionCooldown = 0;
    this.huntCooldown = 0;
    this.attentionEdge = null;
  }

  // ----------------------------------------------------------------
  // Public API
  // ----------------------------------------------------------------

  setInteractionState(stateName, metadata = {}) {
    this.currentState          = stateName;
    this.isLockedByInteraction = [
      'BEING_PICKED_UP', 'BEING_CARRIED', 'BEING_THROWN',
      'FALLING', 'LANDING', 'BEING_PETTED', 'DEEPLY_RELAXED'
    ].includes(stateName);
    this.stateTimer            = 0;
    if (metadata.duration) this.stateDuration = metadata.duration;
    if (metadata.facing)   this.facing        = metadata.facing;
    this.intent = metadata.intent || null;
  }

  /**
   * Register a petting event.  Returns the new consecutive count.
   */
  registerPet(consecutiveCount) {
    this.consecutivePets = consecutiveCount;
    this.affection       = Math.min(100, this.affection + 8);

    if (consecutiveCount >= this.deepRelaxedThreshold) {
      this.setInteractionState('DEEPLY_RELAXED', {
        duration: 4000 + Math.random() * 3000,
        intent:   'bliss'
      });
    } else {
      this.setInteractionState('BEING_PETTED', {
        duration: 1600,
        facing:   this.facing
      });
    }
    return consecutiveCount;
  }

  releaseInteraction() {
    this.isLockedByInteraction = false;
    this.stateTimer            = 0;
    this.consecutivePets       = 0;
    this.transitionTo('SITTING', 2500 + Math.random() * 2000, 'recovering');
  }

  /**
   * Main update tick.
   * @param {number} deltaMs
   * @param {object} environment  — { x, y, currentEdge, cursorPos }
   */
  update(deltaMs, environment = {}) {
    this.stateTimer += deltaMs;

    // Account for time while it elapses, before transitionTo resets the clock.
    const active = this.currentState === 'RUNNING' || this.currentState === 'PLAYING';
    const resting = this.currentState === 'NAPPING' || this.currentState === 'SITTING' || this.currentState === 'IDLE';
    const rate = active ? -0.003 : resting ? 0.002 : -0.00055;
    this.energy = Math.max(0, Math.min(100, this.energy + deltaMs * rate));
    this.huntCooldown = Math.max(0, this.huntCooldown - deltaMs);
    this.attentionCooldown = Math.max(0, this.attentionCooldown - deltaMs);
    const cursor = environment.cursorPos;
    let moved = false;
    if (cursor) {
      moved = Math.abs(cursor.x - this.lastCursorX) + Math.abs(cursor.y - this.lastCursorY) >= 2;
      this.lastCursorX = cursor.x;
      this.lastCursorY = cursor.y;
    }

    // ── Blink ticker (always runs except when interaction-locked) ──
    this._updateBlink(deltaMs);

    // ── If locked by user interaction, hold state ──
    if (this.isLockedByInteraction) {
      // Affection states are time-boxed: release them when their duration is
      // up so autonomous life resumes. (Otherwise the cat stayed 'BEING_PETTED'
      // forever after a single pet and never moved again.)
      const isTimedAffectionLock =
        this.currentState === 'BEING_PETTED' ||
        this.currentState === 'DEEPLY_RELAXED';

      if (isTimedAffectionLock && this.stateTimer >= this.stateDuration) {
        this.releaseInteraction();
      } else {
        return this.getStatePayload(environment);
      }
    }

    // Only the user or flight physics can take MAI away from the border.
    if (environment.currentEdge === null) {
      if (this.intent !== 'return_to_edge') {
        this.transitionTo('WALKING', Infinity, 'return_to_edge');
      }
      return this.getStatePayload(environment);
    }
    if (this.intent === 'return_to_edge') {
      this.transitionTo('SITTING', 1400, 'settled');
    }

    // Pointer locks and nearest-edge recovery take precedence over sleep.
    if (this._quietTime(environment.cursorIdleMs)) return this.getStatePayload(environment);

    if (this.life && this.life.tick(environment, Date.now())) return this.getStatePayload(environment);

    if (cursor && environment.currentEdge && environment.catSize &&
        this._noticeCursor(environment, moved)) {
      return this.getStatePayload(environment);
    }

    // ── Mid-walk spontaneous pause ──
    if (this.currentState === 'WALKING' && this.stateTimer > 900 &&
        this.intent !== 'slow_down' && Math.random() < this.midWalkStopChance * deltaMs) {
      if (this.energy > 40 && !this.huntCooldown && Math.random() < 0.45) {
        this.transitionTo('STALKING', 1440, 'tiny_speck');
        return this.getStatePayload(environment);
      }
      this.transitionTo('LOOKING_AROUND', 700 + Math.random() * 800, 'mid_walk_pause');
      return this.getStatePayload(environment);
    }

    // ── State duration elapsed → decide next ──
    if (this.stateTimer >= this.stateDuration) {
      this.decideNextState(environment, deltaMs);
    }

    // ── WATCHING: orient toward cursor ──
    if (this.currentState === 'WATCHING') {
      this._updateCursorWatch(environment);
    }

    return this.getStatePayload(environment);
  }

  // ----------------------------------------------------------------
  // Sleep follows actual input time, independent of the idle render cadence.
  // A partially completed descent can reverse without snapping to a new pose.
  _quietTime(idleMs) {
    const quiet = idleMs >= this.config.cursorSleepMs;
    const state = this.currentState;
    if (state === 'WAKING') {
      if (this.stateTimer >= this.stateDuration) {
        this.attentionCooldown = 1200;
        this.transitionTo('SITTING', 1600, 'just_awake');
      }
      return true;
    }
    if (state === 'DOZING' || state === 'NAPPING') {
      if (!quiet) {
        const depth = state === 'NAPPING' ? 1 : Math.min(1, this.stateTimer / this.stateDuration);
        this.transitionTo('WAKING', 5000, 'lift_head');
        this.stateTimer = (1 - depth) * this.stateDuration;
      } else if (state === 'DOZING' && this.stateTimer >= this.stateDuration) {
        this.transitionTo('NAPPING', Infinity, 'quiet_loaf');
      }
      return true;
    }
    if (!quiet) return false;
    // Finish a leap or settle after the user releases MAI first.
    if (state === 'JUMPING' && this.stateTimer < this.stateDuration) return false;
    if (state === 'SLEEPING') {
      this.facing = this.intent === 'curl' ? 'right' : 'left';
      this.transitionTo('NAPPING', Infinity, this.intent);
    } else if (state === 'RUNNING' || state === 'JUMPING') {
      this.transitionTo('WALKING', 1000, 'wind_down');
    } else if (this.intent !== 'wind_down' || this.stateTimer >= this.stateDuration) {
      this.transitionTo('DOZING', 6000, 'fold_paws');
    }
    return true;
  }

  // Decision tree
  // ----------------------------------------------------------------

  decideNextState(env, deltaMs = 16) {
    this.stateTimer = 0;

    if (this.currentState === 'STALKING') {
      this.huntCooldown = 45000;
      return this.transitionTo('RUNNING', 920, 'short_dash');
    }
    if (this.intent === 'short_dash') {
      return this.transitionTo('WALKING', 1050, 'slow_down');
    }
    if (this.intent === 'mid_walk_pause') {
      return this.transitionTo('WALKING', 2400 + Math.random()*2200, 'resume_patrol');
    }
    if (this.currentState === 'RUNNING' || this.currentState === 'JUMPING') {
      return this.transitionTo('WALKING', 1600 + Math.random()*1300, 'slow_down');
    }
    if (this.currentState === 'PLAYING') {
      return this.transitionTo('GROOMING', 2240, 'wash_after_play');
    }
    if (this.currentState === 'GROOMING' && this.energy < 35) {
      return this.transitionTo('SLEEPING', 8000, 'curl');
    }

    // ── Wake-up sequence ──
    if (this.currentState === 'SLEEPING') {
      this.energy = Math.min(100, this.energy + 30);
      const wakeRoll = Math.random();
      if (wakeRoll < 0.58) {
        return this.transitionTo('STRETCHING', this._jitter(2500 + Math.random() * 1500), 'wake_up_stretch');
      }
      if (wakeRoll < 0.82) {
        // A big sleepy yawn before she decides what to do next
        return this.transitionTo('YAWN', this._jitter(2000 + Math.random() * 900), 'wake_up_yawn');
      }
    }

    if (this.currentState === 'STRETCHING') {
      // After a stretch she often walks straight off; sometimes grooms or sits
      const roll = Math.random();
      if (roll < 0.35) {
        return this.transitionTo('GROOMING', this._jitter(3000 + Math.random() * 2000), 'post_stretch_groom');
      }
      if (roll < 0.65) {
        return this.transitionTo('SITTING', this._jitter(2500 + Math.random() * 2000), 'post_stretch_sit');
      }
      return this.transitionTo('WALKING', this._jitter(4000 + Math.random() * 4000), 'post_stretch_walk');
    }

    if (this.currentState === 'DEEPLY_RELAXED') {
      return this.transitionTo('SLEEPING', this._jitter(6000 + Math.random() * 8000), 'blissful_nap');
    }

    const totalWeight = this.config.edgeActivityWeight +
                        this.config.centerExplorationWeight +
                        this.config.playfulWeight;
    const roll        = Math.random() * totalWeight;

    if (roll < this.config.playfulWeight) {
      this.pickPlayfulAction(env);
    } else if (roll < this.config.playfulWeight + this.config.centerExplorationWeight) {
      this.pickExplorationAction(env);
    } else {
      this.pickEdgeAction(env);
    }
  }

  pickPlayfulAction(env) {
    const hasEnergy = this.energy > 25;
    const actions = hasEnergy
      ? [
          { state: 'PLAYING',       duration: 2500 + Math.random() * 1500, intent: 'pounce_or_bat' },
          { state: 'RUNNING',       duration: 2000 + Math.random() * 1500, intent: 'zoomies' },
          { state: 'WATCHING',      duration: 3000 + Math.random() * 2000, intent: 'stalk_cursor' },
          { state: 'JUMPING',       duration: 640,                          intent: 'playful_leap' },
          { state: 'TAIL_CHASING',  duration: 2500 + Math.random() * 1500, intent: 'spin_chase' }
        ]
      : [
          { state: 'WATCHING',      duration: 3000,                         intent: 'stalk_cursor' },
          { state: 'SITTING',       duration: 3000 + Math.random() * 2000, intent: 'tired_sit' }
        ];

    const choice = actions[Math.floor(Math.random() * actions.length)];
    if (choice.state === 'RUNNING' && !this.huntCooldown) {
      return this.transitionTo('STALKING', 1440, 'tiny_speck');
    }
    this.transitionTo(choice.state, this._jitter(choice.duration), choice.intent);
  }

  pickExplorationAction(env) {
    if (env.currentEdge === null) {
      return this.transitionTo('WALKING', Infinity, 'return_to_edge');
    }
    const roll = Math.random();
    if (roll < 0.60) this.transitionTo('EXPLORING', this._jitter(4500 + Math.random() * 3500), 'perimeter');
    else if (roll < 0.85) this.transitionTo('WALKING', this._jitter(4000 + Math.random() * 3000), 'patrol_edge');
    else this.transitionTo('PLAYING', this._jitter(2500 + Math.random() * 1500), 'pounce_or_bat');
  }

  pickEdgeAction(env) {
    const onVerticalEdge = env.currentEdge === 'left' || env.currentEdge === 'right';

    // ── Low stamina: a short rest burst instead of the full action set ──
    if (this.energy < 25) {
      const rest = [
        { state: 'SITTING',         duration: 2500 + Math.random() * 2500, intent: 'catch_breath' },
        { state: 'GROOMING',        duration: 3000 + Math.random() * 2000, intent: 'groom_fur' },
        { state: 'SLEEPING',        duration: 6000 + Math.random() * 6000, intent: Math.random() < 0.5 ? 'loaf' : 'curl' },
        { state: 'LOOKING_AROUND',  duration: 2500 + Math.random() * 1500, intent: 'scan_horizon' },
        { state: 'STRETCHING',      duration: 2500 + Math.random() * 1500, intent: 'stretch_out' },
        { state: 'YAWN',            duration: 2000 + Math.random() * 1000, intent: 'tired_yawn' }
      ];
      const choice = rest[Math.floor(Math.random() * rest.length)];
      return this.transitionTo(choice.state, this._jitter(choice.duration), choice.intent);
    }

    // ── Full action set: locomotion and feline actions, weighted ──
    const actions = [
      { state: 'WALKING',         weight: 28, duration: 4000 + Math.random() * 5000, intent: 'patrol_edge' },
      { state: 'SITTING',         weight: 12, duration: 2500 + Math.random() * 2500, intent: 'perch_edge' },
      { state: 'SLEEPING',        weight: 10, duration: 5000 + Math.random() * 7000, intent: Math.random() < 0.5 ? 'loaf' : 'curl' },
      { state: 'GROOMING',        weight: 9,  duration: 3000 + Math.random() * 2500, intent: 'groom_fur' },
      { state: 'LOOKING_AROUND',  weight: 7,  duration: 2000 + Math.random() * 2000, intent: 'scan_horizon' },
      { state: 'STRETCHING',      weight: 8,  duration: 2500 + Math.random() * 1500, intent: 'stretch_out' },
      { state: 'PLAYING',         weight: 6,  duration: 2500 + Math.random() * 1500, intent: 'pounce_or_bat' },
      { state: 'TAIL_CHASING',    weight: 6,  duration: 2500 + Math.random() * 1500, intent: 'spin_chase' },
      { state: 'JUMPING',         weight: 4,  duration: 640,                          intent: 'playful_leap' },
      { state: 'IDLE',            weight: 4,  duration: 1500 + Math.random() * 1500, intent: 'pause' }
    ];

    // Climbing and scratching only make sense while she is on a vertical border
    if (onVerticalEdge) {
      actions.push({
        state: 'CLIMBING',
        weight: 8,
        duration: 3500 + Math.random() * 3000,
        intent: Math.random() < 0.5 ? 'climb_up' : 'climb_down'
      });
      actions.push({
        state: 'SCRATCHING',
        weight: 5,
        duration: 2500 + Math.random() * 1500,
        intent: 'scratch_wall'
      });
    }

    const totalWeight = actions.reduce((sum, a) => sum + a.weight, 0);
    let roll = Math.random() * totalWeight;
    let chosen = actions[actions.length - 1];
    for (const action of actions) {
      roll -= action.weight;
      if (roll <= 0) { chosen = action; break; }
    }

    // Occasionally reverse direction so she patrols back and forth
    if (chosen.state === 'WALKING' && Math.random() < 0.3) {
      this.facing = this.facing === 'right' ? 'left' : 'right';
    }

    this.transitionTo(chosen.state, this._jitter(chosen.duration), chosen.intent);
  }

  transitionTo(stateName, durationMs, intent = null) {
    this.currentState  = stateName;
    this.stateDuration = durationMs;
    this.stateTimer    = 0;
    this.intent        = intent;
  }

  // ----------------------------------------------------------------
  // Internal helpers
  // ----------------------------------------------------------------

  /** Add ±20% random jitter to a duration so behaviour never feels robotic */
  _jitter(ms) {
    return ms * (0.82 + Math.random() * 0.36);
  }

  _updateBlink(deltaMs) {
    if (this.isBlinking) {
      this.blinkTimer += deltaMs;
      if (this.blinkTimer >= this.blinkDuration) {
        this.isBlinking    = false;
        this.shouldBlink   = false;
        this.blinkTimer    = 0;
        this.blinkInterval = 3000 + Math.random() * 5000;
      } else {
        this.shouldBlink = true;
      }
    } else {
      this.blinkTimer += deltaMs;
      if (this.blinkTimer >= this.blinkInterval) {
        this.isBlinking  = true;
        this.blinkTimer  = 0;
        this.shouldBlink = true;
      }
    }
  }

  // Project the pointer onto the local direction of travel. On the ceiling
  // and left wall the sprite's forward axis is reversed by the rotation.
  _alongEdge(env) {
    const edge = env.currentEdge;
    const x = env.cursorPos.x - env.x - env.catSize.width / 2;
    const y = env.cursorPos.y - env.y - env.catSize.height / 2;
    if (edge === 'top') return -x;
    if (edge === 'right') return -y;
    if (edge === 'left') return y;
    return x;
  }

  _noticeCursor(env, moved) {
    const size = env.catSize.width;
    const dx = env.cursorPos.x - env.x - size/2;
    const dy = env.cursorPos.y - env.y - size/2;
    const distance2 = dx*dx + dy*dy;
    const along = this._alongEdge(env);
    const across = Math.abs(env.currentEdge === 'left' || env.currentEdge === 'right' ? dx : dy);
    const tracking = this.intent === 'notice' || this.intent === 'approach';
    if (!tracking) {
      if (!moved || this.attentionCooldown || distance2 > 5*size*size ||
          (this.currentState !== 'WALKING' && this.currentState !== 'SITTING' &&
           this.currentState !== 'IDLE' && this.currentState !== 'EXPLORING')) return false;
      this.attentionCooldown = 9000;
      this.attentionEdge = env.currentEdge;
      this.transitionTo('WATCHING', 680, 'notice');
    }
    if (this.attentionEdge !== env.currentEdge || distance2 > 8*size*size) {
      this.transitionTo('LOOKING_AROUND', 900, 'mid_walk_pause');
    } else if (this.intent === 'notice' && this.stateTimer < this.stateDuration) {
      this._updateCursorWatch(env);
    } else if (distance2 < 0.54*size*size && this.energy > 25) {
      this.transitionTo('PLAYING', 600, 'bat_once');
    } else if (this.intent === 'notice' && across < size*0.75 && Math.abs(along) > size*0.58) {
      this._updateCursorWatch(env);
      this.transitionTo('WALKING', 2100, 'approach');
    } else if (this.intent !== 'approach' || this.stateTimer >= this.stateDuration ||
               across > size || (this.facing === 'right' ? along : -along) < size*0.55) {
      this.transitionTo('LOOKING_AROUND', 1000, 'mid_walk_pause');
    }
    return true;
  }

  _updateCursorWatch(env) {
    if (!env.cursorPos || !env.catSize) return;
    const dx = env.cursorPos.x - env.x - env.catSize.width/2;
    const dy = env.cursorPos.y - env.y - env.catSize.height/2;
    this.watchingCursorAngle = Math.atan2(dy, dx);
    const along = this._alongEdge(env);
    if (Math.abs(along) > env.catSize.width * 0.1) this.facing = along > 0 ? 'right' : 'left';
  }

  getStatePayload(env) {
    return {
      state:               this.currentState,
      facing:              this.facing,
      intent:              this.intent,
      isInteracting:       this.isLockedByInteraction,
      stateProgress:       Math.min(1.0, this.stateTimer / Math.max(1, this.stateDuration)),
      shouldBlink:         this.shouldBlink,
      watchingCursorAngle: this.watchingCursorAngle
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = BehaviourEngine;
}
if (typeof window !== 'undefined') {
  window.BehaviourEngine = BehaviourEngine;
}
