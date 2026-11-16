/**
 * Builds a standalone animation preview page from the current sprite manifest.
 * Keeps the preview in sync with the 36x36 spritesheet (frame coords + count).
 */

const fs = require('fs');
const path = require('path');

const SPRITES_DIR = path.join(__dirname, '..', 'assets', 'mai', 'sprites');
const manifestPath = path.join(SPRITES_DIR, 'sprite_manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const { frameWidth, frameHeight, totalFrames } = manifest.meta;

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>MAI (mai0501) - Pixel Art Animation Preview</title>
  <style>
    body {
      background: #1e1e24;
      color: #e0e0e0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 24px;
      margin: 0;
    }
    h1 {
      font-size: 20px;
      font-weight: 600;
      color: #F4F3EF;
      margin-bottom: 4px;
    }
    p.subtitle {
      font-size: 13px;
      color: #969896;
      margin-top: 0;
      margin-bottom: 24px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: 16px;
    }
    .card {
      background: #2a2a32;
      border: 1px solid #383a3b;
      border-radius: 8px;
      padding: 12px;
      text-align: center;
    }
    .card h3 {
      font-size: 13px;
      margin: 8px 0 4px 0;
      color: #D5D5D2;
      font-family: monospace;
    }
    .card span {
      font-size: 11px;
      color: #888;
    }
    canvas {
      image-rendering: pixelated;
      background: radial-gradient(circle, #3a3b40 0%, #202025 100%);
      border-radius: 6px;
      width: 128px;
      height: 128px;
    }
  </style>
</head>
<body>
  <h1>MAI (mai0501) — Pixel Art Sprite Sheet Preview</h1>
  <p class="subtitle">Indian Domestic Kitten • ${frameWidth}×${frameHeight} logical grid • ${totalFrames} frames • light grey coat, white inner ears</p>
  <div class="grid" id="grid"></div>

  <script>
    const manifest = ${JSON.stringify(manifest)};
    const img = new Image();
    img.src = 'spritesheet.png';
    img.onload = () => {
      const container = document.getElementById('grid');
      for (const [name, frames] of Object.entries(manifest.frames)) {
        const card = document.createElement('div');
        card.className = 'card';

        const canvas = document.createElement('canvas');
        canvas.width = ${frameWidth};
        canvas.height = ${frameHeight};
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;

        let cur = 0;
        setInterval(() => {
          const frame = frames[cur];
          ctx.clearRect(0, 0, ${frameWidth}, ${frameHeight});
          ctx.drawImage(img, frame.x, frame.y, frame.width, frame.height, 0, 0, ${frameWidth}, ${frameHeight});
          cur = (cur + 1) % frames.length;
        }, 160);

        card.appendChild(canvas);

        const title = document.createElement('h3');
        title.textContent = name;
        card.appendChild(title);

        const sub = document.createElement('span');
        sub.textContent = frames.length + ' frames';
        card.appendChild(sub);

        container.appendChild(card);
      }
    };
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(SPRITES_DIR, 'preview.html'), html);
console.log(`Wrote preview.html (${frameWidth}x${frameHeight}, ${totalFrames} frames)`);
