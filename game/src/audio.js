// Synthesised sound, no audio files: every effect is built from oscillators and filtered
// noise through Web Audio, and everything is a guarded no-op when audio is unavailable
// or muted. The crowd bed is a quiet looped noise buffer whose gain follows the match.

export function createAudio() {
  let context = null;
  let master = null;
  let crowdGain = null;
  let muted = false;
  let rainStarted = false;

  function ensure() {
    if (context) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function setMuted(value) {
    muted = value;
    if (master) master.gain.value = muted ? 0 : 0.5;
  }

  function isMuted() {
    return muted;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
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
  }

  function noise(dur, vol, filterFreq, type = 'bandpass', when = 0) {
    if (!ensure() || muted) return;
    const t0 = context.currentTime + when;
    const length = Math.max(1, Math.floor(context.sampleRate * dur));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
    source.stop(t0 + dur);
  }

  /** The crowd bed: a 2 s looped noise buffer through a lowpass, very quiet. */
  function startCrowd() {
    if (!ensure() || rainStarted) return;
    rainStarted = true;
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * 0.5;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    crowdGain = context.createGain();
    crowdGain.gain.value = 0.05;
    source.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(master);
    source.start();
  }

  function setCrowd(level) {
    if (crowdGain) crowdGain.gain.value = 0.03 + level * 0.1;
  }

  return {
    unlock,
    setMuted,
    isMuted,
    startCrowd,
    setCrowd,
    click() { tone(660, 0.06, 'sine', 0.18); },
    kick() { tone(140, 0.12, 'sine', 0.5, 0, 55); noise(0.05, 0.2, 900); },
    pass() { tone(420, 0.07, 'triangle', 0.22, 0, 300); },
    bounce() { tone(190, 0.06, 'sine', 0.14, 0, 90); },
    tackle() { noise(0.12, 0.3, 500); tone(110, 0.1, 'sine', 0.3, 0, 60); },
    save() { tone(220, 0.1, 'square', 0.14, 0, 140); noise(0.15, 0.2, 700); },
    post() { tone(1180, 0.22, 'sine', 0.22, 0, 900); },
    whistle(long = false) {
      tone(2350, long ? 0.55 : 0.16, 'square', 0.12);
      tone(2350, long ? 0.55 : 0.16, 'square', 0.12, long ? 0.65 : 0.22);
      if (long) tone(2350, 0.7, 'square', 0.12, 1.35);
    },
    cheer() {
      // A goal roar: a swell of crowd noise under a little rising arpeggio.
      noise(1.6, 0.5, 900);
      noise(1.2, 0.35, 1600, 'bandpass', 0.1);
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => tone(freq, 0.28, 'triangle', 0.2, 0.05 + i * 0.09));
    },
    fanfare() {
      const notes = [523, 659, 784, 1047, 784, 1047];
      notes.forEach((freq, i) => tone(freq, 0.3, 'triangle', 0.2, i * 0.12));
      noise(1.4, 0.25, 1200, 'bandpass', 0.1);
    },
  };
}
