/**
 * MAI Pixel Art Renderer
 * High-performance 2D canvas renderer for authentic chunky pixel-art kitten display.
 * Employs dirty-rect clearing to achieve near-zero CPU and GPU overhead on transparent desktop overlays.
 */

class PixelRenderer {
  constructor(canvas, config = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    this.ctx.imageSmoothingEnabled = false;

    this.scale = config.scale || 2.3; // Default 2.3x scale (~83x83 on desktop)
    this.frameWidth = 36;
    this.frameHeight = 36;

    this.spritesheet = null;
    this.isLoaded = false;

    // Dirty-rectangle tracking to avoid full canvas repaints
    this.dirtyRect = null;

    // Optional visual affection particles (soft purr hearts/sparks)
    this.particles = [];
    // Rects where hearts were drawn last frame: they drift ABOVE the cat,
    // outside her dirty rect, so they have to be cleared explicitly or they
    // leave permanent ghost trails on the overlay.
    this.prevParticleRects = [];

    // Render-on-change: the picture only gets repainted when the frame,
    // position, rotation, particle count or scale actually changed. A static
    // (sitting/sleeping) cat therefore stops damaging the layer entirely,
    // which lets the compositor idle instead of re-compositing the fullscreen
    // overlay 60x per second (see MEMORY_OPTIMISATION.md).
    this._lastDrawKey = null;
    this._forceDraw = true; // first draw, and redraws after resize/scale changes
  }

  /** Make the next render() paint unconditionally (resize, scale change). */
  invalidate() {
    this._forceDraw = true;
  }

  loadSpritesheet(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.spritesheet = img;
        this.isLoaded = true;
        resolve();
      };
      img.onerror = reject;
      img.src = src;
    });
  }

  resize(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx.imageSmoothingEnabled = false;
    this.dirtyRect = null;
    this.invalidate();
  }

  setScale(scale) {
    if (scale !== this.scale) {
      this.scale = scale;
      this.invalidate();
    }
  }

  addAffectionParticle(x, y, catVelocity = { x: 0, y: 0 }) {
    // Spawn hearts over her head, scaled to the current character size.
    // They inherit a share of her velocity, so the trail follows her instead
    // of hanging in one spot, and die out within ~1.2s.
    const w = this.frameWidth * this.scale;
    const h = this.frameHeight * this.scale;

    while (this.particles.length >= 40) this.particles.shift();

    for (let i = 0; i < 2; i++) {
      this.particles.push({
        x: x + w * 0.3 + Math.random() * w * 0.4,
        y: y + Math.random() * h * 0.25,
        vx: catVelocity.x * 0.35 + (Math.random() - 0.5) * 14,
        vy: catVelocity.y * 0.35 - 24 - Math.random() * 16 - i * 7,
        life: 1.0,
        decay: 0.85 + Math.random() * 0.3   // gone within ~1.05–1.25 s
      });
    }
  }

  /**
   * Main render call
   * @param {number} x - Cat top-left X coordinate
   * @param {number} y - Cat top-left Y coordinate
   * @param {object} frameData - Sprite sheet frame coordinates { x, y, width, height }
   * @param {number} deltaSec - delta time in seconds
   * @param {number} rotation - radians to spin the sprite around its centre so
   *   her legs stay glued to whatever edge she is on (0 / ±π/2 / π). The frame
   *   is square, so a right-angle rotation keeps the dirty rect exactly valid.
   */
  render(x, y, frameData, deltaSec = 0.016, rotation = 0) {
    if (!this.isLoaded || !this.spritesheet) return;

    const renderW = Math.round(this.frameWidth * this.scale);
    const renderH = Math.round(this.frameHeight * this.scale);

    const drawX = Math.round(x);
    const drawY = Math.round(y);

    // Nothing changed since the last paint and no hearts are animating:
    // skip the clear+draw entirely so the layer stays undamaged. (Hearts
    // always force a repaint — they move inside this method — and their
    // disappearance changes the key, which clears their last rects.)
    const drawKey = frameData
      ? `${frameData.x},${frameData.y},${frameData.width},${frameData.height}`
      : 'none';
    const changeKey = `${drawKey}|${drawX},${drawY}|${rotation}|${this.particles.length}`;
    if (!this._forceDraw && this.particles.length === 0 && changeKey === this._lastDrawKey) {
      return;
    }

    // 1. Clear the previous frame: the cat's dirty rect, plus every heart we
    //    drew last time. Hearts float ABOVE her, outside her rect, so without
    //    this second pass they left permanent ghost trails on the overlay.
    if (this.dirtyRect) {
      const margin = 16;
      this.ctx.clearRect(
        Math.max(0, this.dirtyRect.x - margin),
        Math.max(0, this.dirtyRect.y - margin),
        this.dirtyRect.width + margin * 2,
        this.dirtyRect.height + margin * 2
      );
    }
    for (const r of this.prevParticleRects) {
      this.ctx.clearRect(r.x, r.y, r.width, r.height);
    }
    this.prevParticleRects.length = 0; // reuse the array, don't reallocate

    // 2. Render Kitten Sprite from Sprite Sheet (rotated onto her edge)
    if (frameData) {
      if (rotation) {
        this.ctx.save();
        this.ctx.translate(drawX + renderW / 2, drawY + renderH / 2);
        this.ctx.rotate(rotation);
        this.ctx.drawImage(
          this.spritesheet,
          frameData.x,
          frameData.y,
          frameData.width,
          frameData.height,
          -renderW / 2,
          -renderH / 2,
          renderW,
          renderH
        );
        this.ctx.restore();
      } else {
        this.ctx.drawImage(
          this.spritesheet,
          frameData.x,
          frameData.y,
          frameData.width,
          frameData.height,
          drawX,
          drawY,
          renderW,
          renderH
        );
      }
    }

    // 3. Affection hearts: rise, drift along with wherever she is moving,
    //    and fade out completely within ~1.1s of being spawned.
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * deltaSec;
      p.y += p.vy * deltaSec;
      p.life -= p.decay * deltaSec;

      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      const px = Math.round(p.x);
      const py = Math.round(p.y);
      this.ctx.fillStyle = `rgba(240, 124, 148, ${Math.max(0, p.life)})`;
      // Tiny 3x3 pixel heart
      this.ctx.fillRect(px, py, 3, 3);
      this.ctx.fillRect(px - 2, py - 2, 2, 2);
      this.ctx.fillRect(px + 3, py - 2, 2, 2);

      // Remember exactly where it was drawn so next frame can erase it
      this.prevParticleRects.push({ x: px - 3, y: py - 3, width: 10, height: 10 });
    }

    // 4. Update dirty rectangle to current bounds (reused object: this runs
    //    every painted frame, so avoid a fresh allocation each time)
    if (frameData) {
      if (!this.dirtyRect) this.dirtyRect = { x: 0, y: 0, width: 0, height: 0 };
      this.dirtyRect.x = drawX;
      this.dirtyRect.y = drawY;
      this.dirtyRect.width = renderW;
      this.dirtyRect.height = renderH;
    } else {
      this.dirtyRect = null;
    }

    this._lastDrawKey = changeKey;
    this._forceDraw = false;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PixelRenderer;
}
if (typeof window !== 'undefined') {
  window.PixelRenderer = PixelRenderer;
}
