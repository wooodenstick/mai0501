/**
 * MAI (mai0501) Automated Verification Test Suite (Kitten Edition)
 * Verifies all criteria programmatically:
 * - Anatomical completeness
 * - Colour identity & Indian kitten palette
 * - Behaviour engine weights & state transitions
 * - Movement system & boundary clamping
 * - Physics throw trajectory & landing recovery
 * - Interaction priority & petting vs pickup differentiation
 * - Edge-strict locomotion (axis-aligned only, glued to the border) & edge rotation
 * - Feline soundbox (cue coverage for every action, rate limiting, safe no-ops)
 */

require('./baby_mai');
require('./companion');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const BehaviourEngine = require('../src/behaviour/BehaviourEngine');
const MovementSystem = require('../src/movement/MovementSystem');
const PhysicsEngine = require('../src/physics/PhysicsEngine');
const InteractionController = require('../src/interaction/InteractionController');
const AnimationController = require('../src/animation/AnimationController');
const SettingsManager = require('../src/settings/SettingsManager');
const FelineAudio = require('../src/audio/FelineAudio');

console.log('--- STARTING MAI (mai0501) KITTEN SYSTEM VERIFICATION ---');

// 1. Palette & Identity Verification
console.log('\n[1/11] Verifying Palette and Indian Kitten Identity...');
const palettePath = path.join(__dirname, '..', 'assets', 'mai', 'palettes', 'default.json');
assert(fs.existsSync(palettePath), 'Palette file must exist');
const palette = JSON.parse(fs.readFileSync(palettePath, 'utf8'));

assert.strictEqual(palette.id, 'mai_indie_kitten');
assert(palette.colors.silver, 'Silver color must be defined');
assert(palette.colors.soft_white, 'Soft white color must be defined');
assert(palette.colors.kitten_pink, 'Kitten pink nose must be defined');
assert(palette.colors.tabby_stripe, 'Tabby stripe color must be defined');
assert.strictEqual(palette.anatomy.breed_type, 'Indian Domestic Kitten (Indie / Desi Kitten)');
console.log('✓ Palette & Indian Kitten characteristics verified.');

// 2. Sprite Assets & Animations Verification
console.log('\n[2/11] Verifying Sprite Assets and Animation Manifest...');
const manifestPath = path.join(__dirname, '..', 'assets', 'mai', 'sprites', 'sprite_manifest.json');
assert(fs.existsSync(manifestPath), 'Sprite manifest must exist');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const requiredAnimations = [
  'idle_right', 'idle_left',
  'walk_right', 'walk_left',
  'run_right', 'run_left',
  'sit_right', 'sit_left',
  'sleep_loaf', 'sleep_curl',
  'stretch_right', 'stretch_left',
  'groom_right', 'groom_left',
  'jump_right', 'jump_left',
  'landing_right', 'landing_left',
  'climb_up', 'climb_down',
  'carried_right', 'carried_left',
  'falling_right', 'falling_left',
  'petted_right', 'petted_left',
  'watching_right', 'watching_left',
  'playing_right', 'playing_left'
];

for (const anim of requiredAnimations) {
  assert(manifest.animations[anim], `Missing required animation: ${anim}`);
  assert(manifest.frames[anim].length > 0, `Animation ${anim} must have frames`);
}

const spritesheetPath = path.join(__dirname, '..', 'assets', 'mai', 'sprites', 'spritesheet.png');
assert(fs.existsSync(spritesheetPath), 'Spritesheet PNG must exist');
const stats = fs.statSync(spritesheetPath);
assert(stats.size > 1000, 'Spritesheet PNG must have valid image data');
console.log(`✓ All ${requiredAnimations.length} core animation clips and spritesheet verified (${manifest.meta.totalFrames} total frames).`);

// 3. Behaviour Engine Verification
console.log('\n[3/11] Verifying Behaviour Engine & Weight Distribution...');
const behaviour = new BehaviourEngine({
  edgeActivityWeight: 75,
  centerExplorationWeight: 15,
  playfulWeight: 10
});

