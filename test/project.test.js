const test = require('node:test');
const assert = require('node:assert');
const { renderSample, SR } = require('../js/engine.js');
const P = require('../js/project.js');
const X = require('../js/exports.js');
const M = require('../js/melody.js');
const { NEUTRAL_CHANNEL } = require('../js/effects.js').createEffects(SR);

const tone = Float32Array.from({ length: SR / 2 }, (_, i) => 0.5 * Math.sin(i / 20) * Math.exp(-i / 5000));
const sample = { left: tone, right: tone.map((y) => y / 2) };

test('imported audio is unchanged at neutral settings', () => {
  const out = renderSample(sample, 'punchy');
  for (let i = 20; i < 9000; i++) assert.ok(Math.abs(out.left[i] - tone[i]) < 1e-6 && Math.abs(out.right[i] - tone[i] / 2) < 1e-6);
});

test('imported audio follows tuning, velocity and extreme settings', () => {
  assert.ok(renderSample(sample, 'punchy', { tweak: { tune: 7 } }).left.length < renderSample(sample, 'punchy').left.length);
  const top = (s) => s.left.reduce((m, y) => Math.max(m, Math.abs(y)), 0);
  assert.ok(top(renderSample(sample, 'punchy', { velocity: 0.4 })) < 0.2);
  const wild = renderSample(sample, '80s', { tweak: { tune: -7, decay: 0.4, attack: 2, brightness: 1, room: 4 } });
  assert.ok(wild.left.every(Number.isFinite) && top(wild) <= 0.98);
  assert.throws(() => renderSample(undefined, 'punchy'), /missing/);
});

test('imported rows are valid, keep settings across reference sounds and export to MIDI', () => {
  const project = P.newProject();
  const row = P.newSampleRow('s1', 'My clap', project);
  project.rows.push(row);
  row.tweaks[P.tweakKey(project, row)] = { tune: 3 };
  project.sound = '70s';
  assert.equal(P.soundOf(project, row).tweak.tune, 3);
  project.patterns[0].notes[row.id] = { 0: 100 };
  P.validate(JSON.parse(JSON.stringify(project)));
  assert.ok([...X.midi(project, { events: P.events(project, project.patterns[0]), meter: "4/4", ticks: 768 })].join().includes('153,84,100'));
  delete row.sample;
  assert.throws(() => P.validate(project), /instrument rows/);
});

