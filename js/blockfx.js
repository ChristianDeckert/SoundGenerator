(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const { SR } = node ? require('./engine.js') : root.DrumEngine;
  const EDGE = Math.round(0.003 * SR), END = Math.round(0.005 * SR);

  const map = (x, at) => Float32Array.from({ length: x.length }, (_, i) => at(i, x.length));
  function read(x, at) {
    const i = Math.floor(at), a = x[i] ?? 0;
    return a + (at - i) * ((x[i + 1] ?? 0) - a);
  }
  // 0 to 1 and back at the edges of a slice, so cuts do not click.
  const slope = (at, size) => Math.min(1, at / EDGE, Math.max(0, size - at) / EDGE);

  // A state variable filter. `cutoff` gets the position from 0 to 1. type: 'low' or 'high'.
  function filter(x, type, cutoff) {
    const y = new Float32Array(x.length), k = 1.2;
    let a = 0, b = 0, g = 0, d = 0;
    for (let i = 0; i < x.length; i++) {
      if (i % 32 === 0) { g = Math.tan((Math.PI * Math.min(cutoff(i / x.length), SR * 0.45)) / SR); d = 1 / (1 + g * (g + k)); }
      const v = x[i] - b, band = d * (a + g * v), low = b + g * band;
      a = 2 * band - a; b = 2 * low - b;
      y[i] = type === 'low' ? low : x[i] - k * band - low;
    }
    return y;
  }
  const sweep = (from, to) => (x) => filter(x, 'low', (at) => from * (to / from) ** at);

  // In the order in which they are applied. `beat` is the length of a beat in samples. `instead` names an effect that would cancel this one out.
  const BLOCK_EFFECTS = {
    reverse: { name: 'Reverse', hint: 'plays the block backwards', apply: (x) => map(x, (i, n) => x[n - 1 - i] * Math.min(1, i / EDGE)) },
    half: { name: 'Half speed', hint: 'half as fast and an octave lower', apply: (x, beat, length) => Float32Array.from({ length }, (_, i) => read(x, i / 2)) },
    stutter: { name: 'Stutter', hint: 'repeats the start of each beat', apply: (x, beat) => map(x, (i) => { const start = Math.floor(i / beat) * beat, at = (i - start) % (beat / 4); return read(x, start + at) * (i - start < beat / 4 ? Math.min(1, (beat / 4 - at) / EDGE) : slope(at, beat / 4)); }) },
    chop: { name: 'Chop', hint: 'cuts rhythmic gaps into the sound', apply: (x, beat) => map(x, (i) => { const at = i % (beat / 2); return x[i] * (i < beat / 4 ? Math.min(1, Math.max(0, beat / 4 - at) / EDGE) : slope(at, beat / 4)); }) },
    tapeStop: {
      name: 'Tape stop', hint: 'slows down to a halt at the end',
      apply(x, beat) {
        const size = Math.min(x.length, beat * 2), start = x.length - size;
        return map(x, (i) => { if (i < start) return x[i]; const u = (i - start) / size; return read(x, start + size * (u - (u * u) / 2)) * Math.min(1, (1 - u) * 5); });
      },
    },
    opening: { name: 'Filter opens', hint: 'starts muffled and becomes clear', instead: 'closing', apply: sweep(180, 18000) },
    closing: { name: 'Filter closes', hint: 'starts clear and becomes muffled', instead: 'opening', apply: sweep(18000, 180) },
    telephone: { name: 'Telephone', hint: 'thin, like through a phone', apply: (x) => filter(filter(filter(filter(x, 'high', () => 500), 'high', () => 500), 'low', () => 2800), 'low', () => 2800).map((v) => Math.tanh(v * 2.5) * 0.8) },
    lofi: { name: 'Lo-fi', hint: 'rough, like an old sampler', apply(x) { const y = filter(x, 'low', () => 5000); return map(y, (i) => Math.round(y[i - (i % 5)] * 48) / 48); } },
  };

  // How much of its source a block uses up per second.
  const speedOf = (block) => (block.effects?.includes('half') ? 0.5 : 1);
  const isReversed = (block) => Boolean(block.effects?.includes('reverse'));

  function toggleEffect(effects = [], name) {
    const next = effects.includes(name) ? effects.filter((e) => e !== name) : [...effects.filter((e) => e !== BLOCK_EFFECTS[name].instead), name];
    return Object.keys(BLOCK_EFFECTS).filter((e) => next.includes(e));
  }

  // x: one channel of what the block plays, `length` samples or half of that at half speed.
  function applyEffects(x, effects, beat, length) {
    let y = x.slice();
    for (const [name, { apply }] of Object.entries(BLOCK_EFFECTS)) if (effects.includes(name)) y = apply(y, beat, length);
    for (let i = 0; i < Math.min(END, y.length); i++) y[y.length - 1 - i] *= i / END;
    return y;
  }

  const api = { BLOCK_EFFECTS, applyEffects, toggleEffect, speedOf, isReversed };
  if (node) module.exports = api;
  else root.DrumBlockEffects = api;
})(typeof self !== 'undefined' ? self : globalThis);