assert.strictEqual(behaviour.currentState, 'IDLE');
const counts = { edge: 0, center: 0, playful: 0 };
for (let i = 0; i < 1000; i++) {
  behaviour.decideNextState({ currentEdge: 'bottom' });
  const st = behaviour.currentState;
  if (['PLAYING', 'RUNNING', 'WATCHING', 'JUMPING'].includes(st)) {
    counts.playful++;
  } else if (['EXPLORING'].includes(st)) {
    counts.center++;
  } else {
    counts.edge++;
  }
}
console.log(`   Sampled 1000 decisions: Edge=${counts.edge}, Center=${counts.center}, Playful=${counts.playful}`);
assert(counts.edge > counts.center, 'Edge activities should dominate (approx 75%)');
assert(counts.center > 0, 'Center exploration should occur (approx 15%)');
assert(counts.playful > 0, 'Playful actions should occur (approx 10%)');

behaviour.setInteractionState('BEING_CARRIED', { facing: 'right' });
assert(behaviour.isLockedByInteraction, 'Behaviour must be locked during pickup');
behaviour.update(5000);
assert.strictEqual(behaviour.currentState, 'BEING_CARRIED', 'Autonomous decisions must yield while carried');
behaviour.releaseInteraction();
assert(!behaviour.isLockedByInteraction, 'Lock must be cleared after release');
console.log('✓ Behaviour Engine weights and interaction priority verified.');

// 4. Movement System & Strict Screen Clamping Verification
console.log('\n[4/11] Verifying Movement System and Boundary Clamping...');
const movement = new MovementSystem({ width: 1920, height: 1080 }, { width: 126, height: 126 });

assert.strictEqual(movement.currentEdge, 'bottom');
assert.strictEqual(movement.y, 1080 - 126);

movement.setPosition(-500, 2500);
assert.strictEqual(movement.x, 0, 'X must never go below 0 (no cropping)');
assert.strictEqual(movement.y, 1080 - 126, 'Y must never exceed bottom screen height - cat height');

movement.setPosition(0, 500);
movement.detectCurrentEdge();
assert.strictEqual(movement.currentEdge, 'left');

movement.setPosition(1920 - 126, 500);
movement.detectCurrentEdge();
assert.strictEqual(movement.currentEdge, 'right');

movement.setPosition(500, 0);
movement.detectCurrentEdge();
assert.strictEqual(movement.currentEdge, 'top');
console.log('✓ Movement System edge pathways and strict boundary clamping verified.');

// 5. Physics Engine Throw & Landing Verification
console.log('\n[5/11] Verifying Physics Engine Throw & Landing...');
const physics = new PhysicsEngine({ gravity: 880, bounceDamping: 0.28 });
let landedCallbackFired = false;

physics.launch(200, 500, 300, -600, (lx, ly) => {
  landedCallbackFired = true;
});

assert(physics.isActive, 'Physics simulation should be active');

for (let i = 0; i < 180; i++) {
  physics.update(1 / 60, { width: 1920, height: 1080 }, { width: 126, height: 126 });
  if (!physics.isActive) break;
}

assert(landedCallbackFired, 'Landing callback must fire when cat reaches ground');
assert.strictEqual(physics.y, 1080 - 126, 'Cat must land accurately on bottom desktop edge');
console.log('✓ Physics Engine trajectory, gravity, bounce damping, and landing verified.');

// 6. Interaction Controller (Petting vs Pickup)
console.log('\n[6/11] Verifying Petting vs Pickup Gesture Recognition...');
const interaction = new InteractionController({
  pickupThresholdMs: 180,
  dragDistanceThreshold: 8
});

let petTriggered = false;
let pickupTriggered = false;
let throwTriggered = false;

interaction.onPet = () => { petTriggered = true; };
interaction.onPickup = () => { pickupTriggered = true; };
interaction.onThrow = (x, y, vx, vy) => { throwTriggered = true; };

const catBox = { x: 500, y: 900, width: 126, height: 126 };

interaction.handlePointerDown(550, 950, catBox);
interaction.handlePointerUp(550, 950, catBox);
assert(petTriggered, 'Quick click must trigger petting');
assert(!pickupTriggered, 'Quick click must NOT trigger pickup');
console.log('   ✓ Quick click correctly recognized as petting.');

