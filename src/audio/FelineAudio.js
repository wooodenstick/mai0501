/**
 * MAI Feline Audio — a synthesized kitten soundbox.
 * Zero external audio assets: every cue is built from oscillators and
 * filtered noise so the app stays one self-contained folder.
 *
 * Everything here is deliberately subtle and rate limited per sound key, so
 * a cat that runs, climbs and grooms never turns into a wall of noise. All
 * cues pass through one master gain (`volume`, 0.3 by default ≈ barely
 * there — you should only really notice it when you focus on it), so the
 * whole soundbox can be dialled down without touching a single cue.
 *
 * Every method is a safe no-op when audio is disabled or no AudioContext is
 * available (e.g. under Node during tests).
 */

class FelineAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.3;      // master level: whisper-quiet by default
    this._master = null;
    this._lastPlayed = {};
    this._noiseBuffer = null;
  }

  /** Single master gain every cue is routed through. */
  _out(ctx) {
    if (!this._master) {
      this._master = ctx.createGain();
      this._master.gain.value = this.volume;
      this._master.connect(ctx.destination);
    }
    return this._master;
  }

  /** Change the master level live (0 = mute, 1 = full). */
  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (this._master && this.ctx) {
      try {
        this._master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
      } catch (e) {
        this._master.gain.value = this.volume;
      }
    }
  }

  init() {
    if (!this.ctx && typeof window !== 'undefined' &&
        (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  _ready() {
    if (!this.enabled) return null;
    const ctx = this.init();
    if (!ctx) return null;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  /** True at most once per `minMs` for a given key (stops sound spam). */
  _gate(key, minMs) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const last = this._lastPlayed[key];
    this._lastPlayed[key] = now;
    // "Never played" must be checked explicitly: comparing against 0 would
    // swallow the very first cue if it lands within minMs of process start.
    if (last !== undefined && now - last < minMs) return false;
    return true;
  }

  _getNoiseBuffer(ctx) {
    if (this._noiseBuffer) return this._noiseBuffer;
    const len = Math.max(1, Math.floor(ctx.sampleRate));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuffer = buf;
    return buf;
  }

  /** One enveloped tone, scheduled at `when`. */
  _toneAt(ctx, when, opts) {
    const {
      freq, freqEnd = freq, type = 'sine', duration = 0.2,
      gain = 0.04, attack = 0.01, cutoff = null, lfoRate = 0, lfoDepth = 0
    } = opts;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, freq), when);
    if (freqEnd !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), when + duration);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), when + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    let tail = env;
    if (cutoff) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoff, when);
      env.connect(filter);
      tail = filter;
    }

    if (lfoRate) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(lfoRate, when);
      const depth = ctx.createGain();
      depth.gain.value = lfoDepth;
      lfo.connect(depth);
      depth.connect(osc.frequency);
      lfo.start(when);
      lfo.stop(when + duration + 0.02);
    }

    osc.connect(env);
    tail.connect(this._out(ctx));
    osc.start(when);
    osc.stop(when + duration + 0.02);
  }

  /** One enveloped noise burst, scheduled at `when`. */
  _noiseAt(ctx, when, opts) {
    const {
      duration = 0.06, gain = 0.03, attack = 0.004,
      type = 'bandpass', freq = 1400, freqEnd = null, q = 1.2
    } = opts;

    const src = ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer(ctx);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(20, freq), when);
    if (freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), when + duration);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), when + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this._out(ctx));
    src.start(when);
    src.stop(when + duration + 0.02);
  }

  _tone(opts, key, minMs = 0) {
    if (key && !this._gate(key, minMs)) return;
    const ctx = this._ready();
    if (!ctx) return;
    try {
      this._toneAt(ctx, ctx.currentTime, opts);
    } catch (e) {
      console.warn('Audio playback error', e);
    }
  }

  _noise(opts, key, minMs = 0) {
    if (key && !this._gate(key, minMs)) return;
    const ctx = this._ready();
    if (!ctx) return;
    try {
      this._noiseAt(ctx, ctx.currentTime, opts);
    } catch (e) {
      console.warn('Audio playback error', e);
    }
  }

  /** A short run of bursts (licks, scratches, patter) scheduled in one go. */
  _burst(count, gapSec, opts, key, minMs = 0) {
    if (key && !this._gate(key, minMs)) return;
    const ctx = this._ready();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime;
      for (let i = 0; i < count; i++) this._noiseAt(ctx, t0 + i * gapSec, opts);
    } catch (e) {
      console.warn('Audio playback error', e);
    }
  }

  // ── Interaction ────────────────────────────────────────────────

  /** Tiny "mip" — played on every click on her. */
  playClick() {
    this._tone({ freq: 880, freqEnd: 620, type: 'sine', duration: 0.09, gain: 0.05, attack: 0.006 }, 'click', 120);
    this._noise({ duration: 0.03, gain: 0.014, freq: 2600, type: 'highpass' }, 'clickTick', 120);
  }

  /** Soft contented purr (affection). */
  playPurr(duration = 1.6) {
    if (!this.enabled) return;
    const ctx = this._ready();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(32, t);

      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.setValueAtTime(24, t);

      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(0.4, t);
      mod.connect(modGain.gain);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.3);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(140, t);

      osc.connect(modGain);
      modGain.connect(filter);
      filter.connect(gain);
      gain.connect(this._out(ctx));

      osc.start(t);
      mod.start(t);
      osc.stop(t + duration);
      mod.stop(t + duration);
    } catch (e) {
      console.warn('Audio playback error', e);
    }
  }

  /** Little greeting chirp. */
  playGentleChirp() {
    this._tone({ freq: 560, freqEnd: 820, type: 'sine', duration: 0.16, gain: 0.05, attack: 0.03 }, 'chirp', 250);
  }

  /** Tiny mew — she is picked up. */
  playMeow() {
    this._tone({ freq: 700, freqEnd: 470, type: 'triangle', duration: 0.3, gain: 0.05, attack: 0.03, lfoRate: 7, lfoDepth: 16 }, 'meow', 700);
  }

  // ── Locomotion ─────────────────────────────────────────────────

  /** One soft paw-fall while walking / exploring. */
  playStep() {
    this._noise({ duration: 0.05, gain: 0.016, freq: 1500, q: 0.9 }, 'step', 430);
  }

  /** Quicker, slightly brighter paw-fall during zoomies. */
  playRunStep() {
    this._noise({ duration: 0.045, gain: 0.022, freq: 1900, q: 0.9 }, 'runStep', 200);
  }

  /** Soft scuff against the wall while climbing. */
  playClimbStep() {
    this._noise({ duration: 0.06, gain: 0.018, freq: 950, q: 1.1 }, 'climbStep', 380);
  }

  /** Rising chirp when the zoomies start. */
  playZoom() {
    this._tone({ freq: 620, freqEnd: 1150, type: 'triangle', duration: 0.22, gain: 0.045, attack: 0.02 }, 'zoom', 1500);
  }

  // ── Big moves ──────────────────────────────────────────────────

  /** Small boing for a playful leap. */
  playJump() {
    this._tone({ freq: 300, freqEnd: 740, type: 'triangle', duration: 0.15, gain: 0.045, attack: 0.01 }, 'jump', 350);
  }

  /** Soft thud + scuff when paws touch down. */
  playLand() {
    this._tone({ freq: 155, freqEnd: 58, type: 'sine', duration: 0.17, gain: 0.06, attack: 0.005 }, 'land', 350);
    this._noise({ duration: 0.09, gain: 0.03, freq: 700, freqEnd: 260, type: 'lowpass' }, 'landThud', 350);
  }

  /** Air whoosh + worried chirp when she is thrown. */
  playThrow() {
    this._noise({ duration: 0.34, gain: 0.04, freq: 480, freqEnd: 2400, q: 0.7 }, 'throw', 450);
    this._tone({ freq: 980, freqEnd: 1450, type: 'sine', duration: 0.18, gain: 0.035, attack: 0.02 }, 'throwChirp', 450);
  }

  /** Falling through the air: descending, slightly anxious chirp. */
  playFall() {
    this._tone({ freq: 900, freqEnd: 480, type: 'sine', duration: 0.4, gain: 0.03, attack: 0.04, lfoRate: 9, lfoDepth: 24 }, 'fall', 900);
  }

  // ── Rest & feline business ─────────────────────────────────────

  /** Low rumbling snore the moment she drops off. */
  playSleep() {
    this._tone({ freq: 84, type: 'sine', duration: 1.1, gain: 0.03, attack: 0.25, cutoff: 320, lfoRate: 1.7, lfoDepth: 10 }, 'sleep', 5000);
  }

  /** Sleepy yawn. */
  playYawn() {
    this._tone({ freq: 430, freqEnd: 300, type: 'sine', duration: 0.7, gain: 0.035, attack: 0.12, lfoRate: 5.5, lfoDepth: 9 }, 'yawn', 2500);
  }

  /** Waking up: a small stretch-chirp. */
  playWake() {
    this._tone({ freq: 470, freqEnd: 760, type: 'sine', duration: 0.3, gain: 0.035, attack: 0.05 }, 'wake', 3000);
  }

  /** Stretching: gentle upward sweep. */
  playStretch() {
    this._tone({ freq: 500, freqEnd: 780, type: 'sine', duration: 0.26, gain: 0.03, attack: 0.05 }, 'stretch', 1200);
  }

  /** Three soft licks while grooming. */
  playGroom() {
    this._burst(3, 0.09, { duration: 0.05, gain: 0.02, freq: 2300, type: 'bandpass', q: 1.6 }, 'groom', 1400);
  }

  /** Soft plop as she sits. */
  playSit() {
    this._tone({ freq: 300, freqEnd: 165, type: 'sine', duration: 0.11, gain: 0.04, attack: 0.006 }, 'sit', 700);
  }

  /** Playful double chirp for pounces and tail chases. */
  playPlay() {
    const ctx = this._ready();
    if (!this._gate('play', 900) || !ctx) return;
    try {
      const t = ctx.currentTime;
      this._toneAt(ctx, t, { freq: 700, freqEnd: 960, type: 'sine', duration: 0.12, gain: 0.04, attack: 0.015 });
      this._toneAt(ctx, t + 0.11, { freq: 860, freqEnd: 640, type: 'sine', duration: 0.14, gain: 0.035, attack: 0.015 });
    } catch (e) {
      console.warn('Audio playback error', e);
    }
  }

  /** Gritty little shredding: five rapid scuffs against the wall. */
  playScratch() {
    this._burst(5, 0.045, { duration: 0.05, gain: 0.03, freq: 2400, freqEnd: 1500, type: 'bandpass', q: 1.1 }, 'scratch', 1800);
  }
}

// Which behaviour state ENTERING fires which cue, and which states keep
// ticking a cue while they run (footsteps / climb scuffs). States absent
// from both maps are intentionally silent (idle, watching, being carried…).
FelineAudio.ENTER_SOUNDS = {
  JUMPING: 'playJump',
  RUNNING: 'playZoom',
  SLEEPING: 'playSleep',
  STRETCHING: 'playStretch',
  GROOMING: 'playGroom',
  SITTING: 'playSit',
  PLAYING: 'playPlay',
  TAIL_CHASING: 'playPlay',
  YAWN: 'playYawn',
  SCRATCHING: 'playScratch',
  LANDING: 'playLand',
  BEING_THROWN: 'playThrow',
  FALLING: 'playFall',
  BEING_PICKED_UP: 'playMeow',
  DEEPLY_RELAXED: 'playPurr'
};

FelineAudio.STEP_SOUNDS = {
  WALKING: 'playStep',
  EXPLORING: 'playStep',
  RUNNING: 'playRunStep',
  CLIMBING: 'playClimbStep'
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = FelineAudio;
}
if (typeof window !== 'undefined') {
  window.FelineAudio = FelineAudio;
}
