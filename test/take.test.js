const test = require('node:test');
const assert = require('node:assert');
const { createHash } = require('node:crypto');
const { SR } = require('../js/engine.js');
const P = require('../js/project.js');
const M = require('../js/melody.js');
const T = require('../js/take.js');
const X = require('../js/exports.js');
const { createEffects } = require('../js/effects.js');
const { createInstruments } = require('../js/instruments.js');
const { createSynth } = require('../js/synth.js');
const { createKeys } = require('../js/keys.js');
const { createGuitar } = require('../js/guitar.js');
const { createWind } = require('../js/wind.js');
const { encodeWav24 } = require('../js/wav.js');

const copy = (x) => JSON.parse(JSON.stringify(x));
function setup({ swing = 0, meter = '4/4', steps = '16', bars = 1 } = {}) {
  const p = P.newProject();
  Object.assign(p, { swing });
  Object.assign(p.patterns[0], { meter, steps, bars, notes: {} });
  const loop = P.newLoop(p, M.EMPTY[0]);
  Object.assign(loop, { meter, bars, chords: M.fitChords(loop.chords, bars) });
  p.loops.push(loop); p.loop = loop.id;
  return { p, pattern: p.patterns[0], loop, row: p.rows[0].id };
}
const play = (take, start, end, pitch = 60, v = 110) => take.lift(take.press(start, [pitch], [{ v }]), end);

test('steps land on the slot whose real time is nearest, on every grid', () => {
  for (const [steps, meter] of [['8', '4/4'], ['16', '4/4'], ['triplet', '4/4'], ['16', '6/8'], ['16', '7/8'], ['8', '7/8']]) for (const swing of [0, 100]) {
    const { p, pattern, row } = setup({ swing, meter, steps, bars: 2 }), step = P.stepTicks(pattern), end = P.patternTicks(pattern);
    for (let tick = 0; tick < end; tick += step) for (const off of [-0.3, 0, 0.3]) {
      const take = T.stepTake(p, pattern), at = tick + P.swingTicks(p, pattern, tick) + off * step + 5 * end;
      assert.equal(take.hit(at, row, { v: 90 }).tick, tick, `${steps} ${meter} ${swing} ${tick} ${off}`);
      const saved = copy(p);
      T.merge(saved, take);
      assert.equal(saved.patterns[0].notes[row][tick], 90);
      P.validate(saved);
    }
  }
});

test('notes snap to swung sixteenths, or keep their exact time', () => {
  for (const meter of ['4/4', '6/8', '7/8']) for (const swing of [0, 100]) for (const snap of [true, false]) {
    const { p, loop } = setup({ swing, meter }), end = P.loopTicks(loop);
    for (let tick = 0; tick < end; tick += snap ? 24 : 7) {
      const take = T.noteTake(p, loop, snap), at = tick + (snap ? P.loopSwing(p, tick) : 0);
      play(take, at + 3 * end, at + 3 * end + 50);
      const [n] = take.notes, sounds = n.tick + P.loopSwing(p, n.tick);
      assert.ok(Math.abs(sounds - at) <= (snap ? 0 : 1), `${meter} ${swing} ${snap} ${tick} ${sounds}`);
      assert.equal(n.l, Math.min(snap ? 48 : 50, end - n.tick));
      const saved = copy(p);
      T.merge(saved, take);
      P.validate(saved);
    }
  }
});

test('a press just before the first beat counts, an earlier one does not', () => {
  const { p, pattern, loop, row } = setup();
  assert.equal(T.stepTake(p, pattern).hit(-11, row, { v: 1 }).tick, 0);
  assert.equal(T.stepTake(p, pattern).hit(-13, row, { v: 1 }), null);
  assert.equal(T.noteTake(p, loop, false).press(-13, [60], [{}]), null);
  const take = T.noteTake(p, loop, false);
  play(take, -10, 20);
  assert.deepEqual([take.notes[0].tick, take.notes[0].l], [0, 30]);
});

test('notes wrap at the end of their own loop and never reach beyond it', () => {
  const { p, loop } = setup(), end = P.loopTicks(loop);
  const take = T.noteTake(p, loop, true);
  play(take, end - 5, end + 40);
  assert.deepEqual([take.notes[0].tick, take.notes[0].l], [0, 48]);
  play(take, end - 48, end + 200, 62);
  assert.deepEqual([take.notes[1].tick, take.notes[1].l], [end - 48, 48]);
  play(take, 10, 11, 64);
  assert.equal(take.notes[2].l, 24);
  const held = take.press(100, [65], [{}]);
  take.end(150);
  take.lift(held, 300);
  assert.deepEqual([take.notes.length, take.notes[3].l], [4, 48]);
});

