/**
 * MAI Movement System
 * Strict perimeter locomotion: the cat walks, runs and climbs along the
 * screen edges only — turning corners instead of cutting diagonally across
 * the desktop. From the centre she always pads back to the nearest edge
 * along a single axis, so no frame ever moves her diagonally.
 *
 * Actions (leaps, throws, play) are allowed to take her off the perimeter;
 * walking is not.
 *
 * Orientation: her legs stay glued to whatever edge she is travelling on.
 * The sprite is rotated by `rotationForEdge()` (0° on the floor, ±90° on
 * the walls, 180° on the ceiling) and the sprite's local "right" always
 * points along her direction of travel — so `facingForTravel()` and
 * `travelVector()` are exact inverses of each other.
 */

class MovementSystem {
  constructor(bounds = { width: 1920, height: 1080 }, catSize = { width: 128, height: 128 }) {
    this.bounds = bounds;
    this.catSize = catSize;

    // Current cat position (top-left of bounding box)
    this.x = Math.round((bounds.width - catSize.width) / 2);
    this.y = bounds.height - catSize.height; // Start at bottom edge

    // Velocities
    this.vx = 0;
    this.vy = 0;

    // Navigation state: 'bottom' | 'right' | 'top' | 'left' | null (centre)
    this.currentEdge = 'bottom';

    // Signed remaining perimeter distance for an EXPLORING stroll (null = none)
    this.tripRemaining = null;

    // Movement speeds in pixels per second
    this.walkSpeed = 48;
    this.runSpeed = 110;
    this.climbSpeed = 38;
  }

  // ----------------------------------------------------------------
  // Geometry helpers
  // ----------------------------------------------------------------

  maxX() {
    return Math.max(0, this.bounds.width - this.catSize.width);
  }

  maxY() {
    return Math.max(0, this.bounds.height - this.catSize.height);
  }

  onEdge() {
    return this.currentEdge === 'bottom' || this.currentEdge === 'right' ||
           this.currentEdge === 'top'    || this.currentEdge === 'left';
  }

  setBounds(bounds) {
    this.bounds = bounds;
    this.clampToScreen();
  }

  setCatSize(size) {
    this.catSize = size;
    this.clampToScreen();
  }

  clampToScreen() {
    const maxX = this.maxX();
    const maxY = this.maxY();

    this.x = Math.max(0, Math.min(this.x, maxX));
    this.y = Math.max(0, Math.min(this.y, maxY));

    // Update current edge detection
    this.detectCurrentEdge();
  }

  detectCurrentEdge() {
    // Exact contact only: she is "on" an edge precisely when her bounding
    // box touches it. Anything closer than that is the centre of the screen.
    const maxX = this.maxX();
    const maxY = this.maxY();

    const atBottom = this.y >= maxY;
    const atTop    = this.y <= 0;
    const atLeft   = this.x <= 0;
    const atRight  = this.x >= maxX;

    let detected = null;
    if (atBottom)      detected = 'bottom';
    else if (atTop)    detected = 'top';
    else if (atLeft)   detected = 'left';
    else if (atRight)  detected = 'right';

    // Never snap the cat off the edge it is currently traversing: a cat that
    // just turned the corner from the bottom edge onto the right edge is at a
    // corner where BOTH edges are in contact, and must be allowed to keep
    // climbing instead of being pulled straight back to 'bottom'.
    if (this.currentEdge) {
      const stillOnCurrentEdge =
        (this.currentEdge === 'bottom' && atBottom) ||
        (this.currentEdge === 'top'    && atTop)    ||
        (this.currentEdge === 'left'   && atLeft)   ||
        (this.currentEdge === 'right'  && atRight);

      if (stillOnCurrentEdge) return;
    }

    this.currentEdge = detected;
  }

  // ----------------------------------------------------------------
  // Perimeter parameterisation
  // s = 0 at the bottom-left corner, increasing along the "facing right"
  // loop: bottom (left→right), right (bottom→top), top (right→left),
  // left (top→bottom).
  // ----------------------------------------------------------------

  perimeterLength() {
    return 2 * (this.maxX() + this.maxY());
  }

