const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/project.js');
const { DE } = require('../js/i18n.js');
const { DEMO_NAME, createDemo, isDemo } = require('../js/demo.js');

const copy = (x) => JSON.parse(JSON.stringify(x));

test('the example song is valid, short and needs no audio files', () => {
  const p = P.validate(copy(createDemo())), seconds = P.songTicks(p) * P.secondsPerTick(p);
  assert.ok(seconds > 45 && seconds < 90, `${seconds}`);
  assert.equal(P.samplesIn(p).size, 0);
  for (const x of [...p.patterns, ...p.loops]) assert.ok(p.song.clips.some((c) => [c.pattern, c.loop].includes(x.id)), `${x.name} is not used`);
});

test('no two blocks of the example song overlap on a track', () => {
  const { song } = createDemo();
  for (const { id } of song.tracks) {
    const clips = song.clips.filter((c) => c.track === id).sort((a, b) => a.start - b.start);
    clips.slice(1).forEach((c, i) => assert.ok(c.start >= clips[i].start + clips[i].length));
  }
});

test('all notes of the example song are in its key', () => {
  for (const loop of createDemo().loops) for (const { p } of loop.notes) assert.ok([0, 2, 4, 5, 7, 9, 11].includes(p % 12), `${loop.name}: ${p}`);
});

test('the example song is recognized until something changes', () => {
  const p = copy(createDemo());
  assert.ok(isDemo(p));
  p.current = p.patterns[1].id;
  assert.ok(isDemo(p));
  p.bpm = 100;
  assert.ok(!isDemo(p));
  assert.ok(!isDemo(P.newProject()));
});

test('all names in the example song have a German version', () => {
  const p = createDemo();
  for (const name of [DEMO_NAME, ...[...p.patterns, ...p.loops, ...p.song.tracks].map((x) => x.name)]) assert.ok(!name || Object.hasOwn(DE, name), name);
});