test('a note never repeats in the round it was played in, and once in every later one', () => {
  const { p, pattern, row } = setup({ steps: '8' }), take = T.stepTake(p, pattern), end = P.patternTicks(pattern);
  // Early press, long before its slot at 48 comes up.
  take.hit(27, row, { v: 100 });
  const heard = [];
  for (let at = 0; at < 4 * end; at += 24) heard.push(...take.due(at, at + 24).map((d) => d.at));
  assert.deepEqual(heard, [48 + end, 48 + 2 * end, 48 + 3 * end]);
  assert.equal(take.replaces(48, row, 48), false);
  assert.equal(take.replaces(48, row, 48 + end), true);
});

test('a note held past its own repeat is reported once, unless an equal one sounded there', () => {
  const { p, loop } = setup(), take = T.noteTake(p, loop, true), long = take.lift(take.press(2, [60, 64], [{ v: 1 }, { v: 1 }]), 380);
  assert.deepEqual(long.map((n) => [n.id, n.tick, n.l, n.first]), [[60, 0, 384, 384], [64, 0, 384, 384]]);
  // Playback has already passed tick 384 when the keys are released.
  assert.deepEqual(take.due(340, 408, long).map((d) => d.at), [384, 384]);
  assert.deepEqual(take.due(408, 384 * 3).map((d) => d.at), [768, 768]);
  assert.deepEqual(play(take, 385, 760).map((n) => n.id), []);
  assert.equal(take.notes.length, 2);
  assert.deepEqual(take.lift(long, 9), []);
});

test('with overwrite, a new round replaces the one before as soon as something is played', () => {
  const { p, pattern, row } = setup(), end = P.patternTicks(pattern), other = p.rows[1].id, at = (take) => take.notes.map((n) => [n.id === row ? 'a' : 'b', n.tick]);
  const begin = () => { const take = T.stepTake(p, pattern, true); for (const tick of [0, 96, 192, 288]) take.hit(tick, row, { v: 100 }); return take; };
  let take = begin();
  // Rounds without a note change nothing.
  assert.equal(take.due(end, 2 * end).length, 4);
  take.hit(3 * end + 96, other, { v: 90 });
  assert.deepEqual([at(take), take.due(3 * end, 4 * end).length, take.replaces(0, row, 4 * end)], [[['b', 96]], 0, false]);
  take.end(4 * end + 5);
  assert.deepEqual(at(take), [['b', 96]]);
  // Stopped halfway: the rest stays as it was in the round before.
  take = begin(); take.hit(end + 96, other, { v: 90 }); take.end(end + 200);
  assert.deepEqual(at(take), [['b', 96], ['a', 288]]);
  // A hit just before the round begins belongs to it, and stopping there loses nothing.
  take = begin(); take.hit(end - 4, row, { v: 50 }); take.end(end - 1);
  assert.deepEqual(take.notes.map((n) => [n.tick, n.v]), [[0, 50], [96, 100], [192, 100], [288, 100]]);
  take = T.stepTake(p, pattern, false); take.hit(0, row, { v: 1 }); take.hit(end + 96, row, { v: 1 });
  assert.equal(take.notes.length, 2);
});

test('with overwrite, a key held into the next round stays in its own round', () => {
  const { p, loop } = setup(), take = T.noteTake(p, loop, true, true), held = take.press(288, [60], [{ v: 1 }]);
  play(take, 384, 400, 62);
  assert.deepEqual(take.lift(held, 420), []);
  assert.deepEqual(take.notes.map((n) => n.id), [62]);
  take.end(450);
  assert.deepEqual(take.notes.map((n) => [n.id, n.tick, n.l]), [[62, 0, 24], [60, 288, 96]]);
});

test('the newest note replaces an equal one, and nothing else changes', () => {
  const { p, loop } = setup(), l = loop;
  l.notes = [{ t: 0, l: 96, p: 60, v: 80 }, { t: 24, l: 24, p: 60, v: 70 }];
  const before = copy(l), take = T.noteTake(p, l, true);
  play(take, 1, 30); play(take, 2 + 384, 80 + 384, 60, 99);
  assert.equal(T.merge(p, take), 1);
  assert.deepEqual(l.notes, [{ t: 24, l: 24, p: 60, v: 70 }, { t: 0, l: 72, p: 60, v: 99 }]);
  assert.deepEqual({ ...copy(l), notes: 0, edited: 0 }, { ...before, notes: 0, edited: 0 });
  P.validate(copy(p));
});

