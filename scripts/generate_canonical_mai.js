/**
 * MAI (mai0501) - Canonical 64x64 Character Sprite
 * Hand-built pixel-art kitten matching the reference identity:
 * large head, right-facing low walking pose, upright ears with white/off-white
 * inner ears, one large expressive eye, small dark nose, white muzzle,
 * grey/white coat, short legs, raised banded tail. Transparent background.
 */

// The active portrait and atlas must always use the same four-colour pose.
if (require.main === module && !process.argv.includes('--legacy')) {
  require('./build_all_animations');
  return;
}

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const W = 64;
const H = 64;

const PALETTE = {
  '.': [0, 0, 0, 0],              // transparent
  'O': [49, 53, 59, 255],         // ink outline / closed eye (#31353B)
  'K': [49, 53, 59, 255],         // ink outline / pupil (#31353B)
  'C': [86, 92, 100, 255],        // dark grey shade (#565C64)
  'D': [61, 66, 73, 255],         // charcoal grey shade (#3D4249)
  'M': [109, 115, 123, 255],     // grey coat (#6D737B)
  'L': [200, 196, 186, 255],     // light warm grey highlight (#C8C4BA)
  'W': [250, 249, 246, 255],     // off-white fur (#FAFAF6)
  'I': [239, 236, 228, 255],     // warm off-white inner ear (#EFECE4)
  'A': [194, 178, 105, 255],     // Amber iris (#C2B269)
  'P': [181, 141, 144, 255]      // Dusty rose nose (#B58D90)
};

function createGrid() {
  return Array.from({ length: H }, () => new Array(W).fill('.'));
}

function set(grid, x, y, ch) {
  x = Math.round(x); y = Math.round(y);
  if (x >= 0 && x < W && y >= 0 && y < H) grid[y][x] = ch;
}

function rect(grid, x, y, w, h, ch) {
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) set(grid, x + dx, y + dy, ch);
}

function ellipse(grid, cx, cy, rx, ry, ch) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1.02) set(grid, x, y, ch);
    }
  }
}

function line(grid, x0, y0, x1, y1, ch) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  while (true) {
    set(grid, x0, y0, ch);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}

function thickLine(grid, x0, y0, x1, y1, ch, r = 1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 0 : i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
      if (ox * ox + oy * oy <= r * r + 0.5) set(grid, x + ox, y + oy, ch);
    }
  }
}

function triangle(grid, p1, p2, p3, ch) {
  const minX = Math.min(p1[0], p2[0], p3[0]), maxX = Math.max(p1[0], p2[0], p3[0]);
  const minY = Math.min(p1[1], p2[1], p3[1]), maxY = Math.max(p1[1], p2[1], p3[1]);
  const sign = (ax, ay, bx, by, cx, cy) => (ax - cx) * (by - cy) - (bx - cx) * (ay - cy);
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const d1 = sign(x, y, p1[0], p1[1], p2[0], p2[1]);
    const d2 = sign(x, y, p2[0], p2[1], p3[0], p3[1]);
    const d3 = sign(x, y, p3[0], p3[1], p1[0], p1[1]);
    const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
    if (!(hasNeg && hasPos)) set(grid, x, y, ch);
  }
}

function outline(grid) {
  const mask = grid.map(row => row.map(ch => ch !== '.'));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!mask[y][x] || grid[y][x] === 'K') continue;
    const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1 ||
      !mask[y][x - 1] || !mask[y][x + 1] || !mask[y - 1][x] || !mask[y + 1][x];
    if (edge) grid[y][x] = 'K';
  }
}

