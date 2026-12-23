/**
 * MAI (mai0501) - Kitten Anatomical Frame Generator (Stubby Legs Edition)
 * Features short, chunky, adorable kitten legs and tiny paws with low ground clearance.
 * Matches the reference images where the kitten has short stubby limbs and chubby proportions.
 */

const {
  WIDTH,
  HEIGHT,
  createGrid,
  fillRect,
  setPixel,
  drawLine,
  mirrorGrid,
  gridToPNG,
  PALETTE
} = require('./generate_sprites');

/**
 * Renders a full-body chunky pixel kitten with short, stubby legs on a 36x36 grid.
 */
function renderKitten(options = {}) {
  const grid = createGrid();

  const {
    postureType = 'standing',
    headBob = 0,
    headTilt = 0,
    eyeState = 'open',
    torsoY = 0,
    frontLegOffset = [0, 0],
    backLegOffset = [0, 0],
    tailPose = 'upright',
    isPetted = false
  } = options;

  // Ground plane anchored to frame bottom so cat sticks to screen edges
  const groundY = 35;

  // ==========================================
  // 1. SLEEPING CURLED BALL (Reference: Image 3)
  // ==========================================
  if (postureType === 'sleeping_curl') {
    const cy = 26 + torsoY;

    // Outer dark outline circle (curled kitten)
    fillRect(grid, 7, cy - 6, 21, 15, 'O');
    fillRect(grid, 9, cy - 8, 17, 18, 'O');

    // Grey kitten body
    fillRect(grid, 8, cy - 5, 19, 13, 'G');
    fillRect(grid, 10, cy - 7, 15, 16, 'G');

    // Dark tabby stripes along outer spine curve
    drawLine(grid, 12, cy - 7, 13, cy - 3, 'D');
    drawLine(grid, 17, cy - 7, 18, cy - 3, 'D');
    drawLine(grid, 22, cy - 6, 23, cy - 2, 'D');

    // White belly patch & tucked tiny paws
    fillRect(grid, 14, cy + 1, 8, 6, 'W');
    fillRect(grid, 11, cy + 3, 3, 2, 'W'); // Tiny tucked paw

    // Head curled into flank
    fillRect(grid, 7, cy, 10, 8, 'G');
    fillRect(grid, 8, cy + 1, 6, 6, 'W'); // White muzzle

    // Sleeping eye
    setPixel(grid, 11, cy + 2, 'O');
    setPixel(grid, 12, cy + 2, 'O');

    // Pink nose
    setPixel(grid, 8, cy + 4, 'P');
    setPixel(grid, 9, cy + 4, 'P');

    // White inner ear
    fillRect(grid, 10, cy - 4, 3, 3, 'E');
    fillRect(grid, 9, cy - 5, 2, 2, 'E');

    // Striped tail wrapping around
    drawLine(grid, 23, cy + 2, 25, cy + 5, 'O');
    drawLine(grid, 25, cy + 5, 17, cy + 9, 'O');
    drawLine(grid, 17, cy + 9, 8, cy + 7, 'O');

    drawLine(grid, 23, cy + 3, 24, cy + 5, 'D');
    drawLine(grid, 24, cy + 5, 18, cy + 8, 'G');
    drawLine(grid, 18, cy + 8, 13, cy + 7, 'D');
    fillRect(grid, 8, cy + 5, 3, 2, 'W'); // White tail tip

    return grid;
  }

  // ==========================================
  // 2. SLEEPING / LOAF (Reference: Image 4)
  // ==========================================
  if (postureType === 'sleeping_loaf') {
    const ly = 27 + torsoY;

    // Body Outline
    fillRect(grid, 6, ly, 22, 9, 'O');
    fillRect(grid, 8, ly - 2, 18, 11, 'O');

    // Grey fur
    fillRect(grid, 7, ly + 1, 20, 7, 'G');
    fillRect(grid, 9, ly - 1, 16, 9, 'G');

    // Vertical tabby stripes
    drawLine(grid, 12, ly - 1, 12, ly + 5, 'D');
    drawLine(grid, 16, ly - 1, 16, ly + 5, 'D');
    drawLine(grid, 20, ly - 1, 20, ly + 5, 'D');

    // White belly line & tucked paws (anchored to bottom)
    fillRect(grid, 9, ly + 5, 17, 2, 'W');
    fillRect(grid, 22, Math.min(ly + 4, 34), 3, 2, 'W'); // Tiny paw stub

    // Head resting low on paws
    const hy = ly - 3 + headBob;
    fillRect(grid, 21, hy, 12, 10, 'O');
    fillRect(grid, 22, hy + 1, 10, 8, 'G');

    // White blaze & muzzle
    fillRect(grid, 26, hy + 1, 3, 8, 'W');
    fillRect(grid, 24, hy + 5, 7, 3, 'W');

    // Ears
    fillRect(grid, 22, hy - 3, 3, 4, 'O');
    setPixel(grid, 23, hy - 2, 'E');
    fillRect(grid, 29, hy - 3, 3, 4, 'O');
    setPixel(grid, 30, hy - 2, 'E');

    // Pink nose
    setPixel(grid, 27, hy + 6, 'P');
    setPixel(grid, 28, hy + 6, 'P');

    // Eyes
    if (eyeState === 'open') {
      fillRect(grid, 24, hy + 4, 2, 2, 'K');
      fillRect(grid, 30, hy + 4, 2, 2, 'K');
    } else {
      drawLine(grid, 23, hy + 5, 25, hy + 5, 'O');
      drawLine(grid, 29, hy + 5, 31, hy + 5, 'O');
    }

    // Upright tail with white tip
    drawLine(grid, 7, ly + 3, 4, ly + 1, 'O');
    drawLine(grid, 4, ly + 1, 4, ly - 6, 'O');
    drawLine(grid, 4, ly - 6, 7, ly - 8, 'O');

    drawLine(grid, 6, ly + 2, 5, ly, 'G');
    drawLine(grid, 5, ly, 5, ly - 3, 'D');
    drawLine(grid, 5, ly - 3, 5, ly - 5, 'G');
    fillRect(grid, 5, ly - 7, 2, 2, 'W');

    return grid;
  }

  // ==========================================
  // 3. SITTING KITTEN (Reference: Image 2)
  // ==========================================
  if (postureType === 'sitting') {
    const sy = 20 + torsoY;
    const hx = 9 + headTilt;
    const hy = sy + headBob;

    // Tail (curled up closely on right)
    const tailY = sy + 9;
    drawLine(grid, 23, tailY + 5, 27, tailY + 4, 'O');
    drawLine(grid, 27, tailY + 4, 28, tailY + 1, 'O');
    drawLine(grid, 28, tailY + 1, 28, tailY - 4, 'O');
    drawLine(grid, 28, tailY - 4, 26, tailY - 6, 'O');

    drawLine(grid, 24, tailY + 4, 26, tailY + 3, 'G');
    drawLine(grid, 27, tailY + 1, 27, tailY - 1, 'D');
    drawLine(grid, 27, tailY - 2, 27, tailY - 3, 'G');
    fillRect(grid, 26, tailY - 5, 2, 2, 'W'); // White tip

    // Chunky kitten body sitting directly on ground
    const by = hy + 8;
    fillRect(grid, 9, by, 16, 9, 'O');
    fillRect(grid, 8, by + 1, 18, 7, 'O');

    fillRect(grid, 10, by + 1, 14, 7, 'G');
    fillRect(grid, 9, by + 2, 16, 5, 'G');

    // Tabby stripes
    drawLine(grid, 10, by + 1, 10, by + 5, 'D');
    drawLine(grid, 12, by + 1, 12, by + 4, 'D');
    drawLine(grid, 22, by + 1, 22, by + 4, 'D');
    drawLine(grid, 24, by + 1, 24, by + 5, 'D');

    // White chest bib
    fillRect(grid, 14, by + 1, 6, 6, 'W');

    // Short, stubby front paws pinned to bottom edge
    const pawY = 34;
    fillRect(grid, 12, pawY, 3, 2, 'W');
    fillRect(grid, 19, pawY, 3, 2, 'W');
    setPixel(grid, 11, pawY + 1, 'O');
    setPixel(grid, 15, pawY + 1, 'O');
    setPixel(grid, 18, pawY + 1, 'O');
    setPixel(grid, 22, pawY + 1, 'O');

    // Head
    renderKittenHead(grid, hx, hy, eyeState, isPetted);

    return grid;
  }

  // ==========================================
  // 4. RUNNING KITTEN (Reference: Image 1 - short limbs!)
  // ==========================================
  if (postureType === 'running') {
    const ry = 15 + torsoY + 12;

    // Body angled
    fillRect(grid, 9, ry + 1, 16, 8, 'O');
    fillRect(grid, 11, ry, 13, 9, 'O');

    fillRect(grid, 10, ry + 2, 14, 6, 'G');
    fillRect(grid, 12, ry + 1, 11, 7, 'G');
    drawLine(grid, 14, ry + 1, 14, ry + 5, 'D');
    drawLine(grid, 18, ry + 1, 18, ry + 5, 'D');

    // White belly
    fillRect(grid, 13, ry + 5, 8, 2, 'W');

    // Short stubby running paws (grounded contact, lifted in stride/jump frames)
    const pawClamp = (y) => Math.min(y, 34);
    // Front paws reaching out (short stubs)
    fillRect(grid, 23 + frontLegOffset[0], pawClamp(ry + 6 + frontLegOffset[1]), 3, 2, 'W');
    setPixel(grid, 22 + frontLegOffset[0], Math.min(ry + 6 + frontLegOffset[1], 34), 'O');

    fillRect(grid, 20 + frontLegOffset[0], pawClamp(ry + 7 + frontLegOffset[1]), 2, 2, 'W');

    // Back paws kicking back (short stubs)
    fillRect(grid, 7 + backLegOffset[0], pawClamp(ry + 6 + backLegOffset[1]), 3, 2, 'W');
    setPixel(grid, 10 + backLegOffset[0], Math.min(ry + 6 + backLegOffset[1] + 1, 35), 'O');

    fillRect(grid, 9 + backLegOffset[0], pawClamp(ry + 7 + backLegOffset[1]), 2, 2, 'W');

    // Upright running tail
    drawLine(grid, 9, ry + 2, 6, ry - 1, 'O');
    drawLine(grid, 6, ry - 1, 6, ry - 7, 'O');
    drawLine(grid, 6, ry - 7, 9, ry - 9, 'O');

    drawLine(grid, 8, ry + 1, 7, ry, 'D');
    drawLine(grid, 7, ry - 1, 7, ry - 4, 'G');
    drawLine(grid, 7, ry - 4, 8, ry - 6, 'D');
    fillRect(grid, 7, ry - 8, 2, 2, 'W'); // White tail tip

    // Head
    renderKittenHead(grid, 17, ry - 5 + headBob, eyeState, isPetted);

    return grid;
  }

  // ==========================================
  // 5. CARRIED KITTEN (Short dangling stubs!)
  // ==========================================
  if (postureType === 'carried') {
    const cy = 11 + torsoY;

    // Torso
    fillRect(grid, 12, cy + 6, 12, 10, 'O');
    fillRect(grid, 13, cy + 7, 10, 8, 'G');

    drawLine(grid, 13, cy + 9, 22, cy + 9, 'D');
    drawLine(grid, 13, cy + 12, 22, cy + 12, 'D');
    fillRect(grid, 15, cy + 8, 6, 6, 'W');

    // Short dangling stubby paws (only 2x2 white mittens!)
    fillRect(grid, 12 + frontLegOffset[0], cy + 15, 2, 2, 'W');
    fillRect(grid, 21 + frontLegOffset[0], cy + 15, 2, 2, 'W');
    fillRect(grid, 14 + backLegOffset[0], cy + 16, 2, 2, 'W');
    fillRect(grid, 19 + backLegOffset[0], cy + 16, 2, 2, 'W');

    // Loose tail
    drawLine(grid, 18, cy + 14, 18, cy + 20, 'O');
    drawLine(grid, 17, cy + 15, 17, cy + 18, 'D');
    fillRect(grid, 16, cy + 19, 2, 2, 'W');

    // Head
    renderKittenHead(grid, 11, cy - 2 + headBob, eyeState, isPetted);

    return grid;
  }

  // ==========================================
  // 6. THROWN / FALLING KITTEN (Short stubs!)
  // ==========================================
  if (postureType === 'falling') {
    const fy = 11 + torsoY;

    fillRect(grid, 11, fy + 4, 14, 9, 'O');
    fillRect(grid, 12, fy + 5, 12, 7, 'G');
    fillRect(grid, 14, fy + 6, 8, 5, 'W');

    drawLine(grid, 13, fy + 6, 13, fy + 9, 'D');
    drawLine(grid, 22, fy + 6, 22, fy + 9, 'D');

    // Short stubby splayed paws
    fillRect(grid, 9, fy + 12, 2, 2, 'W');
    fillRect(grid, 24, fy + 12, 2, 2, 'W');
    fillRect(grid, 11, fy + 14, 2, 2, 'W');
    fillRect(grid, 22, fy + 14, 2, 2, 'W');

    // Trailing tail
    drawLine(grid, 18, fy + 3, 18, fy - 3, 'O');
    drawLine(grid, 17, fy + 2, 17, fy - 1, 'D');
    fillRect(grid, 16, fy - 3, 2, 2, 'W');

    // Head
    renderKittenHead(grid, 11, fy - 4 + headBob, eyeState, isPetted);

    return grid;
  }

  // ==========================================
  // 7. STRETCHING KITTEN
  // ==========================================
  if (postureType === 'stretching') {
    const gy = groundY;

    // Front paws flat on floor (anchored to bottom edge)
    fillRect(grid, 23, gy - 1, 4, 2, 'W');

    // Low chest
    fillRect(grid, 16, gy - 5, 8, 4, 'W');
    fillRect(grid, 15, gy - 6, 7, 5, 'G');

    // Short elevated rump
    fillRect(grid, 8, gy - 12, 9, 8, 'O');
    fillRect(grid, 9, gy - 11, 7, 6, 'G');
    drawLine(grid, 11, gy - 11, 11, gy - 6, 'D');
    drawLine(grid, 14, gy - 11, 14, gy - 6, 'D');

    // Short hind paw
    fillRect(grid, 8, gy - 1, 3, 2, 'W');

    // Tail straight up
    drawLine(grid, 8, gy - 11, 6, gy - 19, 'O');
    drawLine(grid, 7, gy - 12, 6, gy - 16, 'D');
    fillRect(grid, 6, gy - 20, 2, 2, 'W');

    // Head
    renderKittenHead(grid, 19, gy - 7, eyeState, isPetted);

    return grid;
  }

  // ==========================================
  // 8. DEFAULT: STANDING & WALKING KITTEN (Short Stubby Legs!)
  // ==========================================
  // Shifted down so paws stick to the absolute bottom edge of the frame.
  const wy = 15 + torsoY + 10;
  const hx = 16 + headTilt;
  const hy = wy - 5 + headBob;

  // A. TAIL (Curved upright tail with white tip)
  const tx = 7;
  const ty = wy + 4;
  drawLine(grid, tx + 3, ty + 1, tx, ty - 2, 'O');
  drawLine(grid, tx, ty - 2, tx, ty - 8, 'O');
  drawLine(grid, tx, ty - 8, tx + 2, ty - 10, 'O');

  drawLine(grid, tx + 2, ty, tx + 1, ty - 1, 'G');
  drawLine(grid, tx + 1, ty - 2, tx + 1, ty - 4, 'D');
  drawLine(grid, tx + 1, ty - 5, tx + 1, ty - 7, 'G');
  fillRect(grid, tx + 1, ty - 9, 2, 2, 'W'); // White tip

  // B. BODY (Chunky kitten torso, low clearance)
  fillRect(grid, 9, wy + 1, 16, 9, 'O');
  fillRect(grid, 10, wy, 14, 10, 'O');

  fillRect(grid, 10, wy + 2, 14, 8, 'G');
  fillRect(grid, 11, wy + 1, 12, 9, 'G');

  // Vertical dark tabby stripes
  drawLine(grid, 13, wy + 1, 13, wy + 6, 'D');
  drawLine(grid, 17, wy + 1, 17, wy + 6, 'D');
  drawLine(grid, 21, wy + 1, 21, wy + 6, 'D');

  // White chest & belly bib
  fillRect(grid, 18, wy + 2, 5, 4, 'W');
  fillRect(grid, 12, wy + 6, 9, 2, 'W');

  // C. SHORT STUBBY LEGS (paws pinned to frame bottom for edge contact)
  const legY = 34;

  // Hind paws (tiny 2x2 white blocks)
  fillRect(grid, 10 + backLegOffset[0], legY, 3, 2, 'W');
  setPixel(grid, 9 + backLegOffset[0], legY + 1, 'O');

  fillRect(grid, 13 - backLegOffset[0], legY, 2, 2, 'W');

  // Front paws (tiny 2x2 white blocks)
  fillRect(grid, 19 + frontLegOffset[0], legY, 2, 2, 'W');

  fillRect(grid, 22 - frontLegOffset[0], legY, 3, 2, 'W');
  setPixel(grid, 24 - frontLegOffset[0], legY + 1, 'O');

  // D. HEAD
  renderKittenHead(grid, hx, hy, eyeState, isPetted);

  return grid;
}

