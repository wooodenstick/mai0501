/**
 * MAI Physics Engine
 * Lightweight, dedicated 2D physics simulation for throwing, falling, air resistance,
 * soft boundary collision damping, and landing detection.
 */

class PhysicsEngine {
  constructor(config = {}) {
    this.gravity = config.gravity !== undefined ? config.gravity : 880;          // px/s^2
    this.airResistance = config.airResistance !== undefined ? config.airResistance : 0.988; // decay factor
    this.bounceDamping = config.bounceDamping !== undefined ? config.bounceDamping : 0.28;   // soft cat landing
    this.maxVelocity = config.maxVelocity !== undefined ? config.maxVelocity : 1200;       // px/s clamp
    this.throwMultiplier = config.throwMultiplier !== undefined ? config.throwMultiplier : 0.85;

    // Active state
    this.isActive = false;
    this.vx = 0;
    this.vy = 0;
    this.x = 0;
    this.y = 0;

    this.onLandingCallback = null;
  }

  launch(startX, startY, velocityX, velocityY, onLanding) {
    this.x = startX;
    this.y = startY;

    // Apply throw multiplier and clamp
    let vx = velocityX * this.throwMultiplier;
    let vy = velocityY * this.throwMultiplier;

    const speed = Math.hypot(vx, vy);
    if (speed > this.maxVelocity) {
      const scale = this.maxVelocity / speed;
      vx *= scale;
      vy *= scale;
    }

    this.vx = vx;
    this.vy = vy;
    this.isActive = true;
    this.onLandingCallback = onLanding;
  }

  stop() {
    this.isActive = false;
    this.vx = 0;
    this.vy = 0;
  }

  /**
   * Fixed physics step
   * @param {number} deltaSec - delta time in seconds
   * @param {object} bounds - screen bounds { width, height }
   * @param {object} catSize - cat dimensions { width, height }
   */
  update(deltaSec, bounds, catSize) {
    if (!this.isActive) return null;

    // Apply gravity
    this.vy += this.gravity * deltaSec;

    // Apply air resistance
    this.vx *= Math.pow(this.airResistance, deltaSec * 60);
    this.vy *= Math.pow(this.airResistance, deltaSec * 60);

    // Integrate position
    this.x += this.vx * deltaSec;
    this.y += this.vy * deltaSec;

    const maxX = Math.max(0, bounds.width - catSize.width);
    const maxY = Math.max(0, bounds.height - catSize.height);

    let collided = false;

    // Left wall collision
    if (this.x <= 0) {
      this.x = 0;
      this.vx = -this.vx * this.bounceDamping;
      collided = true;
    }
    // Right wall collision
    else if (this.x >= maxX) {
      this.x = maxX;
      this.vx = -this.vx * this.bounceDamping;
      collided = true;
    }

    // Top ceiling collision
    if (this.y <= 0) {
      this.y = 0;
      this.vy = -this.vy * this.bounceDamping;
      collided = true;
    }
    // Bottom ground collision (Landing surface)
    else if (this.y >= maxY) {
      this.y = maxY;
      // If moving slowly enough or after a soft bounce, trigger landing
      if (Math.abs(this.vy) < 120 && Math.abs(this.vx) < 100) {
        this.isActive = false;
        this.vx = 0;
        this.vy = 0;
        if (this.onLandingCallback) {
          this.onLandingCallback(this.x, this.y);
        }
        return {
          x: this.x,
          y: this.y,
          landed: true
        };
      } else {
        // Soft damp bounce
        this.vy = -this.vy * this.bounceDamping;
        this.vx *= 0.7; // ground friction
      }
    }

    return {
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      landed: false
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PhysicsEngine;
}
if (typeof window !== 'undefined') {
  window.PhysicsEngine = PhysicsEngine;
}