function render() {
  const g = createGrid();

  // ---------------------------------------------------------------
  // 1. TAIL (raised behind the body, on the left)
  // ---------------------------------------------------------------
  const tail = [[13, 42], [11, 37], [9, 32], [7, 27], [6, 22], [7, 18], [9, 15]];
  for (let i = 0; i < tail.length - 1; i++) {
    thickLine(g, tail[i][0], tail[i][1], tail[i + 1][0], tail[i + 1][1], 'M', 2);
  }
  // darker horizontal bands
  rect(g, 9, 37, 4, 2, 'D');
  rect(g, 6, 31, 4, 2, 'D');
  rect(g, 4, 25, 4, 2, 'D');
  rect(g, 5, 19, 4, 2, 'D');
  rect(g, 8, 14, 3, 2, 'C');

  // ---------------------------------------------------------------
  // 2. BODY (compact, horizontal, low)
  // ---------------------------------------------------------------
  ellipse(g, 24, 40, 17, 10, 'M');
  ellipse(g, 27, 41, 14, 9, 'M');

  // white underside / belly
  ellipse(g, 26, 47, 13, 4, 'W');
  // chest white
  ellipse(g, 34, 44, 8, 5, 'W');

  // irregular darker grey back patches
  ellipse(g, 14, 34, 4, 2, 'D');
  ellipse(g, 21, 33, 5, 2, 'D');
  ellipse(g, 30, 35, 4, 2, 'D');
  ellipse(g, 11, 38, 3, 2, 'C');
  // light grey back highlight
  ellipse(g, 20, 32, 6, 1, 'L');
  ellipse(g, 30, 33, 4, 1, 'L');

  // ---------------------------------------------------------------
  // 3. LEGS (short, staggered walking stance)
  // ---------------------------------------------------------------
  // hind leg reaching backwards
  thickLine(g, 13, 44, 9, 56, 'M', 2);
  ellipse(g, 8, 57, 4, 2, 'W');
  // hind leg tucked under the body
  thickLine(g, 19, 45, 20, 56, 'M', 2);
  ellipse(g, 20, 57, 4, 2, 'W');
  // front leg under the chest
  thickLine(g, 32, 44, 32, 55, 'M', 2);
  ellipse(g, 32, 56, 4, 2, 'W');
  // front leg extended slightly forward
  thickLine(g, 40, 44, 43, 57, 'M', 2);
  ellipse(g, 43, 58, 4, 2, 'W');
  // grey-to-white lower leg transitions
  rect(g, 8, 52, 3, 2, 'L');
  rect(g, 18, 52, 3, 2, 'L');
  rect(g, 30, 51, 3, 2, 'L');
  rect(g, 41, 51, 3, 2, 'L');

  // ---------------------------------------------------------------
  // 4. HEAD (large, broad, right-facing with projecting muzzle)
  // ---------------------------------------------------------------
  ellipse(g, 43, 24, 16, 14, 'M');
  // broad flat forehead
  rect(g, 31, 11, 22, 6, 'M');
  // cheek / jowl
  ellipse(g, 39, 30, 9, 6, 'M');
  // projecting muzzle
  ellipse(g, 53, 29, 7, 5, 'M');

  // grey rear cheek and side of head (kept clear of the eye)
  ellipse(g, 29, 23, 2, 4, 'D');
  ellipse(g, 30, 31, 3, 2, 'D');
  // subtle tabby mark on the crown
  line(g, 45, 13, 46, 17, 'D');
  set(g, 44, 15, 'D');

  // white lower cheek, muzzle, chin
  ellipse(g, 52, 30, 7, 4, 'W');
  ellipse(g, 46, 33, 6, 3, 'W');
  ellipse(g, 43, 35, 5, 2, 'W');
  ellipse(g, 51, 35, 4, 2, 'W');

  // ---------------------------------------------------------------
  // 5. EARS (two upright triangles, white/off-white interiors)
  // ---------------------------------------------------------------
  // upper-left ear (visibly broader, angled outwards)
  triangle(g, [28, 14], [31, 4], [41, 14], 'K');
  triangle(g, [29, 13], [31, 6], [39, 13], 'M');
  triangle(g, [31, 12], [31, 8], [36, 12], 'I');
  // upper-right ear (taller and more upright)
  triangle(g, [45, 13], [50, 2], [55, 13], 'K');
  triangle(g, [46, 12], [50, 4], [53, 12], 'M');
  triangle(g, [48, 11], [50, 6], [52, 11], 'I');

  // ---------------------------------------------------------------
  // 6. FACE DETAILS
  // ---------------------------------------------------------------
  // large expressive visible eye: amber iris, ink pupil, white catchlight
  ellipse(g, 37, 23, 4, 5, 'A');   // amber iris (#C2B269)
  ellipse(g, 37, 23, 2, 3, 'K');   // ink pupil (#31353B)
  // pupil depth + catchlight
  rect(g, 36, 20, 2, 2, 'W');
  // subtle upper-eye light and lower lid
  set(g, 36, 17, 'L');
  set(g, 39, 26, 'C');

  // small dusty-rose nose at the front-right of the face
  rect(g, 55, 27, 3, 2, 'P');
  set(g, 56, 26, 'L');
  // minimal mouth
  set(g, 56, 29, 'K');
  set(g, 55, 30, 'K');
  set(g, 57, 30, 'K');

  // short chunky whiskers extending right from the muzzle
  line(g, 59, 26, 61, 26, 'K');
  line(g, 59, 29, 61, 29, 'K');
  line(g, 59, 32, 61, 32, 'K');

  // ---------------------------------------------------------------
  // 7. OUTLINE PASS (thick black silhouette contour)
  // ---------------------------------------------------------------
  outline(g);

  return g;
}

