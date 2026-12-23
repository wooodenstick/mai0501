/**
 * MAI (mai0501) - Animation Assembler (Kitten Edition)
 * Builds the desktop clips, portraits and standalone gallery.
 */

const fs = require('fs');
const path = require('path');
const { sequence, encode: gridToPNG } = require('./baby_mai');
const { WIDTH, HEIGHT, mirrorGrid } = require('./generate_sprites');

const OUTPUT_DIR = path.join(__dirname, '..', 'assets', 'mai', 'animations');
const SPRITES_DIR = path.join(__dirname, '..', 'assets', 'mai', 'sprites');

if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });
if (!fs.existsSync(SPRITES_DIR)) fs.mkdirSync(SPRITES_DIR, { recursive: true });

const animations = {};

for (const action of ['idle','trot','walk','run','sit','sleep_loaf','sleep_curl','stretch','groom',
                      'jump','landing','climb_up','climb_down','carried','falling','petted','watching','playing','settle','nap','stalk']) {
  const name = /^(sleep|climb)/.test(action) ? action : action + '_right';
  animations[name] = sequence(action);
}

// Generate mirrored left-facing animations
const rightKeys = Object.keys(animations).filter(k => k.endsWith('_right'));
for (const key of rightKeys) {
  const leftKey = key.replace('_right', '_left');
  animations[leftKey] = animations[key].map(grid => mirrorGrid(grid));
}

animations['climb_up_left'] = animations['climb_up'].map(grid => mirrorGrid(grid));
animations['climb_down_left'] = animations['climb_down'].map(grid => mirrorGrid(grid));

console.log(`Generated ${Object.keys(animations).length} kitten animation sequences.`);

// Export individual PNGs
const manifest = {};
for (const [animName, frames] of Object.entries(animations)) {
  manifest[animName] = { frameCount: frames.length, frameFiles: [] };
  const animDir = path.join(OUTPUT_DIR, animName);
  if (!fs.existsSync(animDir)) fs.mkdirSync(animDir, { recursive: true });

  frames.forEach((grid, idx) => {
    const filename = `frame_${idx}.png`;
    const fullPath = path.join(animDir, filename);
    const pngBuffer = gridToPNG(grid);
    fs.writeFileSync(fullPath, pngBuffer);
    manifest[animName].frameFiles.push(`animations/${animName}/${filename}`);
  });
}

// Spritesheet generation (16 cols x 36px)
const allAnimNames = Object.keys(animations);
const totalFrames = allAnimNames.reduce((sum, name) => sum + animations[name].length, 0);
const sheetCols = 16;
const sheetRows = Math.ceil(totalFrames / sheetCols);
const sheetWidth = sheetCols * WIDTH;
const sheetHeight = sheetRows * HEIGHT;

console.log(`Creating Kitten Spritesheet: ${sheetWidth}x${sheetHeight} (${totalFrames} frames)`);

const sheetGrid = [];
for (let y = 0; y < sheetHeight; y++) {
  sheetGrid.push(new Array(sheetWidth).fill('.'));
}

const spriteCoords = {};
let frameIndex = 0;

for (const animName of allAnimNames) {
  spriteCoords[animName] = [];
  animations[animName].forEach((grid, fIdx) => {
    const col = frameIndex % sheetCols;
    const row = Math.floor(frameIndex / sheetCols);
    const startX = col * WIDTH;
    const startY = row * HEIGHT;

    spriteCoords[animName].push({
      frameIndex: fIdx,
      x: startX,
      y: startY,
      width: WIDTH,
      height: HEIGHT
    });

    for (let py = 0; py < HEIGHT; py++) {
      for (let px = 0; px < WIDTH; px++) {
        sheetGrid[startY + py][startX + px] = grid[py][px];
      }
    }
    frameIndex++;
  });
}

const sheetBuffer = gridToPNG(sheetGrid);
fs.writeFileSync(path.join(SPRITES_DIR, 'spritesheet.png'), sheetBuffer);

const manifestData = {
  meta: {
    app: 'mai0501',
    version: '2.0.0',
    character: 'MAI',
    species: 'Indian Domestic Kitten (Desi Tabby & White)',
    frameWidth: WIDTH,
    frameHeight: HEIGHT,
    sheetWidth,
    sheetHeight,
    totalFrames,
    generatedAt: new Date().toISOString()
  },
  animations: manifest,
  frames: spriteCoords
};

fs.writeFileSync(
  path.join(SPRITES_DIR, 'sprite_manifest.json'),
  JSON.stringify(manifestData, null, 2)
);

console.log('Kitten sprite generation complete!');

const portrait = animations.sit_left[0];
function enlarged(grid, factor) {
  return grid.flatMap(row => Array(factor).fill(row.flatMap(p => Array(factor).fill(p))));
}
// Keep the native pixels intact on the larger reference canvas.
const large = Array.from({length:64}, () => Array(64).fill('.'));
portrait.forEach((row,y) => large[y+10].splice(14,36,...row));
for (const [name,grid] of [['36',portrait],['36_x10',enlarged(portrait,10)],
                            ['64',large],['64_x8',enlarged(large,8)]]) {
  fs.writeFileSync(path.join(SPRITES_DIR,'canonical_mai_'+name+'.png'),gridToPNG(grid));
}
// Windows accepts a PNG image inside an ICO directory. Keep the shortcut
// synchronized with the active portrait without a second drawing pipeline.
const iconImage = gridToPNG(portrait);
const header = Buffer.alloc(22);
header.writeUInt16LE(1, 2);  // icon
header.writeUInt16LE(1, 4);  // one entry
header[6] = WIDTH;
header[7] = HEIGHT;
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(iconImage.length, 14);
header.writeUInt32LE(header.length, 18);
fs.writeFileSync(path.join(__dirname, '..', 'Launch_MAI.ico'), Buffer.concat([header, iconImage]));
require('./build_preview');
