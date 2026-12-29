(function (root) {
  'use strict';

  // Changes to a recording: which part of it is heard, how loud, and how it sounds. The original stays as it is, so every change can be adjusted or taken back later.
  // Times are seconds in the original. cuts: [from, to] of parts that are left out. parts: [from, to, decibels] of parts with their own volume.
  const SHORTEST = 0.05, SILENT = -60, RAMP = 0.003, FULL = 0.97;
  const SETTINGS = {
    boost: { name: 'Volume', hint: 'makes the whole recording louder or quieter', min: -24, max: 24, step: 0.5, value: 0, show: 'level' },
    fadeIn: { name: 'Fade in', hint: 'how long the recording takes to get loud', min: 0, max: 10, step: 0.1, value: 0, show: 'seconds' },
    fadeOut: { name: 'Fade out', hint: 'how long the recording takes to get quiet', min: 0, max: 10, step: 0.1, value: 0, show: 'seconds' },
    noise: { name: 'Remove noise in pauses', hint: 'makes the pauses silent. Too much also swallows quiet words', min: 0, max: 1, step: 0.05, value: 0, show: 'percent' },
    rumble: { name: 'Remove rumble', hint: 'removes deep noise like steps or bumps against the microphone', min: 0, max: 1, step: 0.05, value: 0, show: 'percent' },
    bass: { name: 'Bass', hint: 'more or less of the low sounds', min: -12, max: 12, step: 0.5, value: 0, show: 'decibels' },
    treble: { name: 'Treble', hint: 'more or less of the high sounds, for a brighter or duller voice', min: -12, max: 12, step: 0.5, value: 0, show: 'decibels' },
  };

  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  const gainOf = (db) => (db <= SILENT ? 0 : 10 ** (db / 20));
  const fresh = (seconds) => ({ from: 0, to: seconds, cuts: [], parts: [], ...Object.fromEntries(Object.entries(SETTINGS).map(([key, { value }]) => [key, value])) });
  const isNeutral = (edit, seconds) => JSON.stringify({ ...fresh(seconds), ...edit }) === JSON.stringify(fresh(seconds));

  function valid(edit) {
    const within = (v, low, high) => Number.isFinite(v) && v >= low && v <= high;
    const ranges = (list, size) => Array.isArray(list) && list.every((r, i) => Array.isArray(r) && r.length === size && within(r[0], 0, 3600) && within(r[1], r[0], 3600) && (!i || r[0] >= list[i - 1][1]));
    return edit !== null && typeof edit === 'object' && within(edit.from, 0, 3600) && within(edit.to, edit.from, 3600) && ranges(edit.cuts, 2) && ranges(edit.parts, 3) && edit.parts.every((p) => within(p[2], SILENT, 24))
      && Object.entries(SETTINGS).every(([key, { min, max }]) => within(edit[key], min, max));
  }

  // ---- Parts ----

  // A list of ranges without everything between two times.
  const without = (list, from, to) => list.flatMap(([a, b, ...rest]) => [[a, Math.min(b, from), ...rest], [Math.max(a, to), b, ...rest]].filter((r) => r[1] - r[0] > 1e-6));
  const sorted = (list) => list.sort((a, b) => a[0] - b[0]);

  // What is heard, as [from, to].
  const pieces = (edit) => edit.cuts.reduce((list, [a, b]) => without(list, a, b), [[edit.from, edit.to]]);
  const lengthOf = (edit) => pieces(edit).reduce((sum, [a, b]) => sum + b - a, 0);

  // Returns null when nothing would be left.
  const usable = (edit) => (lengthOf(edit) >= SHORTEST ? edit : null);
  function cutOut(edit, from, to) {
    const cuts = sorted([...edit.cuts, [from, to]]).reduce((list, [a, b]) => {
      const last = list.at(-1);
      if (last && a <= last[1]) last[1] = Math.max(last[1], b); else list.push([a, b]);
      return list;
    }, []);
    const left = pieces({ ...edit, cuts });
    // Without a sound before or behind it, a cut only moves the start or the end.
    return left.length ? usable({ ...edit, from: left[0][0], to: left.at(-1)[1], cuts: cuts.filter(([a, b]) => a > left[0][0] && b < left.at(-1)[1]) }) : null;
  }
  const keepOnly = (edit, from, to) => {
    const left = pieces(edit).map(([a, b]) => [Math.max(a, from), Math.min(b, to)]).filter(([a, b]) => b > a);
    return left.length ? usable({ ...edit, from: left[0][0], to: left.at(-1)[1] }) : null;
  };
  const setVolume = (edit, from, to, db) => ({ ...edit, parts: sorted([...without(edit.parts, from, to), ...(db ? [[from, to, db]] : [])]) });
  const restore = (edit, from, to) => ({ ...edit, cuts: without(edit.cuts, from, to), parts: without(edit.parts, from, to) });
  const volumeAt = (edit, at) => edit.parts.find(([a, b]) => at >= a && at < b)?.[2] ?? 0;

  // ---- Times ----

  const toEdited = (edit, at) => pieces(edit).reduce((sum, [a, b]) => sum + clamp(at, a, b) - a, 0);
  // `ending`: at a cut, the end of what comes before it instead of the start of what follows.
  function toOriginal(edit, at, ending = false) {
    const list = pieces(edit);
    let rest = Math.max(0, at);
    for (const [a, b] of list) {
      if (ending ? rest <= b - a + 1e-6 : rest < b - a - 1e-6) return Math.min(b, a + rest);
      rest -= b - a;
    }
    return list.at(-1)[1];
  }

  // Where a song block finds its sound after a change. block: { from, to } in the sound as it was with `old`.
  // shown: the edit when the change began. A block that reached its start or end follows the new one; every other block keeps its words.
  // Returns { from, to } in the new sound and by how many seconds the beginning and the end moved, or null when nothing of the block is left.
  function moveBlock({ from, to }, old, shown, next) {
    const near = (a, b) => Math.abs(a - b) < 0.002, start = old ? toOriginal(old, from) : from, end = old ? toOriginal(old, to, true) : to;
    const first = near(start, shown.from) ? next.from : clamp(start, next.from, next.to), last = near(end, shown.to) ? next.to : clamp(end, next.from, next.to);
    const place = { from: toEdited(next, first), to: toEdited(next, last), first: first - start, last: last - end };
    return place.to - place.from < 0.001 ? null : place;
  }

  // The volume at a time of the original, for drawing. Does not know what the filters do.
  function levelAt(edit, at, length = lengthOf(edit)) {
    if (at < edit.from || at > edit.to || edit.cuts.some(([a, b]) => at > a && at < b)) return 0;
    const { rise, fall } = fades(edit, length), place = toEdited(edit, at);
    return gainOf(edit.boost) * gainOf(volumeAt(edit, at)) * curve(place / rise) * curve((length - place) / fall);
  }
  function fades(edit, length) { const rise = Math.min(edit.fadeIn, length); return { rise, fall: Math.min(edit.fadeOut, length - rise) }; }
  const curve = (x) => (x >= 1 || Number.isNaN(x) ? 1 : x * x);

  // ---- Sound ----

  function biquad(x, [b0, b1, b2, a0, a1, a2]) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) {
      const y = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y;
      x[i] = y;
    }
  }
  function highpass(hz, q, rate) {
    const w = (2 * Math.PI * hz) / rate, c = Math.cos(w), alpha = Math.sin(w) / (2 * q);
    return [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + alpha, -2 * c, 1 - alpha];
  }
  // side: -1 for the low, 1 for the high sounds.
  function shelf(hz, db, side, rate) {
    const A = 10 ** (db / 40), w = (2 * Math.PI * hz) / rate, c = Math.cos(w) * side, s = Math.SQRT2 * Math.sin(w) * Math.sqrt(A);
    return [A * (A + 1 + (A - 1) * c + s), -2 * side * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - s), A + 1 - (A - 1) * c + s, 2 * side * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - s];
  }

  const peakOf = (channels) => { let peak = 0; for (const x of channels) for (let i = 0; i < x.length; i++) { const y = Math.abs(x[i]); if (y > peak) peak = y; } return peak; };

  // Silences what stays far below the loudest part. It opens a little early and closes late, so words keep their beginning and end.
  function quietPauses(channels, amount, rate) {
    const size = Math.round(rate / 200), count = Math.ceil(channels[0].length / size), levels = new Float32Array(count);
    for (const x of channels) for (let i = 0; i < x.length; i++) { const k = (i / size) | 0, y = Math.abs(x[i]); if (y > levels[k]) levels[k] = y; }
    const open = peakOf(channels) * 10 ** ((-60 + 40 * amount) / 20), wanted = new Uint8Array(count), EARLY = 4, LATE = 40;
    let on = false, until = -1;
    for (let k = 0; k < count; k++) {
      on = levels[k] > (on ? open * 0.6 : open);
      if (on) { wanted.fill(1, Math.max(0, k - EARLY), k + 1); until = k + LATE; } else if (k <= until) wanted[k] = 1;
    }
    let gain = wanted[0];
    const up = 1 / (0.01 * rate), down = 1 / (0.1 * rate);
    for (let i = 0; i < channels[0].length; i++) {
      gain = wanted[(i / size) | 0] ? Math.min(1, gain + up) : Math.max(0, gain - down);
      for (const x of channels) x[i] *= gain;
    }
  }

  // Returns the changed channels, and as `peak` how loud they would be. More than full level is turned down, because a WAV file cannot hold it.
  function render(source, edit, rate) {
    const total = source[0].length, start = clamp(Math.round(edit.from * rate), 0, total), end = clamp(Math.round(edit.to * rate), start, total), lead = Math.min(start, Math.round(0.2 * rate));
    // The filters begin a little earlier, so they have settled at the start.
    const channels = source.map((x) => x.slice(start - lead, end)), base = start - lead;
    for (const x of channels) {
      if (edit.rumble) for (const q of [0.541, 1.307]) biquad(x, highpass(40 * 6 ** edit.rumble, q, rate));
      if (edit.bass) biquad(x, shelf(220, edit.bass, -1, rate));
      if (edit.treble) biquad(x, shelf(4000, edit.treble, 1, rate));
    }
    if (edit.noise) quietPauses(channels, edit.noise, rate);
    const soft = 1 - Math.exp(-1 / (0.002 * rate));
    if (edit.parts.length) {
      const target = new Float32Array(channels[0].length).fill(1);
      for (const [a, b, db] of edit.parts) target.fill(gainOf(db), clamp(Math.round(a * rate) - base, 0, target.length), clamp(Math.round(b * rate) - base, 0, target.length));
      for (const x of channels) { let gain = target[lead] ?? 1; for (let i = lead; i < x.length; i++) { gain += (target[i] - gain) * soft; x[i] *= gain; } }
    }
    const ranges = pieces(edit).map(([a, b]) => [clamp(Math.round(a * rate), start, end) - base, clamp(Math.round(b * rate), start, end) - base]).filter(([a, b]) => b > a);
    const length = ranges.reduce((sum, [a, b]) => sum + b - a, 0), ramp = Math.round(RAMP * rate), { rise, fall } = fades(edit, length / rate), gain = gainOf(edit.boost);
    const out = channels.map((x) => {
      const y = new Float32Array(length);
      let at = 0;
      for (const [a, b] of ranges) {
        const size = b - a, opens = a + base > 0, closes = b + base < total;
        for (let i = 0; i < size; i++) {
          let g = gain * curve((at + i) / rate / rise) * curve((length - at - i) / rate / fall);
          if (opens && i < ramp) g *= i / ramp;
          if (closes && size - i <= ramp) g *= (size - i - 1) / ramp;
          y[at + i] = x[a + i] * g;
        }
        at += size;
      }
      return y;
    });
    const peak = peakOf(out);
    if (!Number.isFinite(peak)) throw new Error('the recording contains damaged sound');
    if (peak > 1) for (const y of out) for (let i = 0; i < y.length; i++) y[i] *= FULL / peak;
    return { channels: out, peak };
  }

  // The volume setting at which the loudest moment just fits.
  const { min, max, step } = SETTINGS.boost;
  const fullVolume = (peak) => clamp(Math.floor((20 * Math.log10(FULL / peak)) / step) * step, min, max);

  const api = { SETTINGS, SHORTEST, SILENT, fresh, isNeutral, valid, pieces, lengthOf, cutOut, keepOnly, setVolume, restore, volumeAt, toEdited, toOriginal, moveBlock, levelAt, gainOf, render, fullVolume };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DrumAudioEdit = api;
})(typeof self !== 'undefined' ? self : globalThis);