  perimeterCoord() {
    const maxX = this.maxX();
    const maxY = this.maxY();
    const clamp01 = (v, max) => Math.max(0, Math.min(v, max));

    switch (this.currentEdge) {
      case 'bottom': return clamp01(this.x, maxX);
      case 'right':  return maxX + clamp01(maxY - this.y, maxY);
      case 'top':    return maxX + maxY + clamp01(maxX - this.x, maxX);
      case 'left':   return 2 * maxX + maxY + clamp01(this.y, maxY);
      default:       return null;
    }
  }

  posForPerimeter(s) {
    const maxX = this.maxX();
    const maxY = this.maxY();
    const L = this.perimeterLength();
    if (L <= 0) return { edge: this.currentEdge, x: this.x, y: this.y };

    s = ((s % L) + L) % L;

    if (s <= maxX) return { edge: 'bottom', x: s, y: maxY };
    s -= maxX;
    if (s <= maxY) return { edge: 'right', x: maxX, y: maxY - s };
    s -= maxY;
    if (s <= maxX) return { edge: 'top', x: maxX - s, y: 0 };
    s -= maxX;
    return { edge: 'left', x: 0, y: Math.min(s, maxY) };
  }

  // Distance still to travel along the current edge before the next corner
  distanceToCorner(facing) {
    const maxX = this.maxX();
    const maxY = this.maxY();
    const forward = facing !== 'left';

    switch (this.currentEdge) {
      case 'bottom': return forward ? maxX - this.x : this.x;
      case 'top':    return forward ? this.x : maxX - this.x;
      case 'right':  return forward ? this.y : maxY - this.y;
      case 'left':   return forward ? maxY - this.y : this.y;
      default:       return 0;
    }
  }

  // ----------------------------------------------------------------
  // Orientation (static so the renderer can use it without a movement
  // instance: rotation follows the edge, not the velocity)
  // ----------------------------------------------------------------

  /** Radians to rotate the sprite so her legs point at the given edge. */
  static rotationForEdge(edge) {
    switch (edge) {
      case 'right': return -Math.PI / 2; // legs → right wall
      case 'top':   return Math.PI;      // legs → ceiling
      case 'left':  return Math.PI / 2;  // legs → left wall
      default:      return 0;            // floor (and the centre of screen)
    }
  }

  /**
   * Velocity direction for a given edge + sprite facing.
   * Facing 'right' = "forward" around the loop: bottom→right→top→left→bottom.
   */
  static travelVector(edge, facing) {
    const forward = facing !== 'left';
    switch (edge) {
      case 'bottom': return { x: forward ? 1 : -1, y: 0 };
      case 'right':  return { x: 0, y: forward ? -1 : 1 };
      case 'top':    return { x: forward ? -1 : 1, y: 0 };
      case 'left':   return { x: 0, y: forward ? 1 : -1 };
      default:       return { x: 0, y: 0 };
    }
  }

  /**
   * Sprite facing that matches the direction she is actually travelling, so
   * her nose always points along the edge she moves on. Returns null when
   * she is stationary (keep the current facing).
   */
  static facingForTravel(edge, vx, vy) {
    const ax = Math.abs(vx);
    const ay = Math.abs(vy);
    if (ax < 1e-6 && ay < 1e-6) return null;

    if (ax >= ay) {
      if (ax < 1e-6) return null;
      // Horizontal travel: on the ceiling the loop runs right→left
      if (edge === 'top') return vx < 0 ? 'right' : 'left';
      return vx > 0 ? 'right' : 'left';
    }

    // Vertical travel: on the walls the sprite's nose points along the climb
    if (edge === 'right') return vy < 0 ? 'right' : 'left';
    if (edge === 'left')  return vy > 0 ? 'right' : 'left';
    return null; // vertical motion in the centre: leave the facing alone
  }

  // ----------------------------------------------------------------
  // Corner handling
  // ----------------------------------------------------------------