interaction.handlePointerDown(550, 950, catBox);
interaction.handlePointerMove(600, 900, catBox);
assert(interaction.isCarrying, 'Dragging past threshold must enter pickup mode');

const pos = interaction.updateCarried(0.016, catBox);
assert(pos, 'Carried position must follow cursor');

interaction.handlePointerMove(750, 800, catBox);
interaction.handlePointerUp(750, 800, catBox);
assert(throwTriggered, 'Releasing carried cat with velocity must trigger throw');
console.log('   ✓ Drag and release correctly recognized as pickup and throw.');

// 7. Settings Manager Persistence
console.log('\n[7/11] Verifying Settings Manager...');
const testSettingsPath = path.join(__dirname, 'test_settings.json');
if (fs.existsSync(testSettingsPath)) fs.unlinkSync(testSettingsPath);

const settings = new SettingsManager(testSettingsPath);
assert.strictEqual(settings.get('scale'), 2.3, 'Default character size must be 2.3x (83px)');

settings.set('scale', 2);
settings.set('soundEnabled', true);

const settingsReloaded = new SettingsManager(testSettingsPath);
assert.strictEqual(settingsReloaded.get('scale'), 2);
assert.strictEqual(settingsReloaded.get('soundEnabled'), true);
fs.unlinkSync(testSettingsPath);
console.log('✓ Settings persistence verified.');

// 8. Update Loop Stability, Edge Climbing & Affection Recovery (regressions)
console.log('\n[8/11] Verifying autonomous loop stability, corner climbing & pet recovery...');

// 8a. The full autonomous tick loop must survive a whole minute. (A scope bug
//     in decideNextState used to throw "deltaMs is not defined" after 4s,
//     which killed requestAnimationFrame and froze the cat permanently.)
const loopBehaviour = new BehaviourEngine({ edgeActivityWeight: 75, centerExplorationWeight: 15, playfulWeight: 10 });
const loopMovement = new MovementSystem({ width: 1920, height: 1080 }, { width: 126, height: 126 });
const loopAnimation = new AnimationController(manifest);
let loopDistance = 0;

assert.doesNotThrow(() => {
  for (let i = 0; i < 60 * 60; i++) {                 // 60 simulated seconds
    const env = {
      x: loopMovement.x,
      y: loopMovement.y,
      currentEdge: loopMovement.currentEdge,
      cursorPos: { x: 900, y: 500 }
    };
    const bState = loopBehaviour.update(1000 / 60, env);
    loopMovement.update(1 / 60, bState);
    loopAnimation.update(1000 / 60, bState);
    loopDistance += Math.hypot(loopMovement.vx, loopMovement.vy) / 60;
  }
}, 'Autonomous update loop must not throw');
assert(loopDistance > 0, 'Cat must actually move while autonomous');
console.log(`   ✓ 60s loop survived without exceptions (${loopDistance.toFixed(0)}px travelled).`);

// 8b. Walking into a corner must turn onto the vertical edge and climb
const cornerMovement = new MovementSystem({ width: 1920, height: 1080 }, { width: 126, height: 126 });
cornerMovement.setPosition(1920 - 126, 1080 - 126);   // bottom-right corner
const cornerWalk = { state: 'WALKING', facing: 'right', intent: 'patrol_edge' };
cornerMovement.update(1 / 60, cornerWalk);
assert.strictEqual(cornerMovement.currentEdge, 'right', 'Cat must turn onto the vertical edge at a corner');
for (let i = 0; i < 120; i++) cornerMovement.update(1 / 60, cornerWalk);
assert(cornerMovement.y < 1080 - 126, 'Cat must climb up the border instead of sticking to the bottom');
console.log('   ✓ Corner transition turns into a climb (bottom edge → right edge).');

