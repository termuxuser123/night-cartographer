// Night Cartographer handover: sound effects.
// Every sound is synthesised here with the Web Audio API: no audio files, nothing sampled.
// Browsers only allow audio after a user gesture, so call SFX.unlock() from a click or keypress.

const SFX = (() => {
  let ctx = null;
  let master = null;
  let muted = false;
  let hum = null;
  let ringTimer = null;

  function unlock() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.8;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function setMuted(value) {
    muted = value;
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.02);
  }

  // ---------- building blocks ----------
  const now = () => ctx.currentTime;

  function noiseBuffer(seconds) {
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function envGain(t, attack, peak, decay, out = master) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(out);
    return g;
  }

  function tone(freq, t, { type = "sine", attack = 0.005, peak = 0.3, decay = 0.3, out } = {}) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.connect(envGain(t, attack, peak, decay, out));
    o.start(t);
    o.stop(t + attack + decay + 0.05);
    return o;
  }

  function noise(t, seconds, { filter = "bandpass", freq = 2000, q = 1, peak = 0.3, attack = 0.002, decay } = {}) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(seconds);
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f).connect(envGain(t, attack, peak, decay ?? seconds));
    src.start(t);
    return { src, f };
  }

  // ---------- the sounds ----------

  // One soft mechanical key press. Slightly random so typing doesn't sound looped.
  function key() {
    if (!unlock()) return;
    const t = now();
    noise(t, 0.03, { filter: "bandpass", freq: 3200 + Math.random() * 1400, q: 2, peak: 0.12, decay: 0.03 });
    tone(140 + Math.random() * 30, t, { type: "triangle", peak: 0.05, decay: 0.04 });
  }

  // Leaning into the monitor (direction "in") or back out to the desk ("out").
  function zoom(direction = "in") {
    unlock();
    const t = now();
    const { f } = noise(t, 0.5, { filter: "bandpass", freq: 600, q: 0.8, peak: 0.18, attack: 0.15, decay: 0.35 });
    const [from, to] = direction === "in" ? [400, 2600] : [2600, 400];
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + 0.45);
    tone(direction === "in" ? 70 : 55, t + 0.42, { type: "sine", peak: 0.35, decay: 0.25 });
  }

  // Low room tone under the night scene: a faint mains-like hum plus air.
  function humStart() {
    unlock();
    if (hum) return;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now());
    g.gain.exponentialRampToValueAtTime(0.05, now() + 1.5);
    g.connect(master);
    const o1 = ctx.createOscillator(); o1.frequency.value = 55;
    const o2 = ctx.createOscillator(); o2.frequency.value = 110; o2.type = "triangle";
    const g2 = ctx.createGain(); g2.gain.value = 0.3;
    const air = ctx.createBufferSource(); air.buffer = noiseBuffer(4); air.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 400;
    const ga = ctx.createGain(); ga.gain.value = 0.6;
    o1.connect(g); o2.connect(g2).connect(g); air.connect(lp).connect(ga).connect(g);
    [o1, o2, air].forEach(n => n.start());
    hum = { g, nodes: [o1, o2, air] };
  }

  function humStop(fade = 2) {
    if (!hum) return;
    const { g, nodes } = hum;
    g.gain.setTargetAtTime(0.0001, now(), fade / 4);
    nodes.forEach(n => n.stop(now() + fade + 0.2));
    hum = null;
  }

  // Blinds rolling up: a fast run of slat clicks over a cord whoosh.
  function blinds(duration = 1.0) {
    unlock();
    const t = now();
    noise(t, duration, { filter: "highpass", freq: 1800, q: 0.5, peak: 0.06, attack: 0.05, decay: duration });
    const slats = 22;
    for (let i = 0; i < slats; i++) {
      const at = t + (i / slats) * duration * (0.85 + Math.random() * 0.1);
      noise(at, 0.02, { filter: "bandpass", freq: 2500 + Math.random() * 1500, q: 4, peak: 0.1, decay: 0.02 });
    }
    noise(t + duration, 0.05, { filter: "lowpass", freq: 900, peak: 0.2, decay: 0.06 });
  }

  // The desk lamp switch.
  function lampClick() {
    unlock();
    const t = now();
    noise(t, 0.015, { filter: "highpass", freq: 3000, peak: 0.35, decay: 0.015 });
    tone(900, t, { type: "square", peak: 0.04, decay: 0.02 });
    noise(t + 0.06, 0.012, { filter: "highpass", freq: 2200, peak: 0.15, decay: 0.012 });
  }

  // A few morning birds: short FM chirps at random pitches.
  function birds(count = 6, spread = 3) {
    unlock();
    const t = now();
    for (let i = 0; i < count; i++) {
      const at = t + Math.random() * spread;
      const base = 2600 + Math.random() * 1800;
      const notes = 2 + Math.floor(Math.random() * 3);
      for (let n = 0; n < notes; n++) {
        const st = at + n * 0.09;
        const o = ctx.createOscillator();
        o.frequency.setValueAtTime(base * (1 + n * 0.08), st);
        o.frequency.exponentialRampToValueAtTime(base * 1.35, st + 0.05);
        o.frequency.exponentialRampToValueAtTime(base * 0.9, st + 0.08);
        o.connect(envGain(st, 0.008, 0.05, 0.07));
        o.start(st);
        o.stop(st + 0.12);
      }
    }
  }

  // The shift is over: a warm rising bell arpeggio that resolves, then a soft swell.
  function shiftChime() {
    unlock();
    const t = now();
    const bell = (freq, at, peak) => {
      // inharmonic partials give a bell-like tone
      [[1, 1], [2.01, 0.45], [2.76, 0.25], [5.4, 0.08]].forEach(([mult, amp]) =>
        tone(freq * mult, at, { type: "sine", attack: 0.004, peak: peak * amp, decay: 2.2 / mult + 0.4 }));
    };
    // G4, C5, E5, G5 ... then C6
    [392, 523.25, 659.25, 783.99].forEach((f, i) => bell(f, t + i * 0.16, 0.22));
    bell(1046.5, t + 0.78, 0.28);
    // soft pad swell underneath
    [261.63, 329.63, 392].forEach(f => {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + 0.7);
      g.gain.exponentialRampToValueAtTime(0.05, t + 1.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
      o.connect(g).connect(master);
      o.start(t + 0.7);
      o.stop(t + 3.7);
    });
  }

  // A desk phone ringing: a warbling two-tone trill, two bursts, then a pause. Repeats until ringStop().
  function ringStart() {
    unlock();
    if (ringTimer) return;
    const burst = (at) => {
      const dur = 0.9;
      const o1 = ctx.createOscillator(); o1.frequency.value = 820;
      const o2 = ctx.createOscillator(); o2.frequency.value = 1020;
      const trem = ctx.createOscillator(); trem.frequency.value = 18; trem.type = "square";
      const tremGain = ctx.createGain(); tremGain.gain.value = 0.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.08, at + 0.02);
      g.gain.setValueAtTime(0.08, at + dur - 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      const amp = ctx.createGain(); amp.gain.value = 0.5;
      trem.connect(tremGain).connect(amp.gain);
      o1.connect(amp); o2.connect(amp); amp.connect(g).connect(master);
      [o1, o2, trem].forEach(n => { n.start(at); n.stop(at + dur + 0.05); });
    };
    const cycle = () => { const t = now(); burst(t); burst(t + 1.2); };
    cycle();
    ringTimer = setInterval(cycle, 4000);
  }

  function ringStop() {
    clearInterval(ringTimer);
    ringTimer = null;
  }

  // Answering-machine beep before the message plays.
  function beep() {
    unlock();
    const t = now();
    tone(1000, t, { type: "sine", attack: 0.01, peak: 0.18, decay: 0.45 });
  }

  // Short burst of static when switching terminals.
  function staticBurst(seconds = 0.22) {
    unlock();
    const t = now();
    noise(t, seconds, { filter: "highpass", freq: 1200, q: 0.3, peak: 0.12, attack: 0.005, decay: seconds });
    for (let i = 0; i < 5; i++) {
      noise(t + Math.random() * seconds, 0.008, { filter: "bandpass", freq: 4000, q: 3, peak: 0.12, decay: 0.008 });
    }
  }

  return { unlock, setMuted, isMuted: () => muted, key, zoom, humStart, humStop, blinds, lampClick, birds,
           shiftChime, ringStart, ringStop, beep, staticBurst };
})();
