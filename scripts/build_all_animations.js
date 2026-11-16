/**
 * MAI (mai0501) - Animation Assembler (Kitten Edition)
 * Builds all 32 animation sequences with the new chunky retro pixel-art kitten aesthetic.
 */

const fs = require('fs');
const path = require('path');
const {
  renderKitten,
  renderClimbingKitten,
  mirrorGrid,
  gridToPNG
} = require('./cat_anatomy_generator');
const { WIDTH, HEIGHT, PALETTE } = require('./generate_sprites');

const OUTPUT_DIR = path.join(__dirname, '..', 'assets', 'mai', 'animations');
const SPRITES_DIR = path.join(__dirname, '..', 'assets', 'mai', 'sprites');

if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });
if (!fs.existsSync(SPRITES_DIR)) fs.mkdirSync(SPRITES_DIR, { recursive: true });

const animations = {};

// 1. IDLE (4 frames)
animations['idle_right'] = [
  renderKitten({ torsoY: 0, headBob: 0, eyeState: 'open' }),
  renderKitten({ torsoY: -1, headBob: -1, eyeState: 'open' }),
  renderKitten({ torsoY: -1, headBob: -1, eyeState: 'half' }),
  renderKitten({ torsoY: 0, headBob: 0, eyeState: 'open' })
];

// 2. WALK (4 frames - Cute bouncy kitten trot)
animations['walk_right'] = [
  renderKitten({ torsoY: 0, headBob: 0, frontLegOffset: [2, 0], backLegOffset: [-2, 0] }),
  renderKitten({ torsoY: 1, headBob: 1, frontLegOffset: [0, 0], backLegOffset: [1, -1] }),
  renderKitten({ torsoY: 0, headBob: 0, frontLegOffset: [-2, 0], backLegOffset: [2, 0] }),
  renderKitten({ torsoY: 1, headBob: 1, frontLegOffset: [1, -1], backLegOffset: [0, 0] })
];

// 3. RUN (4 frames - Playful kitten zoomies)
animations['run_right'] = [
  renderKitten({ postureType: 'running', torsoY: 0, headBob: 0, frontLegOffset: [2, 0], backLegOffset: [-2, 0] }),
  renderKitten({ postureType: 'running', torsoY: -2, headBob: -1, frontLegOffset: [0, -2], backLegOffset: [0, -2] }),
  renderKitten({ postureType: 'running', torsoY: 1, headBob: 1, frontLegOffset: [-1, 0], backLegOffset: [1, 0] }),
  renderKitten({ postureType: 'running', torsoY: -1, headBob: 0, frontLegOffset: [1, -1], backLegOffset: [-1, -1] })
];

// 4. SIT (4 frames - Reference: Image 2 bottom-left grey tabby kitten)
animations['sit_right'] = [
  renderKitten({ postureType: 'sitting', torsoY: 0, headBob: 0, eyeState: 'open' }),
  renderKitten({ postureType: 'sitting', torsoY: -1, headBob: -1, eyeState: 'open' }),
  renderKitten({ postureType: 'sitting', torsoY: -1, headBob: -1, eyeState: 'blink' }),
  renderKitten({ postureType: 'sitting', torsoY: 0, headBob: 0, eyeState: 'open' })
];

// 5. SLEEP - LOAF (4 frames - Reference: Image 4)
animations['sleep_loaf'] = [
  renderKitten({ postureType: 'sleeping_loaf', torsoY: 0, headBob: 0, eyeState: 'closed' }),
  renderKitten({ postureType: 'sleeping_loaf', torsoY: -1, headBob: -1, eyeState: 'closed' }),
  renderKitten({ postureType: 'sleeping_loaf', torsoY: -1, headBob: -1, eyeState: 'closed' }),
  renderKitten({ postureType: 'sleeping_loaf', torsoY: 0, headBob: 0, eyeState: 'closed' })
];

// 6. SLEEP - CURL (4 frames - Reference: Image 3)
animations['sleep_curl'] = [
  renderKitten({ postureType: 'sleeping_curl', torsoY: 0 }),
  renderKitten({ postureType: 'sleeping_curl', torsoY: -1 }),
  renderKitten({ postureType: 'sleeping_curl', torsoY: -1 }),
  renderKitten({ postureType: 'sleeping_curl', torsoY: 0 })
];

// 7. STRETCH (4 frames)
animations['stretch_right'] = [
  renderKitten({ postureType: 'stretching', torsoY: 0, eyeState: 'half' }),
  renderKitten({ postureType: 'stretching', torsoY: 1, eyeState: 'happy_squint' }),
  renderKitten({ postureType: 'stretching', torsoY: 1, eyeState: 'happy_squint' }),
  renderKitten({ postureType: 'stretching', torsoY: 0, eyeState: 'open' })
];

