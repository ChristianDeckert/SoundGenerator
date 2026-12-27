// One self-contained function: the page also sends its source text to background workers.
function createDrumEngine() {
  'use strict';

  const SR = 44100;
  const TAU = Math.PI * 2;
  const LONGEST = 6;
  const C1 = 440 * Math.pow(2, -45 / 12);
  const MEMBRANE = [1, 1.593, 2.135, 2.295, 2.653, 2.917, 3.155, 3.5, 3.6, 4.06];

  const STYLES = {
    punchy: {
      name: 'Punchy',
      kick: { f0: 55, glide: 1.1, glideT: 0.016, tau: 0.105, overtones: 0.3, contact: 0.0011, click: 0.95, clickF: 3900, clickT: 0.0045, air: 0.16, scoop: -6, top: 13000, room: 0.16 },
      tom: { f0: [148, 110, 76], glide: 0.32, tau: 0.15, overtones: 0.4, click: 0.6, clickF: 3600, scoop: -5, top: 13000, room: 0.26 },
      snare: { f0: 192, tau: 0.06, overtones: 0.62, wires: 0.5, wireT: 0.065, wireF: 4300, crack: 1.1, top: 15000, room: 0.3 },
      hat: { tilt: 0, center: 7200, top: 15000, decay: 1, stick: 0.5, room: 0.14 },
      clap: { gap: 0.0095, center: 1150, tail: 0.03, air: 0.5, snap: 2150, top: 14000, room: 0.26 },
      low: { glide: 3.2, glideT: 0.013, tau: 0.42, drive: 1.3, open: 7, click: 0.3, pluck: 0.3, top: 5200, room: 0.05 },
      tone: { open: 5, tau: 0.3, detune: 5, strike: 0.3, top: 12000, room: 0.15 },
      perc: { cowbell: [562, 835], shell: 0.35, claves: 2480, tau: 1, jingle: 7600, top: 14000, room: 0.16 },
      bus: { drive: 1.25, threshold: 0.4, ratio: 2.2 },
      space: { t60: 0.42, predelay: 0.007, bright: 0.62, early: 0.5 },
    },
    '70s': {
      name: '70s',
      kick: { f0: 49, glide: 0.55, glideT: 0.022, tau: 0.075, overtones: 0.42, contact: 0.0032, click: 0.3, clickF: 2100, clickT: 0.007, air: 0.3, scoop: -1, top: 6500, room: 0.1 },
      tom: { f0: [128, 96, 66], glide: 0.22, tau: 0.095, overtones: 0.45, click: 0.25, clickF: 2200, scoop: -1, top: 7000, room: 0.15 },
      snare: { f0: 152, tau: 0.046, overtones: 0.45, wires: 0.42, wireT: 0.05, wireF: 3100, crack: 0.65, top: 9000, room: 0.16 },
      hat: { tilt: -0.35, center: 5600, top: 10500, decay: 0.85, stick: 0.38, room: 0.09 },
      clap: { gap: 0.007, center: 960, tail: 0.024, air: 0.32, snap: 1850, top: 8500, room: 0.18 },
      low: { glide: 1.8, glideT: 0.02, tau: 0.26, drive: 1.1, open: 4, click: 0.18, pluck: 0.42, top: 2600, room: 0.04 },
      tone: { open: 3, tau: 0.2, detune: 3, strike: 0.36, top: 7000, room: 0.1 },
      perc: { cowbell: [587, 845], shell: 0.7, claves: 2210, tau: 0.8, jingle: 6400, top: 9500, room: 0.1 },
      bus: { drive: 1.5, threshold: 0.5, ratio: 1.8 },
      space: { t60: 0.24, predelay: 0.004, bright: 0.38, early: 0.65 },
    },
    '80s': {
      name: '80s',
      kick: { f0: 58, glide: 1.2, glideT: 0.015, tau: 0.085, overtones: 0.3, contact: 0.001, click: 1.05, clickF: 4500, clickT: 0.0045, air: 0.14, scoop: -7, top: 14000, room: 0.24 },
      tom: { f0: [168, 122, 82], glide: 0.5, tau: 0.17, overtones: 0.32, click: 0.65, clickF: 4000, scoop: -6, top: 14000, room: 0.85 },
      snare: { f0: 178, tau: 0.07, overtones: 0.5, wires: 0.58, wireT: 0.08, wireF: 4500, crack: 1.2, top: 15500, room: 0.95 },
      hat: { tilt: 0.12, center: 7800, top: 16000, decay: 0.95, stick: 0.5, room: 0.14 },
      clap: { gap: 0.0105, center: 1080, tail: 0.042, air: 0.55, snap: 2300, top: 15000, room: 0.5 },
      low: { glide: 2.4, glideT: 0.012, tau: 0.5, drive: 1.2, open: 9, click: 0.36, pluck: 0.26, top: 6000, room: 0.07 },
      tone: { open: 7, tau: 0.36, detune: 6, strike: 0.26, top: 14000, room: 0.12 },
      perc: { cowbell: [540, 800], shell: 0.08, claves: 2500, tau: 1.15, jingle: 8200, top: 15000, room: 0.24 },
      bus: { drive: 1.4, threshold: 0.36, ratio: 2.5 },
      space: { t60: 1.5, gate: 0.27, predelay: 0.004, bright: 0.7, early: 0.4 },
    },
    '90s': {
      name: '90s',
      kick: { f0: 54, glide: 0.9, glideT: 0.018, tau: 0.12, overtones: 0.42, contact: 0.0015, click: 0.65, clickF: 3300, clickT: 0.005, air: 0.22, scoop: -3, top: 11500, room: 0.32 },
      tom: { f0: [142, 104, 72], glide: 0.28, tau: 0.2, overtones: 0.5, click: 0.5, clickF: 3200, scoop: -3, top: 12000, room: 0.42 },
      snare: { f0: 212, tau: 0.095, overtones: 0.95, wires: 0.46, wireT: 0.075, wireF: 4000, crack: 1, top: 13500, room: 0.46 },
      hat: { tilt: -0.08, center: 6800, top: 14000, decay: 1.1, stick: 0.48, room: 0.24 },
      clap: { gap: 0.0115, center: 1280, tail: 0.036, air: 0.42, snap: 2050, top: 12000, room: 0.36 },
      low: { glide: 3.6, glideT: 0.016, tau: 0.6, drive: 1.7, open: 6, click: 0.24, pluck: 0.34, top: 4200, room: 0.06 },
      tone: { open: 3.8, tau: 0.38, detune: 6, strike: 0.32, top: 10500, room: 0.15 },
      perc: { cowbell: [548, 812], shell: 0.45, claves: 2360, tau: 1.1, jingle: 7000, top: 12500, room: 0.26 },
      bus: { drive: 1.6, threshold: 0.3, ratio: 3.2 },
      space: { t60: 0.78, predelay: 0.011, bright: 0.52, early: 0.55 },
    },
    garage: {
      name: 'Garage',
      kick: { f0: 61, glide: 0.7, glideT: 0.02, tau: 0.09, overtones: 0.62, contact: 0.002, click: 0.42, clickF: 2700, clickT: 0.006, air: 0.38, scoop: 0, top: 8000, room: 0.62 },
      tom: { f0: [154, 114, 80], glide: 0.25, tau: 0.15, overtones: 0.65, click: 0.42, clickF: 2700, scoop: 1, top: 8500, room: 0.7 },
      snare: { f0: 204, tau: 0.075, overtones: 0.88, wires: 0.68, wireT: 0.085, wireF: 3500, crack: 0.8, top: 9500, room: 0.8 },
      hat: { tilt: -0.15, center: 5800, top: 11000, decay: 1.15, stick: 0.42, room: 0.5 },
      clap: { gap: 0.013, center: 900, tail: 0.038, air: 0.4, snap: 1750, top: 9000, room: 0.6 },
      low: { glide: 2.2, glideT: 0.018, tau: 0.34, drive: 2.4, open: 5, click: 0.22, pluck: 0.46, top: 3200, room: 0.14 },
      tone: { open: 3, tau: 0.22, detune: 7, strike: 0.4, top: 8000, room: 0.2 },
      perc: { cowbell: [520, 762], shell: 0.9, claves: 2080, tau: 1.05, jingle: 6000, top: 10000, room: 0.5 },
      bus: { drive: 3.2, threshold: 0.3, ratio: 3.4 },
      space: { t60: 0.5, predelay: 0.009, bright: 0.45, early: 0.9 },
    },
  };

  // `ping` lists clearly audible partials as [Hz, level, decay seconds].
  const CYMBALS = {
    crash: { cymbal: 'crash', center: 0.72, lowest: 170, count: 560, tau: 0.32, tail: 0.95, tailAmp: 0.42, attack: 0.0045, noise: 0.55, rattle: 0.08, stick: 0.35, low: 1.2, cut: 230 },
    ride: { cymbal: 'ride', center: 0.68, lowest: 260, count: 460, tau: 0.16, tail: 1.15, tailAmp: 0.3, attack: 0.0007, noise: 0.16, rattle: 0, stick: 1.1, low: 0.9, cut: 300, ping: [[2730, 0.26, 0.22], [3510, 0.34, 0.26], [4470, 0.28, 0.18], [5890, 0.2, 0.12]] },
    bell: { cymbal: 'ride', center: 0.62, lowest: 260, count: 460, tau: 0.2, tail: 1.1, tailAmp: 0.3, attack: 0.0005, noise: 0.08, rattle: 0, stick: 0.8, low: 0.8, cut: 300, ping: [[618, 0.5, 0.5], [947, 0.55, 0.62], [1486, 0.8, 0.55], [2214, 0.75, 0.42], [3127, 0.6, 0.3], [4289, 0.4, 0.2]] },
    china: { cymbal: 'china', center: 0.66, lowest: 210, count: 480, tau: 0.17, tail: 0.5, tailAmp: 0.4, attack: 0.002, noise: 0.85, rattle: 0.38, stick: 0.4, low: 2.4, cut: 260 },
  };

  const HAT_MODES = {
    closed: { tau: 0.034, tail: 0.10, tailAmp: 0.16, attack: 0.0003, noise: 0.6, rattle: 0, stick: 1, low: 0.5 },
    half: { tau: 0.1, tail: 0.21, tailAmp: 0.38, attack: 0.0006, noise: 0.7, rattle: 0.6, stick: 0.8, low: 0.8 },
    open: { tau: 0.26, tail: 0.52, tailAmp: 0.6, attack: 0.0012, noise: 0.55, rattle: 0.22, stick: 0.7, low: 1 },
    pedal: { tau: 0.028, tail: 0.07, tailAmp: 0.12, attack: 0.0022, noise: 0.5, rattle: 0.1, stick: 0, low: 1.2 },
  };

  // `category` is a folder name of the sample library. `tuned` sounds are in C and hardly drift.
  const INSTRUMENTS = {
    kick: { name: 'Kick', category: 'Kick', peak: 0.9, voice: 'kick', synth: synthKick },
    snare: { name: 'Snare', category: 'Snare', peak: 0.86, voice: 'snare', synth: synthSnare },
    rimshot: { name: 'Rimshot', category: 'Snare', peak: 0.92, voice: 'snare', synth: synthRimshot },
    handClap: { name: 'Hand clap', category: 'Clap', peak: 0.84, voice: 'clap', synth: synthHandClap },
    fingerSnap: { name: 'Finger snap', category: 'Clap', peak: 0.7, voice: 'clap', synth: synthFingerSnap },
    hatClosed: { name: 'Hi-hat closed', category: 'HiHat', peak: 0.42, voice: 'hat', synth: hat('closed'), chokes: true },
    hatHalf: { name: 'Hi-hat half-open', category: 'HiHat', peak: 0.48, voice: 'hat', synth: hat('half'), chokes: true, chokeable: true },
    hatOpen: { name: 'Hi-hat open', category: 'HiHat', peak: 0.5, voice: 'hat', synth: hat('open'), chokes: true, chokeable: true },
    hatPedal: { name: 'Hi-hat pedal', category: 'HiHat', peak: 0.3, voice: 'hat', synth: hat('pedal'), chokes: true },
    crash: { name: 'Crash', category: 'Cymbal', peak: 0.62, voice: 'hat', synth: plate(CYMBALS.crash) },
    ride: { name: 'Ride', category: 'Cymbal', peak: 0.42, voice: 'hat', synth: plate(CYMBALS.ride) },
    rideBell: { name: 'Ride bell', category: 'Cymbal', peak: 0.46, voice: 'hat', synth: plate(CYMBALS.bell) },
    china: { name: 'China', category: 'Cymbal', peak: 0.58, voice: 'hat', synth: plate(CYMBALS.china) },
    tomHigh: { name: 'Tom high', category: 'Toms', peak: 0.82, voice: 'tom', synth: tom(0) },
    tomMid: { name: 'Tom mid', category: 'Toms', peak: 0.84, voice: 'tom', synth: tom(1) },
    tomFloor: { name: 'Floor tom', category: 'Toms', peak: 0.88, voice: 'tom', synth: tom(2) },
    sideStick: { name: 'Side stick', category: 'Sticks', peak: 0.6, voice: 'snare', synth: synthSideStick },
    stickClick: { name: 'Stick click', category: 'Sticks', peak: 0.5, voice: 'snare', synth: synthStickClick },
    shaker: { name: 'Shaker', category: 'Percussions', peak: 0.32, voice: 'hat', synth: synthShaker },
    tambourine: { name: 'Tambourine', category: 'Percussions', peak: 0.45, voice: 'perc', synth: synthTambourine },
    cowbell: { name: 'Cowbell', category: 'Percussions', peak: 0.6, voice: 'perc', synth: synthCowbell },
    claves: { name: 'Claves', category: 'Percussions', peak: 0.55, voice: 'perc', synth: synthClaves },
    handOpen: { name: 'Hand drum open', category: 'Percussions', peak: 0.7, voice: 'tom', synth: synthHandOpen },
    handSlap: { name: 'Hand drum slap', category: 'Percussions', peak: 0.7, voice: 'tom', synth: synthHandSlap },
    bass808: { name: '808 bass', category: '808', peak: 0.88, voice: 'low', synth: synth808, tuned: true },
    bass808Hard: { name: '808 distorted', category: '808', peak: 0.85, voice: 'low', synth: synth808Hard, tuned: true },
    rumble808: { name: '808 rumble', category: '808', peak: 0.9, voice: 'low', synth: synth808Rumble, tuned: true },
    synthBass: { name: 'Synth bass', category: 'Bass', peak: 0.75, voice: 'low', synth: synthBass, tuned: true },
    pluckedBass: { name: 'Plucked bass', category: 'Bass', peak: 0.8, voice: 'low', synth: synthPluckedBass, tuned: true },
    bell: { name: 'Bell', category: 'Instruments', peak: 0.6, voice: 'tone', synth: synthBell, tuned: true },
    pluck: { name: 'Pluck', category: 'Instruments', peak: 0.65, voice: 'tone', synth: synthPluck, tuned: true },
    minorStab: { name: 'Minor chord stab', category: 'Instruments', peak: 0.65, voice: 'tone', synth: synthMinorStab, tuned: true },
  };

  const NEUTRAL = { tune: 0, decay: 1, attack: 1, brightness: 0, room: 1 };

  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  function random(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const samples = (seconds) => Math.ceil(seconds * SR);
  const vary = (rng, amount) => 1 + (rng() * 2 - 1) * amount;

  function peakOf(...channels) {
    let peak = 0;
    for (const x of channels) for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
    return peak;
  }

  function scale(x, gain) {
    for (let i = 0; i < x.length; i++) x[i] *= gain;
    return x;
  }

  function filter(x, type, freq, q = 0.707, gainDb = 0) {
    const w = (TAU * Math.min(freq, SR * 0.47)) / SR;
    const c = Math.cos(w), alpha = Math.sin(w) / (2 * q), A = Math.pow(10, gainDb / 40);
    let b0, b1, b2, a0 = 1 + alpha, a1 = -2 * c, a2 = 1 - alpha;
    if (type === 'low') { b1 = 1 - c; b0 = b2 = b1 / 2; }
    else if (type === 'high') { b1 = -(1 + c); b0 = b2 = -b1 / 2; }
    else if (type === 'band') { b0 = alpha; b1 = 0; b2 = -alpha; }
    else if (type === 'peak') { b0 = 1 + alpha * A; b1 = a1; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a2 = 1 - alpha / A; }
    else throw new Error('Unknown filter type: ' + type);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const y = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y;
    }
    return x;
  }

  function noise(n, rng, envelope) {
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = (rng() * 2 - 1) * envelope(i / SR);
    return x;
  }

  function mix(target, source, gain) {
    const n = Math.min(target.length, source.length);
    for (let i = 0; i < n; i++) target[i] += source[i] * gain;
    return target;
  }

  function unit(x) {
    const peak = peakOf(x);
    if (!(peak > 0)) throw new Error('A sound layer rendered as silence');
    return scale(x, 1 / peak);
  }

  function membrane(n, f0, glide, glideT, modes) {
    const x = new Float64Array(n);
    for (const { ratio, amp, tau } of modes) {
      let phase = 0;
      const end = Math.min(n, samples(tau * 12));
      for (let i = 0; i < end; i++) {
        const t = i / SR;
        phase += (TAU * f0 * ratio * (1 + glide * Math.exp(-t / glideT))) / SR;
        x[i] += Math.sin(phase) * amp * Math.exp(-t / tau);
      }
    }
    return x;
  }

  function strike(n, width) {
    const x = new Float64Array(n);
    const w = samples(width);
    for (let i = 0; i < w; i++) x[i] = Math.sin((Math.PI * i) / w) ** 2;
    return x;
  }

  function synthKick(p, hit) {
    const { rng, velocity: v, tweak } = hit;
    const n = samples(1.6 * Math.max(1, tweak.decay));
    const tau = p.tau * tweak.decay;
    const modes = MEMBRANE.slice(0, 6).map((ratio, i) => ({
      ratio,
      amp: i === 0 ? 1 : (p.overtones * vary(rng, 0.25) * (0.5 + 0.5 * v)) / Math.pow(i + 0.6, 0.9),
      tau: i === 0 ? tau : (tau * 0.5) / Math.pow(i, 0.6),
    }));
    const x = membrane(n, p.f0 * hit.pitch, p.glide * (0.5 + 0.5 * v), p.glideT, modes);

    const air = filter(noise(n, rng, (t) => Math.exp(-t / 0.028)), 'band', 210 * hit.pitch, 0.8);
    mix(x, unit(air), p.air);

    const attack = tweak.attack * Math.pow(v, 0.8);
    mix(x, filter(strike(n, p.contact), 'high', 90), 0.55 * attack);
    const click = noise(n, rng, (t) => (1 - Math.exp(-t / 0.0002)) * Math.exp(-t / p.clickT));
    filter(filter(click, 'band', p.clickF * vary(rng, 0.05), 0.9), 'high', 700);
    mix(x, unit(click), p.click * attack);

    filter(x, 'peak', 330, 0.9, p.scoop);
    filter(x, 'high', 28);
    return filter(x, 'low', p.top * hit.bright);
  }

  function synthSnare(p, hit) {
    const { rng, velocity: v, tweak } = hit;
    const n = samples(1.3 * Math.max(1, tweak.decay));
    const tau = p.tau * tweak.decay;
    const modes = MEMBRANE.map((ratio, i) => ({
      ratio: ratio * (i ? 1 + 0.012 * Math.sin(i * 7) : 1),
      amp: i === 0 ? 1 : (p.overtones * vary(rng, 0.35)) / Math.pow(i, 0.55),
      tau: i === 0 ? tau : (tau * 0.85) / Math.pow(i + 0.3, 0.45),
    }));
    modes.push({ ratio: 1.76, amp: 0.45, tau: tau * 0.7 });
    const body = unit(membrane(n, p.f0 * hit.pitch, 0.16 * v, 0.012, modes));

    // The wires only rattle while the bottom head moves, so the head's motion gates their noise.
    const wires = noise(n, rng, () => 1);
    let motion = 0;
    const follow = 1 - Math.exp((-TAU * 260) / SR);
    const wireT = p.wireT * tweak.decay * (0.7 + 0.3 * v);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      motion += follow * (Math.abs(body[i]) - motion);
      const sustain = 0.72 * Math.exp(-t / wireT) + 0.28 * Math.exp(-t / (wireT * 2.4));
      wires[i] *= (1 - Math.exp(-t / 0.0012)) * (0.65 * sustain + 1.3 * motion * Math.exp(-t / (wireT * 2)));
    }
    filter(wires, 'high', 1100);
    filter(wires, 'peak', p.wireF, 0.7, 7);
    filter(wires, 'peak', p.wireF * 1.9, 1.2, 3);

    const crack = noise(n, rng, (t) => (1 - Math.exp(-t / 0.00015)) * Math.exp(-t / 0.0028));
    filter(crack, 'band', 2900 * vary(rng, 0.06), 0.6);

    const x = scale(body, 0.8);
    mix(x, unit(wires), p.wires * (0.75 + 0.25 * v));
    mix(x, unit(crack), p.crack * tweak.attack * v);
    mix(x, filter(strike(n, 0.0009), 'high', 200), 0.35 * tweak.attack * v);
    filter(x, 'high', 95);
    return filter(x, 'low', p.top * hit.bright);
  }

  function partials(n, list, hit, spread) {
    return membrane(n, hit.pitch, 0, 1, list.map(([ratio, amp, tau]) => ({
      ratio, amp: amp * vary(hit.rng, spread), tau: tau * hit.tweak.decay,
    })));
  }

  function burst(n, hit, decay, freq, q) {
    const x = noise(n, hit.rng, (t) => (1 - Math.exp(-t / 0.00015)) * Math.exp(-t / decay));
    return unit(filter(x, 'band', freq * vary(hit.rng, 0.06), q));
  }

  function synthRimshot(p, hit) {
    const x = unit(synthSnare({ ...p, f0: p.f0 * 1.06, overtones: p.overtones * 1.35, crack: p.crack * 1.25 }, hit));
    const rim = partials(x.length, [[487, 0.7, 0.05], [913, 1, 0.042], [1630, 0.8, 0.03], [2480, 0.6, 0.02], [3890, 0.4, 0.012]], hit, 0.2);
    return filter(mix(x, unit(rim), 0.5 * (0.4 + 0.6 * hit.velocity)), 'low', p.top * hit.bright);
  }

  function synthSideStick(p, hit) {
    const n = samples(0.4 * Math.max(1, hit.tweak.decay));
    const x = unit(partials(n, [[418, 0.55, 0.022], [792, 0.8, 0.018], [1270, 1, 0.014], [1910, 0.75, 0.01], [2960, 0.5, 0.006]], hit, 0.2));
    mix(x, unit(partials(n, [[p.f0, 1, 0.03]], hit, 0)), 0.22);
    mix(x, burst(n, hit, 0.0018, 3100, 0.7), 0.6 * hit.tweak.attack * hit.velocity);
    return filter(filter(x, 'high', 180), 'low', p.top * hit.bright);
  }

  function synthStickClick(p, hit) {
    const n = samples(0.3 * Math.max(1, hit.tweak.decay));
    const x = unit(partials(n, [[1480, 0.35, 0.012], [2240, 1, 0.011], [3370, 0.7, 0.008], [5180, 0.4, 0.005], [7150, 0.2, 0.003]], hit, 0.25));
    mix(x, burst(n, hit, 0.0012, 4600, 0.7), 0.45 * hit.tweak.attack * hit.velocity);
    return filter(filter(x, 'high', 700), 'low', p.top * hit.bright);
  }

  function tom(size) {
    return (p, hit) => {
      const { rng, velocity: v, tweak } = hit;
      const n = samples(2.2 * Math.max(1, tweak.decay));
      const tau = p.tau * [0.9, 1.1, 1.4][size] * tweak.decay;
      const modes = MEMBRANE.slice(0, 8).map((ratio, i) => ({
        ratio,
        amp: i === 0 ? 1 : (p.overtones * vary(rng, 0.3) * (0.5 + 0.5 * v)) / Math.pow(i, 0.7),
        tau: i === 0 ? tau : (tau * 0.6) / Math.pow(i, 0.5),
      }));
      modes.push({ ratio: 1.12, amp: 0.22, tau: tau * 1.25 });
      const x = unit(membrane(n, p.f0[size] * hit.pitch, p.glide * (0.3 + 0.7 * v), 0.035, modes));
      const attack = tweak.attack * Math.pow(v, 0.8);
      mix(x, unit(filter(noise(n, rng, (t) => Math.exp(-t / 0.022)), 'band', p.f0[size] * 3.4, 0.7)), 0.14);
      mix(x, filter(strike(n, 0.0016), 'high', 120), 0.4 * attack);
      mix(x, burst(n, hit, 0.004, p.clickF, 0.7), p.click * attack);
      filter(x, 'peak', 420, 0.9, p.scoop);
      filter(x, 'high', 42);
      return filter(x, 'low', p.top * hit.bright);
    };
  }

  function synthHandOpen(p, hit) {
    const n = samples(1.1 * Math.max(1, hit.tweak.decay));
    const x = unit(membrane(n, 196 * hit.pitch, 0.07 * hit.velocity, 0.02, [[1, 1, 0.1], [1.52, 0.35, 0.05], [2.09, 0.28, 0.035], [2.74, 0.14, 0.022], [3.6, 0.1, 0.015]]
      .map(([ratio, amp, tau]) => ({ ratio, amp: amp * vary(hit.rng, 0.2), tau: tau * hit.tweak.decay }))));
    mix(x, burst(n, hit, 0.0045, 1300, 0.6), 0.32 * hit.tweak.attack * hit.velocity);
    return filter(filter(x, 'high', 90), 'low', Math.min(p.top, 9000) * hit.bright);
  }

  function synthHandSlap(p, hit) {
    const n = samples(0.7 * Math.max(1, hit.tweak.decay));
    const x = unit(membrane(n, 232 * hit.pitch, 0.1 * hit.velocity, 0.01, [[1, 0.6, 0.035], [2.3, 0.6, 0.03], [3.64, 0.8, 0.026], [4.9, 0.6, 0.018], [6.5, 0.4, 0.012]]
      .map(([ratio, amp, tau]) => ({ ratio, amp: amp * vary(hit.rng, 0.25), tau: tau * hit.tweak.decay }))));
    mix(x, burst(n, hit, 0.006, 2300, 0.6), 0.85 * hit.tweak.attack * (0.3 + 0.7 * hit.velocity));
    return filter(filter(x, 'high', 140), 'low', p.top * hit.bright);
  }

  // A shaker is many small collisions, so scattered impulses sound closer than smooth noise.
  function synthShaker(p, hit) {
    const { rng, velocity: v, tweak } = hit;
    const n = samples(0.4 * Math.max(1, tweak.decay));
    const x = new Float64Array(n);
    const rise = 0.022 / Math.max(0.35, tweak.attack), fall = 0.026 * tweak.decay;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const energy = t < rise ? (t / rise) ** 2 : Math.exp(-(t - rise) / fall);
      if (rng() < 0.02 + 0.2 * energy) x[i] = (rng() * 2 - 1) * energy;
    }
    filter(x, 'peak', p.center * 0.95 * hit.pitch, 1.6, 12);
    filter(x, 'high', 2600);
    return filter(x, 'low', p.top * hit.bright * (0.8 + 0.2 * v));
  }

  const ringing = (tau) => samples(Math.min(tau * 9, LONGEST));
  const settle = (x, tau) => (tau * 9 > LONGEST ? fadeHalf(x) : x);

  function fadeHalf(x) {
    const n = x.length;
    for (let i = n >> 1; i < n; i++) x[i] *= Math.cos((Math.PI / 2) * ((2 * i) / n - 1)) ** 2;
    return x;
  }

  // Several hands never land together: short bursts, of which the last one rings on.
  function claps(n, hit, times, decay, tail) {
    const x = new Float64Array(n);
    times.forEach(([at, level], i) => {
      const start = samples(at), last = i === times.length - 1;
      mix(x.subarray(start), noise(n - start, hit.rng, (t) => (1 - Math.exp(-t / 0.0002)) * (last ? 0.6 * Math.exp(-t / decay) + 0.4 * Math.exp(-t / tail) : Math.exp(-t / decay))), level);
    });
    return x;
  }

  function synthHandClap(p, hit) {
    const { rng, velocity: v, tweak } = hit;
    const n = samples(0.6 * Math.max(1, tweak.decay));
    const early = 0.75 * (0.4 + 0.6 * tweak.attack);
    const times = [[0, early], [p.gap * vary(rng, 0.12), early * 0.85], [2 * p.gap * vary(rng, 0.08), early * 0.9], [3 * p.gap * vary(rng, 0.05), 1]];
    const x = claps(n, hit, times, 0.0042, p.tail * tweak.decay);
    const air = filter(Float64Array.from(x), 'band', 3900, 0.6);
    filter(filter(x, 'band', p.center * hit.pitch * vary(rng, 0.05), 0.95), 'high', 480);
    mix(unit(x), unit(air), p.air * (0.4 + 0.6 * v));
    // Rounding off the tallest noise peaks lets the whole clap be louder.
    saturate(unit(x), 2, 0);
    return filter(x, 'low', p.top * hit.bright);
  }

  function synthFingerSnap(p, hit) {
    const { rng, velocity: v, tweak } = hit;
    const n = samples(0.4 * Math.max(1, tweak.decay));
    const x = claps(n, hit, [[0, 0.15 + 0.35 * tweak.attack], [0.0065 * vary(rng, 0.15), 1]], 0.0045, 0.019 * tweak.decay);
    const air = filter(Float64Array.from(x), 'band', 6000, 0.6);
    filter(filter(x, 'band', p.snap * hit.pitch * vary(rng, 0.03), 1.9), 'high', 900);
    mix(unit(x), unit(air), 1.3 * p.air * (0.4 + 0.6 * v));
    return filter(x, 'low', p.top * hit.bright);
  }

  function synthCowbell(p, hit) {
    const n = samples(1.1 * Math.max(1, hit.tweak.decay));
    const [low, high] = p.cowbell, tau = 0.075 * p.tau, more = Math.pow(2, hit.tweak.brightness);
    const plates = [[low, 0.75, tau], [high, 1, tau * 1.15], [low * 3, 0.16, tau * 0.5], [high * 3, 0.2, tau * 0.4], [low * 5, 0.08, tau * 0.3], [high * 5, 0.09, tau * 0.25]];
    const shell = [[low * 2.71, 0.35, tau * 0.45], [high * 2.63, 0.3, tau * 0.35], [high * 4.17, 0.22, tau * 0.2], [high * 5.83, 0.16, tau * 0.14]].map(([f, amp, t]) => [f, amp * p.shell, t]);
    const list = [...plates, ...shell].map(([f, amp, t], i) => [f, i < 2 ? amp : amp * more, t]);
    const x = unit(partials(n, list, hit, 0.12));
    for (let i = 0; i < n; i++) x[i] *= 0.3 + 0.7 * Math.exp(-i / SR / 0.014);
    mix(x, burst(n, hit, 0.0016, 3400, 0.7), 0.3 * hit.tweak.attack * hit.velocity);
    return filter(filter(x, 'high', 260), 'low', p.top * hit.bright);
  }

  function synthClaves(p, hit) {
    const n = samples(0.4 * Math.max(1, hit.tweak.decay));
    const x = unit(partials(n, [[p.claves, 1, 0.014 * p.tau], [p.claves * 1.021, 0.35, 0.011 * p.tau], [p.claves * 2.68, 0.16 * Math.pow(2, hit.tweak.brightness), 0.004]], hit, 0.12));
    mix(x, burst(n, hit, 0.0012, 4200, 0.7), 0.4 * hit.tweak.attack * hit.velocity);
    return filter(filter(x, 'high', 700), 'low', p.top * hit.bright);
  }

  // Pairs of small discs that meet again and again, a little later and weaker each time.
  function synthTambourine(p, hit) {
    const { rng, velocity: v, tweak } = hit;
    const n = samples(0.9 * Math.max(1, tweak.decay));
    const x = new Float64Array(n), ring = { tau: 0.022, tail: 0.06, tailAmp: 0.4, attack: 0.0002 };
    const discs = random(hash('tambourine'));
    for (let disc = 0; disc < 9; disc++) {
      const f = p.jingle * hit.pitch * Math.pow(2, (disc / 8 - 0.5) * 0.9 + 0.1 * discs());
      for (let meet = 0; meet < 5; meet++) {
        const at = samples((meet + (meet ? rng() : disc && 0.3 * rng())) * 0.016);
        const level = (meet ? 0.8 * Math.exp(-meet * 0.55) : 0.1 + 0.5 * tweak.attack) * vary(rng, 0.4);
        for (const [ratio, amp] of [[1, 1], [1.37, 0.7], [1.83, 0.45]]) {
          if (f * ratio < SR * 0.46) addMode(x.subarray(at), f * ratio, level * amp * Math.pow(v, 0.5 * ratio), rng() * TAU, ring, tweak.decay);
        }
      }
    }
    unit(x);
    const hiss = filter(noise(n, rng, (t) => (1 - Math.exp(-t / 0.001)) * Math.exp(-t / (0.035 * tweak.decay))), 'high', p.jingle * 0.8);
    mix(x, unit(hiss), 0.35);
    return filter(filter(x, 'high', 2800), 'low', p.top * hit.bright);
  }

  // The brightness control and the velocity also decide how many overtones a tone has: a low-pass filter alone hardly reaches them.
  const opened = (p, { velocity, tweak }) => p.open * Math.pow(2, tweak.brightness) * (0.35 + 0.65 * velocity);

  // Overtones 1, 2, 3 and so on: `open` sets how many are heard, `damp` how much sooner the high ones fade.
  const overtones = (count, open, tau, damp) => Array.from({ length: count }, (_, i) => ({ ratio: i + 1, amp: Math.exp(-i / open) / (i + 1), tau: tau / (1 + damp * i) }));

  function glide808(p, hit, tau) {
    return settle(membrane(ringing(tau), C1 * hit.pitch, p.glide * (0.6 + 0.4 * hit.velocity), p.glideT, [{ ratio: 1, amp: 1, tau }]), tau);
  }

  function saturate(x, drive, bias) {
    const rest = Math.tanh(bias);
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive + bias) - rest;
    return unit(x);
  }

  function synth808(p, hit) {
    const { velocity: v, tweak } = hit;
    const x = saturate(glide808(p, hit, p.tau * tweak.decay), p.drive * (0.5 + 0.5 * v), 0.12);
    mix(x, burst(x.length, hit, 0.004, 1500, 0.7), p.click * tweak.attack * v);
    return filter(filter(x, 'high', 18), 'low', p.top * hit.bright);
  }

  function synth808Hard(p, hit) {
    const { velocity: v, tweak } = hit;
    const x = saturate(glide808(p, hit, p.tau * 0.8 * tweak.decay), p.drive * (2 + 6 * v), 0.45);
    filter(x, 'peak', 190, 0.6, 7);
    mix(unit(x), burst(x.length, hit, 0.005, 1900, 0.7), 1.2 * p.click * tweak.attack * v);
    return filter(filter(x, 'high', 18), 'low', 0.6 * p.top * hit.bright);
  }

  // The tone holds for a moment, then flutters: fast at first, slower while it fades.
  function synth808Rumble(p, hit) {
    const { velocity: v, tweak } = hit, tau = p.tau * 1.4 * tweak.decay;
    const x = saturate(glide808(p, hit, tau), Math.pow(p.drive, 1.5) * (1 + 1.5 * v), 0.3);
    let phase = 0;
    for (let i = 0; i < x.length; i++) {
      const t = Math.max(0, i / SR - 0.12), depth = 0.95 * (1 - Math.exp(-t / 0.04));
      x[i] *= (1 - depth * (0.5 - 0.5 * Math.cos(phase))) * Math.exp(-t / tau);
      phase += t && (TAU * (10 + 7 * Math.exp(-t / 0.5))) / SR;
    }
    filter(x, 'peak', 110, 0.7, 4);
    mix(unit(x), burst(x.length, hit, 0.005, 1500, 0.7), p.click * tweak.attack * v);
    return filter(filter(x, 'high', 18), 'low', 0.35 * p.top * hit.bright);
  }

  function synthBass(p, hit) {
    const { velocity: v, tweak } = hit;
    const tau = p.tau * 0.55 * tweak.decay, n = ringing(tau);
    const modes = overtones(48, 2 * opened(p, hit), tau, 0.22);
    const x = membrane(n, 2 * C1 * hit.pitch, 0, 1, modes.flatMap((m) => [{ ...m, ratio: m.ratio * 0.999 }, { ...m, ratio: m.ratio * 1.001, amp: m.amp * 0.6 }]));
    for (let i = 0; i < n; i++) x[i] *= 1 - Math.exp(-i / SR / 0.0015);
    mix(unit(settle(x, tau)), burst(n, hit, 0.003, 2400, 0.7), p.click * tweak.attack * v);
    return filter(filter(x, 'high', 14), 'low', p.top * hit.bright);
  }

  function synthPluckedBass(p, hit) {
    const { rng, velocity: v, tweak } = hit;
    const tau = p.tau * 0.6 * tweak.decay, n = ringing(tau);
    // Plucked at a seventh of the string, so every seventh overtone is missing.
    const modes = overtones(24, opened(p, hit), tau, 0.35)
      .map((m) => ({ ...m, amp: m.amp * Math.abs(Math.sin((Math.PI * m.ratio) / 7)) * 2 * vary(rng, 0.12) }));
    const x = unit(settle(membrane(n, 2 * C1 * hit.pitch, 0.012 * v, 0.02, modes), tau));
    mix(x, burst(n, hit, 0.007, 750, 0.7), p.pluck * tweak.attack * v);
    return filter(filter(x, 'high', 14), 'low', p.top * hit.bright);
  }

  function synthBell(p, hit) {
    const { velocity: v, tweak } = hit;
    const longest = p.tau * 1.5 * tweak.decay, n = ringing(longest);
    const list = [[1, 1, 1.5], [2, 0.75, 1.1], [3.01, 0.36, 0.7], [4.18, 0.5, 0.5], [5.43, 0.32, 0.32], [6.81, 0.16, 0.22], [9.6, 0.1, 0.1]]
      .map(([ratio, amp, tau]) => [16 * C1 * ratio, amp * Math.exp((1 - ratio) / (1.2 * opened(p, hit))), p.tau * tau]);
    const x = unit(settle(partials(n, list, hit, 0.08), longest));
    mix(x, burst(n, hit, 0.0012, 5200, 0.8), p.strike * tweak.attack * v);
    return filter(filter(x, 'high', 160), 'low', p.top * hit.bright);
  }

  // Three saw waves per note, darker the longer they ring. The detuned outer two stay quieter, or they would cancel the middle one.
  function saws(n, p, hit, notes, tau, damp) {
    const modes = overtones(28, 1.7 * opened(p, hit), tau * hit.tweak.decay, damp);
    const x = new Float64Array(n);
    for (const f of notes) for (const [side, level] of [[-1, 0.35], [0, 1], [1, 0.35]]) mix(x, membrane(n, f * hit.pitch * Math.pow(2, (side * p.detune) / 1200), 0, 1, modes), level);
    for (let i = 0; i < n; i++) x[i] *= 1 - Math.exp(-i / SR / 0.001);
    return unit(x);
  }

  function synthPluck(p, hit) {
    const { velocity: v, tweak } = hit;
    const n = samples(1.8 * Math.max(1, tweak.decay));
    const x = saws(n, p, hit, [8 * C1], p.tau * 0.6, 0.3);
    mix(x, burst(n, hit, 0.002, 3000, 0.7), p.strike * tweak.attack * v);
    return filter(filter(x, 'high', 110), 'low', p.top * hit.bright);
  }

  function synthMinorStab(p, hit) {
    const { velocity: v, tweak } = hit;
    const n = samples(1.6 * Math.max(1, tweak.decay));
    const x = saws(n, p, hit, [0, 3, 7, 12].map((step) => 8 * C1 * Math.pow(2, step / 12)), p.tau * 0.5, 0.14);
    mix(x, burst(n, hit, 0.003, 2600, 0.7), 0.7 * p.strike * tweak.attack * v);
    return filter(filter(x, 'high', 110), 'low', p.top * hit.bright);
  }

  function hat(kind) {
    return plate({ ...HAT_MODES[kind], cymbal: 'hi-hat pair', center: 1, lowest: 330, count: 420, cut: kind === 'pedal' ? 380 : 480 });
  }

  function plate(h) {
    return (p, hit) => {
      const center = p.center * h.center;
      const { rng, velocity: v, tweak } = hit;
      const length = p.decay * tweak.decay;
      const wanted = Math.max(0.35, h.tail * length * 7);
      const n = samples(Math.min(wanted, LONGEST));
      const x = new Float64Array(n);

      // Articulations share a seed (all hats; ride and bell) so they sound like one physical cymbal.
      const cymbal = random(hash(h.cymbal));
      const count = h.count;
      for (let m = 0; m < count; m++) {
        const spread = cymbal(), strength = cymbal(), detune = cymbal();
        const f = (h.lowest + 15500 * Math.pow((m + spread) / count, 1.12)) * hit.pitch * (1 + 0.004 * (detune - 0.5));
        if (f > SR * 0.46) continue;
        const octaves = Math.log2(f / center);
        const shape = Math.exp(-0.5 * (octaves / (octaves < 0 ? 1.25 : 0.75)) ** 2) + 0.05 * h.low;
        const soft = Math.pow(v, 0.9 * (f / center));
        const amp = shape * (0.25 + strength * strength) * soft * Math.pow(2, p.tilt * octaves) * vary(rng, 0.45);
        const fall = Math.pow(4000 / Math.max(f, 700), 0.45) * length;
        addMode(x, f, amp, rng() * TAU, h, fall);
      }
      unit(x);

      const hiss = noise(n, rng, (t) =>
        (1 - Math.exp(-t / h.attack)) *
        (Math.exp(-t / (h.tau * length * 0.8)) + h.tailAmp * 0.5 * Math.exp(-t / (h.tail * length * 0.7))));
      filter(filter(hiss, 'high', center * 0.62), 'peak', center, 0.8, 4);
      mix(x, unit(hiss), h.noise * (0.4 + 0.6 * v));

      if (h.ping) mix(x, partials(n, h.ping.map(([f, amp, tau]) => [f, amp * Math.pow(v, f / 2500), tau]), hit, 0.2), 1);

      if (h.rattle) {
        const clash = filter(noise(n, rng, () => 1), 'low', 75);
        unit(clash);
        for (let i = 0; i < n; i++) {
          const depth = h.rattle * (1 - Math.exp(-i / SR / 0.012));
          x[i] *= 1 - depth + depth * Math.min(1.6, 2.6 * Math.abs(clash[i]));
        }
      }

      if (h.stick) {
        const tip = noise(n, rng, (t) => (1 - Math.exp(-t / 0.00012)) * Math.exp(-t / 0.0014));
        filter(tip, 'band', 4200 * vary(rng, 0.08), 0.8);
        mix(x, unit(tip), p.stick * h.stick * tweak.attack * v);
      }
      if (wanted > LONGEST) fadeHalf(x);
      filter(x, 'high', h.cut);
      return filter(x, 'low', p.top * hit.bright);
    };
  }

  function addMode(x, f, amp, phase, h, fall) {
    const cos2 = 2 * Math.cos((TAU * f) / SR);
    const step = (TAU * f) / SR;
    let s1 = Math.sin(phase - step), s2 = Math.sin(phase - 2 * step);
    const kFast = Math.exp(-1 / (h.tau * fall * SR)), kTail = Math.exp(-1 / (h.tail * fall * SR));
    const kRise = Math.exp(-1 / (h.attack * (1 + f / 6000) * SR));
    let fast = 1 - h.tailAmp, tail = h.tailAmp, rise = 1;
    for (let i = 0; i < x.length; i++) {
      const s = cos2 * s1 - s2;
      s2 = s1; s1 = s;
      const level = fast + tail;
      if (level < 1e-5) break;
      x[i] += s * amp * level * (1 - rise);
      fast *= kFast; tail *= kTail; rise *= kRise;
    }
  }

  function fft(re, im, inverse) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const angle = ((inverse ? 1 : -1) * TAU) / size, half = size >> 1;
      const wr = Math.cos(angle), wi = Math.sin(angle);
      for (let start = 0; start < n; start += size) {
        let cr = 1, ci = 0;
        for (let k = start; k < start + half; k++) {
          const q = k + half;
          const tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
          re[q] = re[k] - tr; im[q] = im[k] - ti;
          re[k] += tr; im[k] += ti;
          const next = cr * wr - ci * wi;
          ci = cr * wi + ci * wr; cr = next;
        }
      }
    }
    if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }

  const rooms = new Map();

  function roomResponse(styleId) {
    if (rooms.has(styleId)) return rooms.get(styleId);
    const s = STYLES[styleId].space;
    const response = ['left', 'right'].map((side) => {
      const rng = random(hash('room ' + styleId + side));
      const n = samples(s.predelay + (s.gate ? s.gate + 0.05 : s.t60 * 1.15));
      const x = new Float64Array(n), start = samples(s.predelay);
      let low = 0;
      for (let i = start; i < n; i++) {
        const t = (i - start) / SR;
        const open = s.bright * Math.exp(-t / (s.t60 * 0.6)) + 0.04;
        low += open * (rng() * 2 - 1 - low);
        x[i] = low * (1 - Math.exp(-t / 0.006)) * Math.exp((-6.91 * t) / s.t60);
        if (s.gate && t > s.gate) x[i] *= Math.exp(-(t - s.gate) / 0.008);
      }
      scale(x, 1 / Math.sqrt(x.reduce((e, y) => e + y * y, 0)));
      for (let k = 0; k < 9; k++) {
        const at = start + samples(0.001 + 0.0042 * k + 0.003 * rng());
        const gain = s.early * (rng() < 0.5 ? -1 : 1) * Math.exp(-k * 0.28) * 0.5;
        for (let j = 0; j < 14 && at + j < n; j++) x[at + j] += gain * s.bright * Math.pow(1 - s.bright, j);
      }
      filter(x, 'high', 130);
      return scale(x, 1 / Math.sqrt(x.reduce((e, y) => e + y * y, 0)));
    });
    rooms.set(styleId, response);
    return response;
  }

  // Packs left and right into the real and imaginary parts, so one transform convolves both sides.
  function addRoom(dry, styleId, amount) {
    const [irL, irR] = roomResponse(styleId);
    const n = dry.length + irL.length;
    let size = 1;
    while (size < n) size <<= 1;
    const re = new Float64Array(size), im = new Float64Array(size);
    const hr = new Float64Array(size), hi = new Float64Array(size);
    re.set(dry); hr.set(irL); hi.set(irR);
    fft(re, im); fft(hr, hi);
    for (let i = 0; i < size; i++) {
      const r = re[i] * hr[i] - im[i] * hi[i];
      im[i] = re[i] * hi[i] + im[i] * hr[i];
      re[i] = r;
    }
    fft(re, im, true);
    const left = re.slice(0, n), right = im.slice(0, n);
    for (let i = 0; i < n; i++) {
      const d = i < dry.length ? dry[i] : 0;
      left[i] = d + left[i] * amount;
      right[i] = d + right[i] * amount;
    }
    return [left, right];
  }

  function bus(x, { drive, threshold, ratio }) {
    const up = 1 - Math.exp(-1 / (0.007 * SR)), down = 1 - Math.exp(-1 / (0.09 * SR));
    let env = 0;
    for (let i = 0; i < x.length; i++) {
      const y = Math.tanh(x[i] * drive) / Math.tanh(drive);
      const level = Math.abs(y);
      env += (level > env ? up : down) * (level - env);
      x[i] = env > threshold ? y * Math.pow(env / threshold, 1 / ratio - 1) : y;
    }
    return x;
  }

  function trim(channels) {
    const floor = peakOf(...channels) * 0.0004;
    let end = channels[0].length;
    while (end > 1 && channels.every((x) => Math.abs(x[end - 1]) < floor)) end--;
    const fade = Math.min(samples(0.02), end);
    return channels.map((x) => {
      const y = Float32Array.from(x.subarray(0, end));
      for (let i = 0; i < fade; i++) y[end - 1 - i] *= i / fade;
      const ramp = Math.min(16, end);
      for (let i = 0; i < ramp; i++) y[i] *= i / ramp;
      return y;
    });
  }

  function render(instrumentId, styleId, options = {}) {
    const instrument = INSTRUMENTS[instrumentId], style = STYLES[styleId];
    if (!instrument) throw new Error('Unknown instrument: ' + instrumentId);
    if (!style) throw new Error('Unknown reference sound: ' + styleId);
    const { velocity = 1, variation = 0 } = options;
    if (!(velocity > 0 && velocity <= 1)) throw new RangeError('Velocity must be above 0 and at most 1');
    const tweak = { ...NEUTRAL, ...options.tweak };
    const rng = random(hash(instrumentId + ' hit ' + variation));
    const hit = {
      rng, velocity, tweak,
      pitch: Math.pow(2, tweak.tune / 12) * vary(rng, instrument.tuned ? 0.0005 : 0.004),
      bright: Math.pow(2, tweak.brightness) * (0.45 + 0.55 * velocity) * vary(rng, 0.04),
    };
    const params = style[instrument.voice];
    const loudness = Math.pow(velocity, 1.35);
    const dry = bus(scale(unit(instrument.synth(params, hit)), loudness), style.bus);
    const channels = trim(addRoom(dry, styleId, params.room * tweak.room));
    const gain = (instrument.peak * loudness * vary(rng, 0.03)) / peakOf(...channels);
    channels.forEach((x) => scale(x, gain));
    return { left: channels[0], right: channels[1], sampleRate: SR };
  }

  function resample(x, rate) {
    const y = new Float64Array(Math.max(1, Math.floor(x.length / rate)));
    const at = (i) => (i < 0 || i >= x.length ? 0 : x[i]);
    for (let i = 0; i < y.length; i++) {
      const position = i * rate, k = Math.floor(position), t = position - k;
      const a = at(k - 1), b = at(k), c = at(k + 1), d = at(k + 2);
      y[i] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    }
    return y;
  }

  // Imported audio: at full velocity and neutral settings it comes out as it went in.
  function renderSample(sample, styleId, { velocity = 1, tweak: given } = {}) {
    if (!sample) throw new Error('An imported audio file is missing. Replace or delete its row');
    if (!STYLES[styleId]) throw new Error('Unknown reference sound: ' + styleId);
    const tweak = { ...NEUTRAL, room: 0, ...given };
    const rate = Math.pow(2, tweak.tune / 12);
    let channels = [sample.left, sample.right].map((source) => {
      const x = rate === 1 ? Float64Array.from(source) : resample(source, rate);
      const shorten = Math.max(0, 1 / tweak.decay - 1) * 5;
      for (let i = 0; i < x.length; i++) {
        const t = i / SR;
        x[i] *= Math.max(0, 1 + (tweak.attack - 1) * Math.exp(-t / 0.008)) * Math.exp((-shorten * i) / x.length);
      }
      if (tweak.brightness > 0) filter(x, 'peak', 8000, 0.6, tweak.brightness * 8);
      const open = Math.pow(2, Math.min(0, tweak.brightness) * 2) * (0.4 + 0.6 * velocity);
      return open < 1 ? filter(x, 'low', 18000 * open) : x;
    });
    if (tweak.room > 0) {
      const middle = channels[0].map((y, i) => (y + channels[1][i]) / 2);
      channels = addRoom(middle, styleId, 0.25 * tweak.room).map((wet, side) => wet.map((y, i) => (i < middle.length ? y - middle[i] + channels[side][i] : y)));
    }
    channels = trim(channels);
    const gain = Math.pow(velocity, 1.35), peak = peakOf(...channels) * gain;
    channels.forEach((x) => scale(x, peak > 0.98 ? (gain * 0.98) / peak : gain));
    return { left: channels[0], right: channels[1], sampleRate: SR };
  }

  return { SR, STYLES, INSTRUMENTS, NEUTRAL, render, renderSample };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { ...createDrumEngine(), createDrumEngine };
