const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/project.js');
const M = require('../js/melody.js');
const { DE } = require('../js/i18n.js');
const { DEMOS, createDemo, demoOf, secondsOf } = require('../js/demo.js');

const copy = (x) => JSON.parse(JSON.stringify(x));
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };

test('the example songs have different names, genres and tempos', () => {
  assert.equal(DEMOS[0].name, 'Rooftop rain');
  // demoOf only compares songs with the tempo of the project, so different tempos keep it fast.
  for (const key of ['name', 'genre', 'bpm']) assert.equal(new Set(DEMOS.map((d) => d[key])).size, DEMOS.length, key);
});

for (const demo of DEMOS) {
  test(`${demo.name} is valid, short and needs no audio files`, () => {
    const p = P.validate(copy(createDemo(demo))), seconds = P.songTicks(p) * P.secondsPerTick(p);
    assert.ok(seconds > 35 && seconds < 95, `${seconds}`);
    assert.ok(Math.abs(seconds - secondsOf(demo)) < 0.01);
    assert.equal(P.samplesIn(p).size, 0);
    for (const x of [...p.patterns, ...p.loops]) assert.ok(p.song.clips.some((c) => [c.pattern, c.loop].includes(x.id)), `${x.name} is not used`);
  });

  test(`${demo.name} has one step or dot for each step of its beats`, () => {
    for (const { name, bars, steps, rows } of Object.values(demo.beats)) for (const [id, line] of Object.entries(rows)) assert.ok(line.length <= bars * (steps === 'triplet' ? 12 : 16), `${name}: ${id}`);
  });

  test(`no two blocks of ${demo.name} overlap on a track`, () => {
    const { song } = createDemo(demo);
    for (const { id } of song.tracks) {
      const clips = song.clips.filter((c) => c.track === id).sort((a, b) => a.start - b.start);
      clips.slice(1).forEach((c, i) => assert.ok(c.start >= clips[i].start + clips[i].length));
    }
  });

  test(`all notes of ${demo.name} are in its key or in the chord of their bar`, () => {
    for (const loop of createDemo(demo).loops) for (const { t, p } of loop.notes) {
      const chord = M.parse(loop.chords[Math.floor(t / P.meterTicks(loop.meter))]), degree = (p - demo.key + 120) % 12;
      assert.ok([...SCALES[demo.mode], ...chord.tones.map((x) => (x + chord.offset) % 12)].includes(degree), `${loop.name}: ${p}`);
    }
  });

  test(`${demo.name} is still recognized after it was saved and opened, also by an older version`, () => {
    const saved = copy(createDemo(demo));
    assert.equal(demoOf(P.validate(copy(saved))), demo);
    const old = P.validate({ ...copy(saved), version: 5, withBeat: true });
    assert.equal(demoOf(old), demo);
    assert.ok(!('withBeat' in old));
  });

  test(`${demo.name} is recognized until something changes`, () => {
    const p = copy(createDemo(demo));
    assert.equal(demoOf(p), demo);
    p.current = p.patterns[1].id;
    p.kits = [{ id: 'k1', name: 'My sound', base: '80s', tweaks: {} }];
    assert.equal(demoOf(p), demo);
    p.song.clips[0].start += 1;
    assert.equal(demoOf(p), null);
    p.song.clips[0].start -= 1;
    p.bpm += 1;
    assert.equal(demoOf(p), null);
  });

  test(`all names in ${demo.name} have a German version`, () => {
    const p = createDemo(demo);
    for (const name of [demo.name, demo.genre, ...[...p.patterns, ...p.loops, ...p.song.tracks].map((x) => x.name)]) assert.ok(!name || Object.hasOwn(DE, name), name);
  });
}

test('a new project is not an example song', () => assert.equal(demoOf(P.newProject()), null));