  /** Hand over to the neighbouring edge when the end of this one is reached. */
  handOverCorner(facing) {
    const maxX = this.maxX();
    const maxY = this.maxY();
    const forward = facing !== 'left';
    const edge = this.currentEdge;

    if (edge === 'bottom') {
      if (forward && this.x >= maxX - 2) this.turnOntoVerticalEdge('right');
      else if (!forward && this.x <= 2) this.turnOntoVerticalEdge('left');
    } else if (edge === 'top') {
      if (forward && this.x <= 2) this.turnOntoVerticalEdge('left');
      else if (!forward && this.x >= maxX - 2) this.turnOntoVerticalEdge('right');
    } else if (edge === 'right') {
      if (forward && this.y <= 2) this.turnOntoHorizontalEdge('top');
      else if (!forward && this.y >= maxY - 2) this.turnOntoHorizontalEdge('bottom');
    } else if (edge === 'left') {
      if (forward && this.y >= maxY - 2) this.turnOntoHorizontalEdge('bottom');
      else if (!forward && this.y <= 2) this.turnOntoHorizontalEdge('top');
    }
  }

  /** Turn the corner from a horizontal edge onto a vertical one. */
  turnOntoVerticalEdge(edge) {
    this.currentEdge = edge;
    this.x = edge === 'right' ? this.maxX() : 0;
  }

  /** Turn the corner from a vertical edge onto a horizontal one. */
  turnOntoHorizontalEdge(edge) {
    this.currentEdge = edge;
    this.y = edge === 'top' ? 0 : this.maxY();
  }

  /** Keep her glued to the edge line: no floating off the border. */
  snapToEdgeLine() {
    const maxX = this.maxX();
    const maxY = this.maxY();
    if (this.currentEdge === 'bottom') this.y = maxY;
    else if (this.currentEdge === 'top') this.y = 0;
    else if (this.currentEdge === 'left') this.x = 0;
    else if (this.currentEdge === 'right') this.x = maxX;
  }

  /**
   * Walk the perimeter at `speed` in the loop direction given by `facing`.
   * Always axis-aligned: exactly one of vx / vy is ever non-zero.
   */
  updatePerimeterWalk(speed, facing) {
    this.handOverCorner(facing);
    this.snapToEdgeLine();

    const d = MovementSystem.travelVector(this.currentEdge, facing);
    this.vx = d.x * speed;
    this.vy = d.y * speed;
  }

  /**
   * From the centre of the desktop: pad to the nearest edge along a single
   * axis (never a diagonal), then she is officially "on" it again.
   */
  moveAxisAlignedToEdge(speed) {
    const maxX = this.maxX();
    const maxY = this.maxY();

    let edge = 'bottom';
    let dist = maxY - this.y;
    let vx = 0;
    let vy = speed;

    if (this.y < dist)                       { edge = 'top';    dist = this.y;          vy = -speed; }
    if (this.x < dist)                       { edge = 'left';   dist = this.x;          vx = -speed; vy = 0; }
    if (maxX - this.x < dist)                { edge = 'right';  dist = maxX - this.x;   vx = speed;  vy = 0; }

    if (dist <= 0) {
      // Already touching it — declare contact and settle
      this.currentEdge = edge;
      this.snapToEdgeLine();
      this.vx = 0;
      this.vy = 0;
      return;
    }

    this.vx = vx;
    this.vy = vy;
  }

  // ----------------------------------------------------------------
  // State handlers
  // ----------------------------------------------------------------

  update(deltaSec, behaviourState) {
    const { state, facing, intent } = behaviourState;

    // An exploring stroll only belongs to the EXPLORING state
    if (state !== 'EXPLORING') this.tripRemaining = null;

    if (state === 'WALKING') {
      this.updateWalking(deltaSec, facing, intent);
    } else if (state === 'RUNNING') {
      this.updateRunning(deltaSec, facing);
    } else if (state === 'EXPLORING') {
      this.updateExploring(deltaSec);
    } else if (state === 'CLIMBING') {
      this.updateClimbing(deltaSec, facing, intent);
    } else if (state === 'JUMPING') {
      this.updateJumping(deltaSec, facing);
    } else {
      // Stopped / Sitting / Sleeping / Idle / Playing in place
      this.vx = 0;
      this.vy = 0;
    }

    // Apply movement
    this.x += this.vx * deltaSec;
    this.y += this.vy * deltaSec;

    this.clampToScreen();
  }

  updateWalking(deltaSec, facing, intent) {
    if (!this.onEdge()) {
      this.moveAxisAlignedToEdge(this.walkSpeed);
      return;
    }
    // Walking up a wall is a climb: use the climbing pace
    const vertical = this.currentEdge === 'left' || this.currentEdge === 'right';
    this.updatePerimeterWalk(vertical ? this.climbSpeed : this.walkSpeed, facing);
  }

