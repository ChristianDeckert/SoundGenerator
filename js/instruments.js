// Piano, guitar, string, bass and synth sounds. Self-contained, because its source text is also run inside a worker.
function createInstruments(SR) {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  const hz = (pitch) => 440 * 2 ** ((pitch - 69) / 12);
  const NOTE_CACHE = 600;

  function random(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let x = Math.imul(a ^ (a >>> 15), 1 | a);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function filter(x, type, f, q = 0.707, db = 0, rate = SR) {
    const w = (TAU * clamp(f, 10, rate * 0.45)) / rate, c = Math.cos(w), alpha = Math.sin(w) / (2 * q), A = 10 ** (db / 40);
    let b0, b1, b2, a0 = 1 + alpha, a1 = -2 * c, a2 = 1 - alpha;
    if (type === 'low') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'high') { b1 = -(1 + c); b0 = b2 = -b1 / 2; } else {
      b0 = 1 + alpha * A; b1 = a1; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a2 = 1 - alpha / A;
    }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const s = x[i], y = b0 * s + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2 + 1e-20;
      x2 = x1; x1 = s; y2 = y1; y1 = y; x[i] = y;
    }
    return x;
  }

  // A decaying sine wave, added to every target with its own gain.
  function addPartial(targets, gains, f, amp, phase, fast, slow, share) {
    const step = (TAU * f) / SR, cos2 = 2 * Math.cos(step), kf = Math.exp(-1 / (fast * SR)), ks = Math.exp(-1 / (slow * SR)), n = targets[0].length;
    let s1 = Math.sin(phase - step), s2 = Math.sin(phase - 2 * step), a = amp * (1 - share), b = amp * share;
    for (let i = 0; i < n; i++) {
      const s = cos2 * s1 - s2;
      s2 = s1; s1 = s;
      const y = s * (a + b);
      targets[0][i] += y * gains[0]; targets[1][i] += y * gains[1];
      a *= kf; b *= ks;
      if ((i & 255) === 0 && a + b < 1e-5) break;
    }
  }

  function piano({ f, pitch, v, n, bright, ring, rng }) {
    const L = new Float32Array(n), R = new Float32Array(n);
    const stiff = 0.00011 * Math.exp((pitch - 48) * 0.055), open = (500 + 4200 * v ** 1.6) * 2 ** ((bright - 0.5) * 2.4) + f * 1.2;
    const long = 5.5 * Math.exp(-(pitch - 36) * 0.038) * 2 ** ((ring - 0.5) * 2);
    const strings = pitch < 38 ? [[0, 1, 1]] : [[-0.45, 1, 0.55], [0.4, 0.55, 1]];
    for (let k = 1; k <= 44; k++) {
      const fk = k * f * Math.sqrt(1 + stiff * k * k);
      if (fk > 11000) break;
      const amp = ((Math.abs(Math.sin((Math.PI * k) / 7.7)) + 0.12) / k ** 0.75) * Math.exp(-fk / open);
      if (amp < 1e-4) continue;
      const slow = long / (1 + 0.09 * k + (fk / 4200) ** 1.4);
      for (const [cents, l, r] of strings) addPartial([L, R], [l, r], fk * 2 ** ((cents * (1 + rng() * 0.4)) / 1200), amp, rng() * 0.6, slow * 0.3, slow, 0.3);
    }
    const knock = new Float32Array(Math.min(n, Math.round(0.09 * SR)));
    for (let i = 0; i < knock.length; i++) knock[i] = (rng() * 2 - 1) * Math.exp(-i / SR / 0.012);
    filter(filter(knock, 'low', 700 + 1500 * v * bright * 2), 'high', 90);
    for (let i = 0; i < knock.length; i++) { L[i] += knock[i] * 0.7 * v; R[i] += knock[i] * 0.6 * v; }
    return [L, R];
  }

  // Two-operator FM, the recipe behind the electric pianos of 1980s keyboards.
  function epiano({ f, pitch, v, n, bright, ring }) {
    const depth = v * 2 ** ((bright - 0.5) * 2), long = 3.2 * Math.exp(-(pitch - 48) * 0.022) * 2 ** ((ring - 0.5) * 2), tineRatio = f * 14 < 9000 ? 14 : 7;
    return [-1, 1].map((side) => {
      const out = new Float32Array(n), step = (TAU * f * 2 ** ((side * 1.6) / 1200)) / SR;
      for (let i = 0; i < n; i++) {
        const t = i / SR, body = Math.exp(-t / long), w = step * i;
        out[i] = Math.sin(w + 1.3 * depth * Math.exp(-t / (long * 0.45)) * Math.sin(w)) * body
          + 0.42 * depth * Math.exp(-t / 0.35) * Math.sin(w + 0.9 * depth * Math.exp(-t / 0.16) * Math.sin(w * tineRatio));
      }
      return out;
    });
  }

  function organ({ f, n, bright, rng }) {
    const out = new Float32Array(n), bars = [[0.5, 0.8], [1, 1], [1.5, 0.55], [2, 0.65], [3, 0.3 + bright * 0.3], [4, bright * 0.6], [6, bright * 0.3], [8, bright * 0.35]].filter(([r]) => r * f < 9000);
    for (const [ratio, amp] of bars) {
      const step = (TAU * f * ratio) / SR, phase = rng() * TAU;
      for (let i = 0; i < n; i++) out[i] += amp * Math.sin(step * i + phase);
    }
    for (let i = 0; i < n; i++) out[i] = out[i] * (1 - Math.exp(-i / SR / 0.003)) + (rng() * 2 - 1) * 0.9 * Math.exp(-i / SR / 0.003) * bright;
    return [out, out];
  }

  function saw(out, f, amp, phase) {
    const step = f / SR;
    for (let i = 0; i < out.length; i++) {
      let y = 2 * phase - 1;
      if (phase < step) { const x = phase / step; y -= x + x - x * x - 1; } else if (phase > 1 - step) { const x = (phase - 1) / step; y -= x * x + x + x + 1; }
      out[i] += y * amp;
      phase += step;
      if (phase >= 1) phase -= 1;
    }
  }

  // Resonant lowpass whose cutoff moves over time.
  function sweep(x, cutoff, damping) {
    let low = 0, band = 0, g = 0;
    for (let i = 0; i < x.length; i++) {
      if ((i & 15) === 0) g = Math.tan((Math.PI * clamp(cutoff(i / SR), 30, 15000)) / SR);
      const high = (x[i] - (damping + g) * band - low) / (1 + g * (g + damping)), b = g * high + band, l = g * b + low;
      band = g * high + b; low = g * b + l;
      x[i] = l;
    }
    return x;
  }

  const unison = (cents) => ({ f, n, rng }) => [0, 1].map(() => {
    const out = new Float32Array(n);
    for (const c of cents) saw(out, f * 2 ** ((c + rng() * 2) / 1200), 1, rng());
    return out;
  });
  const STRING_SAWS = unison([-11, -5, 1, 6, 12]), BRASS_SAWS = unison([-7, 0, 6]);

  function strings(note) {
    const open = (900 + 1900 * note.v) * 2 ** ((note.bright - 0.5) * 2.5) + note.f;
    return STRING_SAWS(note).map((x) => { sweep(x, () => open, 1.3); filter(x, 'high', 140); for (let i = 0; i < x.length; i++) x[i] *= 1 - Math.exp(-i / SR / 0.09); return x; });
  }

  function brass(note) {
    const top = (900 + 3600 * note.v) * 2 ** ((note.bright - 0.5) * 2.5) + note.f, hold = 0.45 + 0.4 * note.ring;
    return BRASS_SAWS(note).map((x) => { sweep(x, (t) => note.f + top * (1 - Math.exp(-t / 0.022)) * (hold + (1 - hold) * Math.exp(-t / 0.25)), 1.1); for (let i = 0; i < x.length; i++) x[i] *= 1 - Math.exp(-i / SR / 0.008); return x; });
  }

  function synthBass({ f, v, n, bright, ring, rng }) {
    const x = new Float32Array(n);
    saw(x, f, 0.7, 0.2); saw(x, f * 2 ** (7 / 1200), 0.5, rng());
    for (let i = 0; i < n; i++) x[i] += 0.8 * Math.sin((TAU * f * i) / SR);
    sweep(x, (t) => 110 + f + (500 + 2600 * v) * 2 ** ((bright - 0.5) * 3) * Math.exp(-t / (0.09 + 0.3 * ring)), 0.7);
    for (let i = 0; i < n; i++) x[i] *= 1 - Math.exp(-i / SR / 0.002);
    return [x, x];
  }

  const WAVE = 2048, SINE = Float64Array.from({ length: WAVE }, (_, i) => Math.sin((TAU * i) / WAVE)), waves = new Map();

  // One period of a saw that stops at 16 kHz. Overtones above half the sample rate would come back as wrong notes.
  function sawWave(f) {
    const top = clamp(Math.floor(16000 / f), 1, 500);
    let wave = waves.get(top);
    if (!wave) {
      wave = new Float32Array(WAVE + 1);
      for (let k = 1; k <= top; k++) for (let i = 0; i <= WAVE; i++) wave[i] += (0.6 / k) * SINE[(k * i) & (WAVE - 1)];
      waves.set(top, wave);
    }
    return wave;
  }

  // Each voice is [cents, left, right, octave]. `bend` moves the pitch in cents; `width` turns the saws into pulses of that width.
  function voices({ f, n, rng }, list, { bend, width } = {}) {
    const L = new Float32Array(n), R = new Float32Array(n);
    for (const [cents, l, r, ratio = 1] of list) {
      const fv = f * ratio * 2 ** (cents / 1200), wave = sawWave(fv), read = (p) => { const k = Math.floor(p), x = p - k; return wave[k] * (1 - x) + wave[k + 1] * x; };
      let at = rng() * WAVE, step = (fv / SR) * WAVE, apart = 0;
      for (let i = 0; i < n; i++) {
        if ((i & 31) === 0) { if (bend) step = (fv / SR) * WAVE * 2 ** (bend(i / SR) / 1200); if (width) apart = width(i / SR) * WAVE; }
        const y = width ? read(at) - read((at + apart) % WAVE) : read(at);
        L[i] += y * l; R[i] += y * r;
        at += step;
        while (at >= WAVE) at -= WAVE;
      }
    }
    return [L, R];
  }

  const shaped = (channels, level) => { for (const x of channels) for (let i = 0; i < x.length; i++) x[i] *= level(i / SR); return channels; };
  const vibrato = (cents) => (t) => clamp((t - 0.25) / 0.4, 0, 1) * cents * Math.sin(TAU * 5.3 * t);
  // Falls from full level to the part that keeps sounding.
  const settle = (keep, seconds) => (t) => keep + (1 - keep) * Math.exp(-t / seconds);

  function sawLead(note) {
    const open = (1500 + 4500 * note.v) * 2 ** ((note.bright - 0.5) * 3), fall = settle(0.45, 0.22), level = settle(0.35 + 0.6 * note.ring, 0.5);
    const out = voices(note, [[0, 0.9, 0.9], [-9, 0.9, 0.3], [8, 0.3, 0.9]], { bend: vibrato(9) });
    for (const x of out) { sweep(x, (t) => note.f * 1.5 + open * fall(t), 0.8); filter(x, 'high', note.f * 0.6); }
    return shaped(out, (t) => (1 - Math.exp(-t / 0.004)) * level(t));
  }

  function squareLead(note) {
    const open = (1300 + 3600 * note.v) * 2 ** ((note.bright - 0.5) * 3), fall = settle(0.55, 0.15), level = settle(0.35 + 0.6 * note.ring, 0.4);
    const out = voices(note, [[-3, 1, 0.45], [4, 0.45, 1]], { bend: vibrato(7), width: (t) => 0.44 + 0.06 * Math.cos(TAU * 0.6 * t) });
    for (const x of out) sweep(x, (t) => note.f * 1.5 + open * fall(t), 1);
    return shaped(out, (t) => (1 - Math.exp(-t / 0.003)) * level(t));
  }

  // Seven saws side by side, the outer ones further apart in pitch and in stereo.
  function supersaw(note) {
    const open = (3000 + 6500 * note.v) * 2 ** ((note.bright - 0.5) * 3), fall = settle(0.6, 0.3), level = settle(0.3 + 0.65 * note.ring, 0.6);
    const out = voices(note, [[0, 0.8, 0.8], [-4, 0.75, 0.45], [4, 0.45, 0.75], [-12, 0.3, 0.8], [12, 0.8, 0.3], [-21, 0.75, 0.15], [20, 0.15, 0.75]]);
    for (const x of out) { filter(x, 'high', note.f * 0.8); sweep(x, (t) => note.f * 2 + open * fall(t), 1.2); }
    return shaped(out, (t) => (1 - Math.exp(-t / 0.006)) * level(t));
  }

  function warmPad(note) {
    const open = (850 + 1100 * note.v) * 2 ** ((note.bright - 0.5) * 3), level = settle(0.5 + 0.5 * note.ring, 1.5);
    const out = voices(note, [[-13, 1, 0.3], [-5, 0.35, 0.9], [6, 0.9, 0.35], [12, 0.3, 1], [2, 0.5, 0.5, 0.5]]);
    // The filter drifts differently left and right, so a held chord keeps moving.
    out.forEach((x, side) => { sweep(x, (t) => note.f * 1.2 + open * (1 - 0.5 * Math.exp(-t / 0.7)) * (1 + 0.3 * Math.sin(TAU * 0.21 * t + side * 1.9)), 1.2); filter(x, 'high', 60); });
    return shaped(out, (t) => (1 - Math.exp(-t / 0.16)) * level(t));
  }

  function synthPluck(note) {
    const open = (2000 + 5500 * note.v) * 2 ** ((note.bright - 0.5) * 3), close = 0.12 * 2 ** ((note.ring - 0.5) * 2.5), long = 0.55 * 2 ** ((note.ring - 0.5) * 2.5);
    const out = voices(note, [[-4, 0.9, 0.6], [4, 0.6, 0.9], [1, 0.3, 0.3, 2]]);
    for (const x of out) sweep(x, (t) => note.f * 1.1 + open * Math.exp(-t / close), 0.6);
    return shaped(out, (t) => (1 - Math.exp(-t / 0.003)) * Math.exp(-t / long));
  }

  // The overtones of a struck bar: not whole multiples of the note, and the high ones fade first.
  const BELL = [[1, 1, 1], [2, 0.5, 0.75], [3, 0.22, 0.6], [4.2, 0.4, 0.42], [5.43, 0.24, 0.3], [6.8, 0.2, 0.2], [8.6, 0.13, 0.13], [11.2, 0.1, 0.07]];
  function synthBell({ f, pitch, v, n, bright, ring, rng }) {
    const L = new Float32Array(n), R = new Float32Array(n), long = 2.4 * Math.exp(-(pitch - 60) * 0.018) * 2 ** ((ring - 0.5) * 2);
    for (const [ratio, amp, last] of BELL) {
      if (ratio * f > 16000) break;
      const loud = amp * ratio ** ((bright - 0.5) * 2 + (v - 0.8) * 0.8), slow = long * last;
      for (const [cents, l, r] of [[-1.6, 1, 0.5], [1.6, 0.5, 1]]) addPartial([L, R], [l, r], ratio * f * 2 ** (cents / 1200), loud, rng() * TAU, slow * 0.25, slow, 0.7);
    }
    return shaped([L, R], (t) => 1 - Math.exp(-t / 0.001));
  }

  // A long sine that drops into its note like a kick drum. Bending it adds the overtones that small speakers need.
  function bass808({ f, v, n, bright, ring }) {
    const x = new Float32Array(n), gain = (0.9 + 2 * v) * 2 ** ((bright - 0.5) * 3), long = 1.1 * 2 ** ((ring - 0.5) * 2.4), full = Math.tanh(gain);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      x[i] = (Math.tanh(gain * Math.sin(phase)) / full) * (1 - Math.exp(-t / 0.0015)) * Math.exp(-t / long);
      phase += (TAU * (f + 170 * Math.exp(-t / 0.018))) / SR;
    }
    filter(x, 'low', 3500 + f * 2);
    return [x, x];
  }

  // Detuned saws beat against each other above a steady, centered sine.
  function reese(note) {
    const { f, v, bright, ring } = note, open = (320 + 1100 * v) * 2 ** ((bright - 0.5) * 3), level = settle(0.4 + 0.6 * ring, 0.6);
    const out = voices(note, [[-17, 1, 0.3], [16, 0.3, 1], [3, 0.6, 0.6]]);
    for (const x of out) {
      filter(x, 'high', f * 1.2); sweep(x, (t) => f * 1.5 + open * (1 + 0.45 * Math.sin(TAU * 0.4 * t + 0.6)), 0.75);
      for (let i = 0; i < x.length; i++) x[i] += 0.95 * Math.sin((TAU * f * i) / SR);
    }
    return shaped(out, (t) => (1 - Math.exp(-t / 0.004)) * level(t));
  }

  const bent = (channels, gain) => { for (const x of channels) for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * gain); return channels; };

  // A wall of saws: nine around the note, two an octave below for weight and one above, pushed into each other.
  function megaSaw(note) {
    const open = (4500 + 7500 * note.v) * 2 ** ((note.bright - 0.5) * 3), fall = settle(0.7, 0.35), level = settle(0.35 + 0.6 * note.ring, 0.7);
    const out = voices(note, [[0, 0.8, 0.8], [-7, 0.85, 0.4], [7, 0.4, 0.85], [-15, 0.35, 0.85], [15, 0.85, 0.35], [-25, 0.8, 0.15], [25, 0.15, 0.8], [-6, 0.7, 0.4, 0.5], [6, 0.4, 0.7, 0.5], [4, 0.3, 0.3, 2]]);
    for (const x of out) { filter(x, 'high', note.f * 0.45); sweep(x, (t) => note.f * 2 + open * fall(t), 1.1); }
    return shaped(bent(out, 0.55), (t) => (1 - Math.exp(-t / 0.004)) * level(t));
  }

  // The rave sound of the early nineties: pulses and saws that dive up into the note.
  function hoover(note) {
    const open = (2600 + 5000 * note.v) * 2 ** ((note.bright - 0.5) * 3), level = settle(0.45 + 0.5 * note.ring, 0.6), bend = (t) => -900 * Math.exp(-t / 0.03) + 6 * Math.sin(TAU * 5 * t);
    const pulses = voices(note, [[-14, 0.9, 0.3], [14, 0.3, 0.9], [0, 0.7, 0.7, 0.5]], { bend, width: (t) => 0.3 + 0.18 * Math.sin(TAU * 1.3 * t) }), saws = voices(note, [[-24, 0.7, 0.2], [24, 0.2, 0.7], [3, 0.6, 0.6]], { bend });
    pulses.forEach((x, side) => { for (let i = 0; i < x.length; i++) x[i] += saws[side][i]; sweep(x, () => note.f * 2 + open, 0.9); });
    return shaped(bent(pulses, 0.6), (t) => (1 - Math.exp(-t / 0.006)) * level(t));
  }

  // Saws driven hard, with a nasal peak and a short pitch drop at the start.
  function hardLead(note) {
    const open = (3500 + 6000 * note.v) * 2 ** ((note.bright - 0.5) * 3), level = settle(0.4 + 0.55 * note.ring, 0.5);
    const out = voices(note, [[0, 1, 1], [-11, 0.9, 0.35], [11, 0.35, 0.9], [0, 0.35, 0.35, 2]], { bend: (t) => 350 * Math.exp(-t / 0.015) + vibrato(8)(t) });
    for (const x of out) { filter(x, 'peak', 1700, 1.2, 9); bent([x], 1.8); filter(x, 'high', note.f * 0.7); sweep(x, () => note.f * 2 + open, 1.1); }
    return shaped(out, (t) => (1 - Math.exp(-t / 0.003)) * level(t));
  }

  // One saw through a filter close to whistling, which snaps shut after every note.
  function acid(note) {
    const open = (900 + 3800 * note.v ** 1.5) * 2 ** ((note.bright - 0.5) * 3), close = 0.13 * 2 ** ((note.ring - 0.5) * 3), level = settle(0.55, 0.4);
    const out = voices(note, [[0, 1, 1]]);
    for (const x of out) { sweep(x, (t) => note.f * 1.6 + open * Math.exp(-t / close), 0.22); bent([x], 1.3); filter(x, 'high', 35); }
    return shaped(out, (t) => (1 - Math.exp(-t / 0.003)) * level(t));
  }

  // A second saw restarts with every period of the note. Its pitch falls, so the tone color tears while the note stays.
  // It fades out before and in after each restart, because a jump would add wrong notes.
  function syncLead(note) {
    const { f, n, v, bright, ring } = note, level = settle(0.4 + 0.55 * ring, 0.5), ratio = (t) => 1.5 + (1.5 + 3 * v) * 2 ** ((bright - 0.5) * 1.5) * (0.3 + 0.7 * Math.exp(-t / 0.35));
    const out = [-5, 5].map((cents) => {
      const x = new Float32Array(n), step = (f * 2 ** (cents / 1200)) / SR, wave = sawWave(f * ratio(0) * 2);
      let phase = 0, r = ratio(0);
      for (let i = 0; i < n; i++) {
        if ((i & 31) === 0) r = ratio(i / SR);
        const at = ((phase * r) % 1) * WAVE, k = Math.floor(at), part = at - k;
        x[i] = (wave[k] * (1 - part) + wave[k + 1] * part) * (1 - phase) ** 2 * (1 + 2 * phase) * (phase < 0.12 ? 0.5 - 0.5 * Math.cos((Math.PI * phase) / 0.12) : 1);
        phase += step;
        if (phase >= 1) phase -= 1;
      }
      return filter(filter(x, 'low', 11000), 'high', f * 0.5);
    });
    return shaped(out, (t) => (1 - Math.exp(-t / 0.003)) * level(t));
  }

  // The thin pulse of old game consoles, straight from the chip without a filter.
  function chip(note) {
    const level = settle(0.3 + 0.6 * note.ring, 0.25), out = voices(note, [[0, 1, 1]], { bend: vibrato(12), width: () => 0.125 + 0.25 * (1 - note.bright) });
    return shaped(out, (t) => (1 - Math.exp(-t / 0.001)) * level(t));
  }

  // Two oscillators and a filter that opens like a brass section: the stadium keyboards of the eighties.
  function polySynth(note) {
    const open = (2200 + 5200 * note.v) * 2 ** ((note.bright - 0.5) * 3), level = settle(0.55 + 0.4 * note.ring, 0.5);
    const out = voices(note, [[-7, 1, 0.45], [7, 0.45, 1], [0, 0.35, 0.35, 0.5]]);
    for (const x of out) { sweep(x, (t) => note.f * 1.5 + open * (1 - Math.exp(-t / 0.012)) * (0.5 + 0.5 * Math.exp(-t / 0.35)), 0.9); filter(x, 'high', note.f * 0.4); }
    return shaped(out, (t) => (1 - Math.exp(-t / 0.005)) * level(t));
  }

  // Saws through the resonances of a mouth singing "ah".
  const VOWEL = [[730, 1, 5], [1090, 0.6, 6], [2500, 0.3, 8], [3400, 0.18, 8]];
  function choir(note) {
    const { n, bright, ring, rng } = note, level = settle(0.6 + 0.4 * ring, 1.5), saws = voices(note, [[-12, 1, 0.3], [-4, 0.5, 0.9], [5, 0.9, 0.5], [13, 0.3, 1]], { bend: vibrato(11) });
    const out = saws.map((x) => {
      const sum = filter(x.slice(), 'low', 420);
      for (let i = 0; i < n; i++) x[i] += (rng() * 2 - 1) * 0.12;
      for (const [center, amp, q] of VOWEL) {
        const band = filter(filter(x.slice(), 'high', center * 0.92, q * 0.35), 'low', center * 1.08, q * 0.35), gain = amp * (center / 730) ** ((bright - 0.5) * 2);
        for (let i = 0; i < n; i++) sum[i] += band[i] * gain;
      }
      return filter(sum, 'high', 90);
    });
    return shaped(out, (t) => (1 - Math.exp(-t / 0.13)) * level(t));
  }

  function darkPad(note) {
    const open = (380 + 700 * note.v) * 2 ** ((note.bright - 0.5) * 3), level = settle(0.6 + 0.4 * note.ring, 2);
    const out = voices(note, [[-11, 1, 0.25], [11, 0.25, 1], [-4, 0.6, 0.5, 0.5], [5, 0.5, 0.6, 0.5]]);
    out.forEach((x, side) => { sweep(x, (t) => note.f + open * (1 + 0.55 * Math.sin(TAU * 0.13 * t + side * 2.4)), 0.6); filter(x, 'high', 40); });
    return shaped(bent(out, 0.4), (t) => (1 - Math.exp(-t / 0.2)) * level(t));
  }

  // The wooden body of the instrument: fixed peaks and dips. Vibrato moves the overtones through them, which makes the tone shimmer.
  const VIOLIN = [[280, 4, 5], [465, 6, 6], [550, 6, 5], [820, 4, -5], [1150, 5, 4], [1600, 3, -5], [2700, 1.3, 7], [6500, 1.5, -8]];
  const CELLO = [[105, 4, 4], [190, 5, 5], [230, 5, 3], [420, 3, 4], [700, 3, -4], [1250, 1.5, 4], [2200, 1.5, 3], [5000, 1.2, -9]];
  const resonate = (x, body) => { for (const [f, q, db] of body) filter(x, 'peak', f, q, db); return x; };
  const SOLO = [[0, 1, 0.85]], DESKS = [[-7, 1, 0.25], [5, 0.85, 0.45], [-2, 0.65, 0.65], [2, 0.65, 0.65], [-5, 0.45, 0.85], [8, 0.25, 1]];

  // Bowed strings. Each player [cents, left, right] has an own vibrato and starts a moment apart from the others.
  // onset: seconds until the bow has caught the string. stroke: loudness of one player over time.
  function bowed(note, players, { body, onset, vibrato: depth, scratch, stroke }) {
    const { f, n, v, bright, rng } = note, L = new Float32Array(n), R = new Float32Array(n), BLOCK = 32;
    // Loudness changes slowly, so it is worked out once per block and drawn as a line in between.
    const fade = (level, act) => {
      let from = 0;
      for (let i = 0; i < n; i += BLOCK) {
        const to = level((i + BLOCK) / SR), step = (to - from) / BLOCK, end = Math.min(n, i + BLOCK);
        for (let k = i; k < end; k++) act(k, from + step * (k - i));
        from = to;
      }
    };
    const strokes = players.map(([cents, l, r]) => {
      const speed = 5.1 + rng() * 0.9, wide = depth * (0.8 + rng() * 0.4), turn = rng() * TAU, late = players.length > 1 ? rng() * 0.025 : 0, level = stroke(note);
      const bend = (t) => -1.6 * depth * Math.exp(-t / 0.03) + 2.5 * Math.sin(TAU * 0.7 * t + turn) + wide * clamp((t - 0.15) / 0.45, 0, 1) * Math.sin(TAU * speed * t + turn);
      const [x, y] = voices(note, [[cents, l, r]], { bend }), loud = (t) => (t < late ? 0 : (1 - Math.exp((late - t) / onset)) * level(t - late));
      fade(loud, (i, g) => { L[i] += x[i] * g; R[i] += y[i] * g; });
      return loud;
    });
    fade((t) => strokes[0](t) * scratch * Math.sqrt(players.length) * (0.3 + 2 * Math.exp(-t / 0.04)), (i, g) => { const hiss = (rng() * 2 - 1) * g; L[i] += hiss; R[i] += hiss; });
    const open = (2400 + 5200 * v) * 2 ** ((bright - 0.5) * 3) + f;
    for (const x of [L, R]) { filter(x, 'high', Math.max(45, f * 0.7)); sweep(x, () => open, 1.3); resonate(x, body); }
    return [L, R];
  }

  // The bow leans into the note a little after it has started.
  const longBow = ({ ring }) => (t) => (1 - 0.25 * Math.exp(-t / 0.3)) * (0.65 + 0.35 * ring + 0.35 * (1 - ring) * Math.exp(-t / 0.7));
  const shortBow = ({ ring }) => (t) => Math.exp(-t / (0.13 * 2 ** ((ring - 0.5) * 2.5)));
  const shaking = ({ rng, ring }) => { const speed = 11.5 + rng() * 2.5, turn = rng() * Math.PI, deep = 0.45 + 0.4 * ring; return (t) => 1 - deep + deep * Math.abs(Math.sin(Math.PI * speed * t + turn)); };
  const bodyFor = (pitch) => (pitch < 55 ? CELLO : VIOLIN);

  const violin = (note) => bowed(note, SOLO, { body: VIOLIN, onset: 0.035, vibrato: 17, scratch: 0.05, stroke: longBow });
  const cello = (note) => bowed(note, SOLO, { body: CELLO, onset: 0.04, vibrato: 13, scratch: 0.05, stroke: longBow });
  const violins = (note) => bowed(note, DESKS, { body: VIOLIN, onset: 0.06, vibrato: 14, scratch: 0.05, stroke: longBow });
  const orchestra = (note) => bowed(note, DESKS, { body: bodyFor(note.pitch), onset: 0.09, vibrato: 12, scratch: 0.04, stroke: longBow });
  const spiccato = (note) => bowed(note, DESKS, { body: bodyFor(note.pitch), onset: 0.008, vibrato: 0, scratch: 0.14, stroke: shortBow });
  const tremolo = (note) => bowed(note, DESKS, { body: bodyFor(note.pitch), onset: 0.05, vibrato: 5, scratch: 0.1, stroke: shaking });

  // Driven saws above a steady, centered sine, so the low end stays solid.
  function sawBass(note) {
    const { f, v, bright, ring } = note, open = (900 + 3800 * v) * 2 ** ((bright - 0.5) * 3), fall = settle(0.45, 0.2), level = settle(0.45 + 0.5 * ring, 0.5);
    const out = voices(note, [[-13, 1, 0.35], [13, 0.35, 1], [0, 0.7, 0.7], [5, 0.3, 0.3, 2]]);
    for (const x of out) {
      bent([x], 1.1); filter(x, 'high', f * 1.1); sweep(x, (t) => f * 2 + open * fall(t), 0.8);
      for (let i = 0; i < x.length; i++) x[i] += 0.8 * Math.sin((TAU * f * i) / SR);
    }
    return shaped(out, (t) => (1 - Math.exp(-t / 0.003)) * level(t));
  }

  // A sine bent by itself. How strongly keeps rising and falling, which makes it talk.
  function growl({ f, v, n, bright, ring }) {
    const depth = (1.5 + 3.5 * v) * 2 ** ((bright - 0.5) * 2), x = new Float32Array(n), step = (TAU * f) / SR;
    for (let i = 0; i < n; i++) {
      const t = i / SR, open = 0.5 - 0.5 * Math.cos(TAU * 4 * t + 0.9), w = step * i;
      x[i] = Math.sin(w + depth * open * Math.sin(w * 2) + 0.4 * depth * open * Math.sin(w * 3)) + 0.5 * Math.sin(w);
    }
    sweep(x, (t) => f * 3 + (500 + 2600 * (0.5 - 0.5 * Math.cos(TAU * 4 * t + 0.4))) * 2 ** ((bright - 0.5) * 2), 0.5);
    const level = settle(0.45 + 0.5 * ring, 0.6);
    return shaped([bent([x], 1.4)[0], x.slice()], (t) => (1 - Math.exp(-t / 0.004)) * level(t));
  }

  function subBass({ f, n, bright, ring }) {
    const x = new Float32Array(n), long = 1.6 * 2 ** ((ring - 0.5) * 2.4), step = (TAU * f) / SR;
    for (let i = 0; i < n; i++) { const t = i / SR; x[i] = (Math.sin(step * i) + 0.35 * bright * Math.sin(2 * step * i) + 0.2 * bright * Math.sin(3 * step * i)) * (1 - Math.exp(-t / 0.006)) * Math.exp(-t / long); }
    return [x, x];
  }

  // A plucked string as a delay loop: every trip loses a little level and, faster, its high frequencies.
  function pluck({ f, v, n, bright, ring, mute, rng }, s) {
    const period = SR / f, t60 = (mute ? s.muted : s.sustain * (110 / f) ** 0.45) * 2 ** ((ring - 0.5) * 2), t4k = (mute ? 0.05 : s.shine) * 2 ** ((bright - 0.5) * 2.4);
    const lost = (1 - 10 ** ((-6 * period) / SR / Math.min(t4k, t60))) / (2 * (1 - Math.cos((TAU * 4000) / SR)));
    const smooth = lost >= 0.25 ? 0.5 : (1 - Math.sqrt(1 - 4 * lost)) / 2, keep = 10 ** ((-3 * period) / SR / t60);
    let whole = Math.floor(period - smooth), part = period - smooth - whole;
    if (part < 0.3) { part += 1; whole--; }
    const allpass = (1 - part) / (1 + part), line = new Float64Array(whole), size = Math.round(period);
    const hit = new Float32Array(size), width = Math.max(1, s.width * SR * (1.4 - 0.7 * v));
    for (let i = 0; i < size; i++) hit[i] = Math.exp(-i / width) + s.noise * (rng() * 2 - 1) * Math.exp(-i / (size * 0.5));
    const at = Math.max(1, Math.round(size * s.place)), burst = hit.map((y, i) => y - 0.9 * hit[(i - at + size) % size]);
    const middle = burst.reduce((a, b) => a + b, 0) / size;
    for (let i = 0; i < size; i++) burst[i] -= middle;
    filter(burst, 'low', (s.open + 3500 * v * v) * 2 ** ((bright - 0.5) * 2) * (mute ? 0.55 : 1));
    const out = new Float32Array(n);
    let k = 0, last = 0, apIn = 0, apOut = 0;
    for (let i = 0; i < n; i++) {
      const y = line[k] + (i < size ? burst[i] : 0);
      const damped = keep * ((1 - smooth) * y + smooth * last);
      last = y;
      apOut = allpass * (damped - apOut) + apIn; apIn = damped;
      line[k] = apOut;
      if (++k === whole) k = 0;
      out[i] = y;
    }
    return out;
  }

  const both = (x) => [x, x];
  const guitar = (settings, body) => (note) => both(body(pluck(note, settings), note));
  const STEEL = { sustain: 5, shine: 0.75, muted: 0.09, width: 0.00009, noise: 0.35, place: 0.16, open: 2600 };
  const NYLON = { sustain: 3.2, shine: 0.22, muted: 0.09, width: 0.00025, noise: 0.18, place: 0.24, open: 1500 };
  const BACHATA = { sustain: 2.6, shine: 0.5, muted: 0.08, width: 0.00008, noise: 0.25, place: 0.1, open: 3200 };
  const CLEAN = { sustain: 6, shine: 0.6, muted: 0.1, width: 0.00012, noise: 0.15, place: 0.13, open: 2400 };
  const ROCK = { sustain: 9, shine: 0.5, muted: 0.22, width: 0.00015, noise: 0.12, place: 0.12, open: 2200 };
  const FINGER = { sustain: 5, shine: 0.16, muted: 0.09, width: 0.0006, noise: 0.05, place: 0.2, open: 700 };
  const PICK = { sustain: 5, shine: 0.35, muted: 0.09, width: 0.0002, noise: 0.15, place: 0.12, open: 1600 };
  const SLAP = { sustain: 4.5, shine: 0.6, muted: 0.06, width: 0.00008, noise: 0.3, place: 0.08, open: 3200 };
  const PIZZICATO = { sustain: 1.5, shine: 0.14, muted: 0.08, width: 0.0003, noise: 0.15, place: 0.22, open: 1500 };
  const wood = (x) => filter(filter(filter(filter(x, 'peak', 108, 2.2, 6), 'peak', 205, 2.4, 5), 'peak', 420, 1.6, 2), 'high', 75);
  const lowEnd = (x) => filter(filter(x, 'high', 32), 'peak', 90, 0.8, 4);

  // Three players pluck the same note almost together.
  function pizzicato(note) {
    const L = new Float32Array(note.n), R = new Float32Array(note.n);
    for (const [cents, l, r] of [[-4, 1, 0.35], [0, 0.7, 0.7], [4, 0.35, 1]]) {
      const x = pluck({ ...note, f: note.f * 2 ** (cents / 1200) }, PIZZICATO), late = Math.round(note.rng() * 0.012 * SR);
      for (let i = late; i < note.n; i++) { L[i] += x[i - late] * l; R[i] += x[i - late] * r; }
    }
    return [L, R].map((x) => filter(resonate(x, bodyFor(note.pitch)), 'high', 90));
  }

  function slap(note) {
    const x = lowEnd(pluck(note, SLAP)), m = Math.min(x.length, Math.round(0.03 * SR)), click = new Float32Array(m), top = Math.max(...x.subarray(0, 2000).map(Math.abs));
    for (let i = 0; i < m; i++) click[i] = (note.rng() * 2 - 1) * Math.exp(-i / SR / 0.004);
    filter(filter(click, 'high', 1500), 'low', 6000);
    for (let i = 0; i < m; i++) x[i] += click[i] * top * 0.7 * note.v;
    return both(filter(filter(x, 'peak', 500, 0.9, -6), 'peak', 3200, 0.9, 5));
  }

  // release: how fast a note stops. level: loudness in the mix. late: seconds until a slow note is at its strongest. centered: removes the offset that Drive adds to lopsided waves. amp: which amplifier the loop runs through.
  const SOUNDS = {
    piano: { play: piano, release: 0.09, level: 0.095 }, epiano: { play: epiano, release: 0.11, level: 0.105 }, organ: { play: organ, release: 0.012, level: 0.13, sustained: true, leslie: true },
    strings: { play: strings, release: 0.22, level: 0.075, sustained: true }, brass: { play: brass, release: 0.07, level: 0.12, sustained: true },
    steel: { play: guitar(STEEL, (x) => filter(wood(x), 'peak', 5000, 0.8, 3)), release: 0.06, level: 0.09 },
    nylon: { play: guitar(NYLON, wood), release: 0.07, level: 0.14 },
    bachata: { play: guitar(BACHATA, (x) => filter(filter(filter(x, 'high', 150), 'peak', 2600, 0.8, 5), 'peak', 240, 1.2, 2)), release: 0.045, level: 0.105 },
    clean: { play: guitar(CLEAN, (x) => filter(filter(filter(x, 'high', 100), 'peak', 2200, 0.8, 4), 'low', 5200)), release: 0.03, level: 0.13 },
    rock: { play: guitar(ROCK, (x) => filter(filter(x, 'high', 90), 'low', 5000)), release: 0.02, level: 0.2, amp: 'rock' },
    finger: { play: guitar(FINGER, lowEnd), release: 0.035, level: 0.19 }, pick: { play: guitar(PICK, (x) => filter(lowEnd(x), 'peak', 1500, 0.8, 4)), release: 0.03, level: 0.18 },
    violin: { play: violin, release: 0.08, level: 0.08, sustained: true, late: 0.1 }, violins: { play: violins, release: 0.13, level: 0.077, sustained: true, late: 0.15 }, orchestra: { play: orchestra, release: 0.18, level: 0.068, sustained: true, late: 0.2 },
    spiccato: { play: spiccato, release: 0.06, level: 0.07, sustained: true }, pizzicato: { play: pizzicato, release: 0.12, level: 0.068 }, tremolo: { play: tremolo, release: 0.15, level: 0.071, sustained: true, late: 0.1 }, cello: { play: cello, release: 0.09, level: 0.078, sustained: true, late: 0.1 },
    slap: { play: slap, release: 0.02, level: 0.18 }, synth: { play: synthBass, release: 0.02, level: 0.17, sustained: true },
    bass808: { play: bass808, release: 0.05, level: 0.19, sustained: true }, reese: { play: reese, release: 0.04, level: 0.17, sustained: true, centered: true },
    sawLead: { play: sawLead, release: 0.07, level: 0.085, sustained: true, centered: true }, squareLead: { play: squareLead, release: 0.06, level: 0.09, sustained: true }, supersaw: { play: supersaw, release: 0.12, level: 0.087, sustained: true },
    megaSaw: { play: megaSaw, release: 0.09, level: 0.087, sustained: true }, hoover: { play: hoover, release: 0.09, level: 0.087, sustained: true, centered: true }, hardLead: { play: hardLead, release: 0.06, level: 0.07, sustained: true, centered: true },
    acid: { play: acid, release: 0.03, level: 0.077, sustained: true, centered: true }, syncLead: { play: syncLead, release: 0.06, level: 0.074, sustained: true, centered: true }, chip: { play: chip, release: 0.02, level: 0.08, sustained: true, centered: true },
    polySynth: { play: polySynth, release: 0.11, level: 0.083, sustained: true }, choir: { play: choir, release: 0.35, level: 0.089, sustained: true, late: 0.25 }, darkPad: { play: darkPad, release: 0.5, level: 0.086, sustained: true, late: 0.3 },
    sawBass: { play: sawBass, release: 0.03, level: 0.17, sustained: true, centered: true }, growl: { play: growl, release: 0.03, level: 0.17, sustained: true, centered: true }, subBass: { play: subBass, release: 0.05, level: 0.165, sustained: true },
    warmPad: { play: warmPad, release: 0.4, level: 0.089, sustained: true, late: 0.25 }, synthPluck: { play: synthPluck, release: 0.12, level: 0.105, sustained: true }, synthBell: { play: synthBell, release: 0.3, level: 0.1, sustained: true },
  };

  const cache = new Map();

  function noteSound(id, pitch, layer, mute, take, tone, seconds) {
    const key = [id, pitch, layer, mute, take, tone.brightness, tone.ring].join('/');
    let found = cache.get(key);
    if (found) cache.delete(key);
    if (!found || found.seconds < seconds) {
      const length = [0.5, 1, 2, 4, 8, 16].find((s) => s >= seconds) ?? seconds;
      const seed = [...key].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261), rng = random(seed);
      const f = hz(pitch) * 2 ** (((rng() - 0.5) * (SOUNDS[id].sustained ? 0 : 3)) / 1200);
      const channels = SOUNDS[id].play({ f, pitch, v: layer / 5, n: Math.round(length * SR), bright: tone.brightness, ring: tone.ring, mute, rng });
      // Even loudness over the keyboard: measured while the note is at its strongest.
      const from = Math.round((SOUNDS[id].late ?? 0) * SR), window = Math.min(channels[0].length - from, Math.round(0.25 * SR));
      let energy = 0;
      for (let i = from; i < from + window; i++) energy += channels[0][i] ** 2;
      found = { seconds: length, channels, gain: 1 / Math.sqrt(energy / window) * (mute ? 0.6 : 1) };
    }
    cache.set(key, found);
    if (cache.size > NOTE_CACHE) cache.delete(cache.keys().next().value);
    return found;
  }

  // Twice the sample rate while distorting, so the added overtones do not fold back as wrong notes.
  function rockAmp(x, drive) {
    const gain = 5 * 14 ** drive, y = new Float32Array(x.length * 2), rate = SR * 2;
    filter(x, 'high', 140); filter(x, 'peak', 800, 0.7, 4);
    for (let i = 0; i < x.length; i++) { y[2 * i] = x[i]; y[2 * i + 1] = (x[i] + (x[i + 1] ?? 0)) / 2; }
    for (let i = 0; i < y.length; i++) y[i] = Math.tanh(y[i] * gain + 0.12) - 0.119;
    filter(y, 'high', 60, 0.707, 0, rate);
    for (let i = 0; i < y.length; i++) y[i] = Math.tanh(y[i] * (1.2 + drive * 1.8));
    filter(y, 'low', 4700, 0.9, 0, rate); filter(y, 'low', 5600, 0.7, 0, rate); filter(y, 'peak', 2600, 1, 4, rate); filter(y, 'peak', 420, 0.9, -4, rate); filter(y, 'peak', 115, 1.1, 4, rate); filter(y, 'high', 75, 0.707, 0, rate);
    for (let i = 0; i < x.length; i++) x[i] = y[2 * i] * 0.15;
  }

  function warm(x, drive) {
    const gain = 1 + drive * 5, level = 1 / gain ** 0.75;
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * gain) * level;
  }

  function chorus([L, R], amount, leslie) {
    const line = new Float32Array(2048), rate = leslie ? 5.8 : 0.7, depth = (leslie ? 0.0005 : 0.0028) * SR, base = 0.009 * SR, wet = leslie ? amount * 0.9 : amount * 0.75, dry = 1 - wet * 0.35;
    for (let i = 0; i < L.length; i++) {
      line[i & 2047] = (L[i] + R[i]) / 2;
      const turn = Math.sin((TAU * rate * i) / SR);
      const tap = (d) => { const at = i - d + 2048, k = Math.floor(at), x = at - k; return line[k & 2047] * (1 - x) + line[(k + 1) & 2047] * x; };
      const swell = leslie ? turn * 0.25 * amount : 0;
      L[i] = (L[i] * dry + tap(base + depth * turn) * wet) * (1 + swell);
      R[i] = (R[i] * dry + tap(base - depth * turn) * wet) * (1 - swell);
    }
  }

  function space([L, R], amount) {
    const n = L.length, input = new Float32Array(n);
    for (let i = 0; i < n; i++) input[i] = (L[i] + R[i]) / 2;
    filter(input, 'high', 180);
    const decay = 0.7 + amount * 1.6;
    [L, R].forEach((out, side) => {
      const sum = new Float32Array(n);
      for (const size of [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116]) {
        const m = size + side * 23, line = new Float32Array(m), keep = 10 ** ((-3 * m) / SR / decay);
        let k = 0, low = 0;
        for (let i = 0; i < n; i++) { const y = line[k]; low += 0.62 * (y - low); line[k] = input[i] + low * keep + 1e-20; sum[i] += y; if (++k === m) k = 0; }
      }
      for (const size of [225, 556, 441, 341]) {
        const m = size + side * 23, line = new Float32Array(m);
        let k = 0;
        for (let i = 0; i < n; i++) { const y = line[k]; line[k] = sum[i] + y * 0.5; sum[i] = y - sum[i]; if (++k === m) k = 0; }
      }
      for (let i = 0; i < n; i++) out[i] += sum[i] * amount * 0.11;
    });
  }

  // Turns a loop into sound: one pass plus its ring-out. Every repeat plays this again, so the ring-out overlaps the next pass.
  function renderLoop({ instrument, tone, notes, ticks, spt, swing, humanize }) {
    const sound = SOUNDS[instrument];
    if (!sound) throw new Error('Unknown instrument: ' + instrument);
    const loose = humanize / 100, tail = sound.release * 6 + 0.1 + tone.space * 2.2, n = Math.ceil((ticks * spt + tail) * SR);
    // Rock guitars are recorded twice and spread left and right, which makes them wide.
    const takes = sound.amp ? 2 : 1;
    const sides = Array.from({ length: takes }, (_, take) => {
      const rng = random(77 + take * 1000), L = new Float32Array(n), R = takes > 1 ? null : new Float32Array(n);
      notes.forEach((note, index) => {
        const late = note.t % 48 === 24 ? (swing / 100) * 8 : 0, jitter = (rng() - 0.5) * (0.014 * loose + 0.012 * take), force = 1 + (rng() - 0.5) * 0.3 * loose;
        const at = Math.max(0, Math.round(((note.t + late) * spt + jitter + (note.d ?? 0) / 1000) * SR)), v = clamp((note.v / 127) * force, 0.02, 1);
        const held = Math.max(0.03, (note.l - late) * spt), layer = clamp(Math.round(v * 5), 1, 5);
        const { channels, gain } = noteSound(instrument, note.p, layer, Boolean(note.m), take * 2 + (index % 2), tone, held + sound.release * 6);
        const level = gain * sound.level * v ** 1.3, hold = Math.round(held * SR), fall = Math.exp(-1 / (sound.release * SR)), length = Math.min(n - at, channels[0].length, hold + Math.round(sound.release * 6 * SR));
        let g = level;
        for (let i = 0; i < length; i++) {
          if (i > hold) g *= fall;
          L[at + i] += channels[0][i] * g;
          if (R) R[at + i] += channels[1][i] * g;
        }
      });
      if (sound.amp) rockAmp(L, tone.drive);
      return [L, R];
    });
    let L, R;
    if (takes > 1) {
      const [[a], [b]] = sides;
      L = a.map((y, i) => y * 0.95 + b[i] * 0.22);
      R = b.map((y, i) => y * 0.95 + a[i] * 0.22);
    } else {
      [L, R] = sides[0];
      if (tone.drive > 0) { warm(L, tone.drive ** 2); warm(R, tone.drive ** 2); if (sound.centered) for (const x of [L, R]) filter(x, 'high', 25); }
    }
    if (tone.chorus > 0) chorus([L, R], tone.chorus, sound.leslie);
    if (tone.space > 0) space([L, R], tone.space);
    const fade = Math.min(n, Math.round(0.05 * SR));
    for (let i = 0; i < fade; i++) { const g = i / fade; L[n - 1 - i] *= g; R[n - 1 - i] *= g; }
    return { left: L, right: R, sampleRate: SR };
  }

  return { renderLoop, SOUNDS };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createInstruments };
