const test = require('node:test');
const assert = require('node:assert');
const { renderSample, SR } = require('../js/engine.js');
const P = require('../js/project.js');
const X = require('../js/exports.js');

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
