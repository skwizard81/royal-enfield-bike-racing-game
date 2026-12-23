/** Synthesized engine, wind and countdown sounds. Browsers only allow audio after a key press. */
export function createAudio() {
  let ctx;
  let master;
  let engine;
  let muted = false;

  function start() {
    if (ctx) return ctx.resume();
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const gain = ctx.createGain();
    gain.gain.value = 0;
    filter.connect(gain).connect(master);
    const oscs = [['sawtooth', 1], ['square', 0.5], ['sawtooth', 2.01]].map(([type, mult]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      g.gain.value = mult === 2.01 ? 0.25 : 0.5;
      o.connect(g).connect(filter);
      o.start();
      return { o, mult };
    });

    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 700;
    const wind = ctx.createGain();
    wind.gain.value = 0;
    src.connect(band).connect(wind).connect(master);
    src.start();
    engine = { filter, gain, oscs, wind, band };
  }

  return {
    start,
    update(rpm, speed, throttle, boost) {
      if (!engine) return;
      const t = ctx.currentTime;
      const hz = 48 + rpm * 190;
      for (const { o, mult } of engine.oscs) o.frequency.setTargetAtTime(hz * mult, t, 0.03);
      engine.filter.frequency.setTargetAtTime(350 + rpm * 1800 + (throttle ? 700 : 0), t, 0.05);
      engine.gain.gain.setTargetAtTime(throttle ? 0.22 : 0.11, t, 0.08);
      engine.wind.gain.setTargetAtTime((speed / 95) ** 2 * (boost ? 0.7 : 0.4), t, 0.1);
      engine.band.frequency.setTargetAtTime(boost ? 1800 : 700, t, 0.2);
    },
    silence() {
      engine?.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      engine?.wind.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    },
    beep(freq, length = 0.18) {
      if (!ctx) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.3, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + length);
      o.connect(g).connect(master);
      o.start();
      o.stop(ctx.currentTime + length);
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
  };
}