test('an empty take changes nothing, and a missing target is an error', () => {
  const { p, pattern, loop, row } = setup();
  loop.edited = false;
  const text = JSON.stringify(p);
  T.merge(p, T.stepTake(p, pattern)); T.merge(p, T.noteTake(p, loop, true));
  assert.equal(JSON.stringify(p), text);
  const take = T.noteTake(p, loop, true), steps = T.stepTake(p, pattern);
  play(take, 0, 30); steps.hit(0, row, { v: 100 });
  T.merge(p, take);
  assert.equal(loop.edited, true);
  p.loops = []; p.rows = [];
  assert.throws(() => T.merge(p, take), /no longer exists/);
  assert.throws(() => T.merge(p, steps), /no longer exists/);
});

test('a loop takes at most 5000 notes', () => {
  const { p, loop } = setup(); Object.assign(loop, { bars: 12, chords: M.fitChords(loop.chords, 12) });
  p.loops[0].notes = Array.from({ length: 4999 }, (_, i) => ({ t: i % 4600, l: 5, p: 40 + (i % 7), v: 90 }));
  const take = T.noteTake(p, loop, false), existing = loop.notes[10];
  play(take, existing.t, existing.t + 9, existing.p);
  assert.equal(take.full, false);
  take.lift(take.press(4500, [100, 101, 102], [{ v: 1 }, { v: 1 }, { v: 1 }]), 4520);
  assert.equal(take.full, true);
  T.merge(p, take);
  assert.equal(loop.notes.length, 5000);
  P.validate(copy(p));
});

test('the tape fills gaps with silence, and a click lands on the beat', () => {
  const first = 5000, click = 60000, late = Math.round(0.137 * SR), data = new Float32Array(SR * 3);
  // The page plays a beat at frame `click`. It comes back through the microphone `late` frames later.
  data[click + late - first] = 0.8;
  const tape = T.createTape();
  for (let i = 0; i < data.length; i += 1024) if (i !== 10240) tape.push(first + i, data.slice(i, i + 1024));
  assert.equal(tape.missing, 1024);
  const marker = 40000 / SR, sound = tape.join(), spt = 60 / 120 / 96, stop = marker + 1.5;
  const { from, seconds } = T.cut({ marker, stop, shift: late / SR, first: tape.first, frames: sound.length, rate: SR });
  assert.ok(Math.abs(seconds - 1.5) < 1e-9);
  const heard = sound.findIndex((y) => y > 0.5) / SR - from + marker;
  assert.ok(Math.abs(heard - click / SR) < 0.002 && spt > 0);
  tape.trim(first + 2048);
  assert.equal(tape.first, first + 2048);
  assert.equal(T.cut({ marker, stop, shift: -9, first, frames: sound.length, rate: SR }).from, 0);
  assert.ok(T.cut({ marker, stop: 99, shift: 0.1, first, frames: sound.length, rate: SR }).seconds < 3);
});

test('loud takes are turned down and damaged ones refused', () => {
  const x = Float32Array.from({ length: 100 }, (_, i) => 1.8 * Math.sin(i / 3)), peak = T.level(x);
  assert.ok(peak > 1.7 && Math.abs(Math.max(...x.map(Math.abs)) - 0.97) < 1e-6);
  encodeWav24({ mono: x, sampleRate: SR });
  assert.equal(T.level(new Float32Array(9)), 0);
  assert.throws(() => T.level(Float32Array.of(0, NaN)), /damaged/);
});

test('mono files have one channel, and stereo files are what they were', () => {
  const x = Float32Array.of(0, 0.5, -1, 1), mono = new DataView(encodeWav24({ mono: x, sampleRate: SR }));
  assert.deepEqual([mono.byteLength, mono.getUint16(22, true), mono.getUint16(32, true), mono.getUint32(28, true)], [44 + 12, 1, 3, SR * 3]);
  assert.equal(mono.getInt16(44 + 3 + 1, true), 4194304 >> 8);
  assert.equal(createHash('md5').update(Buffer.from(encodeWav24({ left: x, right: x.map((y) => -y / 3), sampleRate: SR }))).digest('hex'), '5d3f9af89415ef5a7608fb88ce3fec6b');
  // Ten minutes must stay below the import limit.
  assert.ok(44 + 599 * SR * 3 < 150 * 1048576);
});

