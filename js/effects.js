// One self-contained function: the page also sends its source text to the audio thread.
function createEffects(SR) {
  'use strict';

  const TAU = Math.PI * 2;
  const NEUTRAL_STRIP = { low: 0, mid: 0, midFreq: 450, high: 0, drive: 0, comp: 0, volume: 1 };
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

  return { NEUTRAL_STRIP, HEADROOM, CEILING, createStrip };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createEffects };
