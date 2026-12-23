/**
 * MAI Interaction Controller
 * Manages pointer hit-testing, petting gesture recognition,
 * pickup spring-follow, release velocity tracking, and click-through toggling.
 */

class InteractionController {
  constructor(config = {}) {
    this.config = Object.assign({
      pickupThresholdMs: 180,       // ms hold before pickup activates
      dragDistanceThreshold: 8,     // px drag before pickup activates
      cursorHistoryWindowMs: 150,   // rolling window for throw velocity
      springStiffness: 0.22,        // soft feline follow feel
      springDamping: 0.75,
      soundEnabled: false
    }, config);

    // State
    this.isPointerOver = false;
    this.isMouseDown = false;
    this.isCarrying = false;
    this.mouseDownTime = 0;
    this.mouseDownPos = { x: 0, y: 0 };
    this.currentCursorPos = { x: 0, y: 0 };

    // Rolling cursor history for velocity calculation: [{ x, y, time }]
    this.cursorHistory = [];

    // Follow spring state
    this.carriedPos = { x: 0, y: 0 };
    this.carriedVelocity = { x: 0, y: 0 };

    // Consecutive petting counter
    this.pettingCount = 0;
    this.lastPetTime = 0;

    // Callbacks
    this.onPet = null;
    this.onPickup = null;
    this.onThrow = null;
    this.onHoverChange = null;
  }

  /**
   * Called on pointermove from window
   */
  handlePointerMove(mouseX, mouseY, catBounds) {
    this.currentCursorPos = { x: mouseX, y: mouseY };
    const now = performance.now();

    // Add to rolling history
    this.cursorHistory.push({ x: mouseX, y: mouseY, time: now });
    // Prune history older than window
    const cutoff = now - this.config.cursorHistoryWindowMs;
    while (this.cursorHistory.length > 0 && this.cursorHistory[0].time < cutoff) {
      this.cursorHistory.shift();
    }

    // Check hit test over cat
    const isOver = (
      mouseX >= catBounds.x &&
      mouseX <= catBounds.x + catBounds.width &&
      mouseY >= catBounds.y &&
      mouseY <= catBounds.y + catBounds.height
    );

    if (isOver !== this.isPointerOver && !this.isCarrying) {
      this.isPointerOver = isOver;
      if (this.onHoverChange) {
        this.onHoverChange(isOver);
      }
    }

    // If mouse is down, check if drag threshold reached for pickup
    if (this.isMouseDown && !this.isCarrying) {
      const dist = Math.hypot(mouseX - this.mouseDownPos.x, mouseY - this.mouseDownPos.y);
      const elapsed = now - this.mouseDownTime;
      if (dist >= this.config.dragDistanceThreshold || elapsed >= this.config.pickupThresholdMs) {
        this.startPickup(catBounds);
      }
    }
  }

  /**
   * Called on pointerdown
   */
  handlePointerDown(mouseX, mouseY, catBounds) {
    const isOver = (
      mouseX >= catBounds.x &&
      mouseX <= catBounds.x + catBounds.width &&
      mouseY >= catBounds.y &&
      mouseY <= catBounds.y + catBounds.height
    );

    if (!isOver) return false;

    this.isMouseDown = true;
    this.mouseDownTime = performance.now();
    this.mouseDownPos = { x: mouseX, y: mouseY };
    this.currentCursorPos = { x: mouseX, y: mouseY };
    this.cursorHistory = [{ x: mouseX, y: mouseY, time: this.mouseDownTime }];

    return true;
  }

  /**
   * Called on pointerup
   */
  handlePointerUp(mouseX, mouseY, catBounds) {
    if (!this.isMouseDown && !this.isCarrying) return;

    const now = performance.now();
    const elapsed = now - this.mouseDownTime;
    const dist = Math.hypot(mouseX - this.mouseDownPos.x, mouseY - this.mouseDownPos.y);

    if (this.isCarrying) {
      // User was carrying MAI: calculate throw release velocity
      this.endPickupAndThrow(catBounds);
    } else if (elapsed < this.config.pickupThresholdMs && dist < this.config.dragDistanceThreshold) {
      // User clicked quickly without dragging: trigger PETTING
      this.triggerPetting(mouseX, mouseY, catBounds);
    }

    this.isMouseDown = false;
    this.isCarrying = false;
  }

  startPickup(catBounds) {
    this.isCarrying = true;
    this.carriedPos = { x: catBounds.x, y: catBounds.y };
    this.carriedVelocity = { x: 0, y: 0 };

    if (this.onPickup) {
      this.onPickup(this.carriedPos.x, this.carriedPos.y);
    }
  }

  endPickupAndThrow(catBounds) {
    this.isCarrying = false;

    // Calculate velocity from rolling history
    let vx = 0;
    let vy = 0;

    // A stationary hold sends no pointer moves, so expire old motion here too.
    const cutoff = performance.now() - this.config.cursorHistoryWindowMs;
    while (this.cursorHistory.length && this.cursorHistory[0].time < cutoff) {
      this.cursorHistory.shift();
    }
    if (this.cursorHistory.length >= 2) {
      const oldest = this.cursorHistory[0];
      const newest = this.cursorHistory[this.cursorHistory.length - 1];
      const dt = (newest.time - oldest.time) / 1000; // seconds

      if (dt > 0.01) {
        vx = (newest.x - oldest.x) / dt;
        vy = (newest.y - oldest.y) / dt;
      }
    }

    if (this.onThrow) {
      this.onThrow(this.carriedPos.x, this.carriedPos.y, vx, vy);
    }
  }

  triggerPetting(clickX, clickY, catBounds) {
    const now = performance.now();
    if (now - this.lastPetTime < 3000) {
      this.pettingCount++;
    } else {
      this.pettingCount = 1;
    }
    this.lastPetTime = now;

    // Relative click position on cat body (e.g. head vs back)
    const relX = (clickX - catBounds.x) / catBounds.width;
    const relY = (clickY - catBounds.y) / catBounds.height;

    const isNearHead = relX > 0.5; // Facing right head is on right side

    if (this.onPet) {
      this.onPet({
        isNearHead,
        consecutivePets: this.pettingCount,
        relX,
        relY
      });
    }
  }

  /**
   * Update spring follow while cat is being carried
   */
  updateCarried(deltaSec, catBounds) {
    if (!this.isCarrying) return null;

    // Center cat slightly below the cursor as if held by scruff or gently supported
    const targetX = this.currentCursorPos.x - catBounds.width * 0.5;
    const targetY = this.currentCursorPos.y - catBounds.height * 0.35;

    // Soft spring physics for natural organic holding feel
    const dx = targetX - this.carriedPos.x;
    const dy = targetY - this.carriedPos.y;

    const ax = dx * (this.config.springStiffness * 400);
    const ay = dy * (this.config.springStiffness * 400);

    this.carriedVelocity.x = (this.carriedVelocity.x + ax * deltaSec) * this.config.springDamping;
    this.carriedVelocity.y = (this.carriedVelocity.y + ay * deltaSec) * this.config.springDamping;

    this.carriedPos.x += this.carriedVelocity.x * deltaSec;
    this.carriedPos.y += this.carriedVelocity.y * deltaSec;

    return {
      x: this.carriedPos.x,
      y: this.carriedPos.y
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = InteractionController;
}
if (typeof window !== 'undefined') {
  window.InteractionController = InteractionController;
}