test('a microphone take finds a free, audible track', () => {
  const { p } = setup(), { tracks, clips } = p.song, [a, b, c] = tracks, add = (track, more) => clips.push({ id: `${clips.length}`, track: track.id, ...more });
  const find = (start, ticks, previous) => T.trackFor(p, start, ticks, previous)?.id;
  assert.equal(find(0, 100), a.id);
  add(a, { pattern: p.current, start: 0, length: 384, offset: 0 });
  assert.equal(find(0, 100), b.id);
  assert.equal(find(1000, 100), b.id);
  assert.equal(find(1000, 100, a.id), a.id);
  add(b, { audio: 'x', start: 500, from: 0, seconds: 1 });
  assert.equal(find(0, 500), b.id);
  assert.equal(find(0, 501), c.id);
  c.muted = true;
  assert.equal(find(0, 501), tracks[3].id);
  p.song.solo = a.id;
  assert.equal(find(0, 501), undefined);
});

test('a mono take is equally loud on both sides of an export', async () => {
  const { p } = setup(), x = Float32Array.from({ length: 9000 }, (_, i) => 0.4 * Math.sin(i / 7));
  const { mix } = await X.mixdown({ hits: [{ mixer: 21, name: 'x', seconds: 0, gain: 1, left: x, right: x }], seconds: 0.3, loop: false, mixer: p.mixer, secondsPerTick: P.secondsPerTick(p) });
  assert.deepEqual(mix.left, mix.right);
});

// The same effects as in the player's audio graph, fed in blocks of 128 as the browser does.
test('a song with a synth loop, a mono take, reverb and delay sounds the same in playback and export', async () => {
  const { p } = setup(), FX = createEffects(SR), spt = P.secondsPerTick(p), { mixer } = p;
  const loop = P.newLoop(p, M.STARTERS.find((s) => M.INSTRUMENTS[s.instrument].family === 'synth'));
  const { left, right } = createInstruments(SR, createSynth, createKeys, createGuitar, createWind).renderLoop({ ...loop, ticks: 384, notes: loop.notes.filter((n) => n.t < 384), spt, swing: 0, humanize: 0 });
  const mono = Float32Array.from({ length: SR }, (_, i) => 0.5 * Math.sin(i / 11) * Math.min(1, i / 500, (SR - i) / 500));
  mixer.strips = { 21: { ...FX.NEUTRAL_CHANNEL, delay: 0.6 }, 41: { ...FX.NEUTRAL_CHANNEL, reverb: 0.7, low: 3 } };
  const hits = [{ mixer: 41, name: 'loop', seconds: 0, gain: 0.8, left, right }, { mixer: 21, name: 'take', seconds: 0.5, gain: 1, left: mono, right: mono }];
  const { mix } = await X.mixdown({ hits, seconds: 2, loop: false, mixer, secondsPerTick: spt }), size = Math.ceil(mix.left.length / 128) * 128 + 128;
  const shared = FX.createShared({ reverb: mixer.reverb, delay: mixer.delay, secondsPerTick: spt }), master = FX.createStrip({ limiter: true });
  master.set(mixer.master);
  const channels = hits.map((h) => {
    const strip = FX.createStrip(), L = new Float32Array(size), R = new Float32Array(size), at = Math.round(h.seconds * SR);
    strip.set(mixer.strips[h.mixer]);
    h.left.forEach((y, i) => { L[at + i] = y * h.gain * FX.HEADROOM; R[at + i] = h.right[i] * h.gain * FX.HEADROOM; });
    return { strip, L, R, sends: mixer.strips[h.mixer] };
  });
  let worst = 0;
  for (let i = 0; i < size; i += 128) {
    const out = [new Float32Array(128), new Float32Array(128)], parts = channels.map((c) => [c.L.subarray(i, i + 128), c.R.subarray(i, i + 128)]);
    channels.forEach((c, k) => c.strip.process(...parts[k]));
    const bus = (effect) => [0, 1].map((side) => Float32Array.from({ length: 128 }, (_, n) => parts.reduce((sum, part, k) => sum + part[side][n] * channels[k].sends[effect], 0)));
    shared.process(bus('reverb'), bus('delay'), ...out);
    for (const part of parts) for (const side of [0, 1]) for (let n = 0; n < 128; n++) out[side][n] += part[side][n];
    master.process(...out);
    for (let n = 0; n < 128; n++) { const at = i + n - master.latency; if (at >= 0 && at < mix.left.length - 128) worst = Math.max(worst, Math.abs(out[0][n] - mix.left[at]), Math.abs(out[1][n] - mix.right[at])); }
  }
  assert.ok(worst < 1e-3, `${worst}`);
});