/**
 * Adorable Kitten Head (chunky, big eyes, pink nose, white inner ears)
 */
function renderKittenHead(grid, x, y, eyeState = 'open', isPetted = false) {
  x = Math.floor(x);
  y = Math.floor(y);

  // 1. EARS
  // Left ear
  fillRect(grid, x + 1, y - 4, 4, 5, 'O');
  fillRect(grid, x + 2, y - 3, 2, 3, 'E'); // White inside
  setPixel(grid, x + 2, y - 2, 'E');

  // Right ear
  fillRect(grid, x + 9, y - 4, 4, 5, 'O');
  fillRect(grid, x + 10, y - 3, 2, 3, 'E'); // White inside
  setPixel(grid, x + 10, y - 2, 'E');

  // 2. HEAD OUTLINE & SHAPE
  fillRect(grid, x, y, 14, 10, 'O');
  fillRect(grid, x - 1, y + 2, 16, 6, 'O'); // Cheek width

  // Grey fur base
  fillRect(grid, x + 1, y + 1, 12, 8, 'G');
  fillRect(grid, x, y + 3, 14, 4, 'G');

  // Whisker tufts (side pixels poking out)
  setPixel(grid, x - 1, y + 3, 'L');
  setPixel(grid, x - 1, y + 5, 'L');
  setPixel(grid, x + 14, y + 3, 'L');
  setPixel(grid, x + 14, y + 5, 'L');

  // 3. TABBY FOREHEAD STRIPES
  drawLine(grid, x + 2, y + 1, x + 3, y + 3, 'D');
  drawLine(grid, x + 10, y + 1, x + 11, y + 3, 'D');
  drawLine(grid, x + 6, y + 1, x + 7, y + 2, 'D');

  // 4. WHITE CENTER BLAZE & MUZZLE
  fillRect(grid, x + 5, y + 2, 4, 6, 'W');
  fillRect(grid, x + 3, y + 5, 8, 3, 'W');

  // 5. CUTE PINK NOSE (#F07C94)
  fillRect(grid, x + 6, y + 5, 2, 1, 'P');

  // 6. EYES
  if (isPetted || eyeState === 'happy_squint') {
    // Happy crescent squint `^ . ^`
    setPixel(grid, x + 2, y + 4, 'O');
    setPixel(grid, x + 3, y + 3, 'O');
    setPixel(grid, x + 4, y + 4, 'O');

    setPixel(grid, x + 9, y + 4, 'O');
    setPixel(grid, x + 10, y + 3, 'O');
    setPixel(grid, x + 11, y + 4, 'O');
  } else if (eyeState === 'blink' || eyeState === 'closed') {
    drawLine(grid, x + 2, y + 4, x + 4, y + 4, 'O');
    drawLine(grid, x + 9, y + 4, x + 11, y + 4, 'O');
  } else if (eyeState === 'half') {
    fillRect(grid, x + 3, y + 4, 2, 1, 'K');
    fillRect(grid, x + 9, y + 4, 2, 1, 'K');
  } else {
    // Open eyes: amber iris (#C2B269), ink pupil, white catchlight
    fillRect(grid, x + 3, y + 3, 2, 2, 'A');
    setPixel(grid, x + 3, y + 3, 'K');
    setPixel(grid, x + 2, y + 2, 'H');

    fillRect(grid, x + 9, y + 3, 2, 2, 'A');
    setPixel(grid, x + 9, y + 3, 'K');
    setPixel(grid, x + 8, y + 2, 'H');
  }
}