test('the first nine rows have their own key, and one more key plays the selected row', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}` })), project = { rows };
  [...P.ROW_KEYS].forEach((key, i) => assert.equal(P.rowOfKey(project, key, 'r11'), rows[i]));
  for (const row of rows) assert.equal(P.rowOfKey(project, P.SELECTED_KEY, row.id), row);
  assert.equal(P.rowOfKey(project, P.SELECTED_KEY, null), undefined);
  assert.equal(P.rowOfKey({ rows: rows.slice(0, 2) }, 'd', 'r0'), undefined);
  for (const key of ['', 'as', 'q', 'shift']) assert.equal(P.rowOfKey(project, key, 'r0'), undefined);
  assert.ok(!`${P.ROW_KEYS}rm123? `.includes(P.SELECTED_KEY));
});

test('more than 99 rows still make a project that opens again', () => {
  const p = P.newProject();
  while (p.rows.length < 105) p.rows.push(P.newRow('kick', p));
  assert.ok(P.validate(JSON.parse(JSON.stringify(p))));
});

test('a coarser grid keeps the last hit inside the pattern and leaves hits behind the end alone', () => {
  assert.deepEqual(P.snap({ 360: 100, 408: 90 }, 48, 384), { notes: { 336: 100, 432: 90 }, moved: 2 });
});

const copy = (x) => JSON.parse(JSON.stringify(x));
const STRIP = { ...NEUTRAL_CHANNEL, low: 4, reverb: 0.5, volume: 0.8 };
const { volume: _, ...NEUTRAL_EFFECTS } = NEUTRAL_CHANNEL;
const addLoop = (p, more) => { const l = Object.assign(P.newLoop(p, M.STARTERS[0]), more); p.loops.push(l); p.loop = l.id; return l; };
const soundWith = (effects, more) => ({ instrument: 'organ', tone: { ...M.toneOf('organ'), drive: 0.9 }, effects: effects && { ...NEUTRAL_EFFECTS, ...effects }, ...more });
const fillMixer = (p) => { while (P.freeLoopMixer(p) !== null) addLoop(p); };

test('another sound leaves the rest of the loop alone', () => {
  const p = P.newProject(), loop = addLoop(p, { pan: 0.4, volume: 0.7, sound: 'fold' }), sound = soundWith({ delay: 0.3 }, { id: 'fnew' });
  p.mixer.strips[loop.mixer] = { ...STRIP };
  const { instrument, tone, sound: id, ...rest } = copy(loop);
  assert.equal(P.putSound(p, loop, sound), null);
  const { instrument: now, tone: turned, sound: from, ...kept } = copy(loop);
  assert.deepEqual(kept, rest);
  assert.deepEqual([now, turned, from], ['organ', sound.tone, 'fnew']);
  assert.notEqual(loop.tone, sound.tone);
  assert.deepEqual(p.mixer.strips[loop.mixer], { ...NEUTRAL_CHANNEL, delay: 0.3, volume: 0.8 });
  P.validate(copy(p));
  // A ready-made sound has no effects and belongs to no saved one.
  assert.equal(P.putSound(p, loop, soundWith(null)), null);
  assert.ok(!('sound' in loop));
  assert.deepEqual(p.mixer.strips[loop.mixer], { ...NEUTRAL_CHANNEL, delay: 0.3, volume: 0.8 });
});

test('a sound with other effects leaves a shared mixer number, and only then', () => {
  const p = P.newProject(), first = addLoop(p), second = addLoop(p, { mixer: first.mixer });
  p.mixer.strips[first.mixer] = { ...STRIP };
  const number = first.mixer;
  const same = Object.fromEntries(P.EFFECTS.map((k) => [k, STRIP[k]]));
  for (const effects of [null, same]) {
    assert.equal(P.putSound(p, second, soundWith(effects)), null);
    assert.equal(second.mixer, number);
  }
  const before = copy(first), moved = P.putSound(p, second, soundWith({ drive: 0.6 }));
  assert.ok(moved !== number && moved === second.mixer && moved >= 41);
  assert.deepEqual([copy(first), p.mixer.strips[number]], [before, STRIP]);
  assert.deepEqual(p.mixer.strips[moved], { ...NEUTRAL_CHANNEL, drive: 0.6, volume: 0.8 });
  assert.equal(P.putSound(p, second, soundWith({ drive: 0.7 })), null);
  P.validate(copy(p));
});

test('a number shared with a row or a track with audio counts as shared', () => {
  const p = P.newProject(), loop = addLoop(p), [track] = p.song.tracks;
  assert.deepEqual(P.usersOf(p, loop.mixer), [loop]);
  track.mixer = loop.mixer;
  assert.deepEqual(P.usersOf(p, loop.mixer), [loop]);
  p.song.audio.push({ id: 's1', name: 'Voice' });
  p.song.clips.push({ id: 'c1', track: track.id, audio: 's1', start: 0, seconds: 1, from: 0 });
  p.rows[0].mixer = loop.mixer;
  assert.deepEqual(P.usersOf(p, loop.mixer), [p.rows[0], loop, track]);
  assert.notEqual(P.putSound(p, loop, soundWith({ drive: 0.6 })), null);
});

test('without a free mixer number nothing is changed', () => {
  const p = P.newProject(), first = addLoop(p), second = addLoop(p, { mixer: first.mixer });
  fillMixer(p);
  assert.equal(P.newLoop(p, M.STARTERS[0]).mixer, 99);
  const before = copy(p);
  assert.throws(() => P.putSound(p, second, soundWith({ drive: 0.6 })), /no free mixer number/);
  assert.throws(() => P.ownChannel(p, second), /no free mixer number/);
  assert.deepEqual(copy(p), before);
  assert.equal(P.putSound(p, second, soundWith(null)), null);
});

test('a copy gets a channel of its own that sounds the same', () => {
  const p = P.newProject(), loop = addLoop(p), [row] = p.rows;
  for (const [item, list, lowest] of [[loop, p.loops, 41], [row, p.rows, 1]]) {
    p.mixer.strips[item.mixer] = { ...STRIP };
    const twin = { ...structuredClone(item), id: 'copy' }, number = P.ownChannel(p, twin);
    list.push(twin);
    assert.ok(number === twin.mixer && number !== item.mixer && number >= lowest);
    assert.deepEqual(p.mixer.strips[number], STRIP);
    p.mixer.strips[number].low = -9;
    assert.equal(p.mixer.strips[item.mixer].low, 4);
  }
  assert.ok(p.rows.at(-1).mixer < 21);
});

test('new loops, rows and tracks do not inherit the effects of deleted ones', () => {
  const p = P.newProject(), loop = addLoop(p), row = p.rows.at(-1), track = p.song.tracks.at(-1);
  for (const { mixer } of [loop, row, track]) p.mixer.strips[mixer] = { ...STRIP };
  p.loops.pop(); p.rows.pop(); p.song.tracks.pop();
  const before = copy(p), next = P.newLoop(p, M.STARTERS[0]);
  assert.deepEqual(copy(p), before);
  assert.equal(next.mixer, loop.mixer);
  P.clearLeftover(p, next.mixer);
  p.loops.push(next);
  p.rows.push(P.newRow('kick', p));
  const added = P.addTrack(p);
  assert.deepEqual([p.rows.at(-1).mixer, added.mixer, p.song.tracks.at(-1)], [row.mixer, track.mixer, added]);
  assert.deepEqual(p.mixer.strips, {});
  p.mixer.strips[next.mixer] = { ...STRIP };
  P.clearLeftover(p, next.mixer);
  assert.deepEqual(p.mixer.strips[next.mixer], STRIP);
});
