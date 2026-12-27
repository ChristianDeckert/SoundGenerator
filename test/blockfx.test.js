const test = require('node:test');
const assert = require('node:assert/strict');
const { SR } = require('../js/engine.js');
const { BLOCK_EFFECTS, applyEffects, toggleEffect, speedOf } = require('../js/blockfx.js');
const P = require('../js/project.js');
const X = require('../js/exports.js');

const BEAT = 22000, N = BEAT * 4;
const tone = (hz, n = N) => Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / SR));
const rms = (x, from = 0, to = x.length) => Math.sqrt(x.subarray(from, to).reduce((s, v) => s + v * v, 0) / (to - from));
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} ${b}`);

test('every block effect keeps the length, stays finite and ends without a click', () => {
  for (const name of Object.keys(BLOCK_EFFECTS)) {
    const y = applyEffects(tone(440, Math.ceil(N * speedOf({ effects: [name] }))), [name], BEAT, N);
    assert.equal(y.length, N, name);
    assert.ok(y.every((v) => Number.isFinite(v) && Math.abs(v) <= 1), name);
    assert.ok(Math.abs(y[N - 1]) < 0.01, name);
    assert.ok(rms(y) > 0.02, name);
  }
});

test('reverse and half speed move sounds to the right place', () => {
  const click = new Float32Array(N); click[1000] = 1;
  assert.equal(applyEffects(click, ['reverse'], BEAT, N)[N - 1001], 1);
  assert.equal(applyEffects(click.slice(0, N / 2), ['half'], BEAT, N)[2000], 1);
  assert.equal(applyEffects(click.slice(0, N / 2), ['half', 'reverse'], BEAT, N)[N - 2002], 1);
});

test('stutter repeats the start of each beat, chop leaves gaps and a tape stop ends in silence', () => {
  const ramp = Float32Array.from({ length: N }, (_, i) => i / N), stutter = applyEffects(ramp, ['stutter'], BEAT, N), slice = BEAT / 4;
  for (const beat of [0, 1, 2]) for (const k of [1, 2, 3]) near(stutter[beat * BEAT + k * slice + 2000], ramp[beat * BEAT + 2000], 1e-3);
  const chop = applyEffects(tone(440), ['chop'], BEAT, N);
  assert.ok(rms(chop, BEAT / 4, BEAT / 2) < 1e-6 && rms(chop, 500, BEAT / 4 - 500) > 0.3);
  const stop = applyEffects(tone(440), ['tapeStop'], BEAT, N);
  assert.ok(rms(stop, 0, N - 2 * BEAT) > 0.3 && rms(stop, N - 1000) < 0.05);
});

test('filters open, close and cut as named', () => {
  const high = tone(6000), part = N / 8, level = (e) => { const y = applyEffects(high, [e], BEAT, N); return [rms(y, 0, part), rms(y, N - 2 * part, N - part)]; };
  const [a, b] = level('opening'), [c, d] = level('closing');
  assert.ok(a < 0.02 && b > 0.2 && c > 0.2 && d < 0.02, [a, b, c, d].join());
  assert.ok(rms(applyEffects(tone(60), ['telephone'], BEAT, N)) < 0.03 && rms(applyEffects(tone(1200), ['telephone'], BEAT, N)) > 0.2);
});

test('effects can be combined, but not two that cancel each other out', () => {
  assert.deepEqual(toggleEffect(undefined, 'reverse'), ['reverse']);
  assert.deepEqual(toggleEffect(['lofi'], 'reverse'), ['reverse', 'lofi']);
  assert.deepEqual(toggleEffect(['opening', 'lofi'], 'closing'), ['closing', 'lofi']);
  assert.deepEqual(toggleEffect(['reverse'], 'reverse'), []);
});

test('projects keep block effects and refuse unknown ones', () => {
  const p = P.newProject();
  p.song.clips.push({ id: 'a', track: p.song.tracks[0].id, pattern: p.patterns[0].id, start: 0, length: 384, offset: 0, effects: ['reverse', 'lofi'] });
  const copy = () => JSON.parse(JSON.stringify(p));
  assert.deepEqual(P.validate(copy()).song.clips[0].effects, ['reverse', 'lofi']);
  assert.equal(P.songEvents(p, (c) => !c.effects).length, 0);
  assert.ok(P.songEvents(p).length > 0);
  for (const bad of [null, [], 'reverse', ['toString'], ['reverse', 'reverse']]) { p.song.clips[0].effects = bad; assert.throws(() => P.validate(copy()), /song blocks/); }
});

test('one sound of a block is joined to one piece, with chokes from the others', () => {
  const x = new Float32Array(4000).fill(0.5), hit = (id, at, more) => ({ id, at, gain: 1, left: x, right: x, ...more });
  const hits = [hit('open', 100, { chokeable: true }), hit('closed', 1100, { chokes: true }), hit('open', 7000, { chokeable: true })];
  const { left } = X.layBlock(hits, (h) => h.id === 'open', 8000);
  assert.ok(left.length === 8000 && left[99] === 0 && left[100] === 0.5 && left[1099] === 0.5 && left[4000] < 0.01 && left[7999] === 0.5);
});
