// All sound is synthesised with Web Audio: no audio files, no network.
// Everything is a guarded no-op when audio is unavailable or muted, and the
// crowd bed only starts after the first user gesture unlocks the context.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let crowdStarted = false;
  let muted = false;

  /** Build the context on first use; never throw, even headless. */
  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
      return false;
    }
    return true;
  }

  /** A short oscillator blip, optionally sliding to another pitch. */
  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ctx || muted) return;
    try {
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      // A blip that cannot play is skipped, never fatal.
    }
  }

  /** Filtered noise: thuds, whistles' air, the crowd bed. */
  function noise(dur, vol, filterFreq, type = 'lowpass', when = 0) {
    if (!ctx || muted) return;
    try {
      const t0 = ctx.currentTime + when;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = filterFreq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.05);
    } catch {
      // As above: a missed noise is skipped, never fatal.
    }
  }

  /** A two-second looped noise buffer through a lowpass: the crowd bed. */
  function startCrowdBed() {
    if (!ctx || crowdStarted) return;
    try {
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0.03;
      src.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(master);
      src.start();
      crowdStarted = true;
    } catch {
      crowdGain = null;
    }
  }

  return {
    /** Call from a user gesture: creates (and resumes) the context. */
    unlock() {
      if (!ensure()) return;
      try {
        if (ctx.state === 'suspended') void ctx.resume();
      } catch {
        // Resume is best-effort; the game plays on silently without it.
      }
    },
    setMuted(value) {
      muted = !!value;
      if (master) {
        try {
          master.gain.value = muted ? 0 : 0.9;
        } catch {
          // Muting a dead context is a no-op.
        }
      }
    },
    isMuted() {
      return muted;
    },
    /** Start the crowd bed (after unlock); safe to call repeatedly. */
    startCrowd() {
      if (!ensure()) return;
      startCrowdBed();
    },
    /** The crowd bed follows the excitement level: 0.03 + 0.1 * level. */
    setCrowd(level) {
      if (!ctx || !crowdGain || muted) return;
      try {
        crowdGain.gain.setTargetAtTime(0.03 + 0.1 * Math.max(0, Math.min(1, level)), ctx.currentTime, 0.4);
      } catch {
        // A missed gain change is skipped.
      }
    },
    click() {
      if (!ensure()) return;
      tone(720, 0.06, 'triangle', 0.12);
    },
    kick() {
      if (!ensure()) return;
      tone(150, 0.12, 'sine', 0.5, 0, 55);
      noise(0.08, 0.25, 900);
    },
    pass() {
      if (!ensure()) return;
      tone(520, 0.07, 'triangle', 0.16, 0, 760);
    },
    bounce() {
      if (!ensure()) return;
      tone(220, 0.05, 'sine', 0.12, 0, 140);
    },
    tackle() {
      if (!ensure()) return;
      noise(0.14, 0.3, 1400, 'bandpass');
      tone(110, 0.1, 'sawtooth', 0.12, 0, 70);
    },
    save() {
      if (!ensure()) return;
      tone(180, 0.16, 'sine', 0.45, 0, 70);
      noise(0.12, 0.2, 700);
    },
    post() {
      if (!ensure()) return;
      tone(1180, 0.28, 'sine', 0.22, 0, 1120);
      tone(1760, 0.2, 'sine', 0.1);
    },
    /** A whistle: short for a kickoff, long for full time. */
    whistle(long) {
      if (!ensure()) return;
      const dur = long ? 0.9 : 0.32;
      tone(2350, dur, 'square', 0.06);
      tone(2480, dur, 'square', 0.04);
      noise(dur, 0.05, 2600, 'highpass');
    },
    /** A goal: the crowd swells and a little arpeggio rings out. */
    cheer() {
      if (!ensure()) return;
      noise(1.4, 0.5, 900);
      noise(1.1, 0.3, 2400, 'bandpass', 0.05);
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => tone(freq, 0.22, 'triangle', 0.16, 0.08 + i * 0.09));
    },
    /** Full time: a rising fanfare over the crowd. */
    fanfare() {
      if (!ensure()) return;
      const notes = [392, 523, 659, 784];
      notes.forEach((freq, i) => tone(freq, 0.3, 'triangle', 0.18, i * 0.13));
      tone(1047, 0.55, 'triangle', 0.2, 0.55);
      noise(1.6, 0.35, 1000);
    },
  };
}
