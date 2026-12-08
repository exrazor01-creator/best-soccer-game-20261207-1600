// All sound is synthesized with WebAudio: no audio files, no network.
// Whistle, kick thump, crowd cheer (filtered noise), goal horn and UI blips.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, filterFreq, type = 'bandpass') {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur);
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
    },
    isMuted() {
      return muted;
    },
    click() {
      tone(660, 0.07, 'sine', 0.12);
    },
    kick(power) {
      tone(150, 0.09, 'sine', 0.25 + 0.2 * power, 60);
      noise(0.06, 0.1, 900, 'lowpass');
    },
    pass() {
      tone(300, 0.06, 'sine', 0.12, 180);
    },
    tackle() {
      noise(0.08, 0.14, 500, 'lowpass');
    },
    whistle(long) {
      tone(2350, long ? 0.7 : 0.28, 'square', 0.06);
      tone(2480, long ? 0.7 : 0.28, 'square', 0.04);
    },
    horn() {
      tone(196, 0.9, 'sawtooth', 0.16, 196);
      tone(262, 0.9, 'sawtooth', 0.12, 262);
      tone(330, 0.9, 'sawtooth', 0.1, 330);
    },
    cheerStart() {
      if (!ensure() || muted || cheerNodes) return;
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.25);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start();
      cheerNodes = { src, g };
    },
    cheerStop() {
      if (!cheerNodes) return;
      const { src, g } = cheerNodes;
      cheerNodes = null;
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25);
      src.stop(ctx.currentTime + 1.2);
    },
  };
}
