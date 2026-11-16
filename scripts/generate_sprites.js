/**
 * MAI (mai0501) - Pixel Art Sprite Generator (Kitten Edition)
 * Generates chunky retro pixel art frames for MAI, the Indian domestic kitten.
 * True bold-outline pixel art with vibrant kitten features.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Palette definition matching the user's inspiration references
const PALETTE = {
  '.': [0, 0, 0, 0],              // Transparent
  'O': [30, 31, 36, 255],         // Crisp dark outline (#1E1F24)
  'G': [164, 167, 174, 255],      // Soft silver grey (#A4A7AE)
  'L': [197, 199, 204, 255],      // Light highlight grey (#C5C7CC)
  'D': [80, 83, 92, 255],         // Dark tabby stripes (#50535C)
  'W': [255, 255, 255, 255],      // Clean soft white (#FFFFFF)
  'P': [240, 124, 148, 255],      // Cute kitten pink nose/accents (#F07C94)
  'E': [247, 168, 184, 255],      // Inner ear blossom pink (#F7A8B8)
  'K': [26, 26, 30, 255],         // Eye pupil / black (#1A1A1E)
  'A': [229, 169, 60, 255],       // Amber kitten eye (#E5A93C)
  'H': [255, 255, 255, 255]       // Catchlight sparkle (#FFFFFF)
};

// Canvas dimensions: 36 x 36 logical pixels
const WIDTH = 36;
const HEIGHT = 36;

function createGrid() {
  const grid = [];
  for (let y = 0; y < HEIGHT; y++) {
    grid.push(new Array(WIDTH).fill('.'));
  }
  return grid;
}

function fillRect(grid, x, y, w, h, char) {
  for (let dy = 0; dy < h; dy++) {
    const py = Math.floor(y + dy);
    if (py < 0 || py >= HEIGHT) continue;
    for (let dx = 0; dx < w; dx++) {
      const px = Math.floor(x + dx);
      if (px < 0 || px >= WIDTH) continue;
      grid[py][px] = char;
    }
  }
}

function setPixel(grid, x, y, char) {
  const px = Math.floor(x);
  const py = Math.floor(y);
  if (px >= 0 && px < WIDTH && py >= 0 && py < HEIGHT) {
    grid[py][px] = char;
  }
}

function drawLine(grid, x0, y0, x1, y1, char) {
  x0 = Math.floor(x0); y0 = Math.floor(y0);
  x1 = Math.floor(x1); y1 = Math.floor(y1);
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    setPixel(grid, x0, y0, char);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}

function mirrorGrid(grid) {
  const mirrored = createGrid();
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      mirrored[y][WIDTH - 1 - x] = grid[y][x];
    }
  }
  return mirrored;
}

function gridToPNG(grid) {
  const width = grid[0].length;
  const height = grid.length;

  const rawData = Buffer.alloc(height * (1 + width * 4));
  let offset = 0;

  for (let y = 0; y < height; y++) {
    rawData[offset++] = 0;
    for (let x = 0; x < width; x++) {
      const char = grid[y][x];
      const color = PALETTE[char] || PALETTE['.'];
      rawData[offset++] = color[0];
      rawData[offset++] = color[1];
      rawData[offset++] = color[2];
      rawData[offset++] = color[3];
    }
  }

  const compressedData = zlib.deflateSync(rawData);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const ihdrChunk = createChunk('IHDR', ihdr);
  const idatChunk = createChunk('IDAT', compressedData);
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = data.length;
  const chunk = Buffer.alloc(4 + 4 + len + 4);

  chunk.writeUInt32BE(len, 0);
  typeBuf.copy(chunk, 4);
  data.copy(chunk, 8);

  const crcData = Buffer.concat([typeBuf, data]);
  const crc = crc32(crcData);
  chunk.writeUInt32BE(crc, 8 + len);

  return chunk;
}

module.exports = {
  PALETTE,
  WIDTH,
  HEIGHT,
  createGrid,
  fillRect,
  setPixel,
  drawLine,
  mirrorGrid,
  gridToPNG
};