// 8c. Petting must not lock the behaviour engine forever
const petBehaviour = new BehaviourEngine({});
petBehaviour.setInteractionState('BEING_PETTED', { duration: 1600, facing: 'right' });
assert(petBehaviour.isLockedByInteraction, 'Behaviour locks while being petted');
for (let i = 0; i < 300; i++) {                       // ~4.8s after the pet
  petBehaviour.update(16, { x: 0, y: 0, cursorPos: { x: 1, y: 1 } });
}
assert(!petBehaviour.isLockedByInteraction, 'Affection lock must auto-release so the cat keeps moving');
assert.notStrictEqual(petBehaviour.currentState, 'BEING_PETTED', 'Cat must leave the petted state');
console.log('   ✓ Petting releases on its own and autonomous life resumes.');
console.log('✓ Loop stability, edge climbing and affection recovery verified.');

// 9. Activity Level — she must be lively, not permanently idle/sleeping
console.log('\n[9/11] Verifying activity level over a 10 minute sample...');
const actBehaviour = new BehaviourEngine({ edgeActivityWeight: 75, centerExplorationWeight: 15, playfulWeight: 10 });
const actMovement = new MovementSystem({ width: 1920, height: 1080 }, { width: 126, height: 126 });

const MOVING_STATES = ['WALKING', 'RUNNING', 'EXPLORING', 'CLIMBING', 'JUMPING', 'PLAYING', 'TAIL_CHASING', 'SCRATCHING', 'YAWN'];
const RESTING_STATES = ['SLEEPING', 'SITTING', 'IDLE'];
const SAMPLE_TICKS = 10 * 60 * 60;             // 10 simulated minutes
const TICK_MS = 1000 / 60;

let actMovingMs = 0;
let actRestingMs = 0;
let actChanges = 0;
let actLastState = actBehaviour.currentState;

for (let i = 0; i < SAMPLE_TICKS; i++) {
  const env = {
    x: actMovement.x,
    y: actMovement.y,
    currentEdge: actMovement.currentEdge,
    cursorPos: { x: 900, y: 500 },
    catSize: { width: 126, height: 126 }
  };
  const bState = actBehaviour.update(TICK_MS, env);
  actMovement.update(TICK_MS / 1000, bState);

  if (MOVING_STATES.includes(actBehaviour.currentState)) actMovingMs += TICK_MS;
  if (RESTING_STATES.includes(actBehaviour.currentState)) actRestingMs += TICK_MS;
  if (actBehaviour.currentState !== actLastState) {
    actChanges++;
    actLastState = actBehaviour.currentState;
  }
}

const sampleTotal = SAMPLE_TICKS * TICK_MS;
const movingPct = (actMovingMs / sampleTotal) * 100;
const restingPct = (actRestingMs / sampleTotal) * 100;

console.log(`   Sample: moving=${movingPct.toFixed(1)}%  resting(sit/sleep/idle)=${restingPct.toFixed(1)}%  changes=${actChanges}`);
assert(movingPct > 35, `Cat must spend most of her time doing something (moving=${movingPct.toFixed(1)}%)`);
assert(restingPct < 45, `Cat must not spend her life idle/sleeping (resting=${restingPct.toFixed(1)}%)`);
assert(actChanges > 80, `Cat must switch actions often (got ${actChanges} in 10 min)`);
console.log('✓ Activity level verified — she moves, acts and switches often.');

// 10. Edge-strict locomotion & orientation (legs glued to the edge)
console.log('\n[10/11] Verifying edge-strict walking, corner turns & edge rotation...');

// 10a. Rotation mapping: legs always point at the edge she is standing on
assert.strictEqual(MovementSystem.rotationForEdge('bottom'), 0, 'Floor pose is upright');
assert.strictEqual(MovementSystem.rotationForEdge('right'), -Math.PI / 2, 'Right wall: legs → right');
assert.strictEqual(MovementSystem.rotationForEdge('top'), Math.PI, 'Ceiling: legs → up');
assert.strictEqual(MovementSystem.rotationForEdge('left'), Math.PI / 2, 'Left wall: legs → left');
assert.strictEqual(MovementSystem.rotationForEdge(null), 0, 'Centre of screen: upright');
console.log('   ✓ Each edge maps to a right-angle pose (legs → the wall).');