  updateRunning(deltaSec, facing) {
    if (!this.onEdge()) {
      this.moveAxisAlignedToEdge(this.runSpeed);
      return;
    }
    const vertical = this.currentEdge === 'left' || this.currentEdge === 'right';
    this.updatePerimeterWalk(vertical ? this.climbSpeed * 2 : this.runSpeed, facing);
  }

  updateClimbing(deltaSec, facing, intent) {
    const goingDown = intent === 'climb_down' || intent === 'down';
    const maxY = this.maxY();

    if (this.currentEdge === 'right' && goingDown && this.y >= maxY - 2) this.turnOntoHorizontalEdge('bottom');
    else if (this.currentEdge === 'right' && !goingDown && this.y <= 2)  this.turnOntoHorizontalEdge('top');
    else if (this.currentEdge === 'left' && goingDown && this.y >= maxY - 2) this.turnOntoHorizontalEdge('bottom');
    else if (this.currentEdge === 'left' && !goingDown && this.y <= 2)  this.turnOntoHorizontalEdge('top');

    if (this.currentEdge !== 'left' && this.currentEdge !== 'right') {
      // Reached the end of the wall: carry the momentum along the new edge
      this.updateWalking(deltaSec, facing, intent);
      return;
    }

    this.snapToEdgeLine();
    this.vx = 0;
    this.vy = (goingDown ? 1 : -1) * this.climbSpeed;
  }

  /**
   * A stroll to a random point elsewhere on the perimeter, taking the
   * shorter way around. One axis at a time — she turns corners rather than
   * crossing the screen diagonally.
   */
  updateExploring(deltaSec) {
    if (!this.onEdge()) {
      this.moveAxisAlignedToEdge(this.walkSpeed);
      return;
    }
    if (deltaSec <= 0) return;

    const L = this.perimeterLength();
    if (L <= 0) {
      this.vx = 0;
      this.vy = 0;
      return;
    }

    if (this.tripRemaining === null) this.tripRemaining = this.pickTripDelta();

    const forward = this.tripRemaining > 0;
    const facing = forward ? 'right' : 'left';

    this.handOverCorner(facing);
    this.snapToEdgeLine();

    const step = Math.min(
      this.walkSpeed * deltaSec,
      Math.abs(this.tripRemaining),
      this.distanceToCorner(facing)
    );

    if (!(step > 0)) {
      this.vx = 0;
      this.vy = 0;
      return;
    }

    const d = MovementSystem.travelVector(this.currentEdge, facing);
    this.vx = d.x * step / deltaSec;
    this.vy = d.y * step / deltaSec;

    this.tripRemaining -= (forward ? 1 : -1) * step;
    if (Math.abs(this.tripRemaining) < 1e-6) this.tripRemaining = null;
  }

  /** Signed perimeter distance to a random destination, shortest way round. */
  pickTripDelta() {
    const L = this.perimeterLength();
    const s = this.perimeterCoord() || 0;

    let delta = Math.random() * L - s;
    if (delta > L / 2) delta -= L;
    if (delta < -L / 2) delta += L;

    // Never a no-op stroll
    if (Math.abs(delta) < 90) delta = delta < 0 ? -90 : 90;
    return delta;
  }

  /**
   * A playful leap: forward along a horizontal edge, or an explosive push
   * off a wall into the room (actions are allowed to take her off the
   * perimeter — she pads back to the nearest edge when she is done).
   */
  updateJumping(deltaSec, facing) {
    if (this.currentEdge === 'left' || this.currentEdge === 'right') {
      this.vx = (this.currentEdge === 'left' ? 1 : -1) * 90;
      this.vy = 0;
      return;
    }
    if (this.currentEdge === 'bottom' || this.currentEdge === 'top') {
      const d = MovementSystem.travelVector(this.currentEdge, facing);
      this.vx = d.x * 90;
      this.vy = 0;
      return;
    }
    // Centre of the desktop: hop forward
    this.vx = (facing === 'left' ? -1 : 1) * 90;
    this.vy = 0;
  }

  setPosition(x, y) {
    this.x = x;
    this.y = y;
    this.clampToScreen();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = MovementSystem;
}
if (typeof window !== 'undefined') {
  window.MovementSystem = MovementSystem;
}
