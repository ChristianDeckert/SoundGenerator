// The sound of the adjustable keys: piano, electric piano, organ and pad. Self-contained, because its source text is also run inside a worker.
function createKeys(SR) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  const hz = (pitch) => 440 * 2 ** ((pitch - 69) / 12);

  function random(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let x = Math.imul(a ^ (a >>> 15), 1 | a);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  // type: low, high, band or shelf, which lifts or lowers the treble by `db`.
  function filter(x, type, f, q = 0.707, db = 0) {
    const w = (TAU * clamp(f, 10, SR * 0.45)) / SR, c = Math.cos(w), alpha = Math.sin(w) / (2 * q), A = 10 ** (db / 40), r = 2 * Math.sqrt(A) * alpha;
    let b0, b1, b2, a0 = 1 + alpha, a1 = -2 * c, a2 = 1 - alpha;
    if (type === 'low') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'high') { b1 = -(1 + c); b0 = b2 = -b1 / 2; } else if (type === 'band') { b0 = alpha; b1 = 0; b2 = -alpha; } else {
      b0 = A * (A + 1 + (A - 1) * c + r); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - r);
      a0 = A + 1 - (A - 1) * c + r; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - r;
    }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2 + 1e-20;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y;
    }
    return x;
  }

  // ---- The four sounds. A note is made without regard to how long it is held, so one buffer serves many notes. ----

  // One overtone that falls fast at first and slowly afterwards, as the strings of a piano do.
  function addPartial(L, R, left, right, f, amp, phase, fast, slow, share) {
    const step = (TAU * f) / SR, turn = 2 * Math.cos(step), kf = Math.exp(-1 / (fast * SR)), ks = Math.exp(-1 / (slow * SR));
    let s1 = Math.sin(phase - step), s2 = Math.sin(phase - 2 * step), a = amp * (1 - share), b = amp * share;
    for (let i = 0; i < L.length; i++) {
      const s = turn * s1 - s2;
      s2 = s1; s1 = s;
      const y = s * (a + b);
      L[i] += y * left; R[i] += y * right;
      a *= kf; b *= ks;
      if ((i & 255) === 0 && a + b < amp * 3e-4) break;
    }
  }

  function piano({ L, R, pitch, v, rng, s }) {
    const f = hz(pitch), hard = s.hammer, soft = s.felt;
    const stiff = 0.00011 * Math.exp((pitch - 48) * 0.055), open = (500 + 4200 * v ** 1.6) * 2 ** ((hard - 0.5) * 2.6 - soft * 2) + f * (1.2 - 0.7 * soft);
    const long = 5.5 * Math.exp(-(pitch - 36) * 0.038) * 2 ** ((s.ring - 0.5) * 3), apart = 0.35 + 13 * s.honky ** 1.5;
    // Low notes have one string, the others several that are never quite in tune with each other.
    const strings = pitch < 38 && s.honky < 0.2 ? [[0, 1, 1]] : [[-1, 1, 0.5], [0.9, 0.5, 1]];
    for (let k = 1; k <= 44; k++) {
      const fk = k * f * Math.sqrt(1 + stiff * k * k);
      if (fk > 12000) break;
      const uneven = 10 ** ((rng() - 0.5) * 0.3), board = 1 / Math.sqrt(1 + (70 / fk) ** 4), lean = (rng() - 0.5) * 0.35;
      const amp = ((Math.abs(Math.sin((Math.PI * k) / 7.7)) + 0.12) / k ** 0.75) * Math.exp(-fk / open) * uneven * board, phase = rng() * 0.6, wander = [rng(), rng()];
      if (amp < 1e-4) continue;
      const slow = long / (1 + 0.09 * k + (fk / 4200) ** 1.4) / (1 + soft * 0.4);
      strings.forEach(([cents, l, r], i) => addPartial(L, R, l * (1 - lean), r * (1 + lean), fk * 2 ** ((cents * apart * (0.8 + 0.4 * wander[i])) / 1200), amp, phase, slow * 0.3, slow, 0.3));
    }
    // The hammer touches the string for a moment; the blow also shakes the wood.
    const contact = Math.round((0.0008 + 0.005 * soft + 0.0015 * (1 - hard)) * SR);
    for (let i = 0; i < contact && i < L.length; i++) { const g = Math.sin((Math.PI * i) / contact / 2) ** 2; L[i] *= g; R[i] *= g; }
    const knock = Float32Array.from({ length: Math.min(L.length, Math.round(0.12 * SR)) }, (_, i) => (rng() * 2 - 1) * Math.exp(-i / SR / 0.014) * Math.min(1, i / 60));
    filter(filter(knock, 'low', (400 + 2000 * v * hard) * (1 - 0.5 * soft)), 'high', 80);
    const force = (0.45 + 0.5 * hard + 0.7 * soft) * v;
    for (let i = 0; i < knock.length; i++) { L[i] += knock[i] * force; R[i] += knock[i] * force * 0.85; }
  }

  function tines({ L, R, pitch, v, s }) {
    const f = hz(pitch), reed = s.tineType === 'reed', growl = v * 2.6 * s.bark ** 1.2 * (reed ? 1.25 : 1), long = (reed ? 1.9 : 3.4) * Math.exp(-(pitch - 48) * 0.022) * 2 ** ((s.ring - 0.5) * 3);
    const ratio = reed ? 5 : f * 14 < 9000 ? 14 : 7, ping = v * s.bell * (reed ? 0.5 : 1), nasal = reed ? 0.22 : 0;
    [L, R].forEach((out, side) => {
      const step = (TAU * f * 2 ** (((side ? 1.4 : -1.4)) / 1200)) / SR, kb = Math.exp(-1 / (long * SR)), kg = Math.exp(-1 / (long * 0.45 * SR)), kp = Math.exp(-1 / (0.4 * SR)), kf = Math.exp(-1 / (0.16 * SR));
      let body = 1, growing = growl, bell = 0.75 * ping, fine = 1.3 * ping;
      for (let i = 0; i < out.length; i++) {
        const w = step * i, sine = Math.sin(w);
        out[i] = (Math.sin(w + growing * sine) + nasal * Math.sin(3 * w) * growing) * body + bell * Math.sin(w + fine * Math.sin(w * ratio));
        body *= kb; growing *= kg; bell *= kp; fine *= kf;
      }
      // Growling bends the wave to one side.
      filter(out, 'high', 25);
    });
  }

  function organ({ L, R, pitch, rng, s }) {
    const f = hz(pitch), pipe = s.organType === 'pipe';
    const bars = [[0.5, s.bar16], [1, s.bar8], [2, s.bar4], [pipe ? 3 : 2.9966, s.bar3 * 0.8], [4, s.bar2 * 0.75]].map(([ratio, level]) => [ratio, level ** 1.5]);
    const add = (out, ratio, amp, cents) => {
      const phase = rng() * TAU, frequency = f * ratio * 2 ** (cents / 1200);
      if (amp < 1e-4 || frequency > 9000) return;
      const step = (TAU * frequency) / SR, turn = 2 * Math.cos(step);
      let s1 = Math.sin(phase - step), s2 = Math.sin(phase - 2 * step);
      for (let i = 0; i < out.length; i++) { const y = turn * s1 - s2; s2 = s1; s1 = y; out[i] += y * amp; }
    };
    if (pipe) for (const [ratio, level] of bars) for (const [k, share] of [[1, 1], [2, 0.42], [3, 0.22], [4, 0.12], [5, 0.07], [6, 0.04]]) { add(L, ratio * k, level * share, -1.6 + rng()); add(R, ratio * k, level * share, 1.6 - rng()); } else {
      for (const [ratio, level] of bars) add(L, ratio, level, 0);
      const strike = s.percussion * 1.2, step = (TAU * f * 2) / SR;
      if (strike) for (let i = 0; i < L.length && i < SR; i++) L[i] += strike * Math.exp(-i / SR / 0.16) * Math.sin(step * i);
      R.set(L);
    }
    const start = pipe ? 0.035 : 0.002, noise = pipe ? 0 : s.click * 1.6;
    for (let i = 0, end = Math.min(L.length, Math.round(0.3 * SR)); i < end; i++) {
      const g = 1 - Math.exp(-i / SR / start), click = (rng() * 2 - 1) * noise * Math.exp(-i / SR / 0.0035);
      L[i] = L[i] * g + click; R[i] = R[i] * g + click;
    }
  }

  function addSaw(L, R, left, right, f, phase) {
    const step = f / SR;
    let p = phase;
    for (let i = 0; i < L.length; i++) {
      let y = 2 * p - 1;
      // The jump of the wave is rounded, or it would add wrong tones.
      if (p < step) { const x = p / step; y -= x + x - x * x - 1; } else if (p > 1 - step) { const x = (p - 1) / step; y -= x * x + x + x + 1; }
      L[i] += y * left; R[i] += y * right;
      p += step;
      if (p >= 1) p -= 1;
    }
  }

  function pad({ L, R, pitch, v, rng, s }) {
    const f = hz(pitch), count = 6, glass = s.padType === 'glass', voices = s.padType === 'voices';
    const open = 260 * 2 ** (s.padColour * 5 + (v - 0.8) * 1.5) + f * 0.5;
    for (let k = 0; k < count; k++) {
      const place = (2 * k) / (count - 1) - 1, side = place * (Math.min(k, count - 1 - k) % 2 ? -1 : 1) * s.padWidth, angle = ((side + 1) * Math.PI) / 4;
      const left = Math.cos(angle), right = Math.sin(angle), tuned = f * 2 ** ((place * (1.5 + 26 * s.padDetune ** 1.5)) / 1200);
      if (!glass) { addSaw(L, R, left, right, tuned, rng()); continue; }
      // Glass: pure tones that take turns in standing out.
      const ratio = [1, 2, 1, 3, 4, 2][k], loud = [1, 0.5, 1, 0.3, 0.32, 0.5][k] * (ratio > 1 ? 0.2 + 1.7 * s.padColour : 1), rate = 0.12 + 0.35 * rng(), begin = rng(), phase = rng() * TAU;
      if (tuned * ratio > 10000) continue;
      const step = (TAU * tuned * ratio) / SR;
      let g = 0;
      for (let i = 0; i < L.length; i++) {
        if ((i & 31) === 0) g = loud * (1 - s.padMotion * 0.8 * (0.5 + 0.5 * Math.sin(TAU * (begin + (rate * i) / SR))));
        const y = Math.sin(step * i + phase + 0.6 * s.padColour * Math.sin(2 * step * i)) * g;
        L[i] += y * left; R[i] += y * right;
      }
    }
    if (glass) return;
    if (voices) {
      // The throat of a singer lets a few tones through, which makes the "ah".
      for (const x of [L, R]) {
        const dry = x.slice(), out = new Float32Array(x.length);
        for (const [tone, q, g] of [[620, 4, 1.6], [1080, 6, 1], [2650, 8, 0.25 + s.padColour * 0.9], [f, 1.5, 0.35]]) { const band = filter(dry.slice(), 'band', tone, q); for (let i = 0; i < x.length; i++) out[i] += band[i] * g; }
        x.set(filter(out, 'low', 1500 + 6000 * s.padColour));
      }
    }
    // Two filters in a row that drift on their own on each side.
    [L, R].forEach((x, side) => {
      const phase = rng(), rate = 0.11 + 0.06 * rng(), z = new Float64Array(4);
      let g = 0, a = 0, b = 0;
      for (let i = 0; i < x.length; i++) {
        if ((i & 31) === 0) {
          const t = i / SR, drift = Math.sin(TAU * (phase + rate * t)) + 0.5 * Math.sin(TAU * (phase * 3 + rate * 2.7 * t + side * 0.25));
          g = Math.tan((Math.PI * clamp((voices ? open * 2 + 900 : open) * 2 ** (drift * s.padMotion * 0.9), 40, 14000)) / SR);
          a = 1 / (1 + g * (g + 1.848)); b = 1 / (1 + g * (g + 0.9));
        }
        let high = (x[i] - (1.848 + g) * z[0] - z[1]) * a, band = g * high + z[0], low = g * band + z[1];
        z[0] = g * high + band; z[1] = g * band + low;
        high = (low - (0.9 + g) * z[2] - z[3]) * b; band = g * high + z[2]; low = g * band + z[3];
        z[2] = g * high + band; z[3] = g * band + low;
        x[i] = low;
      }
    });
  }

  // uses: the settings that change the buffer of a note. The others are applied while mixing. level: makes the four sounds equally loud to the ear.
  const LAYERS = {
    piano: { play: piano, level: 1.15, uses: ['hammer', 'felt', 'honky', 'ring'] },
    tines: { play: tines, level: 1.15, uses: ['tineType', 'bell', 'bark', 'ring'] },
    organ: { play: organ, level: 1.2, uses: ['organType', 'bar16', 'bar8', 'bar4', 'bar3', 'bar2', 'click', 'percussion'], even: true },
    pad: { play: pad, level: 0.85, uses: ['padType', 'padColour', 'padWidth', 'padDetune', 'padMotion'] },
  };

  // Notes stay here between two renderings, so turning a knob only makes anew what it changes.
  const CACHE_SAMPLES = 12e6, cache = new Map();
  let cached = 0;

  function noteOf(id, pitch, v, s, seconds) {
    const layer = LAYERS[id], key = JSON.stringify([id, pitch, layer.even ? 0 : v, layer.uses.map((u) => s[u])]);
    let found = cache.get(key);
    if (found) { cache.delete(key); cached -= 2 * found.L.length; }
    if (!found || found.L.length < seconds * SR) {
      const n = Math.ceil(Math.max(1, Math.ceil(seconds * 2)) * 0.5 * SR), L = new Float32Array(n), R = new Float32Array(n);
      layer.play({ L, R, pitch, v, rng: random(Object.keys(LAYERS).indexOf(id) * 1009 + pitch * 7919 + 17), s });
      const window = Math.round(0.25 * SR);
      let sum = 0;
      for (let i = 0; i < window; i++) sum += L[i] ** 2 + R[i] ** 2;
      found = { L, R, gain: layer.level / Math.max(Math.sqrt(sum / window / 2), 0.05) };
    }
    cache.set(key, found);
    cached += 2 * found.L.length;
    for (const [old, { L }] of cache) { if (cached <= CACHE_SAMPLES || old === key) break; cache.delete(old); cached -= 2 * L.length; }
    return found;
  }

  const tailOf = (s) => (1.6 * s.release) / 1000 + 0.02;

  // ---- What happens to all notes together ----

  // Reads the sound `delayAt(i)` samples late. A delay that changes bends the pitch.
  function bend(x, delayAt) {
    const dry = x.slice();
    for (let i = 0; i < x.length; i++) {
      const at = i - delayAt(i), k = Math.floor(at), part = at - k;
      x[i] = k < 0 ? 0 : dry[k] + ((dry[k + 1] ?? 0) - dry[k]) * part;
    }
  }

  function brighten(channels, brightness) {
    for (const x of channels) {
      if (brightness < 0.5) filter(x, 'low', 18000 * 2 ** ((brightness - 0.5) * 10), 0.6);
      if (brightness > 0.5) filter(x, 'shelf', 2600, 0.707, (brightness - 0.5) * 18);
    }
  }

  function move([L, R], s, seconds) {
    const amount = s.movement;
    if (!amount) return;
    const step = TAU / (seconds * SR);
    if (s.move !== 'rotary') {
      const across = s.move === 'sides';
      for (let i = 0; i < L.length; i++) {
        const swing = 0.5 - 0.5 * Math.cos(step * i);
        if (across) { const lean = Math.sin(step * i) * amount * 0.8; L[i] *= 1 - Math.max(0, lean); R[i] *= 1 + Math.min(0, lean); } else { const g = 1 - swing * amount * 0.85; L[i] *= g; R[i] *= g; }
      }
      return;
    }
    // A horn for the treble and a slower drum for the bass turn in front of two microphones.
    [L, R].forEach((x, side) => {
      const low = filter(x.slice(), 'low', 700, 0.6), horn = x.map((y, i) => y - low[i]), aside = side ? Math.PI * 0.55 : 0, reach = 0.00042 * SR * amount * Math.min(1, seconds * 6);
      bend(horn, (i) => 2 + reach * (1 + Math.sin(step * i + aside)));
      for (let i = 0; i < x.length; i++) x[i] = low[i] * (1 - amount * 0.25 * (0.5 + 0.5 * Math.cos(step * 0.83 * i + aside))) + horn[i] * (1 - amount * 0.55 * (0.5 + 0.5 * Math.cos(step * i + aside)));
    });
  }

  function vibrate(channels, amount) {
    const reach = 0.0008 * SR * amount ** 1.3, step = (TAU * 5.4) / SR;
    if (amount) for (const x of channels) bend(x, (i) => 2 + reach * (1 + Math.sin(step * i)));
  }

  function wear(channels, amount) {
    if (!amount) return;
    const slow = (TAU * 0.55) / SR, fast = (TAU * 6.3) / SR, deep = 0.0022 * SR * amount;
    channels.forEach((x, side) => {
      bend(x, (i) => 2 + deep * (1.08 + Math.sin(slow * i) + 0.02 * Math.sin(fast * i)));
      filter(filter(x, 'low', 15000 * 2 ** (-2.3 * amount), 0.65), 'high', 30 + 130 * amount);
      const rng = random(91 + side), gain = 1 + 5 * amount, fall = Math.exp(-1 / (0.25 * SR));
      let level = 0, hiss = 0;
      for (let i = 0; i < x.length; i++) {
        level = Math.max(Math.abs(x[i]), level * fall);
        hiss += 0.35 * (rng() * 2 - 1 - hiss);
        x[i] = Math.tanh(x[i] * gain) / gain ** 0.9 + hiss * level * 0.05 * amount;
      }
    });
  }

  // `notes`: { at, hold, p, v, gain } with times in seconds. `lfoSeconds`: how long one swing of the movement takes.
  function render(s, notes, n, lfoSeconds) {
    const L = new Float32Array(n), R = new Float32Array(n), used = Object.keys(LAYERS).filter((id) => s[id] > 0), tail = tailOf(s);
    // Below full level every knob does what it says. More sounds together change the mixture, not the loudness.
    const together = 1 / Math.max(1, Math.hypot(...used.map((id) => s[id])) / 0.8), up = SR * (s.attack / 1000), fall = Math.exp(-4000 / (s.release * SR)), fade = Math.round(0.01 * SR);
    const longest = new Map();
    // Sorted by pitch, so that a note that comes back is still in the cache.
    for (const note of notes) longest.set(note.p, Math.max(longest.get(note.p) ?? 0, note.hold + tail));
    for (const { at: seconds, hold, p, v, gain } of notes.toSorted((a, b) => a.p - b.p || a.v - b.v)) {
      const at = Math.round(seconds * SR), held = Math.round(hold * SR), length = Math.min(n - at, Math.round((hold + tail) * SR));
      const force = Math.round(clamp(0.75 + (v - 0.75) * 2 * s.touch, 0.1, 1) * 50) / 50, loud = gain * together * (v / 0.8) ** (1.3 * (2 * s.touch - 1)) * clamp(2 ** ((60 - p) / 36), 1, 1.5);
      for (const id of used) {
        const note = noteOf(id, p, force, s, longest.get(p)), level = loud * note.gain * s[id] * 1.1, swell = id === 'pad' ? SR * (s.padSwell / 1000) : 0;
        const risen = Math.max(up, swell), closing = length - fade;
        let end = level;
        for (let i = 0; i < length; i++) {
          if (i > held) end *= fall;
          let g = end;
          if (i < risen) g *= Math.min(1, (i + 1) / up, swell ? (i + 1) / swell : 1);
          if (i > closing) g *= (length - i) / fade;
          L[at + i] += note.L[i] * g; R[at + i] += note.R[i] * g;
        }
      }
    }
    const channels = [L, R];
    brighten(channels, s.brightness);
    vibrate(channels, s.vibrato);
    move(channels, s, lfoSeconds);
    wear(channels, s.age);
    for (const x of channels) {
      filter(x, 'high', 20);
      // Only the loudest peaks are rounded off.
      for (let i = 0; i < x.length; i++) { const over = Math.abs(x[i]) - 0.8; if (over > 0) x[i] = Math.sign(x[i]) * (0.8 + 0.2 * Math.tanh(over / 0.2)); }
    }
    return channels;
  }

  return { render, tailOf };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createKeys };
