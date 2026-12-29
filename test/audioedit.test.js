const test = require('node:test');
const assert = require('node:assert');
const E = require('../js/audioedit.js');

const RATE = 44100;
const tone = (seconds, hz = 440, level = 0.5) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => level * Math.sin((2 * Math.PI * hz * i) / RATE));
const peak = (x, from = 0, to = x.length / RATE) => x.subarray(Math.round(from * RATE), Math.round(to * RATE)).reduce((m, y) => Math.max(m, Math.abs(y)), 0);
const near = (a, b, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not close to ${b}`);
const play = (edit, x = tone(edit.to)) => E.render([x], edit, RATE).channels[0];

test('without changes the sound stays exactly the same', () => {
  const x = tone(2), edit = E.fresh(2);
  assert.deepEqual(play(edit, x), x);
  assert.ok(E.isNeutral(edit, 2));
  assert.ok(E.valid(edit));
});

test('the start and end can be moved, and parts cut out and restored', () => {
  const edit = E.cutOut({ ...E.fresh(4), from: 1, to: 3.5 }, 2, 2.5);
  near(E.lengthOf(edit), 2, 1e-9);
  assert.equal(play(edit, tone(4)).length, 2 * RATE);
  assert.deepEqual(E.pieces(edit), [[1, 2], [2.5, 3.5]]);
  assert.deepEqual(E.cutOut(edit, 1.8, 2.2).cuts, [[1.8, 2.5]]);
  assert.deepEqual(E.restore(edit, 1.5, 2.25).cuts, [[2.25, 2.5]]);
  assert.deepEqual(E.keepOnly(edit, 1.5, 3).from, 1.5);
});

test('a cut at the edge moves the edge, and something always stays', () => {
  const edit = E.fresh(4), start = E.cutOut(edit, 0, 1), end = E.cutOut(start, 3, 4);
  assert.deepEqual([end.from, end.to, end.cuts], [1, 3, []]);
  assert.equal(E.cutOut(edit, 0, 4), null);
  assert.equal(E.keepOnly(E.cutOut(edit, 1, 2), 1.2, 1.8), null);
});

test('a part gets its own volume, and later ones replace earlier ones', () => {
  let edit = E.setVolume(E.fresh(3), 1, 2, -6);
  const y = play(edit);
  near(peak(y, 0.1, 0.9), 0.5); near(peak(y, 1.1, 1.9), 0.25); near(peak(y, 2.1, 2.9), 0.5);
  edit = E.setVolume(edit, 1.5, 2.5, E.SILENT);
  assert.deepEqual(edit.parts, [[1, 1.5, -6], [1.5, 2.5, E.SILENT]]);
  assert.equal(peak(play(edit), 1.6, 2.4) < 1e-6, true);
  assert.deepEqual(E.setVolume(edit, 0, 3, 0).parts, []);
});

test('volume, fades and too much volume', () => {
  near(peak(play({ ...E.fresh(1), boost: -6 })), 0.25);
  const faded = play({ ...E.fresh(4), fadeIn: 1, fadeOut: 1 });
  assert.ok(peak(faded, 0, 0.2) < 0.03 && peak(faded, 3.8, 4) < 0.03);
  near(peak(faded, 1.5, 2.5), 0.5);
  const loud = E.render([tone(1)], { ...E.fresh(1), boost: 24 }, RATE);
  assert.ok(loud.peak > 1);
  near(peak(loud.channels[0]), 0.97, 0.001);
  const best = E.render([tone(1)], { ...E.fresh(1), boost: E.fullVolume(0.5) }, RATE).peak;
  assert.ok(best <= 0.98 && best > 0.9);
  // Both fades together are never longer than the sound.
  assert.ok(play({ ...E.fresh(1), fadeIn: 10, fadeOut: 10 }).every(Number.isFinite));
});

test('rumble, bass, treble and noise in pauses', () => {
  const heard = (hz, change) => peak(play({ ...E.fresh(1), ...change }, tone(1, hz)), 0.3, 0.9);
  assert.ok(heard(30, { rumble: 0.5 }) < 0.05);
  near(heard(1000, { rumble: 0.5 }), 0.5, 0.02);
  near(heard(40, { bass: -12 }), 0.126, 0.02); near(heard(5000, { bass: -12 }), 0.5, 0.02);
  near(heard(15000, { treble: -12 }), 0.126, 0.02); near(heard(300, { treble: -12 }), 0.5, 0.02);
  const x = tone(3);
  for (let i = RATE; i < 2 * RATE; i++) x[i] *= 0.01;
  const y = play({ ...E.fresh(3), noise: 0.75 }, x);
  assert.equal(peak(y, 1.5, 1.9), 0);
  near(peak(y, 0.1, 0.9), 0.5); near(peak(y, 2, 2.05), 0.5);
});

test('cuts and starts do not click', () => {
  const x = new Float32Array(3 * RATE).fill(0.5), y = play(E.cutOut({ ...E.fresh(3), from: 0.5 }, 1, 2), x);
  for (let i = 1; i < y.length; i++) assert.ok(Math.abs(y[i] - y[i - 1]) < 0.01);
  assert.equal(y[0], 0);
});

test('times are found in both directions', () => {
  const edit = E.cutOut({ ...E.fresh(4), from: 1 }, 2, 3);
  near(E.toEdited(edit, 3.5), 1.5, 1e-9); near(E.toEdited(edit, 0), 0, 1e-9); near(E.toEdited(edit, 2.5), 1, 1e-9);
  near(E.toOriginal(edit, 1.5), 3.5, 1e-9); near(E.toOriginal(edit, 1), 3, 1e-9); near(E.toOriginal(edit, 1, true), 2, 1e-9);
});

test('song blocks keep their words in place', () => {
  const shown = { ...E.fresh(10), from: 0.2, to: 9 }, next = { ...shown, from: 1.2, boost: 3 };
  // A whole recording follows the new start.
  const whole = E.moveBlock({ from: 0.2, to: 9 }, null, shown, next);
  near(whole.from, 0, 1e-9); near(whole.to, 7.8, 1e-9); near(whole.first, 1, 1e-9); near(whole.last, 0, 1e-9);
  // A part of it that is still there does not move.
  const part = E.moveBlock({ from: 3, to: 4 }, null, shown, next);
  near(part.from, 1.8, 1e-9); near(part.to, 2.8, 1e-9); assert.equal(part.first, 0);
  assert.equal(E.moveBlock({ from: 0.5, to: 1 }, null, shown, next), null);
  // Widening it again brings the beginning back.
  const back = E.moveBlock({ from: 0, to: 7.8 }, next, next, shown);
  near(back.first, -1, 1e-9); near(back.to - back.from, 8.8, 1e-9);
});

test('damaged settings are refused', () => {
  const ok = E.setVolume(E.cutOut(E.fresh(5), 1, 2), 3, 4, -6);
  assert.ok(E.valid(JSON.parse(JSON.stringify(ok))));
  for (const bad of [null, {}, { ...ok, boost: 99 }, { ...ok, cuts: [[2, 1]] }, { ...ok, cuts: [[1, 3], [2, 4]] }, { ...ok, parts: [[1, 2]] }, { ...ok, to: -1 }, { ...ok, noise: 'x' }]) assert.ok(!E.valid(bad));
});
