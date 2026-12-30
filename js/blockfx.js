// Runs in the page and, built from its own source, in a worker. So it must not use anything from outside.
function createBlockEffects(SR) {
  'use strict';

  const EDGE = Math.round(0.003 * SR), END = Math.round(0.005 * SR);

  const map = (x, at) => Float32Array.from({ length: x.length }, (_, i) => at(i, x.length));
  function read(x, at) {
    const i = Math.floor(at), a = x[i] ?? 0;
    return a + (at - i) * ((x[i + 1] ?? 0) - a);
  }
  // 0 to 1 and back at the edges of a slice, so cuts do not click.
  const slope = (at, size) => Math.min(1, at / EDGE, Math.max(0, size - at) / EDGE);

  // A state variable filter. `cutoff` gets the position from 0 to 1. type: 'low' or 'high'. A smaller `k` whistles more at the cutoff.
  function filter(x, type, cutoff, k = 1.2) {
    const y = new Float32Array(x.length);
    let a = 0, b = 0, g = 0, d = 0;
    for (let i = 0; i < x.length; i++) {
      if (i % 32 === 0) { g = Math.tan((Math.PI * Math.min(cutoff(i / x.length), SR * 0.45)) / SR); d = 1 / (1 + g * (g + k)); }
      const v = x[i] - b, band = d * (a + g * v), low = b + g * band;
      a = 2 * band - a; b = 2 * low - b;
      y[i] = type === 'low' ? low : x[i] - k * band - low;
    }
    return y;
  }
  function sweep(x, { depth, resonance, from, to }, place) {
    const dark = 2000 * 0.032 ** depth;
    return filter(x, 'low', (at) => dark * (18000 / dark) ** place(from + (to - from) * at), 2 - 1.6 * resonance);
  }

  const share = (name, value, hint, min = 0, max = 1) => ({ name, value, min, max, step: 0.05, show: 'percent', hint });
  const count = (name, value, min, max, hint) => ({ name, value, min, max, step: 1, show: 'count', hint });
  const SWEEP = { depth: share('Depth', 0.7, 'how muffled the dark end is'), resonance: share('Resonance', 0.5, 'how much the filter whistles while it moves'), from: { ...share('Start', 0, 'how far the filter has already moved when the block begins'), step: 0.01, single: true }, to: { ...share('End', 1, 'how far the filter has moved when the block ends'), step: 0.01, single: true } };

  // In the order in which they are applied. `beat` is the length of a beat in samples. `instead` names an effect that would cancel this one out.
  // settings: what can be adjusted, with `value` as the default. `single` ones differ between blocks that share a sweep, so they are only offered for one block at a time.
  const BLOCK_EFFECTS = {
    reverse: { name: 'Reverse', hint: 'plays the block backwards', settings: {}, apply: (x) => map(x, (i, n) => x[n - 1 - i] * Math.min(1, i / EDGE)) },
    half: {
      name: 'Slow', hint: 'slower and deeper, at 50% exactly one octave',
      settings: { speed: share('Speed', 0.5, 'how fast the block plays. Slower is also deeper', 0.25, 0.95) },
      apply: (x, { speed }, beat, length) => Float32Array.from({ length }, (_, i) => read(x, i * speed)),
    },
    stutter: {
      name: 'Stutter', hint: 'repeats the start of each beat',
      settings: { repeats: count('Repeats', 4, 2, 8, 'how often the start is heard in each beat') },
      apply(x, { repeats }, beat) {
        const slice = beat / repeats;
        return map(x, (i) => { const start = Math.floor(i / beat) * beat, at = (i - start) % slice; return read(x, start + at) * (i - start < slice ? Math.min(1, (slice - at) / EDGE) : slope(at, slice)); });
      },
    },
    chop: {
      name: 'Chop', hint: 'cuts rhythmic gaps into the sound',
      settings: { cuts: count('Cuts', 2, 1, 8, 'how many gaps there are in each beat'), gap: share('Gap', 0.5, 'how long the gaps are', 0.1, 0.9) },
      apply(x, { cuts, gap }, beat) {
        const round = beat / cuts, open = round * (1 - gap);
        return map(x, (i) => { const at = i % round; return x[i] * (i < open ? Math.min(1, (open - at) / EDGE) : slope(at, open)); });
      },
    },
    tapeStop: {
      name: 'Tape stop', hint: 'slows down to a halt at the end',
      settings: { beats: { name: 'Length', value: 2, min: 0.5, max: 8, step: 0.5, show: 'beats', hint: 'how long it takes to stop' } },
      apply(x, { beats }, beat) {
        const size = Math.min(x.length, beat * beats), start = x.length - size;
        return map(x, (i) => { if (i < start) return x[i]; const u = (i - start) / size; return read(x, start + size * (u - (u * u) / 2)) * Math.min(1, (1 - u) * 5); });
      },
    },
    opening: { name: 'Filter opens', hint: 'starts muffled and becomes clear', instead: 'closing', settings: SWEEP, apply: (x, settings) => sweep(x, settings, (at) => at) },
    closing: { name: 'Filter closes', hint: 'starts clear and becomes muffled', instead: 'opening', settings: SWEEP, apply: (x, settings) => sweep(x, settings, (at) => 1 - at) },
    telephone: {
      name: 'Telephone', hint: 'thin, like through a phone',
      settings: { thin: share('Thinness', 0.5, 'how much of the low and high sounds is missing'), grit: share('Distortion', 0.25, 'how much the phone crackles when it gets loud') },
      apply(x, { thin, grit }) {
        const low = 200 * 6.25 ** thin, high = 5600 * 0.25 ** thin, drive = 1 + 6 * grit;
        let y = x;
        for (const [type, hz] of [['high', low], ['high', low], ['low', high], ['low', high]]) y = filter(y, type, () => hz);
        return y.map((v) => Math.tanh(v * drive) * 0.8);
      },
    },
    lofi: {
      name: 'Lo-fi', hint: 'rough, like an old sampler',
      settings: { rough: share('Roughness', 0.4, 'how coarse the sound gets'), tone: share('Brightness', 0.6, 'how many high sounds stay') },
      apply(x, { rough, tone }) {
        const y = filter(x, 'low', () => 1000 * 14.6 ** tone), hold = Math.round(1 + 10 * rough), levels = Math.round(254 * 64 ** -rough);
        return map(y, (i) => Math.round(y[i - (i % hold)] * levels) / levels);
      },
    },
  };

  // Blocks only store what was changed: block.settings = { effect: { setting: value } }.
  const settingOf = (block, effect, key) => block.settings?.[effect]?.[key] ?? BLOCK_EFFECTS[effect].settings[key].value;
  const settingsOf = (block, effect) => Object.fromEntries(Object.keys(BLOCK_EFFECTS[effect].settings).map((key) => [key, settingOf(block, effect, key)]));
  function validSettings(settings) {
    const plain = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
    return plain(settings) && Object.entries(settings).every(([effect, values]) => Object.hasOwn(BLOCK_EFFECTS, effect) && plain(values) && Object.entries(values).every(([key, v]) => {
      const known = Object.hasOwn(BLOCK_EFFECTS[effect].settings, key) && BLOCK_EFFECTS[effect].settings[key];
      return known && Number.isFinite(v) && v >= known.min && v <= known.max && (known.show !== 'count' || Number.isInteger(v));
    }));
  }

  // Where each block begins and ends within one sweep over all of them. spans: [start, end] of every block.
  function sharedSweep(spans) {
    const start = Math.min(...spans.map((s) => s[0])), size = Math.max(...spans.map((s) => s[1])) - start;
    return spans.map(([a, b]) => ({ from: (a - start) / size, to: (b - start) / size }));
  }

  // How much of its source a block uses up per second.
  const speedOf = (block) => (block.effects?.includes('half') ? settingOf(block, 'half', 'speed') : 1);
  const isReversed = (block) => Boolean(block.effects?.includes('reverse'));

  function toggleEffect(effects = [], name) {
    const next = effects.includes(name) ? effects.filter((e) => e !== name) : [...effects.filter((e) => e !== BLOCK_EFFECTS[name].instead), name];
    return Object.keys(BLOCK_EFFECTS).filter((e) => next.includes(e));
  }

  // x: one channel of what the block plays. A slow block needs less of it than its `length` in samples.
  function applyEffects(x, block, beat, length) {
    let y = x.slice();
    for (const [name, { apply }] of Object.entries(BLOCK_EFFECTS)) if (block.effects.includes(name)) y = apply(y, settingsOf(block, name), beat, length);
    for (let i = 0; i < Math.min(END, y.length); i++) y[y.length - 1 - i] *= i / END;
    return y;
  }

  return { BLOCK_EFFECTS, applyEffects, toggleEffect, settingOf, validSettings, sharedSweep, speedOf, isReversed };
}

if (typeof module !== 'undefined' && module.exports) module.exports = createBlockEffects(require('./engine.js').SR);
else self.DrumBlockEffects = createBlockEffects(self.DrumEngine.SR);
