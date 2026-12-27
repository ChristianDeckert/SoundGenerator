const test = require('node:test');
const assert = require('node:assert');
const { SR } = require('../js/engine.js');
const { createEffects } = require('../js/effects.js');
const P = require('../js/project.js');
const X = require('../js/exports.js');

const FX = createEffects(SR);
const top = (x) => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0);
const project = () => {
  const p = P.newProject();
  const bar = P.songBarTicks(p), pattern = p.patterns[0];
  p.song.clips.push({ id: 'a', track: p.song.tracks[0].id, pattern: pattern.id, start: bar, length: P.patternTicks(pattern) * 2, offset: 0 });
  return { p, bar, pattern };
};

test('version 1 projects are upgraded', () => {
  const old = P.newProject();
  old.version = 1; delete old.song; delete old.mixer;
  assert.equal(P.validate(old).version, 4);
  assert.equal(old.song.tracks.length, 8);
});

test('pattern blocks repeat, shift, cut and mute their notes', () => {
  const { p, bar, pattern } = project(), clip = p.song.clips[0];
  const once = P.events(p, pattern).length;
  assert.equal(P.songEvents(p).length, once * 2);
  assert.equal(P.songEvents(p)[0].tick, bar);
  assert.equal(P.songTicks(p), bar * 5);
  clip.length = bar; clip.offset = bar;
  assert.deepEqual(P.songEvents(p).map((e) => e.tick), P.events(p, pattern).filter((e) => e.tick >= bar).map((e) => e.tick));
  p.song.tracks[0].muted = true;
  assert.equal(P.songEvents(p).length, 0);
  P.validate(JSON.parse(JSON.stringify(p)));
  clip.pattern = 'gone';
  assert.throws(() => P.validate(p), /song blocks/);
});

test('song position follows the time signature', () => {
  const { p } = project();
  p.song.meter = '7/8';
  assert.deepEqual(P.songPosition(p, 336 + 96 + 24), { bar: 2, beat: 2, step: 2 });
  assert.equal(P.beatsIn(p.song.meter, 0, 672).filter((b) => b.bar).length, 2);
});

test('a neutral strip changes nothing and the limiter never exceeds its ceiling', () => {
  const x = Float32Array.from({ length: 5000 }, (_, i) => Math.sin(i / 9)), y = x.slice(), z = x.slice();
  FX.createStrip().process(y, z);
  assert.deepEqual(y, x);
  const loud = Float32Array.from({ length: 20000 }, (_, i) => (i % 3000 < 40 ? 3 : 0.4) * Math.sin(i / 5)), other = loud.slice();
  const master = FX.createStrip({ limiter: true });
  master.process(loud, other);
  assert.ok(top(loud) <= FX.CEILING + 1e-6 && top(loud) > 0.9);
});

test('equalizer, drive and compressor do what their names say', () => {
  const gainAt = (freq, params) => {
    const x = Float32Array.from({ length: SR }, (_, i) => 0.1 * Math.sin((2 * Math.PI * freq * i) / SR)), strip = FX.createStrip();
    strip.set(params); strip.process(x, x.slice());
    return 20 * Math.log10(top(x.subarray(SR / 2)) / 0.1);
  };
  assert.ok(Math.abs(gainAt(30, { low: 12 }) - 12) < 1.5 && Math.abs(gainAt(3000, { low: 12 })) < 0.5);
  assert.ok(Math.abs(gainAt(16000, { high: -12 }) + 12) < 1.5 && Math.abs(gainAt(200, { high: -12 })) < 0.5);
  assert.ok(Math.abs(gainAt(1000, { mid: 9, midFreq: 1000 }) - 9) < 0.3);
  const x = Float32Array.from({ length: SR }, (_, i) => (i < SR / 2 ? 0.9 : 0.09) * Math.sin(i / 20)), strip = FX.createStrip();
  strip.set({ comp: 1, drive: 0.5 }); strip.process(x, x.slice());
  assert.ok(top(x.subarray(SR / 4, SR / 2)) / top(x.subarray(SR * 0.9)) < 6 && x.every(Number.isFinite));
});

const hit = (seconds, more = {}) => ({ mixer: 1, name: 'x', seconds, gain: 1, pan: 0, left: new Float32Array(3000).fill(0.5), right: new Float32Array(3000).fill(0.5), ...more });
const mixer = { master: { ...FX.NEUTRAL_STRIP, limiter: true }, strips: {} };

test('mixdown keeps length and timing, wraps loops and lets hats choke', async () => {
  const seconds = 0.5, length = SR / 2, level = 0.5 * FX.HEADROOM;
  const { mix } = await X.mixdown({ hits: [hit(0.25)], seconds, loop: true, mixer });
  assert.equal(mix.left.length, length);
  assert.ok(Math.abs(mix.left[SR / 4]) > level * 0.99 && mix.left[SR / 4 - 1] === 0);
  const wrapped = (await X.mixdown({ hits: [hit((length - 1000) / SR)], seconds, loop: true, mixer })).mix;
  assert.ok(wrapped.left[0] > level * 0.99 && wrapped.left[1999] > level * 0.99 && wrapped.left[2001] === 0);
  const open = (await X.mixdown({ hits: [hit((length - 1000) / SR)], seconds, loop: false, mixer })).mix;
  assert.equal(open.left.length, length + 2000);
  const choked = (await X.mixdown({ hits: [hit(0, { chokeable: true, chokes: true }), hit(0.02, { chokes: true, gain: 0, mixer: 2 })], seconds, loop: false, mixer })).mix;
  assert.ok(choked.left[2900] < level * 0.1);
});

test('separate tracks add up to the mix', async () => {
  const hits = [hit(0.1), hit(0.12, { mixer: 5, pan: 0.5, gain: 0.4 })], tracks = [];
  const options = { hits, seconds: 0.5, loop: false, mixer: { master: { ...FX.NEUTRAL_STRIP, limiter: false }, strips: { 5: { ...FX.NEUTRAL_STRIP, drive: 0.4 } } } };
  await X.mixdown({ ...options, onTrack: (k) => { tracks.push(k); } });
  const { mix } = await X.mixdown(options);
  assert.deepEqual(tracks.map((k) => k.mixer), [1, 5]);
  for (let i = 0; i < mix.left.length; i += 7) assert.ok(Math.abs(tracks[0].left[i] + tracks[1].left[i] - mix.left[i]) < 1e-6);
});
