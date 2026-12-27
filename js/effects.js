// One self-contained function: the page also sends its source text to the audio thread.
function createEffects(SR) {
  'use strict';

  const TAU = Math.PI * 2;
  const NEUTRAL_STRIP = { low: 0, mid: 0, midFreq: 450, high: 0, drive: 0, comp: 0, volume: 1 };
  const NEUTRAL_CHANNEL = { ...NEUTRAL_STRIP, reverb: 0, delay: 0 };
  const SHARED = { reverb: { size: 0.5, tone: 0.5 }, delay: { time: '1/8.', repeats: 0.35, tone: 0.5 } };
  const DELAY_TICKS = { '1/16': 24, '1/8T': 32, '1/8': 48, '1/8.': 72, '1/4': 96, '1/4.': 144, '1/2': 192 };
  const LONGEST_DELAY = Math.ceil(3 * SR);
  const TAIL_LIMIT = 30;
  const HEADROOM = 0.6;
  const CEILING = 0.97;
  const WINDOW = 64;

  function shelf(type, freq, db) {
    const A = Math.pow(10, db / 40), w = (TAU * freq) / SR, c = Math.cos(w), s = Math.sin(w);
    const r = 2 * Math.sqrt(A) * s * Math.SQRT1_2, k = type === 'low' ? 1 : -1;
    const a0 = A + 1 + k * (A - 1) * c + r;
    return [
      (A * (A + 1 - k * (A - 1) * c + r)) / a0, (k * 2 * A * (A - 1 - k * (A + 1) * c)) / a0, (A * (A + 1 - k * (A - 1) * c - r)) / a0,
      (-k * 2 * (A - 1 + k * (A + 1) * c)) / a0, (A + 1 + k * (A - 1) * c - r) / a0,
    ];
  }

  function bell(freq, db) {
    const A = Math.pow(10, db / 40), w = (TAU * freq) / SR, c = Math.cos(w), alpha = Math.sin(w) / 1.8, a0 = 1 + alpha / A;
    return [(1 + alpha * A) / a0, (-2 * c) / a0, (1 - alpha * A) / a0, (-2 * c) / a0, (1 - alpha / A) / a0];
  }

  function equalize(x, n, [b0, b1, b2, a1, a2], z) {
    let [s1, s2] = z;
    for (let i = 0; i < n; i++) {
      const v = x[i], y = b0 * v + s1;
      s1 = b1 * v - a1 * y + s2;
      s2 = b2 * v - a2 * y;
      x[i] = y;
    }
    z[0] = Math.abs(s1) < 1e-20 ? 0 : s1;
    z[1] = Math.abs(s2) < 1e-20 ? 0 : s2;
  }

  function createStrip({ limiter = false } = {}) {
    let p = { ...NEUTRAL_STRIP }, bands = [], envelope = 0, volume = 1, used = false;
    const states = Array.from({ length: 6 }, () => [0, 0]);
    const delay = [new Float32Array(WINDOW), new Float32Array(WINDOW)];
    const needs = new Float64Array(WINDOW).fill(1), holds = new Float64Array(WINDOW).fill(1);
    let at = 0, release = 1, sum = WINDOW, calm = WINDOW * 2;

    function set(next) {
      p = { ...NEUTRAL_STRIP, ...next };
      bands = [p.low && shelf('low', 110, p.low), p.mid && bell(p.midFreq, p.mid), p.high && shelf('high', 7000, p.high)];
      if (!used) volume = p.volume;
    }

    function drive(x, n) {
      const g = 1 + 11 * p.drive * p.drive, level = 0.4 / Math.tanh(0.4 * g), wet = Math.min(1, p.drive * 4);
      for (let i = 0; i < n; i++) x[i] += wet * (Math.tanh(x[i] * g) * level - x[i]);
    }

    function compress(L, R, n) {
      const threshold = Math.pow(10, (-8 - 24 * p.comp) / 20), slope = 1 / (1 + 5 * p.comp) - 1;
      const makeup = Math.pow(threshold, slope * 0.55);
      const up = 1 - Math.exp(-1 / (0.008 * SR)), down = 1 - Math.exp(-1 / (0.11 * SR));
      for (let i = 0; i < n; i++) {
        const level = Math.max(Math.abs(L[i]), Math.abs(R[i]));
        envelope += (level > envelope ? up : down) * (level - envelope);
        const g = envelope > threshold ? makeup * Math.pow(envelope / threshold, slope) : makeup;
        L[i] *= g; R[i] *= g;
      }
      if (envelope < 1e-15) envelope = 0;
    }

    // The gain is held and averaged over the same window the sound is delayed by, so it is fully down when a peak arrives.
    function limit(L, R, n) {
      const recover = 1 - Math.exp(-1 / (0.08 * SR));
      for (let i = 0; i < n; i++) {
        const level = Math.max(Math.abs(L[i]), Math.abs(R[i]));
        const need = p.limiter !== false && level > CEILING ? CEILING / level : 1;
        release = Math.min(need, release + recover * (1 - release));
        if (release > 0.99999) release = 1;
        calm = release < 1 ? 0 : calm + 1;
        needs[at] = release;
        let hold = 1;
        if (calm < WINDOW) for (let k = 0; k < WINDOW; k++) if (needs[k] < hold) hold = needs[k];
        sum += hold - holds[at];
        holds[at] = hold;
        if (calm > WINDOW * 2) sum = WINDOW;
        const oldest = (at + 1) % WINDOW, g = sum / WINDOW;
        delay[0][at] = L[i]; delay[1][at] = R[i];
        L[i] = delay[0][oldest] * g; R[i] = delay[1][oldest] * g;
        at = oldest;
      }
    }

    function process(L, R, n = L.length) {
      used = true;
      bands.forEach((band, i) => {
        if (!band) return;
        equalize(L, n, band, states[i * 2]);
        equalize(R, n, band, states[i * 2 + 1]);
      });
      if (p.drive) { drive(L, n); drive(R, n); }
      if (p.comp) compress(L, R, n);
      if (volume !== 1 || p.volume !== 1) for (let i = 0; i < n; i++) {
        volume += 0.003 * (p.volume - volume);
        if (Math.abs(volume - p.volume) < 1e-5) volume = p.volume;
        L[i] *= volume; R[i] *= volume;
      }
      if (limiter) limit(L, R, n);
    }

    return { set, process, latency: limiter ? WINDOW - 1 : 0 };
  }

  // ---- Shared reverb and delay ----
  // Linear and without modulation or random values. Otherwise separate tracks would not add up to the mix, and loops would not close.

  const tiny = (v) => (v < 1e-20 && v > -1e-20 ? 0 : v);
  const pole = (freq) => 1 - Math.exp((-TAU * Math.min(freq, SR * 0.45)) / SR);
  const between = (low, high, x) => low * (high / low) ** x;
  const reverbSeconds = ({ size }) => between(0.4, 6, size);
  const feedbackOf = ({ repeats }) => 0.75 * repeats;
  const delaySamples = ({ time }, secondsPerTick) => Math.max(1, Math.min(LONGEST_DELAY, Math.round(DELAY_TICKS[time] * secondsPerTick * SR)));

  // Values that glide to a new setting. `still` applies it at once, for an effect that is not sounding.
  function glide(count) {
    const now = new Float64Array(count), target = new Float64Array(count);
    let moving = false;
    return {
      now,
      to(values, still) { target.set(values); if (still) now.set(target); moving = !still; },
      step() {
        if (!moving) return;
        moving = false;
        for (let i = 0; i < count; i++) {
          const d = target[i] - now[i];
          if (d < 1e-7 && d > -1e-7) now[i] = target[i];
          else { now[i] += 0.002 * d; moving = true; }
        }
      },
    };
  }

  function createReverb() {
    const scaled = (list) => list.map((n) => Math.round((n * SR) / 44100));
    const lengths = scaled([1103, 1327, 1559, 1801, 2069, 2371, 2699, 3067]), before = scaled([441])[0], G = 0.6;
    const lines = lengths.map((n) => new Float32Array(n)), at = new Int32Array(8), damp = new Float64Array(8), y = new Float64Array(8);
    const sides = [[113, 162, 241, 399], [127, 179, 263, 421]].map((list) => ({ low: 0, tone: 0, wait: new Float32Array(before), at: 0, spread: scaled(list).map((n) => ({ buffer: new Float32Array(n), at: 0 })) }));
    const cut = pole(120), idleAfter = before + lengths[7] + SR, values = glide(11), { now } = values;
    let silent = Infinity;

    function set(settings) {
      const seconds = reverbSeconds(settings), loss = (n) => Math.pow(10, (-3 * n) / (seconds * SR));
      values.to([...lengths.map(loss), pole(between(1200, 14000, settings.tone)), pole(between(2500, 18000, settings.tone)), 0.75 * Math.pow(1 - loss(lengths[4]) ** 2, 0.35)], silent > idleAfter);
    }

    function enter(side, x) {
      side.low = tiny(side.low + cut * (x - side.low));
      side.tone = tiny(side.tone + now[9] * (x - side.low - side.tone));
      let v = side.wait[side.at];
      side.wait[side.at] = side.tone;
      if (++side.at === before) side.at = 0;
      for (const s of side.spread) {
        const held = s.buffer[s.at], w = tiny(v + G * held);
        s.buffer[s.at] = w;
        if (++s.at === s.buffer.length) s.at = 0;
        v = held - G * w;
      }
      return v;
    }

    function process(inL, inR, L, R, n) {
      for (let i = 0; i < n; i++) {
        const xl = inL ? inL[i] : 0, xr = inR ? inR[i] : 0;
        if (xl !== 0 || xr !== 0) silent = 0;
        else if (silent > idleAfter) continue;
        values.step();
        const a = enter(sides[0], xl), b = enter(sides[1], xr);
        for (let k = 0; k < 8; k++) {
          const held = lines[k][at[k]];
          damp[k] = tiny(damp[k] + now[8] * (held - damp[k]));
          y[k] = damp[k] * now[k];
        }
        L[i] += (y[0] - y[2] + y[4] - y[6]) * now[10];
        R[i] += (y[1] - y[3] + y[5] - y[7]) * now[10];
        for (let size = 1; size < 8; size *= 2) for (let k = 0; k < 8; k++) if (!(k & size)) { const p = y[k], q = y[k + size]; y[k] = p + q; y[k + size] = p - q; }
        let alive = false;
        for (let k = 0; k < 8; k++) {
          const v = tiny(y[k] * 0.35355339059327373 + (k & 1 ? b : a));
          lines[k][at[k]] = v;
          if (v !== 0) alive = true;
          if (++at[k] === lengths[k]) at[k] = 0;
        }
        silent = alive ? 0 : silent + 1;
      }
    }

    function clear() {
      for (const x of [...lines, damp, ...sides.flatMap((s) => [s.wait, ...s.spread.map((d) => d.buffer)])]) x.fill(0);
      for (const s of sides) s.low = s.tone = 0;
      silent = Infinity;
    }

    return { set, process, clear };
  }

  function createDelay() {
    const size = LONGEST_DELAY + 1, left = new Float32Array(size), right = new Float32Array(size), values = glide(2), { now } = values;
    const step = 1 / Math.round(0.05 * SR), idleAfter = size + SR;
    let at = 0, toneL = 0, toneR = 0, silent = Infinity, current = 1, next = 1, wanted = 1, fade = 1;

    function set(settings, secondsPerTick) {
      const still = silent > idleAfter;
      values.to([feedbackOf(settings), pole(between(900, 16000, settings.tone))], still);
      wanted = delaySamples(settings, secondsPerTick);
      if (still) { current = next = wanted; fade = 1; }
    }

    function process(inL, inR, L, R, n) {
      for (let i = 0; i < n; i++) {
        const xl = inL ? inL[i] : 0, xr = inR ? inR[i] : 0;
        if (xl !== 0 || xr !== 0) silent = 0;
        else if (silent > idleAfter) continue;
        values.step();
        if (fade >= 1 && wanted !== next) { next = wanted; fade = 0; }
        let from = at - current;
        if (from < 0) from += size;
        let l = left[from], r = right[from];
        if (fade < 1) {
          let to = at - next;
          if (to < 0) to += size;
          fade += step;
          if (fade >= 1) { fade = 1; current = next; }
          l += fade * (left[to] - l); r += fade * (right[to] - r);
        }
        toneL = tiny(toneL + now[1] * (l - toneL));
        toneR = tiny(toneR + now[1] * (r - toneR));
        L[i] += toneL; R[i] += toneR;
        const a = tiny(xl + now[0] * toneL), b = tiny(xr + now[0] * toneR);
        left[at] = a; right[at] = b;
        if (++at === size) at = 0;
        silent = a !== 0 || b !== 0 ? 0 : silent + 1;
      }
    }

    function clear() { left.fill(0); right.fill(0); toneL = toneR = 0; silent = Infinity; }

    return { set, process, clear };
  }

  // settings: { reverb, delay, secondsPerTick }. `process` takes one stereo input per effect, or null, and overwrites L and R.
  function createShared(first) {
    const reverb = createReverb(), delay = createDelay(), steps = Math.round(0.03 * SR);
    let settings = first, clearing = 0;
    const set = (next) => { settings = next; reverb.set(next.reverb); delay.set(next.delay, next.secondsPerTick); };
    set(first);

    function process(toReverb, toDelay, L, R, n = L.length) {
      L.fill(0, 0, n); R.fill(0, 0, n);
      reverb.process(toReverb?.[0], toReverb?.[1], L, R, n);
      delay.process(toDelay?.[0], toDelay?.[1], L, R, n);
      if (!clearing) return;
      for (let i = 0; i < n; i++) {
        const g = clearing > 0 ? --clearing / steps : 0;
        L[i] *= g; R[i] *= g;
      }
      if (!clearing) { reverb.clear(); delay.clear(); set(settings); }
    }

    return { set, process, clear() { clearing ||= steps; } };
  }

  // How long the effects ring until they have fallen by `db`. An effect that is not used is null.
  function decaySeconds({ reverb, delay, secondsPerTick }, db = 60) {
    const echo = delay && delaySamples(delay, secondsPerTick) / SR, feedback = delay && feedbackOf(delay);
    return Math.max(reverb ? 0.16 + (reverbSeconds(reverb) * db) / 60 : 0, delay ? 0.02 + echo * (1 + (feedback ? Math.ceil(db / 20 / -Math.log10(feedback)) : 0)) : 0);
  }
  const tailSeconds = (settings) => Math.min(TAIL_LIMIT, decaySeconds(settings));

  return { NEUTRAL_STRIP, NEUTRAL_CHANNEL, SHARED, DELAY_TICKS, TAIL_LIMIT, HEADROOM, CEILING, createStrip, createShared, decaySeconds, tailSeconds };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createEffects };
