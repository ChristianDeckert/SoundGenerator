(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const { INSTRUMENTS, STYLES, NEUTRAL } = node ? require('./engine.js') : root.DrumEngine;

  const PPQ = 96;
  const Q = PPQ, E = PPQ / 2;
  const METERS = {
    '4/4': [Q, Q, Q, Q], '3/4': [Q, Q, Q], '5/4': [Q, Q, Q, Q, Q],
    '6/8': [3 * E, 3 * E], '7/8': [2 * E, 2 * E, 3 * E], '12/8': [3 * E, 3 * E, 3 * E, 3 * E],
  };
  const STEPS = { 8: { name: '8th notes', ticks: 48 }, 16: { name: '16th notes', ticks: 24 }, triplet: { name: 'Triplets', ticks: 32 } };
  const DEFAULT_VELOCITY = 100;
  const VERSION = 1;

  const STARTERS = [
    { name: 'Straight rock', meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x...', hatOpen: '..............................x.',
      kick: 'X.......X.x.....X.....x.X.x.....', snare: '....X.......X.......X.......X..g', crash: 'x...............................' } },
    { name: 'Driving eighths', meter: '4/4', steps: '16', bars: 1, rows: {
      ride: 'X.x.X.x.X.x.X.x.', kick: 'X..x..x.X..x..x.', snare: '....X..g....X...' } },
    { name: 'Half-time heavy', meter: '4/4', steps: '16', bars: 2, rows: {
      crash: 'X.......................x.......', china: '........x...x...x...x...........', kick: 'X..x..x....x..x.X.x...x....x....', snare: '........X...............X.......' } },
    { name: 'Punk (try 180 BPM)', meter: '4/4', steps: '16', bars: 1, rows: {
      hatHalf: 'X.x.X.x.X.x.X.x.', kick: 'X.....x.X.x.....', snare: '....X.......X...' } },
    { name: 'Shuffle', meter: '4/4', steps: 'triplet', bars: 1, rows: {
      hatClosed: 'X.xX.xX.xX.x', kick: 'X....xX.....', snare: '...X....gX..' } },
    { name: '6/8 ballad (try 70 BPM)', meter: '6/8', steps: '16', bars: 2, rows: {
      hatClosed: 'X.o.o.x.o.o.X.o.o.x.o.o.', kick: 'X.........x.X...x.......', snare: '......X...........X.....' } },
    { name: 'Tom groove', meter: '4/4', steps: '16', bars: 1, rows: {
      tomFloor: 'X..x..x.x..x....', tomMid: '............X.x.', tomHigh: '..........x.....', kick: 'X.......X.......', snare: '....X..........x' } },
  ];
  const LETTERS = { X: 122, x: 100, o: 68, g: 34 };

  let counter = 0;
  const newId = (prefix) => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

  const stepTicks = (pattern) => STEPS[pattern.steps].ticks;
  const barTicks = (pattern) => METERS[pattern.meter].reduce((a, b) => a + b, 0);
  const patternTicks = (pattern) => barTicks(pattern) * pattern.bars;
  const allowsTriplets = (meter) => meter.endsWith('/4');

  // One entry per step: which beat group it is in, and whether it starts a beat or a bar.
  function gridOf(pattern) {
    const step = stepTicks(pattern), grid = [];
    let start = 0, group = 0;
    for (let bar = 0; bar < pattern.bars; bar++) {
      METERS[pattern.meter].forEach((length, i) => {
        for (let t = 0; t < length; t += step) grid.push({ tick: start + t, group, beat: t === 0, bar: t === 0 && i === 0 });
        start += length;
        group++;
      });
    }
    return grid;
  }

  function newRow(instrument, project) {
    if (!INSTRUMENTS[instrument]) throw new Error('Unknown instrument: ' + instrument);
    const used = new Set(project.rows.map((r) => r.mixer));
    let mixer = 1;
    while (used.has(mixer)) mixer++;
    return { id: newId('r'), instrument, name: INSTRUMENTS[instrument].name, pan: 0, volume: 1, mixer, muted: false, tweaks: {} };
  }

  function newSampleRow(sample, name, project) {
    return { ...newRow('kick', project), instrument: 'sample', sample, name };
  }

  const isSample = (row) => row.instrument === 'sample';
  const infoOf = (row) => (isSample(row) ? { name: row.name } : INSTRUMENTS[row.instrument]);
  const samplesIn = (project) => new Set(project.rows.filter(isSample).map((r) => r.sample));

  // Imported audio does not belong to a reference sound, so its settings stay when that changes.
  const tweakKey = (project, row) => (isSample(row) ? 'sample' : project.sound);

  function newPattern(project, from = {}) {
    const used = new Set(project.patterns.map((p) => p.name));
    let n = 0, name;
    do { name = String.fromCharCode(65 + (n % 26)) + (n >= 26 ? Math.floor(n / 26) + 1 : ''); n++; } while (used.has(name));
    return { meter: '4/4', steps: '16', bars: 1, notes: {}, ...structuredClone(from), id: newId('p'), name };
  }

  function addStarter(project, starter) {
    const pattern = newPattern(project, { meter: starter.meter, steps: starter.steps, bars: starter.bars });
    for (const [instrument, line] of Object.entries(starter.rows)) {
      let row = project.rows.find((r) => r.instrument === instrument);
      if (!row) project.rows.push((row = newRow(instrument, project)));
      const notes = (pattern.notes[row.id] = {});
      [...line].forEach((c, i) => { if (LETTERS[c]) notes[i * stepTicks(pattern)] = LETTERS[c]; });
    }
    project.patterns.push(pattern);
    project.current = pattern.id;
    return pattern;
  }

  function newProject(kits = []) {
    const project = { version: VERSION, bpm: 120, swing: 0, humanize: 15, metronome: false, sound: 'punchy', kits, solo: null, rows: [], patterns: [], current: null };
    for (const id of ['kick', 'snare', 'hatClosed', 'hatOpen', 'tomHigh', 'tomMid', 'tomFloor', 'crash', 'ride', 'sideStick']) project.rows.push(newRow(id, project));
    addStarter(project, STARTERS[0]);
    return project;
  }

  function snap(notes, step) {
    const out = {};
    let moved = 0;
    for (const [tick, velocity] of Object.entries(notes)) {
      const to = Math.round(tick / step) * step;
      if (to !== Number(tick)) moved++;
      out[to] = Math.max(out[to] ?? 0, velocity);
    }
    return { notes: out, moved };
  }

  function snapPattern(pattern) {
    let moved = 0;
    for (const id of Object.keys(pattern.notes)) {
      const result = snap(pattern.notes[id], stepTicks(pattern));
      pattern.notes[id] = result.notes;
      moved += result.moved;
    }
    return moved;
  }

  const audible = (project, row) => (project.solo ? project.solo === row.id : !row.muted);

  function swingTicks(project, pattern, tick) {
    const step = stepTicks(pattern);
    if (pattern.steps === 'triplet' || (tick % barTicks(pattern)) % (2 * step) !== step) return 0;
    return ((project.swing / 100) * step) / 3;
  }

  function events(project, pattern) {
    const end = patternTicks(pattern), out = [];
    for (const row of project.rows) {
      if (!audible(project, row)) continue;
      for (const [t, velocity] of Object.entries(pattern.notes[row.id] ?? {})) {
        const tick = Number(t);
        if (tick < end) out.push({ row, tick, at: tick + swingTicks(project, pattern, tick), velocity });
      }
    }
    return out.sort((a, b) => a.at - b.at);
  }

  const secondsPerTick = (project) => 60 / project.bpm / PPQ;

  // A reference sound is a built-in style, or a saved version: a style plus settings per instrument.
  function soundOf(project, row) {
    const kit = project.kits.find((k) => k.id === project.sound);
    const style = kit ? kit.base : project.sound;
    return { style, tweak: { ...NEUTRAL, ...(isSample(row) ? { room: 0 } : kit?.tweaks[row.instrument]), ...row.tweaks[tweakKey(project, row)] } };
  }

  function validate(p) {
    const check = (ok, what) => { if (!ok) throw new Error(`This is not a valid drum project: ${what}`); };
    const within = (v, low, high) => Number.isFinite(v) && v >= low && v <= high;
    const tweakOk = (t) => t && Object.entries(t).every(([k, v]) => k in NEUTRAL && within(v, -12, 12));
    check(p && typeof p === 'object', 'no project data');
    check(p.version === VERSION, `unsupported version ${p.version}`);
    check(within(p.bpm, 40, 240) && within(p.swing, 0, 100) && within(p.humanize, 0, 100) && typeof p.metronome === 'boolean', 'tempo settings');
    check(Array.isArray(p.kits) && p.kits.every((k) => typeof k.id === 'string' && typeof k.name === 'string' && Object.hasOwn(STYLES, k.base) && k.tweaks && Object.values(k.tweaks).every(tweakOk)), 'saved sounds');
    check(Object.hasOwn(STYLES, p.sound) || p.kits.some((k) => k.id === p.sound), 'reference sound');
    check(Array.isArray(p.rows) && p.rows.every((r) => typeof r.id === 'string' && typeof r.name === 'string' && (Object.hasOwn(INSTRUMENTS, r.instrument) || (isSample(r) && typeof r.sample === 'string'))
      && within(r.pan, -1, 1) && within(r.volume, 0, 1.5) && Number.isInteger(r.mixer) && within(r.mixer, 1, 99) && typeof r.muted === 'boolean' && r.tweaks && Object.values(r.tweaks).every(tweakOk)), 'instrument rows');
    const ids = new Set(p.rows.map((r) => r.id));
    check(ids.size === p.rows.length, 'duplicate rows');
    check(p.solo === null || ids.has(p.solo), 'solo row');
    check(Array.isArray(p.patterns) && p.patterns.length > 0, 'patterns');
    for (const t of p.patterns) {
      check(typeof t.id === 'string' && typeof t.name === 'string' && Object.hasOwn(METERS, t.meter) && Object.hasOwn(STEPS, t.steps) && [1, 2, 3, 4].includes(t.bars) && t.notes, 'pattern settings');
      check(t.steps !== 'triplet' || allowsTriplets(t.meter), 'triplets in this time signature');
      for (const [row, notes] of Object.entries(t.notes)) {
        check(ids.has(row), 'steps of an unknown row');
        for (const [tick, v] of Object.entries(notes)) check(tick % stepTicks(t) === 0 && tick >= 0 && Number.isInteger(v) && within(v, 1, 127), 'steps');
      }
    }
    check(p.patterns.some((t) => t.id === p.current), 'current pattern');
    return p;
  }

  const api = { PPQ, METERS, STEPS, STARTERS, DEFAULT_VELOCITY, newId, stepTicks, barTicks, patternTicks, allowsTriplets, gridOf, newRow, newSampleRow, isSample, infoOf, samplesIn, tweakKey, newPattern, addStarter, newProject, snap, snapPattern, audible, events, swingTicks, secondsPerTick, soundOf, validate };
  if (node) module.exports = api;
  else root.DrumProject = api;
})(typeof self !== 'undefined' ? self : globalThis);
