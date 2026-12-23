/**
 * MAI (mai0501) - Electron Main Process
 * Creates and manages the transparent, always-on-top desktop companion overlay.
 */

const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawnSync, spawn } = require('child_process');
const SettingsManager = require('../settings/SettingsManager');

let mainWindow = null;
let tray = null;
const CompanionTray = require('./CompanionTray');
let companion,devices;
const mac=process.platform==='darwin';
const settingsManager = new SettingsManager(mac?path.join(app.getPath('userData'),'mai_settings.json'):undefined);

// ---------------------------------------------------------------------------
// 🔄 Auto restart & rebuild (live development reload)
// Watches the application code, the sprite generator scripts and the generated
// assets. On any change the sprites are rebuilt (when a generator script
// changed) and the desktop app relaunches itself, so the updated version is
// shown automatically — no manual close/restart needed.
// Disable with:  MAI_AUTO_WATCH=0  (e.g. set MAI_AUTO_WATCH=0 && npm start)
// ---------------------------------------------------------------------------
const AUTO_WATCH = !app.isPackaged && process.env.MAI_AUTO_WATCH !== '0';
const PROJECT_ROOT = path.join(__dirname, '..', '..');
const RESTART_DEBOUNCE_MS = 400;      // coalesce bursts of file events
const RESTART_EXIT_DELAY_MS = 150;    // let the "reloading" toast paint first

const WATCH_TARGETS = [
  {dir:path.join(PROJECT_ROOT,'devices'), rebuild:false, name:'devices'}, 
  { dir: path.join(PROJECT_ROOT, 'src'),         rebuild: false, name: 'src' },
  { dir: path.join(PROJECT_ROOT, 'scripts'),     rebuild: true,  name: 'scripts' },
  { dir: path.join(PROJECT_ROOT, 'assets', 'mai'), rebuild: false, name: 'assets/mai' }
];

let autoWatchers = [];
let restartTimer = null;
let pendingRebuild = false;
let isRestarting = false;
let launchCount = 0;
let autoRestartCount = settingsManager.get('autoRestartCount') || 0;

function closeAutoWatchers() {
  for (const watcher of autoWatchers) {
    try { watcher.close(); } catch (e) { /* already closed */ }
  }
  autoWatchers = [];
}

function scheduleAutoRestart(target) {
  if (isRestarting) return;
  pendingRebuild = pendingRebuild || target.rebuild;

  // Trailing-edge debounce: restart only after file activity settles
  if (restartTimer) clearTimeout(restartTimer);
  restartTimer = setTimeout(performAutoRestart, RESTART_DEBOUNCE_MS);
}

function performAutoRestart() {
  if (isRestarting) return;
  isRestarting = true;

  // Stop watching FIRST so our own rebuild output cannot re-trigger a restart
  closeAutoWatchers();
  if (restartTimer) {
    clearTimeout(restartTimer);
    restartTimer = null;
  }

  const needsRebuild = pendingRebuild;
  pendingRebuild = false;

  if (needsRebuild) {
    console.log('[MAI] 🛠 Generator script changed → rebuilding sprites & animations...');
    const result = spawnSync(
      process.execPath,
      [path.join(PROJECT_ROOT, 'scripts', 'build_all_animations.js')],
      {
        cwd: PROJECT_ROOT,
        encoding: 'utf8',
        // Run the generator as plain Node instead of booting an Electron app
        env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1' })
      }
    );

    if (result.status === 0) {
      console.log('[MAI] ✅ Build complete — new spritesheet & manifest ready.');
    } else {
      console.warn(`[MAI] ⚠️ Build failed (exit ${result.status}). Restarting with previous assets.`);
      if (result.stdout) console.warn(result.stdout);
      if (result.stderr) console.warn(result.stderr);
    }
  }

  autoRestartCount += 1;
  settingsManager.set('autoRestartCount', autoRestartCount);
  console.log(`[MAI] 🔁 Auto restart #${autoRestartCount} — launching the updated application...`);

  // Tell the renderer so it can flash the "reloading" toast before we exit
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send('restarting', { build: needsRebuild, count: autoRestartCount });
    } catch (e) { /* window may already be gone */ }
  }

  setTimeout(() => {
    app.relaunch({ args: process.argv.slice(1) });
    app.exit(0);
  }, RESTART_EXIT_DELAY_MS);
}

