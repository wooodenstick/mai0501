/**
 * MAI Settings Manager
 * Stores user preferences, provides sensible defaults,
 * and handles persistent configuration.
 */

const fs = require('fs');
const path = require('path');

const DEFAULT_SETTINGS = {
  enabled: true,
  paused: false,
  scale: 2.3,                      // 1: 36px, 1.5: 54px, 1.75: 63px, 1.90: 68px, 2: 72px, 2.3: 83px (default), 2.1: 76px, 2.5: 90px, 3: 108px
  edgeActivityWeight: 75,          // 75% edge
  centerExplorationWeight: 15,     // 15% center exploration
  playfulWeight: 10,               // 10% playful actions
  throwStrength: 0.85,             // multiplier for launch speed
  pickupSensitivity: 1.0,
  soundEnabled: true,              // subtle synthesized cues for every action
  soundVolume: 0.3,                // master gain: barely-there by default (0–1)
  alwaysOnTop: true,
  currentMonitorIndex: 0
};

class SettingsManager {
  constructor(filePath) {
    this.filePath = filePath || path.join(__dirname, '..', '..', 'mai_settings.json');
    this.settings = Object.assign({}, DEFAULT_SETTINGS);
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        this.settings = Object.assign({}, DEFAULT_SETTINGS, parsed);
      }
    } catch (e) {
      console.warn('Could not load settings file, using defaults.', e);
      this.settings = Object.assign({}, DEFAULT_SETTINGS);
    }
    return this.settings;
  }

  save() {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.settings, null, 2), 'utf8');
    } catch (e) {
      console.warn('Could not save settings file.', e);
    }
  }

  get(key) {
    return this.settings[key];
  }

  set(key, value) {
    this.settings[key] = value;
    this.save();
  }

  getAll() {
    return Object.assign({}, this.settings);
  }
}

module.exports = SettingsManager;