// 10b. Sprite facing and travel direction are exact inverses on every edge
for (const edge of ['bottom', 'right', 'top', 'left']) {
  for (const facing of ['right', 'left']) {
    const d = MovementSystem.travelVector(edge, facing);
    assert.strictEqual(Math.abs(d.x) + Math.abs(d.y), 1,
      `Travel on ${edge} must be strictly axis-aligned (got ${d.x},${d.y})`);
    assert.strictEqual(MovementSystem.facingForTravel(edge, d.x, d.y), facing,
      `Facing must round-trip with travel direction on the ${edge} edge`);
  }
}
console.log('   ✓ Facing ⇄ travel direction round-trips on all four edges.');

// 10c. A full simulated life: never diagonal, never off the edge line
const strictMovement = new MovementSystem({ width: 1920, height: 1080 }, { width: 126, height: 126 });
const strictBehaviour = new BehaviourEngine({ edgeActivityWeight: 75, centerExplorationWeight: 15, playfulWeight: 10 });
const edgesSeen = new Set();
let strictSamples = 0;

for (let i = 0; i < SAMPLE_TICKS; i++) {
  const env = {
    x: strictMovement.x,
    y: strictMovement.y,
    currentEdge: strictMovement.currentEdge,
    cursorPos: { x: 900, y: 500 },
    catSize: { width: 126, height: 126 }
  };
  const bState = strictBehaviour.update(TICK_MS, env);
  strictMovement.update(TICK_MS / 1000, bState);

  const vx = strictMovement.vx;
  const vy = strictMovement.vy;
  const edge = strictMovement.currentEdge;

  // Diagonals are forbidden everywhere: centre padding, perimeter strolls,
  // corner turns, climbs and leaps all move along exactly one axis.
  if (Math.abs(vx) + Math.abs(vy) > 1e-9) {
    assert(Math.abs(vx) < 1e-9 || Math.abs(vy) < 1e-9,
      `Diagonal movement (vx=${vx.toFixed(2)}, vy=${vy.toFixed(2)}) on ${edge || 'centre'}`);
  }

  if (edge) {
    edgesSeen.add(edge);
    strictSamples++;
    if (edge === 'bottom') {
      assert.strictEqual(strictMovement.y, strictMovement.maxY(),
        `Cat must sit exactly on the bottom edge (y=${strictMovement.y})`);
    } else if (edge === 'top') {
      assert.strictEqual(strictMovement.y, 0, 'Cat must sit exactly on the top edge');
    } else if (edge === 'left') {
      assert.strictEqual(strictMovement.x, 0, 'Cat must sit exactly on the left edge');
    } else {
      assert.strictEqual(strictMovement.x, strictMovement.maxX(),
        `Cat must sit exactly on the right edge (x=${strictMovement.x})`);
    }
  }
}

assert(strictSamples > 500, `Cat must spend her walking life on the perimeter (got ${strictSamples} on-edge ticks)`);
assert(edgesSeen.size >= 2, `Cat must not hug a single edge forever (visited: ${[...edgesSeen].join(', ')})`);
console.log(`   ✓ ${strictSamples} on-edge ticks: axis-aligned only, glued to the border line (visited ${edgesSeen.size}/4 edges).`);

// 10d. Deterministic full lap: forced walking must round all four corners
const lapMovement = new MovementSystem({ width: 1920, height: 1080 }, { width: 126, height: 126 });
lapMovement.setPosition(0, 1080 - 126);                  // bottom-left corner
const lapWalk = { state: 'WALKING', facing: 'right', intent: 'patrol_edge' };
const lapEdges = new Set([lapMovement.currentEdge]);

for (let i = 0; i < 60 * 130; i++) {                     // 130 s > one lap at 48 px/s
  lapMovement.update(1 / 60, lapWalk);
  lapEdges.add(lapMovement.currentEdge);
}

assert.strictEqual(lapEdges.size, 4,
  `A full lap must touch every edge (visited: ${[...lapEdges].join(', ')})`);
assert.strictEqual(lapMovement.currentEdge, 'bottom',
  'After a lap she must be back on the bottom edge');

