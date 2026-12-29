// Zucchini: brass, flutes, reeds, bagpipes and accordion. Self-contained, because its source text is also run inside a worker.
// Filters and the random source are those of the other instruments, which createInstruments hands over.
function createWind(SR, shared) {
  'use strict';

  const { filter, random } = shared;
  const TAU = Math.PI * 2, SIZE = 2048, STEPS = 7, TABLE_CACHE = 90;
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  const smooth = (x) => { const y = clamp(x, 0, 1); return y * y * (3 - 2 * y); };
  const hz = (pitch) => 440 * 2 ** ((pitch - 69) / 12);

  // ---- What each instrument sounds like ----

  const under = (f, corner, steep) => 1 / (1 + (f / corner) ** steep);
  const over = (f, corner) => f / Math.hypot(f, corner);
  const bump = (f, center, width, gain) => 1 + gain * Math.exp(-((Math.log2(f / center) / width) ** 2));

  // loud(k, f, b): how strong overtone k at the frequency f is when the air pressure is b (0..1). More pressure opens the treble, which is what makes brass sound like brass.
  // air: the hiss as [center, width, level, follows the note]. rise: seconds until a note speaks. shake: how vibrato divides into cents and loudness. pulse: overtones start together, as lips and reeds make them.
  const VOICES = {
    trumpet: { loud: (k, f, b) => under(f, 750 * 2 ** (b * 2.8), 2.7) * over(f, 520) * bump(f, 1300, 0.7, 1) * bump(f, 2700, 0.5, 0.5), air: [[2600, 0.8, 0.09, 0]], rise: 0.022, shake: [22, 0.1], pulse: true, level: 1 },
    trombone: { loud: (k, f, b) => under(f, 330 * 2 ** (b * 3.3), 2.6) * over(f, 190) * bump(f, 560, 0.7, 0.9) * bump(f, 1500, 0.6, 0.5), air: [[1600, 0.8, 0.11, 0]], rise: 0.032, shake: [24, 0.08], pulse: true, level: 1.05 },
    horn: { loud: (k, f, b) => under(f, 260 * 2 ** (b * 2.7), 2.9) * over(f, 130) * bump(f, 390, 0.7, 0.8), air: [[1100, 0.8, 0.1, 0]], rise: 0.045, shake: [12, 0.06], pulse: true, level: 1.15 },
    flute: { loud: (k, f, b) => k ** (-2.7 + 1.5 * b) * (k === 2 ? 1 + 1.4 * b * under(f, 1400, 3) : 1) * under(f, 3800, 3), air: [[1, 2.2, 0.16, 1], [3200, 0.6, 0.12, 0]], rise: 0.05, shake: [12, 0.28], level: 1.05 },
    pan: { loud: (k, f, b) => ([1, 0.05 + 0.08 * b, 0.12 + 0.16 * b, 0.02, 0.05 * b, 0, 0.02 * b][k - 1] ?? 0) * under(f, 5000, 3), air: [[1, 3.5, 0.3, 1], [3, 3, 0.09, 1], [2300, 0.5, 0.13, 0]], rise: 0.035, shake: [9, 0.35], level: 1.1 },
    whistle: { loud: (k, f, b) => ([1, 0.12 + 0.3 * b, 0.05 + 0.12 * b, 0.02 + 0.03 * b, 0.02 * b][k - 1] ?? 0) * under(f, 7000, 3), air: [[1, 3, 0.12, 1], [4600, 0.7, 0.1, 0]], rise: 0.014, shake: [16, 0.15], level: 0.9 },
    clarinet: { loud: (k, f, b) => (k % 2 ? 1 : 0.04 + 0.55 * Math.min(1, (f / 2400) ** 2)) * under(f, 900 * 2 ** (b * 1.9), 2.5) * bump(f, 1500, 0.6, 0.4), air: [[2400, 0.7, 0.07, 0]], rise: 0.03, shake: [14, 0.05], pulse: true, level: 1.1 },
    sax: { loud: (k, f, b) => (k % 2 ? 1 : 0.8) * under(f, 800 * 2 ** (b * 2.1), 2.2) * bump(f, 620, 0.55, 1.1) * bump(f, 1350, 0.4, 0.9) * bump(f, 3100, 0.5, 0.6 + b), air: [[1500, 0.6, 0.13, 0], [4200, 0.7, 0.06, 0]], rise: 0.024, shake: [26, 0.12], pulse: true, level: 1 },
    bagpipes: { loud: (k, f, b) => (k === 1 ? 0.6 : 1) * under(f, 2300 * 2 ** (b * 1.1), 3) * bump(f, 1100, 0.6, 1.3) * bump(f, 2300, 0.5, 1.2), air: [], rise: 0.008, shake: [18, 0.05], pulse: true, level: 0.85 },
    accordion: { loud: (k, f, b) => k ** -0.8 * (k % 2 ? 1 : 0.8) * under(f, 2600 * 2 ** (b * 1.3), 2.4) * bump(f, 900, 0.9, 0.5), air: [], rise: 0.018, shake: [0, 0.25], level: 0.95 },
    harmonica: { loud: (k, f, b) => k ** -0.6 * under(f, 2000 * 2 ** (b * 1.2), 2.5) * bump(f, 1900, 0.5, 0.9) * bump(f, 700, 0.6, 0.4), air: [[2600, 0.6, 0.07, 0]], rise: 0.026, shake: [14, 0.3], level: 0.95 },
    drone: { loud: (k, f) => (k % 2 ? 1 : 0.5) * k ** -0.35 * under(f, 1300, 1.8), air: [], rise: 0.08, shake: [0, 0], level: 1 },
  };
  const MUTES = {
    open: () => 1,
    straight: (f) => over(f, 1300) ** 2 * bump(f, 2300, 0.5, 1.6) + 0.02,
    cup: (f) => under(f, 1900, 4) * bump(f, 950, 0.5, 1.2) * over(f, 350),
    buzz: (f) => over(f, 900) * (0.12 + Math.exp(-((Math.log2(f / 1500) / 0.35) ** 2)) + 0.75 * Math.exp(-((Math.log2(f / 4300) / 0.5) ** 2))),
  };

  // One period of the sound at seven air pressures, all equally strong. A note moves between them.
  const tables = new Map(), sines = Float64Array.from({ length: SIZE }, (_, i) => Math.sin((TAU * i) / SIZE));
  function tablesOf(id, pitch, mute) {
    const key = `${id}/${pitch}/${mute}`;
    let found = tables.get(key);
    if (found) { tables.delete(key); tables.set(key, found); return found; }
    // Vibrato and slides raise the pitch a little, so the highest overtones keep a distance to the limit.
    const { loud, pulse } = VOICES[id], f = hz(pitch), count = Math.max(1, Math.min(90, Math.floor(16000 / f))), rng = random(pitch * 31 + id.length * 7), phases = Array.from({ length: count }, (_, k) => (pulse ? SIZE / 4 + 2 * k * k : Math.floor(rng() * SIZE)));
    found = Array.from({ length: STEPS }, (_, step) => {
      const table = new Float32Array(SIZE + 1);
      let power = 0;
      for (let k = 1; k <= count; k++) {
        const amp = loud(k, k * f, step / (STEPS - 1)) * MUTES[mute](k * f);
        power += (amp * amp) / 2;
        for (let i = 0; i < SIZE; i++) table[i] += amp * sines[(k * i + phases[k - 1]) & (SIZE - 1)];
      }
      const gain = 1 / Math.sqrt(power);
      for (let i = 0; i < SIZE; i++) table[i] *= gain;
      table[SIZE] = table[0];
      return table;
    });
    tables.set(key, found);
    if (tables.size > TABLE_CACHE) tables.delete(tables.keys().next().value);
    return found;
  }

  // ---- Who plays what when ----

  const CONNECTED = 0.03, GRACE = 0.032;

  // Notes that begin together are a chord. A single note right after another single note is slurred: the air goes on and only the fingers move.
  function phrase(s, notes, root) {
    const groups = [];
    for (const note of notes.toSorted((a, b) => a.at - b.at || a.p - b.p)) {
      const group = groups.at(-1);
      if (group && note.at - group[0].at < 0.02) group.push({ ...note }); else groups.push([{ ...note }]);
    }
    groups.forEach((group, i) => {
      const next = groups[i + 1], before = groups[i - 1];
      // The bag never runs out of air, so a piper cannot leave a gap.
      if (s.voice === 'bagpipes' && next) for (const note of group) note.hold = Math.max(note.hold, next[0].at - note.at);
      if (group.length > 1 || before?.length !== 1) return;
      const [note] = group, [last] = before;
      if (last.at + last.hold < note.at - CONNECTED) return;
      if (last.at + last.hold > note.at + CONNECTED && s.voice === 'accordion') return;
      last.hold = note.at - last.at;
      last.leads = true;
      if (last.p !== note.p || s.voice === 'bagpipes') note.from = last.p; else last.leads = false;
    });
    const all = groups.flat();
    if (!s.grace || !ORNAMENTED.includes(s.voice)) return all.map((note) => ({ ...note, slur: note.from }));
    return all.flatMap((note) => {
      // Strong notes get theirs first.
      if (note.v < 1.05 - s.grace * 0.8 || note.hold < 3 * GRACE) return [{ ...note, slur: note.from }];
      let high = note.p + 3;
      while ((high - root) % 12) high++;
      if (high > 112) return [{ ...note, slur: note.from }];
      return [{ ...note, p: high, hold: GRACE, leads: true, slur: note.from }, { ...note, at: note.at + GRACE, hold: note.hold - GRACE, slur: high, quick: true }];
    });
  }
  const ORNAMENTED = ['bagpipes', 'whistle', 'flute', 'clarinet', 'accordion'], FALLING = ['trumpet', 'trombone', 'horn', 'sax', 'clarinet', 'harmonica'], HANDS = ['trumpet', 'trombone', 'horn', 'harmonica'], MUTED = ['trumpet', 'trombone', 'horn'];

  const PLAYERS = { one: [[0, 0, 0]], two: [[-6, 0, -0.45], [6, 0.011, 0.45]], five: [[-9, 0.004, -0.75], [7, 0.013, 0.7], [0, 0, 0], [-4, 0.019, 0.35], [11, 0.009, -0.38]] };
  const LATEST = 0.02;

  // One pipe or reed playing one note.
  function sing(L, R, { id, p, at, hold, cents, side, level, pressure, slur, leads, quick, seed }, s, n, shakeSeconds) {
    const voice = VOICES[id], blown = voice.air.length > 0, start = Math.round(at * SR), release = leads ? 0.004 : s.release / 1000;
    const length = Math.min(n - start, Math.round((hold + release * 1.6 + 0.01) * SR));
    if (length <= 0) return;
    const wave = tablesOf(id, p, MUTED.includes(id) ? s.mute : 'open'), rng = random(seed), x = new Float32Array(length), force = new Float32Array(length);
    const speaks = slur === undefined ? voice.rise * (blown ? 1.5 - s.tongue : 1) + s.attack / 1000 : 0.006, tongue = blown && slur === undefined ? s.tongue : 0;
    const scoop = blown && slur === undefined ? -320 * s.scoop : 0, slide = slur === undefined ? 0 : (slur - p) * 100, glide = quick ? 0.003 : Math.min(s.glide / 1000, hold * 0.6), scooping = Math.min(0.14, hold * 0.5);
    const falls = FALLING.includes(id) && !leads ? s.fall : 0, dropping = Math.min(0.28, hold * 0.5), growl = blown ? s.growl : 0, growlRate = TAU * (id === 'sax' || id === 'harmonica' ? 74 : 27) / SR;
    const swell = s.swell * clamp((hold - 0.15) / 0.5, 0, 1), swelling = Math.min(1.6, hold * 0.8), base = hz(p) * 2 ** (cents / 1200), begin = rng() * TAU;
    const held = Math.round(hold * SR), fade = Math.exp(-4 / (release * SR)), closing = Math.max(1, Math.min(length, Math.round(0.005 * SR)));
    let phase = rng() * SIZE, step = 0, g = 0, dg = 0, table = 0, part = 0, drift = 0, end = 1, rough = 0;
    for (let i = 0; i < length; i++) {
      if ((i & 15) === 0) {
        const t = i / SR, open = smooth(t / speaks), late = Math.max(0, t - (hold - dropping)) / dropping;
        drift += 0.02 * ((rng() * 2 - 1) * 3 - drift);
        const shake = s.vibrato * smooth((t - 0.16) / 0.35) * Math.sin((TAU * t) / shakeSeconds + begin);
        const bend = scoop * (1 - smooth(t / scooping)) + slide * (1 - smooth(t / Math.max(glide, 1e-4))) - 26 * tongue * Math.exp(-t / 0.012) + voice.shake[0] * 1.6 * shake + drift * 16 - (falls ? 700 * falls * Math.min(1.5, late) ** 1.6 : 0);
        step = (base * 2 ** (bend / 1200) * SIZE) / SR;
        const growing = 1 - swell * 0.65 * (1 - smooth(t / swelling));
        const target = open * growing * (1 + 1.5 * voice.shake[1] * shake) * (1 + 0.35 * tongue * Math.exp(-t / 0.045)) * (1 - 0.6 * falls * Math.min(1, late)) * (1 + 0.12 * drift);
        dg = (target - g) / 16;
        const now = clamp(pressure * (0.35 + 0.65 * open) * (0.55 + 0.45 * growing) + 0.22 * tongue * Math.exp(-t / 0.05) + 0.25 * shake * voice.shake[1] - 0.3 * falls * Math.min(1, late) + 0.12 * drift, 0, 1) * (STEPS - 1);
        table = Math.min(STEPS - 2, Math.floor(now)); part = now - table;
      }
      g += dg;
      const k = Math.floor(phase), y = phase - k, low = wave[table], high = wave[table + 1], a = low[k] + (low[k + 1] - low[k]) * y, b = high[k] + (high[k + 1] - high[k]) * y;
      if (i > held) end *= fade;
      let loud = g * end;
      if (growl) { rough += 0.01 * (rng() * 2 - 1 - rough); loud *= 1 - growl * (0.32 + 0.32 * Math.sin(growlRate * i + 9 * rough)); }
      if (i > length - closing) loud *= (length - i) / closing;
      x[i] = (a + (b - a) * part) * loud;
      force[i] = loud;
      phase += step;
      if (phase >= SIZE) phase -= SIZE;
    }
    if (blown) hiss(x, force, voice, base, s, tongue, random(seed + 1));
    if (HANDS.includes(id) && s.hand) cup(x, s.hand, hold, slur !== undefined);
    const angle = ((side + 1) * Math.PI) / 4, left = level * voice.level * Math.cos(angle) * Math.SQRT2, right = level * voice.level * Math.sin(angle) * Math.SQRT2;
    for (let i = 0; i < length; i++) { L[start + i] += x[i] * left; R[start + i] += x[i] * right; }
  }

  // The air beside the tone, with a short puff when the tongue lets go.
  function hiss(x, force, voice, f, s, tongue, rng) {
    const amount = 3.2 * s.breath ** 1.4, puff = 2.2 * tongue * (0.25 + s.breath);
    if (!amount && !puff) return;
    const noise = Float32Array.from(x, () => rng() * 2 - 1);
    for (const [center, width, level, follows] of voice.air) {
      const band = noise.slice(), at = Math.min(9000, follows ? center * f : center);
      filter(filter(band, 'low', at * 2 ** (0.5 / width), 0.9), 'high', at * 2 ** (-0.5 / width), 0.9);
      const gain = level * (follows ? Math.sqrt(9000 / at) * 0.8 : 1.6);
      for (let i = 0; i < x.length; i++) x[i] += band[i] * gain * (amount * force[i] + puff * Math.exp(-i / SR / 0.028) * Math.min(1, i / 90));
    }
  }

  // A hand in front of the sound opens with each note and closes again.
  function cup(x, amount, hold, slurred) {
    const opening = clamp(hold * 0.45, 0.07, 0.28);
    let low = 0, band = 0, k = 0;
    for (let i = 0; i < x.length; i++) {
      if ((i & 15) === 0) { const t = i / SR, open = smooth((t + (slurred ? opening * 0.3 : 0)) / opening) * (1 - 0.7 * smooth((t - hold * 0.75) / Math.max(0.05, hold * 0.3))); k = 2 * Math.sin((Math.PI * 420 * 2 ** (open * 2.6)) / SR); }
      const high = x[i] - low - 0.45 * band;
      band += k * high; low += k * band;
      x[i] = x[i] * (1 - amount) + (low * 0.75 + band * 0.75) * amount;
    }
  }

  function clatter(L, R, at, level, rng) {
    const start = Math.round(at * SR), x = Float32Array.from({ length: Math.min(L.length - start, 1800) }, (_, i) => (rng() * 2 - 1) * Math.exp(-i / 260) * Math.min(1, i / 20));
    filter(filter(x, 'low', 1900, 1.4), 'high', 300);
    for (let i = 0; i < x.length; i++) { L[start + i] += x[i] * level; R[start + i] += x[i] * level; }
  }

  // The reeds that one key of the accordion opens, as [octaves, cents, side, level]. The trembling is about as fast in all octaves.
  function reedsOf(s, p) {
    const apart = (3 + 25 * s.beating) * 2 ** ((69 - p) / 24);
    return [[0, 0, 0, s.reed8], [-1, 1, -0.25, s.reed16], [1, -1, 0.25, s.reed4 * 0.7], [0, apart, 0.45, s.musette * 0.75], [0, -apart, -0.45, s.musette * 0.75]].filter(([, , , level]) => level > 0);
  }

  // ---- Everything together ----

  const tailOf = (s) => (1.6 * s.release) / 1000 + 0.03 + LATEST;

  // `notes`: { at, hold, p, v, gain } with times in seconds. `shakeSeconds`: how long one swing of the vibrato takes. `root`: the key note of the loop (0 = C), which the drones hum.
  function render(s, notes, n, shakeSeconds, root) {
    const L = new Float32Array(n), R = new Float32Array(n), channels = [L, R], players = PLAYERS[s.players], accordion = s.voice === 'accordion';
    const together = 1 / Math.sqrt(players.length);
    for (const note of phrase(s, notes.map(({ at, hold, p, v, gain }) => ({ at, hold, p, v, gain })), root)) {
      const { p, v, gain } = note, pressure = clamp(0.08 + 0.84 * s.power + (v - 0.8) * 1.1 * s.touch, 0, 1), level = gain * (v / 0.8) ** (1.3 * (2 * s.touch - 1)) * together * (1.12 - 0.3 * pressure);
      players.forEach(([cents, late, side], i) => {
        const one = { ...note, id: s.voice, at: note.at + late, pressure, cents, side, level, seed: p * 7919 + i * 104729 + 17 };
        if (!accordion) { sing(L, R, one, s, n, shakeSeconds); return; }
        const reeds = reedsOf(s, p), even = 1 / Math.max(0.8, Math.hypot(...reeds.map((x) => x[3])));
        reeds.forEach(([octaves, detune, aside, share], r) => { const pitch = p + 12 * octaves; if (pitch <= 120) sing(L, R, { ...one, p: pitch, slur: note.slur === undefined ? undefined : note.slur + 12 * octaves, cents: cents + detune, side: clamp(side + aside, -1, 1), level: level * share * even * 1.2, seed: one.seed + r * 31 }, s, n, shakeSeconds); });
      });
      if (accordion && s.keys) clatter(L, R, note.at, note.gain * 2.2 * s.keys, random(p * 13 + 5));
    }
    if (s.voice === 'bagpipes' && s.drones && notes.length) {
      const from = Math.min(...notes.map((x) => x.at)), until = Math.max(...notes.map((x) => x.at + x.hold)), low = 45 + ((((root - 45) % 12) + 12) % 12), level = Math.max(...notes.map((x) => x.gain)) * s.drones * 1.1;
      const steady = { ...s, vibrato: 0, swell: 0, attack: 1 };
      for (const [pitch, cents, side, share] of [[low, -1.5, -0.4, 0.6], [low, 1.5, 0.4, 0.6], [low - 12, 0, 0, s.droneBass]]) if (share) sing(L, R, { id: 'drone', p: pitch, at: from, hold: until - from, cents, side, level: level * share, pressure: 0.5, seed: pitch * 3 + 1 + Math.round(cents) }, steady, n, shakeSeconds);
    }
    for (const x of channels) {
      if (s.brightness < 0.5) filter(x, 'low', 16000 * 2 ** ((s.brightness - 0.5) * 9), 0.6);
      if (s.brightness > 0.5) filter(x, 'peak', 5200, 0.5, (s.brightness - 0.5) * 20);
      filter(x, 'high', 30);
      // Only the loudest peaks are rounded off.
      for (let i = 0; i < x.length; i++) { const beyond = Math.abs(x[i]) - 0.8; if (beyond > 0) x[i] = Math.sign(x[i]) * (0.8 + 0.2 * Math.tanh(beyond / 0.2)); }
    }
    return channels;
  }

  // planned: how a note begins depends on how long it will last.
  return { render, tailOf, planned: true };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createWind };