/**
 * Vertical Climbing Kitten (short stubby paws)
 */
function renderClimbingKitten(frame = 0, descending = false) {
  const grid = createGrid();
  const cy = 13;

  const stagger = (frame % 4);
  const l1 = stagger === 0 ? -1 : 0;
  const l2 = stagger === 2 ? -1 : 0;

  fillRect(grid, 12, cy, 12, 14, 'O');
  fillRect(grid, 13, cy + 1, 10, 12, 'G');

  drawLine(grid, 13, cy + 3, 22, cy + 3, 'D');
  drawLine(grid, 13, cy + 7, 22, cy + 7, 'D');
  drawLine(grid, 13, cy + 10, 22, cy + 10, 'D');

  fillRect(grid, 15, cy + 2, 6, 10, 'W');

  // Tiny stubby gripping paws (only 2x2 pixels)
  fillRect(grid, 23, cy + 2 + (descending ? -l1 : l1), 2, 2, 'W');
  fillRect(grid, 23, cy + 7 + (descending ? -l2 : l2), 2, 2, 'W');
  fillRect(grid, 23, cy + 11 + (descending ? -l1 : l1), 2, 2, 'W');

  if (!descending) {
    renderKittenHead(grid, 11, cy - 6, 'open', false);
    drawLine(grid, 15, cy + 13, 12, cy + 18, 'O');
    drawLine(grid, 14, cy + 14, 13, cy + 17, 'D');
    fillRect(grid, 11, cy + 18, 2, 2, 'W');
  } else {
    renderKittenHead(grid, 11, cy + 13, 'open', false);
    drawLine(grid, 15, cy, 12, cy - 4, 'O');
    drawLine(grid, 14, cy - 1, 13, cy - 3, 'D');
    fillRect(grid, 11, cy - 5, 2, 2, 'W');
  }

  return grid;
}

module.exports = {
  renderKitten,
  renderClimbingKitten,
  mirrorGrid,
  gridToPNG
};