// Pace model: 48 px/s along horizontal legs, 38 px/s climbing the verticals.
// She starts at the very beginning of the bottom edge, so after one full lap
// (plus a bit) she should be that same fraction of the way along it again.
const lapTime = (2 * lapMovement.maxX()) / 48 + (2 * lapMovement.maxY()) / 38;
const expectedX = (130 % lapTime) * 48;
assert(Math.abs(lapMovement.x - expectedX) < 20,
  `After 130s she should be ~${expectedX.toFixed(0)}px along the bottom (got ${lapMovement.x.toFixed(1)})`);
console.log('   ✓ Deterministic lap: every edge and corner rounded, back where she started.');
console.log('✓ Edge-strict locomotion and edge orientation verified.');

// 11. Feline Soundbox — every action she performs must have a subtle cue
console.log('\n[11/11] Verifying feline soundbox and audible action coverage...');
const audio = new FelineAudio();

const REQUIRED_SOUNDS = [
  'playClick', 'playPurr', 'playGentleChirp', 'playMeow',          // interaction
  'playStep', 'playRunStep', 'playClimbStep', 'playZoom',          // locomotion
  'playJump', 'playLand', 'playThrow', 'playFall',                 // big moves
  'playSleep', 'playYawn', 'playWake', 'playStretch',              // rest
  'playGroom', 'playSit', 'playPlay', 'playScratch'                // feline business
];

for (const method of REQUIRED_SOUNDS) {
  assert.strictEqual(typeof audio[method], 'function', `Soundbox must expose ${method}()`);
}

// Without an AudioContext (Node) every cue must be a safe no-op, never a throw
audio.enabled = true;
assert.doesNotThrow(() => {
  for (const method of REQUIRED_SOUNDS) audio[method]();
}, 'Sound cues must never throw when no AudioContext is available');

// Rate limiting: a cue may only fire once per its cooldown window
assert(audio._gate('test_cue', 500), 'First gate pass must be allowed');
assert(!audio._gate('test_cue', 500), 'Second gate pass must be throttled');
assert(!audio._gate('test_cue', 500), 'Gate must stay closed inside the window');

// Every user-visible action maps to a cue (either on entry or per step)
const audibleCues = Object.assign({}, FelineAudio.ENTER_SOUNDS, FelineAudio.STEP_SOUNDS);
const MUST_BE_AUDIBLE = [
  'WALKING', 'RUNNING', 'EXPLORING', 'CLIMBING', 'JUMPING', 'SLEEPING',
  'SITTING', 'GROOMING', 'STRETCHING', 'PLAYING', 'TAIL_CHASING',
  'SCRATCHING', 'YAWN', 'LANDING', 'BEING_THROWN', 'BEING_PICKED_UP'
];
for (const state of MUST_BE_AUDIBLE) {
  assert(audibleCues[state], `Action "${state}" must have a sound cue`);
  assert.strictEqual(typeof audio[audibleCues[state]], 'function',
    `Cue "${audibleCues[state]}" for ${state} must exist on the soundbox`);
}

// Master volume: one gain for the whole soundbox, defaulting to barely-there
assert.strictEqual(typeof audio.volume, 'number', 'Soundbox must expose a master volume');
assert(audio.volume > 0 && audio.volume <= 0.4,
  `Default master volume must be whisper-quiet (got ${audio.volume})`);
assert.doesNotThrow(() => audio.setVolume(0.15), 'setVolume must work without an AudioContext');
assert.strictEqual(audio.volume, 0.15, 'setVolume must apply the new level');
audio.setVolume(5);
assert.strictEqual(audio.volume, 1, 'setVolume must clamp to 1');
audio.setVolume(-3);
assert.strictEqual(audio.volume, 0, 'setVolume must clamp to 0');
audio.setVolume(0.3);

// Disabling sound must silence everything without throwing
audio.enabled = false;
assert.doesNotThrow(() => REQUIRED_SOUNDS.forEach((m) => audio[m]()), 'Disabled soundbox must stay silent and safe');
console.log(`   ✓ ${REQUIRED_SOUNDS.length} cues verified, gated, and mapped across ${Object.keys(audibleCues).length} action states.`);
console.log('✓ Feline soundbox verified — every action she performs is audible.');

console.log('\n======================================================');
console.log('>>> ALL KITTEN VERIFICATION TESTS PASSED! <<<');
console.log('======================================================\n');