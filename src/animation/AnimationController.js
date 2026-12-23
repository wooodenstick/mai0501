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

    this.strideDistance = 0;
    this.pawContact = false;

    // Default frame durations in ms per animation type
    this.frameSpeeds = {
      idle: 350,
      stalk: 180,
      trot: 37,
      walk: 63,
      run: 50,
      sit: 400,
      settle: 600,
      nap: 950,
      sleep_loaf: 500,
      sleep_curl: 650,
      stretch: 350,
      groom: 280,
      jump: 64,
      landing: 120,
      carried: 220,
      falling: 110,
      petted: 160,
      watching: 300,
      playing: 150,
      climb: 71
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
      // Walk and trot share the forepaw phase. Keep it when changing
      // speed instead of teleporting the planted foot back to frame zero.
      const match = /^(walk|trot|run)_/;
      const continuing = match.test(this.currentClip) && match.test(desiredClip)
        && this.currentClip.endsWith(behaviourState.facing);
      if (!continuing) {
        this.currentFrameIndex = 0;
        this.strideDistance = 0;
      } else if (this.currentClip.startsWith('run_')) {
        this.strideDistance /= 2;
      } else if (desiredClip.startsWith('run_')) {
        this.strideDistance *= 2;
      }
      this.currentClip = desiredClip;
      this.frameTimer = 0;
    }

    const clipDuration = this.getClipFrameDuration(this.currentClip);
    this.pawContact = false;

    const frames = this.manifest.frames ? this.manifest.frames[this.currentClip] : null;
    const portrait = this.currentClip.startsWith('sit_');
    const nap = this.currentClip.startsWith('nap_');
    const totalFrames = frames ? (portrait || nap ? 4 : frames.length) : 1;

    const state = behaviourState.state;
    const gait = state === 'WALKING' || state === 'EXPLORING' ||
                 state === 'CLIMBING' || state === 'RUNNING';
    if (state === 'STALKING') {
      // Hold the paw mid-step, gather the haunches, then release.
      this.currentFrameIndex = Math.min(totalFrames-1, Math.floor((behaviourState.stateProgress || 0) * totalFrames));
    } else if (state === 'DOZING' || state === 'WAKING') {
      const progress = behaviourState.stateProgress || 0;
      const depth = state === 'WAKING' ? 1-progress : progress;
      this.currentFrameIndex = Math.min(totalFrames-1, Math.max(0, Math.floor(depth * totalFrames)));
    } else if (state === 'JUMPING' && Number.isFinite(behaviourState.stateProgress)) {
      this.currentFrameIndex = Math.min(totalFrames-1, Math.floor(behaviourState.stateProgress * totalFrames));
    } else if (gait && Number.isFinite(behaviourState.travelPixels)) {
      // One walking frame per sprite pixel, two pixels for a running frame.
      const step = state === 'RUNNING' && behaviourState.intent !== 'trot' ? 2 : 1;
      this.strideDistance += behaviourState.travelPixels;
      const count = Math.floor(this.strideDistance / step);
      this.strideDistance -= count * step;
      const interval = state==='RUNNING' ? 6 : 3;
      this.pawContact = (this.currentFrameIndex % interval) + count >= interval;
      this.currentFrameIndex = (this.currentFrameIndex + count) % totalFrames;
    } else {
      this.frameTimer += deltaMs * (behaviourState.tempo || 1);
      const count = Math.floor(this.frameTimer / clipDuration);
      this.frameTimer -= count * clipDuration;
      this.currentFrameIndex = (this.currentFrameIndex + count) % totalFrames;
    }

    // The third portrait frame is a blink. Use the existing blink timer
    // instead of closing her eyes for a full breath on every cycle.
    let index = this.currentFrameIndex;
    if (behaviourState.state === 'SITTING' || behaviourState.state === 'IDLE') {
      if (behaviourState.shouldBlink) index = 2;
      else if (index === 2) index = 1;
    }
    if (portrait || nap) {
      const {intent, stateProgress:p, micro} = behaviourState;
      if (portrait && (intent==='eye_contact'||intent==='hello'||intent==='thank_you')) {
        // Turn, meet the viewer's eyes, soften the lids and open slowly.
        index=p<0.08?0:p<0.2?10:p<0.42?11:p<0.48?12:
          p<0.63?(intent==='thank_you'?14:13):p<0.7?12:p<0.94?10:0;
      }
      else if (portrait && intent==='lean_in') index=p<0.22?10:p<0.72?8:14;
      else if (portrait && intent==='bump' && p>0.16 && p<0.76) index=8;
      else if (portrait && intent==='shake') index=[0,9,8,9,0][Math.min(4,Math.floor(p*5))];
      else if (portrait && intent==='sleepy' && p>0.28) index=p<0.56?7:p<0.87?2:0;
      else if (micro && index!==2) index=nap?4:micro;
    }
    return {
      clip: this.currentClip,
      frameIndex: index,
      frameData: frames ? frames[index] : null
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
      case 'STALKING':
        return 'stalk' + suffix;
      case 'WALKING':
        return `walk${suffix}`;
      case 'RUNNING':
        return (intent === 'trot' ? 'trot' : 'run') + suffix;
      case 'SITTING':
        return `sit${suffix}`;
      case 'DOZING':
      case 'WAKING':
        return 'settle' + suffix;
      case 'NAPPING':
        if (intent === 'curl') return 'sleep_curl';
        return 'nap' + suffix;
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
