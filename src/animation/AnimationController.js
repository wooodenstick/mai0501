/**
 * MAI Animation Controller
 * Resolves abstract behaviour states into frame-based animations,
 * manages frame sequencers, playback speeds, and transition smoothing.
 */

class AnimationController {
  constructor(manifest = {}) {
    this.manifest = manifest;
    this.currentClip = 'idle_right';
    this.currentFrameIndex = 0;
    this.frameTimer = 0;

    // Default frame durations in ms per animation type
    this.frameSpeeds = {
      idle: 350,
      walk: 130,
      run: 85,
      sit: 400,
      sleep_loaf: 500,
      sleep_curl: 650,
      stretch: 350,
      groom: 280,
      jump: 180,
      landing: 120,
      carried: 220,
      falling: 110,
      petted: 160,
      watching: 300,
      playing: 150,
      climb: 160
    };
  }

  setManifest(manifest) {
    this.manifest = manifest;
  }

  /**
   * Updates current animation based on behaviour state
   */
  update(deltaMs, behaviourState) {
    const desiredClip = this.resolveClipName(behaviourState);

    if (desiredClip !== this.currentClip) {
      this.currentClip = desiredClip;
      this.currentFrameIndex = 0;
      this.frameTimer = 0;
    }

    const clipDuration = this.getClipFrameDuration(this.currentClip);
    this.frameTimer += deltaMs;

    const frames = this.manifest.frames ? this.manifest.frames[this.currentClip] : null;
    const totalFrames = frames ? frames.length : 1;

    if (this.frameTimer >= clipDuration) {
      this.frameTimer -= clipDuration;
      this.currentFrameIndex = (this.currentFrameIndex + 1) % totalFrames;
    }

    return {
      clip: this.currentClip,
      frameIndex: this.currentFrameIndex,
      frameData: frames ? frames[this.currentFrameIndex] : null
    };
  }

  getClipFrameDuration(clipName) {
    for (const [key, speed] of Object.entries(this.frameSpeeds)) {
      if (clipName.startsWith(key)) return speed;
    }
    return 180;
  }

  resolveClipName(behaviourState) {
    const { state, facing, intent } = behaviourState;
    const suffix = `_${facing || 'right'}`;

    switch (state) {
      case 'IDLE':
        return `idle${suffix}`;
      case 'WALKING':
        return `walk${suffix}`;
      case 'RUNNING':
        return `run${suffix}`;
      case 'SITTING':
        return `sit${suffix}`;
      case 'SLEEPING':
        return intent === 'curl' ? 'sleep_curl' : 'sleep_loaf';
      case 'STRETCHING':
        return `stretch${suffix}`;
      case 'GROOMING':
        return `groom${suffix}`;
      case 'JUMPING':
        return `jump${suffix}`;
      case 'LANDING':
        return `landing${suffix}`;
      case 'BEING_CARRIED':
      case 'BEING_PICKED_UP':
        return `carried${suffix}`;
      case 'BEING_THROWN':
      case 'FALLING':
        return `falling${suffix}`;
      case 'BEING_PETTED':
      case 'DEEPLY_RELAXED':
        return `petted${suffix}`;
      case 'WATCHING':
      case 'LOOKING_AROUND':
        return `watching${suffix}`;
      case 'PLAYING':
      case 'TAIL_CHASING':
        return `playing${suffix}`;
      case 'CLIMBING': {
        // Manifest clips are climb_up / climb_down (right-facing) plus the
        // mirrored *_left variants — there is no climb_*_right, so asking for
        // one used to resolve to a missing clip and freeze her mid-climb.
        const base = intent === 'climb_down' ? 'climb_down' : 'climb_up';
        return facing === 'left' ? `${base}_left` : base;
      }
      case 'SCRATCHING':
        // Shredding the wall reads exactly like the climbing pose
        return facing === 'left' ? 'climb_up_left' : 'climb_up';
      case 'YAWN':
        // A big stretch is the closest thing we have to a gaping yawn
        return `stretch${suffix}`;
      case 'EXPLORING':
        return `walk${suffix}`;
      default:
        return `idle${suffix}`;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AnimationController;
}
if (typeof window !== 'undefined') {
  window.AnimationController = AnimationController;
}