function setupAutoWatchers() {
  if (!AUTO_WATCH) {
    console.log('[MAI] ⏸ Auto restart watcher disabled (MAI_AUTO_WATCH=0).');
    return;
  }

  for (const target of WATCH_TARGETS) {
    if (!fs.existsSync(target.dir)) continue;

    try {
      const watcher = fs.watch(target.dir, { recursive: true }, (eventType, filename) => {
        // Ignore editor/OS temp files so they don't cause pointless restarts
        if (filename && (filename.startsWith('.') || /~$|\.tmp$|\.swp$|\.bak$/.test(filename))) {
          return;
        }
        console.log(`[MAI] 📝 Change detected in ${target.name}/${filename || ''} — scheduling auto restart.`);
        scheduleAutoRestart(target);
      });

      watcher.on('error', (err) => {
        console.warn(`[MAI] ⚠️ Watcher error on ${target.name}:`, err.message);
      });

      autoWatchers.push(watcher);
    } catch (e) {
      console.warn(`[MAI] ⚠️ Could not watch ${target.name}:`, e.message);
    }
  }

  console.log('[MAI] 🔄 Auto restart & rebuild watcher enabled — edit code, sprites rebuild and MAI relaunches itself.');
  console.log('[MAI]    Watching: src/ (restart), scripts/ (rebuild + restart), assets/mai/ (restart). Disable with MAI_AUTO_WATCH=0.');
}

// Single instance lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function overlayBounds() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, x, y } = primaryDisplay.bounds;
  const workArea = primaryDisplay.workArea;
  if(mac) return workArea;
  // Top/left/right use the absolute screen edges, bottom stops at the taskbar top.
  const bottomEdge = workArea.y + workArea.height;
  const height = bottomEdge - y;

  return { x, y, width, height };
}

