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
  assert.equal(P.validate(old).version, 6);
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

test('fades follow their line or curve, shrink with the block and never overlap', () => {
  const { p, bar } = project(), clip = p.song.clips[0], spt = P.secondsPerTick(p), whole = clip.length * spt;
  assert.equal(P.envelopeOf(p, clip), null);
  assert.equal(P.gainAt(null, 1), 1);
  clip.fadeIn = { size: bar, curve: 'linear' }; clip.fadeOut = { size: bar, curve: 'curve' };
  const at = (tick) => P.gainAt(P.envelopeOf(p, clip), tick * spt), near = (a, b) => assert.ok(Math.abs(a - b) < 0.002, `${a} ${b}`);
  [[0, 0], [bar / 2, 0.5], [bar, 1], [bar * 2, 1], [bar * 3, 1], [bar * 3.5, 0.25], [bar * 4, 0], [bar * 5, 0]].forEach(([tick, gain]) => near(at(tick), gain));
  P.validate(JSON.parse(JSON.stringify(p)));
  clip.length = bar * 1.5;
  assert.deepEqual([P.fadeSize(clip, 'fadeIn'), P.fadeSize(clip, 'fadeOut')], [bar, bar / 2]);
  clip.length = bar / 2;
  near(at(bar / 4), 0.5); assert.equal(P.fadeSize(clip, 'fadeOut'), 0);
  const audio = { audio: 'x', seconds: 4, fadeOut: { size: 2, curve: 'linear' } };
  near(P.gainAt(P.envelopeOf(p, audio), 3), 0.5); near(P.gainAt(P.envelopeOf(p, audio), 0), 1);
  assert.ok(whole > 0);
  for (const bad of [null, { size: -1, curve: 'linear' }, { size: 5, curve: 'toString' }]) { clip.fadeOut = bad; assert.throws(() => P.validate(JSON.parse(JSON.stringify(p))), /song blocks/); }
});

test('exports apply the fade of a block to sounds that start anywhere in it, and nothing rings on after it', async () => {
  const flat = (seconds, more) => ({ mixer: 1, name: 'x', seconds, gain: 1, left: new Float32Array(SR * 2).fill(0.5), right: new Float32Array(SR * 2).fill(0.5), ...more }), envelope = [[0, 0], [0.5, 1], [1, 1], [1.5, 0]], level = 0.5 * FX.HEADROOM;
  const render = async (hits) => (await X.mixdown({ hits, seconds: 1.5, loop: false, mixer: { master: { ...FX.NEUTRAL_STRIP, limiter: false }, strips: {} } })).mix.left;
  const whole = await render([flat(0, { envelope, into: 0 })]);
  assert.equal(whole.length, SR * 1.5);
  for (const [at, gain] of [[0.25, 0.5], [0.75, 1], [1.25, 0.5], [1.49, 0.02]]) assert.ok(Math.abs(whole[at * SR] - level * gain) < 0.001, `${at}`);
  const later = await render([flat(1.25, { envelope, into: 1.25 })]);
  assert.ok(Math.abs(later[1.25 * SR] - level * 0.5) < 0.001 && later.length === SR * 1.5);
});

test('fades lower the notes in MIDI files', () => {
  const { p, pattern } = project(), clip = p.song.clips[0], loop = P.newLoop(p, { name: 'Pop piano', instrument: 'piano', style: 'ballad', progression: 'pop', key: 0, bars: 4 });
  p.loops.push(loop); p.loop = loop.id;
  p.song.clips.push({ id: 'b', track: p.song.tracks[1].id, loop: loop.id, start: 0, length: P.loopTicks(loop) * 2, offset: 0, fadeOut: { size: P.loopTicks(loop), curve: 'linear' } });
  const notes = P.loopNotes(p, P.songLoops(p)), size = P.loopTicks(loop), first = notes.filter((n) => n.at < size), second = notes.filter((n) => n.at >= size);
  first.forEach((n, i) => assert.ok(Math.abs(second[i].velocity - Math.max(1, n.velocity * (1 - (n.at % size) / size))) < 0.01));
  const velocities = () => { const bytes = [...X.midi(p, { events: P.songEvents(p), meter: '4/4', ticks: P.songTicks(p) })]; return bytes.flatMap((b, i) => (b === 0x99 ? [bytes[i + 2]] : [])); };
  const plain = velocities();
  clip.fadeIn = { size: P.patternTicks(pattern) * 2, curve: 'linear' };
  const soft = velocities();
  assert.equal(soft.length, plain.length);
  assert.ok(soft[0] === 1 && soft.every((v, i) => v <= plain[i] && v >= 1) && soft.at(-1) > plain.at(-1) * 0.8);
});

test('the sound of a recording can be moved in its block and back again', () => {
  const p = P.newProject(), spt = P.secondsPerTick(p), clip = { id: 'c', track: 't', audio: 'a', start: 384, from: 0.5, seconds: 2 }, before = { ...clip };
  P.shiftAudio(p, clip, 300);
  assert.deepEqual([clip.from, clip.start, clip.seconds], [0.8, 384, 2]);
  P.shiftAudio(p, clip, -800);
  assert.equal(clip.from, 0);
  assert.ok(Math.abs((clip.start - 384) * spt - 0.3) < 1e-4);
  P.shiftAudio(p, clip, -200);
  assert.deepEqual([clip.from, clip.start], [0.3, 384]);
  P.shiftAudio(p, clip, 0);
  assert.deepEqual(clip, before);
});

test('the mixer finds the channels of what the selected blocks play', () => {
  const p = P.newProject(), [pattern] = p.patterns, [kick, snare] = p.rows, loop = P.newLoop(p, { name: 'Pop piano', instrument: 'piano', style: 'ballad', progression: 'pop', key: 0, bars: 4 }), [first, second] = p.song.tracks;
  p.loops.push(loop);
  pattern.notes = { [snare.id]: { 0: 100 }, [kick.id]: { 0: 100 }, [p.rows[2].id]: {} };
  const beat = { pattern: pattern.id, track: first.id }, melody = { loop: loop.id, track: first.id }, audio = { audio: 'a', track: second.id };
  assert.deepEqual(P.heardIn(p, [beat]).channels, [kick.mixer, snare.mixer]);
  assert.deepEqual(P.heardIn(p, [melody, melody]).channels, [loop.mixer]);
  assert.deepEqual(P.heardIn(p, [audio]).channels, [second.mixer]);
  assert.deepEqual(P.heardIn(p, [audio, melody, beat]).channels, [kick.mixer, snare.mixer, loop.mixer, second.mixer]);
});

test('a recording moved as far as possible can still be opened', () => {
  const p = P.newProject(), clip = { id: 'c', track: p.song.tracks[0].id, audio: 'a', start: 768, from: 0, seconds: 2 };
  p.song.audio.push({ id: 'a', name: 'Vocals 1' });
  p.song.clips.push(clip);
  P.shiftAudio(p, clip, 1000);
  clip.from = 0;
  P.shiftAudio(p, clip, -1000);
  assert.equal(clip.timing.late, 2);
  P.validate(p);
});
