const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/project.js');
const M = require('../js/melody.js');

function project() {
  const p = P.newProject(), loop = P.newLoop(p, M.STARTERS.find((s) => s.bars === 4));
  p.loops.push(loop); p.loop = loop.id;
  p.backing = P.addStarter(p, P.STARTERS[0]).id;
  return p;
}

test('a beat repeats below the melody for as long as the melody lasts', () => {
  const p = project(), beat = p.patterns.at(-1), size = P.patternTicks(beat), once = P.events(p, beat), { ticks } = P.jamOf(p), hits = P.jamEvents(p);
  assert.ok(once.length > 0 && P.jamOf(p).beat === beat);
  assert.equal(ticks, Math.max(4 * 384, size));
  assert.equal(hits.length, once.length * (ticks / size));
  assert.deepEqual(hits.slice(-once.length).map((e) => [e.tick, e.at]), once.map((e) => [e.tick + ticks - size, e.at + ticks - size]));
  // Playback asks for short slices, which must neither lose nor double a hit.
  const sliced = [];
  for (let from = 0; from < ticks; from += 7) sliced.push(...P.repeated(p, beat, from, Math.min(from + 7, ticks)));
  assert.deepEqual(sliced.map((e) => [e.row.id, e.tick, e.velocity]).sort(), hits.map((e) => [e.row.id, e.tick, e.velocity]).sort());
});

test('without a switched on beat or without a loop no drums play', () => {
  const p = project();
  assert.deepEqual(P.jamEvents({ ...p, backing: null }), []);
  assert.deepEqual([P.jamEvents({ ...p, loops: [], loop: null }), P.jamOf({ ...p, loops: [], loop: null }).ticks], [[], 0]);
});

test('older projects open without a beat, one that is missing is refused, and switching it is no change', () => {
  const p = project(), copy = () => JSON.parse(JSON.stringify(p));
  assert.equal(P.validate(copy()).backing, p.backing);
  const { backing, ...old } = copy();
  assert.equal(P.validate(old).backing, null);
  assert.throws(() => P.validate({ ...copy(), backing: 'gone' }), /beat/);
  assert.equal(P.contentOf(p), P.contentOf({ ...p, backing: null }));
  for (const kept of [P.loopAlone(p, p.loops[0]), P.beatAlone(p, p.patterns.at(-1))]) assert.equal(P.validate(kept).backing, null);
});
