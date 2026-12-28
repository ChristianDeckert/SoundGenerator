// Jalapeño: a guitar with pedals, amplifier and loudspeaker. Self-contained, because its source text is also run inside a worker.
// Strings, amplifiers and filters are those of the other guitars, which createInstruments hands over.
function createGuitar(SR, shared) {
  'use strict';

  const { string, filter, resonate, oversampled, tube, sag, cabinet, toneStack, random, amps } = shared;
  const TAU = Math.PI * 2, NOTE_CACHE = 240, LEVEL_CACHE = 60;
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

  // coil: where the pickup stops hearing and how much it rings there. body: the resonances of the wood.
  const FLATTOP = [[101, 5, 7], [196, 5, 7], [290, 5, -3], [390, 5, 4], [560, 4, 3], [760, 3, -4], [1250, 2, -3], [5200, 0.8, 3], [9000, 0.7, -5]];
  const CLASSICAL = [[96, 5, 7], [185, 4, 7], [300, 4, 3], [430, 4, -3], [620, 3, 3], [1500, 1.2, -4], [3000, 0.8, 3], [7000, 0.7, -8]];
  const GUITARS = {
    single: { sustain: 7, shine: 0.75, muted: [0.14, 0.055], soft: 5, rough: 0.25, stiff: 0.002, open: 4000, glide: 6, click: [0.08, 2600, 0.003], coil: [4500, 1.7] },
    humbucker: { sustain: 9, shine: 0.58, muted: [0.19, 0.042], soft: 4.4, rough: 0.22, stiff: 0.0022, open: 3500, glide: 7, click: [0.12, 2300, 0.004], coil: [3400, 1.3] },
    hollow: { sustain: 5, shine: 0.42, muted: [0.14, 0.045], soft: 3.6, rough: 0.2, stiff: 0.002, open: 3000, glide: 5, click: [0.1, 1800, 0.004], coil: [3300, 1.1], body: [[190, 2, 4], [420, 2, 3], [1100, 1.2, -2]] },
    steel: { sustain: 5, shine: 0.7, muted: [0.13, 0.06], soft: 7, rough: 0.5, stiff: 0.003, open: 4200, glide: 5, click: [0.16, 3200, 0.003], body: FLATTOP },
    nylon: { sustain: 3, shine: 0.24, muted: [0.12, 0.05], soft: 3.8, rough: 0.27, stiff: 0.0008, open: 2500, glide: 4, click: [0.1, 1300, 0.004], body: CLASSICAL },
  };

  // ---- Strings ----

  const cache = new Map();

  // Reads a string at a changing speed: a bend up from below at the start, and a finger that starts to tremble on longer notes.
  function bent(x, n, bend, vibrato) {
    const y = new Float32Array(n), up = 0.16 * SR;
    let read = 0;
    for (let i = 0; i < n; i++) {
      const k = Math.floor(read), part = read - k;
      if (k + 1 < x.length) y[i] = x[k] * (1 - part) + x[k + 1] * part;
      const t = i / SR, way = Math.min(1, i / up), below = -200 * bend * (1 - way * way * (3 - 2 * way));
      const shake = 45 * vibrato * clamp((t - 0.22) / 0.35, 0, 1) * Math.sin(TAU * 5.4 * (t - 0.22));
      read += 2 ** ((below + shake) / 1200);
    }
    return y;
  }

  // One string, before it reaches the first pedal. Every note has the same loudness, whatever its settings.
  function noteOf(p, layer, turn, muted, s, seconds) {
    const key = [p, layer, turn, muted, s.guitar, s.pickup, s.tone, s.pick, s.spot, s.mute, s.ring, s.bend, s.vibrato].join('/');
    let found = cache.get(key);
    if (found) cache.delete(key);
    if (!found || found.y.length < seconds * SR) {
      const type = GUITARS[s.guitar], n = Math.round(([0.5, 1, 2, 4, 8, 16].find((x) => x >= seconds) ?? seconds) * SR), rng = random([...key].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261));
      const f = 440 * 2 ** ((p - 69) / 12) * 2 ** (((rng() - 0.5) * 3) / 1200), hand = (open, stopped) => open ** (1 - s.mute) * stopped ** s.mute, [loud, center, short] = type.click;
      const settings = { ...type, sustain: hand(type.sustain, type.muted[0]), shine: hand(type.shine, type.muted[1]), place: 0.05 + 0.24 * s.spot, rough: type.rough * (0.4 + 1.2 * s.pick), click: [loud * (0.3 + 1.6 * s.pick), center * 2 ** (s.pick - 0.5), short], ...(type.coil && { pickup: 0.28 - 0.22 * s.pickup }) };
      const moves = s.bend > 0 || s.vibrato > 0;
      let y = string({ f, v: layer / 10, n: moves ? Math.round(n * 1.03) : n, bright: 0.25 + 0.5 * s.pick, ring: s.ring, mute: muted, rng }, settings);
      if (moves) y = bent(y, n, s.bend, s.vibrato);
      filter(y, 'high', 45);
      if (type.body) resonate(y, type.body);
      if (type.coil) filter(y, 'low', type.coil[0] * 0.14 ** (1 - s.tone), 0.7 + (type.coil[1] - 0.7) * s.tone);
      else if (s.tone < 1) filter(y, 'low', 14000 * 0.08 ** (1 - s.tone));
      const window = Math.min(n, Math.round(0.25 * SR));
      let energy = 0;
      for (let i = 0; i < window; i++) energy += y[i] ** 2;
      found = { y, gain: (1 / Math.sqrt(energy / window)) * (muted ? 0.6 : 1 - 0.4 * s.mute) };
    }
    cache.set(key, found);
    if (cache.size > NOTE_CACHE) cache.delete(cache.keys().next().value);
    return found;
  }

  function strings(s, notes, n, take) {
    const x = new Float32Array(n), rng = random(61 + take * 1000), fall = Math.exp(-4000 / (s.release * SR)), ring = (s.release / 1000) * 1.75, fade = Math.round(0.005 * SR);
    notes.forEach(({ at: seconds, hold, p, v, gain, mute }, index) => {
      const late = take ? 0.012 * rng() : 0, force = clamp(0.8 + (v - 0.8) * 2 * s.touch, 0.1, 1), loud = (gain / 0.085) * 0.2 * (v / 0.8) ** (1.3 * (2 * s.touch - 1)), layer = Math.round(force * 10);
      const pluck = (pitch, wait, level, turn) => {
        const from = Math.round((seconds + late + wait) * SR), held = Math.round(hold * SR), length = Math.min(n - from, Math.round((hold + ring) * SR));
        const { y, gain: even } = noteOf(pitch, layer, turn, mute, s, hold + ring);
        for (let i = 0, g = loud * even * level; i < length; i++) {
          if (i > held) g *= fall;
          x[from + i] += y[i] * g * (length - i < fade ? (length - i) / fade : 1);
        }
      };
      const turn = take * 4 + (index % 4);
      pluck(p, 0, 1, turn);
      // The lower four strings have a partner one octave higher, the others one of the same pitch. It is never quite in tune, which makes the shimmer.
      if (s.twelve) pluck((p < 59 ? p + 12 : p) + 0.05, 0.009, 0.85, turn + 8);
    });
    return x;
  }

  // ---- Pedals in front of the amplifier ----

  // Follows how loud the strings are.
  function follow(x, up, down, act) {
    const rise = 1 - Math.exp(-1 / (up * SR)), sink = 1 - Math.exp(-1 / (down * SR));
    for (let i = 0, level = 0; i < x.length; i++) { const a = Math.abs(x[i]); level += (a > level ? rise : sink) * (a - level); act(level, i); }
  }

  // How far the gate is open. It listens to the clean strings, but shuts behind the amplifier, whose gain would lift the last bit of a note.
  function gateOf(x, amount) {
    const open = new Float32Array(x.length), limit = 0.003 * 30 ** amount;
    let g = 0;
    follow(x, 0.0005, 0.02, (level, i) => { const goal = Math.min(1, (level / limit) ** 3); g += (goal > g ? 0.02 : 0.002) * (goal - g); open[i] = g; });
    return open;
  }

  function compress(x, amount) {
    const limit = 0.2 * 0.05 ** amount, less = 0.35 + 0.5 * amount, more = (0.2 / limit) ** (less * 0.8);
    follow(x, 0.0025, 0.12, (level, i) => { x[i] *= more * (level > limit ? (limit / level) ** less : 1); });
  }

  // A narrow filter that wanders, which sounds like a mouth opening and closing.
  function wah(x, s, seconds) {
    const moves = new Float32Array(x.length);
    if (s.wahMode === 'touch') follow(x, 0.008, 0.16, (level, i) => { moves[i] = level / (level + 0.12) * 1.4; });
    else if (s.wahMode === 'beat') for (let i = 0; i < x.length; i++) moves[i] = 0.5 - 0.5 * Math.cos((TAU * i) / SR / seconds);
    let low = 0, band = 0;
    for (let i = 0; i < x.length; i++) {
      const f = 380 * 6.5 ** clamp(s.wah + s.wahDepth * moves[i], 0, 1), g = Math.tan((Math.PI * f) / SR), k = 0.22;
      const high = (x[i] - low - (k + g) * band) / (1 + g * (g + k)), b = band + g * high, l = low + g * b;
      band = b + g * high; low = l + g * b;
      x[i] = b * k * 3.2 + l * 0.25 + x[i] * 0.06;
    }
  }

  function drivePedal(x, { driveType: type, drive, driveTone, driveLevel }) {
    const out = 0.5 * 5 ** (driveLevel - 0.5), top = 1100 * 6 ** driveTone;
    if (type === 'boost') {
      filter(x, 'peak', 900, 0.5, 4 * drive); filter(x, 'peak', 3000, 0.6, (driveTone - 0.5) * 14);
      const gain = 2 * (1 + 4 * drive) * out;
      for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * gain * 0.7) / 0.7;
      return;
    }
    if (type === 'overdrive') {
      // The low notes pass by undistorted, which keeps chords clear.
      const low = filter(x.slice(), 'low', 500, 0.6);
      for (let i = 0; i < x.length; i++) x[i] -= low[i];
      oversampled(x, (y, rate) => tube(y, 5 * 18 ** drive, 0.12, rate));
      for (let i = 0; i < x.length; i++) x[i] = x[i] * 0.5 + low[i];
    } else if (type === 'distortion') {
      filter(x, 'high', 110, 0.6);
      oversampled(x, (y) => { const gain = 12 * 25 ** drive; for (let i = 0; i < y.length; i++) { const z = y[i] * gain; y[i] = z / (1 + Math.abs(z) ** 3) ** (1 / 3); } });
      filter(x, 'peak', 600, 0.6, -4);
      for (let i = 0; i < x.length; i++) x[i] *= 0.4;
    } else {
      oversampled(x, (y, rate) => { tube(y, 25 * 25 ** drive, 0.5, rate); filter(y, 'low', 3500, 0.6, 0, rate); tube(y, 6, -0.4, rate); });
      filter(x, 'peak', 750, 0.6, -6);
      for (let i = 0; i < x.length; i++) x[i] *= 0.4;
    }
    filter(x, 'low', top * 1.4, 0.7);
    for (let i = 0; i < x.length; i++) x[i] *= out * 1.6;
  }

  // ---- Amplifier and loudspeaker ----

  const CABINETS = {
    small: { thump: 1, honk: 2, edge: 5, top: 5000 }, open: { thump: 2, honk: -2, edge: 3, top: 5800 }, stack: { thump: 8, honk: -4, edge: 4, top: 4500 }, old: { thump: 5, honk: 3, edge: -2, top: 3400 },
  };

  // Breaks up early and softly, and gives way when it is played hard.
  function vintageAmp(x, drive, take, cab) {
    filter(x, 'high', 75); filter(x, 'peak', 550, 0.6, 3);
    oversampled(x, (y, rate) => { tube(y, 1.3 * 14 ** drive, 0.4, rate); filter(y, 'low', 5500, 0.6, 0, rate); tube(y, 1.1 + drive, -0.25, rate); });
    sag(x, 1.1);
    cab(x, { thump: 4, honk: 1, edge: 4, top: 4600, take });
  }

  function speaker(x, type, take) {
    if (type === 'radio') { filter(filter(x, 'high', 480, 0.9), 'high', 420, 0.7); filter(x, 'peak', 1500, 1.4, 9); filter(filter(x, 'low', 3000, 1.1), 'low', 3400, 0.7); } else if (CABINETS[type]) cabinet(x, { ...CABINETS[type], take });
  }

  function amplify(x, s, take) {
    const own = s.cab === 'own', cab = (y) => speaker(y, s.cab, take);
    if (s.amp === 'vintage') vintageAmp(x, s.gain, take, own ? cabinet : cab);
    else if (s.amp !== 'none') amps[s.amp].run(x, s.gain, take, own ? undefined : cab);
    else if (!own) cab(x);
    toneStack(x, s);
    if (s.mic !== 0.5) { filter(x, 'peak', 3300, 0.5, (s.mic - 0.5) * 16); if (s.mic < 0.5) filter(x, 'low', 9000 * 0.3 ** (1 - s.mic * 2), 0.6); }
  }

  // Everything one take runs through.
  function chain(x, s, swings, take) {
    const gate = s.gateOn ? gateOf(x, s.gate) : null;
    if (s.compOn) compress(x, s.comp);
    if (s.wahOn) wah(x, s, swings.wah);
    if (s.driveOn) drivePedal(x, s);
    if (s.modOn && s.modPlace === 'front') modulate([x], s);
    amplify(x, s, take);
    if (gate) for (let i = 0; i < x.length; i++) x[i] *= gate[i];
    return x;
  }

  // Plays a chord through the same settings and measures it, so that pedals and amplifiers change the sound and not how loud it is in the mix.
  const levels = new Map();
  function levelOf(s) {
    const plain = { ...s, mute: 0, bend: 0, vibrato: 0, gateOn: false, touch: 0.5, ring: 0.5, release: 100, wahMode: s.wahMode === 'beat' ? 'touch' : s.wahMode }, key = JSON.stringify(plain);
    let level = levels.get(key);
    if (level === undefined) {
      const n = Math.round(0.75 * SR), notes = [45, 52, 57].map((p) => ({ at: 0, hold: 0.8, p, v: 0.8, gain: 0.085 * 0.8 ** 1.3, mute: false }));
      const x = filter(chain(strings(plain, notes, n, 0), plain, {}, 0), 'high', 110);
      let energy = 0;
      for (const y of x) energy += y * y;
      level = (s.amp === 'none' ? 0.085 : 0.115) / Math.sqrt(energy / n);
      levels.set(key, level);
      if (levels.size > LEVEL_CACHE) levels.delete(levels.keys().next().value);
    }
    return level;
  }

  // ---- Behind the amplifier ----

  // The second channel swings a quarter turn later, which spreads the effect.
  function modulate(channels, { modType: type, modSpeed, modDepth, modMix }) {
    channels.forEach((x, side) => {
      const turn = (i) => Math.sin(TAU * ((modSpeed * i) / SR + side * 0.25));
      if (type === 'phaser') {
        const stages = new Float64Array(12);
        for (let i = 0, back = 0; i < x.length; i++) {
          const w = (Math.PI * 700 * 5 ** (modDepth * turn(i))) / SR, a = (1 - w) / (1 + w);
          let y = x[i] + back * 0.45;
          for (let m = 0; m < 12; m += 2) { const z = a * (stages[m + 1] - y) + stages[m]; stages[m] = y; stages[m + 1] = z; y = z; }
          back = y;
          x[i] = x[i] * (1 - 0.5 * modMix) + y * 0.5 * modMix;
        }
        return;
      }
      const flanger = type === 'flanger', line = new Float32Array(2048), base = (flanger ? 0.0032 : 0.011) * SR, swing = (flanger ? 0.0027 : 0.0035) * SR * modDepth, keep = flanger ? 0.6 : 0, dry = 1 - 0.4 * modMix, wet = (flanger ? 0.6 : 0.75) * modMix;
      for (let i = 0; i < x.length; i++) {
        const at = i - (base + swing * turn(i)) + 2048, k = Math.floor(at), part = at - k, y = line[k & 2047] * (1 - part) + line[(k + 1) & 2047] * part;
        line[i & 2047] = x[i] + y * keep;
        x[i] = x[i] * dry + y * wet;
      }
    });
  }

  function shake(channels, { tremolo, chop }, seconds) {
    const hard = 1 + 14 * chop ** 2, top = Math.tanh(hard), L = channels[0];
    for (let i = 0; i < L.length; i++) {
      const g = 1 - tremolo * (0.5 - (0.5 * Math.tanh(hard * Math.cos((TAU * i) / SR / seconds))) / top);
      for (const x of channels) x[i] *= g;
    }
  }

  // An echo is over once it is 45 dB down. Echoes far apart repeat less often, so that they are over in time as well.
  const QUIET = 0.0056, ECHO_SECONDS = 24;
  const roundOf = (s, seconds) => seconds * (s.pingPong ? 2 : 1);
  const keepOf = (s, seconds) => Math.min(0.72 * s.repeats, QUIET ** (roundOf(s, seconds) / ECHO_SECONDS));
  function repeat([L, R], s, seconds) {
    const size = Math.max(1, Math.round(seconds * SR)), lines = [new Float32Array(size), new Float32Array(size)], low = [0, 0], deep = [0, 0], heard = [0, 0], keep = keepOf(s, seconds), wet = s.echo * 0.8;
    for (let i = 0, k = 0; i < L.length; i++) {
      for (let side = 0; side < 2; side++) { low[side] += 0.38 * (lines[side][k] - low[side]); deep[side] += 0.02 * (low[side] - deep[side]); heard[side] = low[side] - deep[side]; }
      if (s.pingPong) { lines[0][k] = (L[i] + R[i]) / 2 + heard[1] * keep; lines[1][k] = heard[0]; } else { lines[0][k] = L[i] + heard[0] * keep; lines[1][k] = R[i] + heard[1] * keep; }
      L[i] += heard[0] * wet; R[i] += heard[1] * wet;
      if (++k === size) k = 0;
    }
  }

  // High tones travel through a coil at another speed than low ones, so every hit comes back as a small chirp.
  function springs(channels, amount) {
    const n = channels[0].length, input = new Float32Array(n);
    for (let i = 0; i < n; i++) input[i] = (channels[0][i] + channels[1][i]) / 2;
    filter(filter(input, 'high', 220), 'low', 4200);
    channels.forEach((out, side) => {
      const sum = new Float32Array(n);
      for (const [ms, a] of [[33 + side * 2.3, 0.62], [41 - side * 1.9, 0.56]]) {
        const size = Math.round((ms * SR) / 1000), line = new Float32Array(size), stages = new Float64Array(48);
        for (let i = 0, k = 0, soft = 0; i < n; i++) {
          let y = line[k];
          soft += 0.55 * (y - soft);
          let x = input[i] - soft * 0.72 + 1e-20;
          for (let m = 0; m < 48; m += 2) { const z = a * (x - stages[m + 1]) + stages[m]; stages[m] = x; stages[m + 1] = z; x = z; }
          line[k] = x; sum[i] += y;
          if (++k === size) k = 0;
        }
      }
      for (let i = 0; i < n; i++) out[i] += sum[i] * amount * 0.5;
    });
  }

  // What a microphone further away hears besides the speaker: the first echoes from floor and walls, other ones on each side.
  function stepBack(channels, amount) {
    channels.forEach((x, side) => {
      const dry = filter(x.slice(), 'low', 5000), near = 1 - 0.35 * amount;
      for (let i = 0; i < x.length; i++) x[i] *= near;
      for (const [ms, g] of [[3.1, 0.34], [7.9, -0.27], [13.7, 0.24], [21.3, 0.19], [31.9, -0.15], [44.3, 0.11]]) { const d = Math.round((ms * (side ? 1.13 : 1) * SR) / 1000); for (let i = d; i < x.length; i++) x[i] += dry[i - d] * g * amount; }
    });
  }

  const BANDS = [['eq100', 100], ['eq300', 300], ['eq800', 800], ['eq2500', 2500], ['eq6000', 6000]];

  // How long it goes on after the last note.
  const ringOf = (s) => (s.release / 1000) * 1.75 + 0.03;
  function tailOf(s, swings) {
    let echoes = 0;
    if (s.echoOn && s.echo > 0) { const keep = keepOf(s, swings.echo); echoes = roundOf(s, swings.echo) * (1 + (keep > 0 ? Math.log(QUIET) / Math.log(keep) : 0)); }
    return ringOf(s) + echoes + (s.spring > 0 ? 1.1 : 0) + 0.06;
  }

  // `notes`: { at, hold, p, v, gain, mute } with times in seconds. `swings`: how long wah, tremolo and echo take, as swingSeconds returns it.
  function render(s, notes, n, swings) {
    // Nothing in front of the loudspeaker rings longer than the strings, so the slow part ends with them.
    const end = Math.min(n, Math.ceil((notes.reduce((last, { at, hold }) => Math.max(last, at + hold), 0) + ringOf(s) + 0.05) * SR)), level = levelOf(s);
    const played = (take) => { const x = new Float32Array(n), y = chain(strings(s, notes, end, take), s, swings, take), last = Math.min(end, Math.round(0.01 * SR)); for (let i = 0; i < end; i++) x[i] = y[i] * level * (end - i < last ? (end - i) / last : 1); return x; };
    let L = played(0), R;
    if (s.double > 0) {
      const other = played(1), apart = (Math.PI / 4) * (1 - 0.7 * s.double), near = Math.cos(apart), far = Math.sin(apart), a = L;
      L = a.map((y, i) => y * near + other[i] * far); R = a.map((y, i) => y * far + other[i] * near);
    } else {
      R = L.slice();
      // A second microphone hears more of the neck, a moment later.
      if (!GUITARS[s.guitar].coil && s.cab === 'none') { R.copyWithin(Math.round(0.0005 * SR), 0); filter(R, 'peak', 3000, 0.8, -4); filter(R, 'peak', 1900, 0.8, 3); filter(R, 'peak', 220, 1, -2); }
    }
    const channels = [L, R];
    if (s.distance > 0) stepBack(channels, s.distance);
    if (s.eqOn) for (const x of channels) for (const [id, f] of BANDS) if (s[id]) filter(x, 'peak', f, 0.9, s[id]);
    if (s.modOn && s.modPlace === 'behind') modulate(channels, s);
    if (s.tremOn) shake(channels, s, swings.tremolo);
    if (s.echoOn && s.echo > 0) repeat(channels, s, swings.echo);
    if (s.spring > 0) springs(channels, s.spring);
    for (const x of channels) {
      filter(x, 'high', 30);
      // Only the loudest peaks are rounded off.
      for (let i = 0; i < x.length; i++) { const over = Math.abs(x[i]) - 0.8; if (over > 0) x[i] = Math.sign(x[i]) * (0.8 + 0.2 * Math.tanh(over / 0.2)); }
    }
    return channels;
  }

  return { render, tailOf };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createGuitar };
