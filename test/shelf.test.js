const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/project.js');
const { BEATS } = require('../js/beats.js');
const M = require('../js/melody.js');
const { NEUTRAL_CHANNEL } = require('../js/effects.js').createEffects(44100);

const copy = (x) => JSON.parse(JSON.stringify(x));
const hits = (project, pattern) => project.rows.flatMap((r) => Object.entries(pattern.notes[r.id] ?? {}).map(([tick, v]) => `${r.instrument} ${r.sample ?? ''} ${tick} ${v}`)).sort();

test('every project has an id, also an old one', () => {
  const old = copy(P.newProject());
  delete old.id;
  assert.equal(typeof P.validate(old).id, 'string');
  assert.notEqual(P.newProject().id, P.newProject().id);
});

test('a kept beat is a valid project and plays the same steps in another one', () => {
  for (const beat of BEATS) {
    const from = P.newProject(), pattern = P.addStarter(from, beat), kept = P.validate(copy(P.beatAlone(from, pattern)));
    const to = P.newProject();
    to.rows = to.rows.slice(0, 2);
    to.patterns[0].notes = {};
    const added = P.addKeptBeat(to, kept, 'Mine');
    P.validate(copy(to));
    assert.deepEqual(hits(to, added), hits(from, pattern), beat.name);
    assert.equal(added.name, 'Mine');
    assert.equal(P.addKeptBeat(to, kept, 'Mine').name, 'Mine 2');
  }
});

test('a kept beat keeps two rows of the same drum and imported audio apart', () => {
  const from = P.newProject(), pattern = from.patterns[0];
  from.rows.push(P.newRow('kick', from), P.newSampleRow('sA', 'Clap', from), P.newSampleRow('sB', 'Snap', from));
  from.rows.slice(-3).forEach((r, i) => { pattern.notes[r.id] = { [i * 24]: 100 }; });
  const kept = P.beatAlone(from, pattern), to = P.newProject(), before = to.rows.length, added = P.addKeptBeat(to, kept, 'B');
  assert.deepEqual([...P.samplesIn(kept)], ['sA', 'sB']);
  assert.equal(to.rows.length, before + 3);
  assert.deepEqual(hits(to, added), hits(from, pattern));
  assert.equal(new Set(to.rows.map((r) => r.mixer)).size, to.rows.length);
});

test('a kept loop keeps its notes and sound', () => {
  const from = P.newProject(), loop = P.newLoop(from, M.STARTERS[0]);
  loop.along = true; loop.tone.drive = 0.7;
  from.loops.push(loop); from.loop = loop.id;
  const kept = P.validate(copy(P.loopAlone(from, loop))), to = P.newProject(), added = P.keptLoop(to, kept, 'Mine');
  to.loops.push(added); to.loop = added.id;
  P.validate(copy(to));
  assert.deepEqual([added.notes, added.tone, added.along, added.name], [loop.notes, loop.tone, false, 'Mine']);
  assert.notEqual(added.id, loop.id);
});

test('unsaved changes are noticed, but choosing something is none', () => {
  const p = P.newProject();
  assert.ok(P.isUntouched(copy(p)));
  const before = P.contentOf(p);
  p.metronome = true; p.solo = p.rows[0].id;
  assert.equal(P.contentOf(p), before);
  assert.ok(P.isUntouched(p));
  p.bpm = 99;
  assert.notEqual(P.contentOf(p), before);
  assert.ok(!P.isUntouched(p));
});

test('in older projects only the open loop plays, and that is not a change to save', () => {
  const p = P.newProject(), loop = P.newLoop(p, M.STARTERS[0]), other = P.newLoop(p, M.STARTERS[0]);
  p.loops.push(loop, other); p.loop = loop.id;
  const old = copy(p);
  Object.assign(old, { version: 4, withBeat: true });
  for (const l of old.loops) { delete l.along; l.muted = false; }
  P.validate(old);
  assert.deepEqual(P.jamOf(old).loops.map((l) => l.id), [loop.id]);
  assert.ok(!('withBeat' in old));
  old.loops[1].along = true;
  assert.equal(P.contentOf(old), P.contentOf(p));
});

const FX = { low: 3, mid: -2, midFreq: 900, high: 1, drive: 0.2, comp: 0.3, reverb: 0.4, delay: 0.5 };

test('a saved sound of every instrument is a valid project with nothing of the loop but its sound', () => {
  for (const instrument of Object.keys(M.INSTRUMENTS)) {
    const from = P.newProject(), loop = P.newLoop(from, { ...M.STARTERS[0], instrument, style: M.FIRST_STYLE[M.INSTRUMENTS[instrument].family][1] });
    Object.assign(loop, { pan: 0.5, volume: 0.7, octave: 1, along: true, sound: 'fold' });
    loop.tone.space = 0.77;
    from.loops.push(loop); from.loop = loop.id;
    from.mixer.strips[loop.mixer] = { ...FX, volume: 0.6 };
    from.mixer.strips[1] = { ...NEUTRAL_CHANNEL, drive: 1 };
    const before = copy(from), kept = P.validate(copy(P.soundAlone(from, loop))), [plain] = kept.loops;
    assert.deepEqual(copy(from), before);
    assert.deepEqual([kept.loops.length, plain.style, plain.notes, plain.edited, plain.pan, plain.volume, plain.octave, plain.along, 'sound' in plain], [1, 'own', [], true, 0, 1, 0, false, false], instrument);
    assert.deepEqual(kept.mixer.strips, { [loop.mixer]: { ...FX, volume: 1 } });
    assert.deepEqual([...P.samplesIn(kept)], []);
    const sound = P.soundFrom(kept);
    assert.deepEqual(sound, { instrument, tone: loop.tone, effects: FX });
    sound.tone.space = 0;
    assert.equal(plain.tone.space, 0.77);
  }
});

test('a sound saved without effects brings neutral ones', () => {
  const from = P.newProject(), loop = P.newLoop(from, M.STARTERS[0]), { volume, ...neutral } = NEUTRAL_CHANNEL;
  const kept = P.soundAlone(from, loop);
  assert.deepEqual(P.soundFrom(kept).effects, neutral);
  kept.mixer.strips = {};
  assert.deepEqual(P.soundFrom(kept).effects, neutral);
});

test('a favorite loop keeps the effects and volume of its channel, and an old one has none', () => {
  const from = P.newProject(), loop = P.newLoop(from, M.STARTERS[0]), strip = { ...FX, volume: 0.6 };
  from.loops.push(loop); from.loop = loop.id;
  from.mixer.strips = { 1: { ...NEUTRAL_CHANNEL, low: 5 }, [loop.mixer]: strip };
  const kept = P.validate(copy(P.loopAlone(from, loop)));
  assert.deepEqual(kept.mixer.strips, { [loop.mixer]: strip });
  assert.deepEqual(P.stripOfKept(kept), strip);
  assert.notEqual(P.stripOfKept(kept), kept.mixer.strips[loop.mixer]);
  kept.mixer.strips = {};
  assert.equal(P.stripOfKept(P.validate(copy(kept))), null);
  kept.mixer.strips = { [loop.mixer]: { ...NEUTRAL_CHANNEL } };
  assert.equal(P.stripOfKept(kept), null);
});