// 8. GROOM (4 frames - Face wash)
animations['groom_right'] = [
  renderKitten({ postureType: 'sitting', eyeState: 'half', headBob: 1, headTilt: -1 }),
  renderKitten({ postureType: 'sitting', eyeState: 'happy_squint', headBob: 2, headTilt: 1 }),
  renderKitten({ postureType: 'sitting', eyeState: 'happy_squint', headBob: 1, headTilt: 2 }),
  renderKitten({ postureType: 'sitting', eyeState: 'open', headBob: 0, headTilt: 0 })
];

// 9. JUMP (4 frames)
animations['jump_right'] = [
  renderKitten({ torsoY: 2, headBob: 2, eyeState: 'curious' }), // Crouch
  renderKitten({ postureType: 'running', torsoY: -4, headBob: -2, frontLegOffset: [3, -2], backLegOffset: [-2, 0] }), // Launch
  renderKitten({ postureType: 'running', torsoY: -6, headBob: -1, frontLegOffset: [1, -3], backLegOffset: [-1, -3] }), // Apex
  renderKitten({ postureType: 'running', torsoY: -2, headBob: 1, frontLegOffset: [2, 1], backLegOffset: [-1, 0] })    // Descent
];

// 10. LANDING (3 frames)
animations['landing_right'] = [
  renderKitten({ torsoY: 3, headBob: 3, eyeState: 'blink' }), // Impact squash
  renderKitten({ torsoY: -1, headBob: -1, eyeState: 'open' }), // Elastic spring
  renderKitten({ torsoY: 0, headBob: 0, eyeState: 'open' })    // Settle
];

// 11. CLIMB UP & CLIMB DOWN
animations['climb_up'] = [
  renderClimbingKitten(0, false),
  renderClimbingKitten(1, false),
  renderClimbingKitten(2, false),
  renderClimbingKitten(3, false)
];

animations['climb_down'] = [
  renderClimbingKitten(0, true),
  renderClimbingKitten(1, true),
  renderClimbingKitten(2, true),
  renderClimbingKitten(3, true)
];

// 12. CARRIED (4 frames of dangling kitten paws)
animations['carried_right'] = [
  renderKitten({ postureType: 'carried', headBob: 0, eyeState: 'curious', frontLegOffset: [0, 0], backLegOffset: [0, 0] }),
  renderKitten({ postureType: 'carried', headBob: 1, eyeState: 'open', frontLegOffset: [1, 1], backLegOffset: [-1, 0] }),
  renderKitten({ postureType: 'carried', headBob: 0, eyeState: 'open', frontLegOffset: [0, 0], backLegOffset: [0, 0] }),
  renderKitten({ postureType: 'carried', headBob: -1, eyeState: 'open', frontLegOffset: [-1, 0], backLegOffset: [1, 1] })
];

// 13. THROWN / FALLING
animations['falling_right'] = [
  renderKitten({ postureType: 'falling', torsoY: 0, headBob: 0, eyeState: 'open' }),
  renderKitten({ postureType: 'falling', torsoY: 1, headBob: 0, eyeState: 'open' }),
  renderKitten({ postureType: 'falling', torsoY: 0, headBob: 1, eyeState: 'open' }),
  renderKitten({ postureType: 'falling', torsoY: -1, headBob: 0, eyeState: 'open' })
];

// 14. PETTED (Happy squinting crescents `^ . ^`, pink nose, purring kitten)
animations['petted_right'] = [
  renderKitten({ postureType: 'sitting', headBob: -1, headTilt: 1, isPetted: true, eyeState: 'half' }),
  renderKitten({ postureType: 'sitting', headBob: -2, headTilt: 2, isPetted: true, eyeState: 'happy_squint' }),
  renderKitten({ postureType: 'sitting', headBob: -2, headTilt: 2, isPetted: true, eyeState: 'happy_squint' }),
  renderKitten({ postureType: 'sitting', headBob: -1, headTilt: 1, isPetted: true, eyeState: 'half' })
];

// 15. WATCHING (Alert kitten crawl tracking cursor)
animations['watching_right'] = [
  renderKitten({ torsoY: 1, headBob: 1, eyeState: 'curious' }),
  renderKitten({ torsoY: 1, headBob: 1, eyeState: 'curious', headTilt: 1 }),
  renderKitten({ torsoY: 1, headBob: 0, eyeState: 'curious' }),
  renderKitten({ torsoY: 1, headBob: 1, eyeState: 'curious', headTilt: -1 })
];

// 16. PLAYING (Playful kitten pounce & batting)
animations['playing_right'] = [
  renderKitten({ torsoY: 2, headBob: 2, frontLegOffset: [1, 1] }),
  renderKitten({ postureType: 'running', torsoY: -3, headBob: -2, frontLegOffset: [3, -3] }),
  renderKitten({ postureType: 'sitting', torsoY: 0, headBob: 0, frontLegOffset: [4, -5] }),
  renderKitten({ torsoY: 1, headBob: 1, frontLegOffset: [1, 0] })
];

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