// ---------------------------------------------------------------
// PNG encoder
// ---------------------------------------------------------------
const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function gridToPNG(grid, scale = 1) {
  const w = grid[0].length * scale, h = grid.length * scale;
  const raw = Buffer.alloc(h * (1 + w * 4));
  let o = 0;
  for (let y = 0; y < h; y++) {
    raw[o++] = 0;
    for (let x = 0; x < w; x++) {
      const ch = grid[Math.floor(y / scale)][Math.floor(x / scale)];
      const c = PALETTE[ch] || PALETTE['.'];
      raw[o++] = c[0]; raw[o++] = c[1]; raw[o++] = c[2]; raw[o++] = c[3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function downscale(grid, target) {
  // nearest-neighbour over the content bounding box, centred and bottom-anchored
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grid[y][x] !== '.') {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  const cw = maxX - minX + 1, chh = maxY - minY + 1;
  const scale = Math.min(target / cw, target / chh);
  const outW = Math.max(1, Math.round(cw * scale));
  const outH = Math.max(1, Math.round(chh * scale));
  const out = Array.from({ length: target }, () => new Array(target).fill('.'));
  const offsetX = Math.floor((target - outW) / 2);
  const offsetY = target - outH; // bottom-anchored
  for (let y = 0; y < outH; y++) for (let x = 0; x < outW; x++) {
    const sx = minX + Math.floor(x / scale);
    const sy = minY + Math.floor(y / scale);
    const ch = grid[sy] && grid[sy][sx] ? grid[sy][sx] : '.';
    out[offsetY + y][offsetX + x] = ch;
  }
  return out;
}

function ascii(grid) {
  const map = { '.': ' ', K: '#', C: 'O', D: '*', M: ':', L: '+', W: 'w', I: 'i' };
  return grid.map(row => row.map(ch => map[ch] || '?').join('')).join('\n');
}

function shift(grid, dx, dy) {
  const out = createGrid();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = x - dx, sy = y - dy;
    if (sx >= 0 && sx < W && sy >= 0 && sy < H) out[y][x] = grid[sy][sx];
  }
  return out;
}

const grid = shift(render(), -1, 0);
const outDir = path.join(__dirname, '..', 'assets', 'mai', 'sprites');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(path.join(outDir, 'legacy_mai_64.png'), gridToPNG(grid, 1));
fs.writeFileSync(path.join(outDir, 'legacy_mai_64_x8.png'), gridToPNG(grid, 8));

const small = downscale(grid, 36);
fs.writeFileSync(path.join(outDir, 'legacy_mai_36.png'), gridToPNG(small, 1));
fs.writeFileSync(path.join(outDir, 'legacy_mai_36_x10.png'), gridToPNG(small, 10));

console.log(ascii(grid));

if (process.argv.includes('--face')) {
  const map = { '.': ' ', K: '#', C: 'O', D: '*', M: ':', L: '+', W: 'w', I: 'i' };
  let header = '   ';
  for (let x = 25; x < 64; x++) header += x % 10;
  console.log('\nFace crop (x25-63, y10-40)');
  console.log(header);
  for (let y = 10; y <= 40; y++) {
    let row = String(y).padStart(2, ' ') + ' ';
    for (let x = 25; x < 64; x++) row += map[grid[y][x]];
    console.log(row);
  }
}

if (process.argv.includes('--small')) {
  console.log('\n36x36 game-frame downscale');
  console.log(ascii(small));
}

console.log('\nWrote legacy_mai_64.png, legacy_mai_64_x8.png, legacy_mai_36.png, legacy_mai_36_x10.png');
