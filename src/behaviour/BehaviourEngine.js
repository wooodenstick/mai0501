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
    this._lastCursorPos        = { x: 0, y: 0 };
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

    // Feline stamina: slow passive recovery while awake (and while napping),
    // so she stays playful most of the time but still gets periodic "tired"
    // lulls where she sits, grooms or curls up for a short nap.
    this.energy = Math.min(100, this.energy + deltaMs * 0.0015);

    // Track cursor for watching behaviour
    if (environment.cursorPos) {
      this._lastCursorPos = environment.cursorPos;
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

    // ── Mid-walk spontaneous pause ──
    if (this.currentState === 'WALKING' && Math.random() < this.midWalkStopChance * deltaMs) {
      this.transitionTo('IDLE', 800 + Math.random() * 1800, 'mid_walk_pause');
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
  // Decision tree
  // ----------------------------------------------------------------

  decideNextState(env, deltaMs = 16) {
    this.stateTimer = 0;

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

    // ── Energy drain proportional to how long she held the last state ──
    this.energy = Math.max(0, this.energy - this.stateTimer * 0.0016);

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
          { state: 'JUMPING',       duration: 1800,                         intent: 'playful_leap' },
          { state: 'TAIL_CHASING',  duration: 2500 + Math.random() * 1500, intent: 'spin_chase' }
        ]
      : [
          { state: 'WATCHING',      duration: 3000,                         intent: 'stalk_cursor' },
          { state: 'SITTING',       duration: 3000 + Math.random() * 2000, intent: 'tired_sit' }
        ];

    const choice = actions[Math.floor(Math.random() * actions.length)];
    this.transitionTo(choice.state, this._jitter(choice.duration), choice.intent);
  }

  pickExplorationAction(env) {
    const onEdge = !!env.currentEdge;
    const roll = Math.random();

    if (onEdge) {
      // She is on a border: head into the middle, walk back, or play a little
      if (roll < 0.60)      this.transitionTo('EXPLORING', this._jitter(4500 + Math.random() * 3500), 'cross_desktop');
      else if (roll < 0.85) this.transitionTo('WALKING',   this._jitter(4000 + Math.random() * 3000), 'return_to_edge');
      else                  this.transitionTo('PLAYING',   this._jitter(2500 + Math.random() * 1500), 'pounce_or_bat');
      return;
    }

    // Already in the middle of the desktop
    if (roll < 0.40)      this.transitionTo('EXPLORING', this._jitter(4500 + Math.random() * 3500), 'roam_center');
    else if (roll < 0.65) this.transitionTo('WALKING',   this._jitter(4000 + Math.random() * 3000), 'return_to_edge');
    else if (roll < 0.85) this.transitionTo('SITTING',   this._jitter(2500 + Math.random() * 2500), 'center_sit');
    else                  this.transitionTo('SLEEPING',  this._jitter(5000 + Math.random() * 7000), 'center_nap');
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
      { state: 'JUMPING',         weight: 4,  duration: 1800,                         intent: 'playful_leap' },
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

  _updateCursorWatch(env) {
    if (!env.cursorPos) return;
    // Centre of the cat at the CURRENT scale (not a hardcoded size)
    const size = env.catSize || { width: 126, height: 126 };
    const catCx = env.x + size.width / 2;
    const catCy = env.y + size.height / 2;
    const angle = Math.atan2(env.cursorPos.y - catCy, env.cursorPos.x - catCx);
    this.watchingCursorAngle = angle;
    this.facing = env.cursorPos.x >= catCx ? 'right' : 'left';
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
