const fs = require('fs');
const path = require('path');

const spritesheetPath = path.join(__dirname, '..', 'assets', 'mai', 'sprites', 'spritesheet.png');
const manifestPath = path.join(__dirname, '..', 'assets', 'mai', 'sprites', 'sprite_manifest.json');
const outPath = 'C:/Users/surendhar/.gemini/antigravity/brain/b4243a2c-e1e2-4c1c-8163-f49eac5a9a9d/mai_interactive_playground.html';

const spritesheetB64 = fs.readFileSync(spritesheetPath).toString('base64');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"></script>
  <style>
    canvas {
      image-rendering: -moz-crisp-edges;
      image-rendering: -webkit-crisp-edges;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
    }
  </style>
</head>
<body class="bg-transparent text-[var(--foreground)] antialiased p-0 m-0 select-none">
  <div class="py-2 space-y-3">
    <!-- Header Controls -->
    <div class="flex items-center justify-between gap-2 pb-2 border-b border-[var(--card-border)] text-xs">
      <div class="flex items-center gap-2">
        <span class="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
        <span class="font-semibold text-[var(--foreground)]">MAI</span>
        <span class="text-[var(--muted-foreground)]">• Desi Kitten Edition (Chunky Pixel Art)</span>
      </div>
      <div class="flex items-center gap-3">
        <span id="stateReadout" class="px-2 py-0.5 rounded bg-[var(--card)] border border-[var(--card-border)] font-mono text-[11px] text-amber-400">IDLE</span>
        <span id="physicsReadout" class="font-mono text-[11px] text-[var(--muted-foreground)]">v: (0, 0)</span>
      </div>
    </div>

    <!-- Playground Sandbox -->
    <div class="relative w-full h-[280px] rounded-lg border border-[var(--card-border)] bg-[var(--card)] overflow-hidden shadow-inner cursor-crosshair">
      <canvas id="stage" class="w-full h-full"></canvas>
      
      <!-- Interactive Tips Overlay -->
      <div class="absolute bottom-2 left-2 pointer-events-none text-[11px] text-[var(--muted-foreground)] bg-black/60 px-2 py-1 rounded backdrop-blur-sm">
        🐾 <b>Click</b> to pet kitten • <b>Drag</b> to pick up • <b>Fling</b> to throw softly
      </div>
    </div>

    <!-- Action Shortcuts -->
    <div class="flex flex-wrap items-center gap-1.5 text-xs">
      <span class="text-[var(--muted-foreground)] mr-1">Poses:</span>
      <button onclick="triggerState('SITTING')" class="px-2 py-1 rounded bg-[var(--card)] hover:bg-[var(--border)] border border-[var(--card-border)] transition font-medium">Sit (Classic)</button>
      <button onclick="triggerState('WALKING')" class="px-2 py-1 rounded bg-[var(--card)] hover:bg-[var(--border)] border border-[var(--card-border)] transition">Walk (Trot)</button>
      <button onclick="triggerState('RUNNING')" class="px-2 py-1 rounded bg-[var(--card)] hover:bg-[var(--border)] border border-[var(--card-border)] transition">Zoomies!</button>
      <button onclick="triggerState('SLEEPING', 'loaf')" class="px-2 py-1 rounded bg-[var(--card)] hover:bg-[var(--border)] border border-[var(--card-border)] transition">Loaf</button>
      <button onclick="triggerState('SLEEPING', 'curl')" class="px-2 py-1 rounded bg-[var(--card)] hover:bg-[var(--border)] border border-[var(--card-border)] transition">Curled Ball</button>
      <button onclick="triggerState('STRETCHING')" class="px-2 py-1 rounded bg-[var(--card)] hover:bg-[var(--border)] border border-[var(--card-border)] transition">Stretch</button>
      <button onclick="triggerPet()" class="px-2.5 py-1 rounded bg-rose-500/25 text-rose-300 hover:bg-rose-500/35 border border-rose-500/40 transition font-medium">Pet MAI 🐾</button>
      <button onclick="resetCat()" class="px-2 py-1 rounded bg-[var(--card)] hover:bg-[var(--border)] border border-[var(--card-border)] transition ml-auto">Reset</button>
    </div>
  </div>

  <script>
    const manifest = ${JSON.stringify(manifest)};
    const spritesheetImg = new Image();
    spritesheetImg.src = 'data:image/png;base64,${spritesheetB64}';

    const canvas = document.getElementById('stage');
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    let width = 0, height = 0;
    function resize() {
      width = canvas.parentElement.clientWidth;
      height = canvas.parentElement.clientHeight;
      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingEnabled = false;
    }
    resize();
    window.addEventListener('resize', resize);

    // Audio synthesizer for soft kitten purrs
    let audioCtx = null;
    function playPurr() {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const t = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(34, t);
        const mod = audioCtx.createOscillator();
        mod.type = 'sine';
        mod.frequency.setValueAtTime(24, t);
        const modGain = audioCtx.createGain();
        modGain.gain.setValueAtTime(0.4, t);
        mod.connect(modGain.gain);
        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.06, t + 0.2);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
        const filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(150, t);
        osc.connect(modGain);
        modGain.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(t); mod.start(t);
        osc.stop(t + 1.2); mod.stop(t + 1.2);
      } catch(e){}
    }

    // Kitten State (36x36 logical grid rendered at 3.5x scale = 126x126px)
    const scale = 3.5;
    const cat = {
      x: 60,
      y: 140,
      w: 36 * scale,
      h: 36 * scale,
      vx: 0,
      vy: 0,
      state: 'SITTING',
      facing: 'right',
      intent: null,
      timer: 0,
      isCarried: false,
      isPhysics: false,
      clip: 'sit_right',
      frameIndex: 0,
      frameTimer: 0,
      particles: []
    };

    function triggerState(s, intent) {
      cat.state = s;
      cat.intent = intent || null;
      cat.timer = 0;
      cat.isPhysics = false;
      cat.isCarried = false;
    }

    function triggerPet() {
      cat.state = 'BEING_PETTED';
      cat.timer = 0;
      cat.isPhysics = false;
      cat.isCarried = false;
      playPurr();
      for (let i = 0; i < 6; i++) {
        cat.particles.push({
          x: cat.x + 30 + Math.random() * 40,
          y: cat.y + 15 + Math.random() * 25,
          vx: (Math.random() - 0.5) * 25,
          vy: -35 - Math.random() * 30,
          life: 1.0
        });
      }
    }

    function resetCat() {
      cat.x = (width - cat.w) / 2;
      cat.y = height - cat.h;
      cat.vx = 0;
      cat.vy = 0;
      cat.isCarried = false;
      cat.isPhysics = false;
      triggerState('SITTING');
    }

    // Interaction handling
    let isMouseDown = false;
    let downTime = 0;
    let downPos = { x: 0, y: 0 };
    const history = [];

    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      if (mx >= cat.x && mx <= cat.x + cat.w && my >= cat.y && my <= cat.y + cat.h) {
        isMouseDown = true;
        downTime = performance.now();
        downPos = { x: mx, y: my };
        history.length = 0;
        history.push({ x: mx, y: my, time: downTime });
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const now = performance.now();

      history.push({ x: mx, y: my, time: now });
      while (history.length > 0 && history[0].time < now - 140) history.shift();

      if (isMouseDown) {
        const dist = Math.hypot(mx - downPos.x, my - downPos.y);
        if (dist > 6 || now - downTime > 140) {
          cat.isCarried = true;
          cat.isPhysics = false;
          cat.state = 'BEING_CARRIED';
          cat.x += (mx - (cat.x + cat.w / 2)) * 0.35;
          cat.y += (my - (cat.y + cat.h * 0.35)) * 0.35;
        }
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!isMouseDown) return;
      isMouseDown = false;
      const now = performance.now();

      if (cat.isCarried) {
        cat.isCarried = false;
        let vx = 0, vy = 0;
        if (history.length >= 2) {
          const dt = (history[history.length - 1].time - history[0].time) / 1000;
          if (dt > 0.01) {
            vx = (history[history.length - 1].x - history[0].x) / dt;
            vy = (history[history.length - 1].y - history[0].y) / dt;
          }
        }
        if (Math.hypot(vx, vy) > 70) {
          cat.vx = vx * 0.85;
          cat.vy = vy * 0.85;
          cat.isPhysics = true;
          cat.state = 'BEING_THROWN';
          cat.facing = vx >= 0 ? 'right' : 'left';
        } else {
          cat.state = 'SITTING';
          cat.timer = 0;
        }
      } else if (now - downTime < 220) {
        triggerPet();
      }
    });

    // Main Game Loop
    let lastTime = performance.now();
    function loop(now) {
      const dt = Math.min(0.06, (now - lastTime) / 1000);
      lastTime = now;

      // Physics
      if (cat.isPhysics) {
        cat.vy += 860 * dt;
        cat.vx *= 0.99;
        cat.vy *= 0.99;
        cat.x += cat.vx * dt;
        cat.y += cat.vy * dt;

        if (cat.x < 0) { cat.x = 0; cat.vx = -cat.vx * 0.28; }
        if (cat.x > width - cat.w) { cat.x = width - cat.w; cat.vx = -cat.vx * 0.28; }
        if (cat.y < 0) { cat.y = 0; cat.vy = -cat.vy * 0.28; }
        if (cat.y >= height - cat.h) {
          cat.y = height - cat.h;
          if (Math.abs(cat.vy) < 100) {
            cat.isPhysics = false;
            cat.state = 'LANDING';
            cat.timer = 0;
            cat.vx = 0;
            cat.vy = 0;
          } else {
            cat.vy = -cat.vy * 0.28;
          }
        }
      }
      // Autonomous logic
      else if (!cat.isCarried) {
        cat.timer += dt * 1000;
        if (cat.state === 'WALKING') {
          const dir = cat.facing === 'right' ? 1 : -1;
          cat.x += dir * 48 * dt;
          if (cat.x > width - cat.w) { cat.x = width - cat.w; cat.facing = 'left'; }
          if (cat.x < 0) { cat.x = 0; cat.facing = 'right'; }
          if (cat.timer > 4000) triggerState('SITTING');
        } else if (cat.state === 'RUNNING') {
          const dir = cat.facing === 'right' ? 1 : -1;
          cat.x += dir * 115 * dt;
          if (cat.x > width - cat.w) { cat.x = width - cat.w; cat.facing = 'left'; }
          if (cat.x < 0) { cat.x = 0; cat.facing = 'right'; }
          if (cat.timer > 3000) triggerState('IDLE');
        } else if (cat.state === 'LANDING' && cat.timer > 500) {
          triggerState('SITTING');
        } else if (cat.state === 'BEING_PETTED' && cat.timer > 1600) {
          triggerState('SITTING');
        } else if (cat.state === 'SITTING' && cat.timer > 5000) {
          triggerState(Math.random() < 0.5 ? 'WALKING' : 'SLEEPING', 'loaf');
        } else if (cat.state === 'SLEEPING' && cat.timer > 8000) {
          triggerState('STRETCHING');
        } else if (cat.state === 'STRETCHING' && cat.timer > 3000) {
          triggerState('GROOMING');
        } else if (cat.state === 'GROOMING' && cat.timer > 3500) {
          triggerState('WALKING');
        }
      }

      // Resolve Animation Clip
      let clip = 'sit_right';
      const suffix = '_' + (cat.facing || 'right');
      switch (cat.state) {
        case 'WALKING': clip = 'walk' + suffix; break;
        case 'RUNNING': clip = 'run' + suffix; break;
        case 'SITTING': clip = 'sit' + suffix; break;
        case 'SLEEPING': clip = cat.intent === 'curl' ? 'sleep_curl' : 'sleep_loaf'; break;
        case 'STRETCHING': clip = 'stretch' + suffix; break;
        case 'GROOMING': clip = 'groom' + suffix; break;
        case 'BEING_CARRIED': clip = 'carried' + suffix; break;
        case 'BEING_THROWN': clip = 'falling' + suffix; break;
        case 'LANDING': clip = 'landing' + suffix; break;
        case 'BEING_PETTED': clip = 'petted' + suffix; break;
        default: clip = 'idle' + suffix; break;
      }

      if (cat.clip !== clip) {
        cat.clip = clip;
        cat.frameIndex = 0;
        cat.frameTimer = 0;
      }

      cat.frameTimer += dt * 1000;
      const speed = clip.startsWith('run') ? 85 : (clip.startsWith('walk') ? 130 : 220);
      const frames = manifest.frames[clip] || manifest.frames['sit_right'];
      if (cat.frameTimer >= speed) {
        cat.frameTimer = 0;
        cat.frameIndex = (cat.frameIndex + 1) % frames.length;
      }

      ctx.clearRect(0, 0, width, height);

      // Floor line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height - 2);
      ctx.lineTo(width, height - 2);
      ctx.stroke();

      // Render Kitten Sprite
      const frame = frames[cat.frameIndex];
      if (frame && spritesheetImg.complete) {
        ctx.drawImage(
          spritesheetImg,
          frame.x, frame.y, frame.width, frame.height,
          Math.round(cat.x), Math.round(cat.y), cat.w, cat.h
        );
      }

      // Render Heart Sparks
      for (let i = cat.particles.length - 1; i >= 0; i--) {
        const p = cat.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt * 0.9;
        if (p.life <= 0) { cat.particles.splice(i, 1); continue; }
        ctx.fillStyle = 'rgba(240, 124, 148, ' + p.life + ')';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 4, 4);
        ctx.fillRect(Math.round(p.x - 3), Math.round(p.y - 3), 3, 3);
        ctx.fillRect(Math.round(p.x + 4), Math.round(p.y - 3), 3, 3);
      }

      document.getElementById('stateReadout').textContent = cat.state;
      document.getElementById('physicsReadout').textContent = 
        'v: (' + Math.round(cat.vx) + ', ' + Math.round(cat.vy) + ') | pos: (' + Math.round(cat.x) + ', ' + Math.round(cat.y) + ')';

      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  </script>
</body>
</html>`;

fs.writeFileSync(outPath, html, 'utf8');
console.log('Successfully written kitten edition mai_interactive_playground.html');