function createOverlayWindow() {
  const { x, y, width, height } = overlayBounds();
  mainWindow = new BrowserWindow({
    x,
    y,
    width,
    height,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // Windows-specific settings for true desktop companion behavior
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  // Windows clamps the initial bounds to the work area; force the full width
  // (top/left/right screen edges) with the bottom resting on the taskbar top.
  try { mainWindow.setBounds({ x, y, width, height }); } catch (e) { /* ignore */ }

  // Initially ignore all mouse events so clicks pass through to whatever is below
  mainWindow.setIgnoreMouseEvents(true, { forward: true });

  mainWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  mainWindow.webContents.on('will-navigate',e=>e.preventDefault());
  mainWindow.loadFile(devices?.page() || path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Windows keeps a single top-of-Z-order slot: another always-on-top window or
// a fullscreen app can end up above MAI after she was marked topmost once at
// creation. Re-assert so she stays above every visible window.
const TOPMOST_REASSERT_MS = 1000;
function keepOverlayOnTop() {
  companion.pulse();
  if (companion.hidden) return;
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    if(!mac) mainWindow.moveTop();
  } catch (e) { /* window is closing */ }
}

function createTray() {
  // Use a small frame from the sprite assets as the tray icon
  const iconPath = path.join(__dirname, '..', '..', 'assets', 'mai', 'animations', 'idle_right', 'frame_0.png');
  let icon = nativeImage.createFromPath(iconPath);
  if (icon.isEmpty()) {
    icon = nativeImage.createEmpty();
  } else {
    icon = icon.resize({ width: 16, height: 16 });
  }

  tray = new Tray(icon);
  tray.setToolTip('MAI (mai0501) — Autonomous Desktop Cat');

  updateTrayMenu();
}

function updateTrayMenu() {
  const currentScale = settingsManager.get('scale');
  const isPaused = settingsManager.get('paused');
  const soundEnabled = settingsManager.get('soundEnabled');
  const currentVolume = settingsManager.get('soundVolume') ?? 0.3;

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'MAI (mai0501) — Indian Cat',
      enabled: false
    },
    { type: 'separator' },
    {
      label: 'Life with Mai', submenu: companion.menu()
    },
    {
      label: isPaused ? 'Resume MAI' : 'Pause MAI',
      type: 'checkbox',
      checked: !isPaused,
      click: () => {
        const next = !isPaused;
        settingsManager.set('paused', next);
        if (mainWindow) {
          mainWindow.webContents.send('settings-updated', settingsManager.getAll());
        }
        updateTrayMenu();
      }
    },
    {
      label: 'Character Size',
      submenu: [
        {
          label: 'Small (1× - 36px)',
          type: 'radio',
          checked: currentScale === 1,
          click: () => setScale(1)
        },
        {
          label: 'Petite (1.5× - 54px)',
          type: 'radio',
          checked: currentScale === 1.5,
          click: () => setScale(1.5)
        },
        {
          label: 'Compact (1.75× - 63px)',
          type: 'radio',
          checked: currentScale === 1.75,
          click: () => setScale(1.75)
        },
        {
          label: 'Snug (1.90× - 68px)',
          type: 'radio',
          checked: currentScale === 1.90,
          click: () => setScale(1.90)
        },
        {
          label: 'Medium (2× - 72px)',
          type: 'radio',
          checked: currentScale === 2,
          click: () => setScale(2)
        },
        {
          label: 'Cozy (2.1× - 76px)',
          type: 'radio',
          checked: currentScale === 2.1,
          click: () => setScale(2.1)
        },
        {
          label: 'Natural (2.3× - 83px)',
          type: 'radio',
          checked: currentScale === 2.3,
          click: () => setScale(2.3)
        },
        {
          label: 'Roomy (2.5× - 90px)',
          type: 'radio',
          checked: currentScale === 2.5,
          click: () => setScale(2.5)
        },
        {
          label: 'Large (3× - 108px)',
          type: 'radio',
          checked: currentScale === 3,
          click: () => setScale(3)
        }
      ]
    },
    {
      label: 'Sound Volume',
      submenu: [
        {
          label: 'Whisper (0.15×)',
          type: 'radio',
          checked: currentVolume === 0.15,
          click: () => setSoundVolume(0.15)
        },
        {
          label: 'Barely-there (0.3×)',
          type: 'radio',
          checked: currentVolume === 0.3,
          click: () => setSoundVolume(0.3)
        },
        {
          label: 'Gentle (0.6×)',
          type: 'radio',
          checked: currentVolume === 0.6,
          click: () => setSoundVolume(0.6)
        }
      ]
    },
    {
      label: 'Sound (purrs, mews & action cues)',
      type: 'checkbox',
      checked: soundEnabled,
      click: () => {
        settingsManager.set('soundEnabled', !soundEnabled);
        if (mainWindow) {
          mainWindow.webContents.send('settings-updated', settingsManager.getAll());
        }
        updateTrayMenu();
      }
    },
    { type: 'separator' },
    {
      label: 'Reset Position (Bottom Edge)',
      click: () => {
        if (mainWindow) {
          mainWindow.webContents.send('reset-position');
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Exit MAI',
      click: () => {
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
}

function setScale(scale) {
  settingsManager.set('scale', scale);
  if (mainWindow) {
    mainWindow.webContents.send('settings-updated', settingsManager.getAll());
  }
  updateTrayMenu();
}

function setSoundVolume(volume) {
  settingsManager.set('soundVolume', volume);
  if (mainWindow) {
    mainWindow.webContents.send('settings-updated', settingsManager.getAll());
  }
  updateTrayMenu();
}

// IPC Handlers
ipcMain.on('set-ignore-mouse-events', (event, ignore, options) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win && !win.isDestroyed()) {
    win.setIgnoreMouseEvents(ignore, { forward: options ? options.forward : true });
  }
});

ipcMain.handle('get-initial-data', () => {
  return {
    presence: companion.presence,
    memory: companion.memory,
    automatic: settingsManager.get('surprises')!==false,
    bounds: mainWindow.getContentBounds(),
    settings: settingsManager.getAll(),
    assetsPath: path.join(__dirname, '..', '..', 'assets'),
    // Used by the renderer to showcase which version is currently running
    meta: {
      launchCount,
      autoRestartCount,
      startedAt: Date.now()
    }
  };
});

ipcMain.on('save-settings', (event, newSettings) => {
  for (const [key, val] of Object.entries(newSettings)) {
    settingsManager.set(key, val);
  }
});

app.whenReady().then(() => {
  launchCount = (settingsManager.get('launchCount') || 0) + 1;
  settingsManager.set('launchCount', launchCount);

  companion=new CompanionTray(()=>mainWindow,settingsManager);
  if(mac) {
    app.dock.hide();
    devices=require('../../devices/mac')(companion);
  } else if(process.platform==='win32') {
    try { require('../../devices/home').start(path.join(app.getPath('userData'),'home'),companion); }
    catch(e){ console.warn('Mai home offline',e.message); }
  }
  createOverlayWindow();
  screen.on('display-metrics-changed', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setBounds(overlayBounds());
  });
  createTray();
  setupAutoWatchers();
  setInterval(keepOverlayOnTop, TOPMOST_REASSERT_MS);

  // Make sure the "MAI (mai0501)" desktop shortcut exists — a fresh clone
  // gets its icon on the very first run. Best-effort and idempotent: the
  // installer exits fast when the shortcut is already correct.
  if (process.platform === 'win32') {
    try {
      spawn('powershell', [
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
        path.join(PROJECT_ROOT, 'install_desktop_icon.ps1')
      ], { stdio: 'ignore', windowsHide: true }).on('error', () => { /* icon is optional */ });
    } catch (e) { /* icon is optional */ }
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createOverlayWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  closeAutoWatchers();
});
