const test = require('node:test');
const assert = require('node:assert');
const { BEATS, TAGS } = require('../js/beats.js');

const STEPS_PER_BAR = {
  16: { '4/4': 16, '3/4': 12, '5/4': 20, '6/8': 12, '7/8': 14, '12/8': 24 },
  8: { '4/4': 8, '3/4': 6, '5/4': 10, '6/8': 6, '7/8': 7, '12/8': 12 },
  triplet: { '4/4': 12, '3/4': 9, '5/4': 15 },
};
const FEET = ['kick', 'hatPedal'];
const PERCUSSION = ['shaker', 'handOpen', 'handSlap'];
const STICKS = ['snare', 'rimshot', 'sideStick', 'stickClick', 'tomHigh', 'tomMid', 'tomFloor', 'hatClosed', 'hatHalf', 'hatOpen', 'crash', 'ride', 'rideBell', 'china'];
const HATS = ['hatClosed', 'hatHalf', 'hatOpen'];
const countBy = (key) => BEATS.reduce((m, b) => m.set(key(b), (m.get(key(b)) || 0) + 1), new Map());

test('there are 50 beats, sorted by year', () => {
  assert.equal(BEATS.length, 50);
  BEATS.forEach((b, i) => assert.ok(!i || BEATS[i - 1].year <= b.year, b.name));
});

test('each decade has 15 to 19 beats and no artist more than 3', () => {
  const decades = countBy((b) => Math.floor(b.year / 10) * 10);
  assert.deepEqual([...decades.keys()].sort(), [1970, 1980, 1990]);
  for (const [decade, n] of decades) assert.ok(n >= 15 && n <= 19, `${decade}: ${n}`);
  for (const [artist, n] of countBy((b) => b.artist)) assert.ok(n <= 3, `${artist}: ${n}`);
});

test('names, tracks and grooves are unique', () => {
  const unique = (key) => assert.equal(new Set(BEATS.map(key)).size, BEATS.length);
  unique((b) => b.name.toLowerCase());
  unique((b) => `${b.artist}/${b.track}`);
  unique((b) => JSON.stringify(Object.entries(b.rows).sort()));
});

for (const beat of BEATS) test(beat.name, () => {
  assert.deepEqual(Object.keys(beat), ['name', 'artist', 'track', 'tags', 'year', 'bpm', 'meter', 'steps', 'bars', 'rows']);
  for (const key of ['name', 'artist', 'track']) assert.ok(typeof beat[key] === 'string' && beat[key].trim());
  assert.ok(beat.name.length <= 32);
  for (const b of BEATS) for (const used of [b.artist, b.track]) assert.ok(!beat.name.toLowerCase().includes(used.toLowerCase()), used);
  assert.ok(Number.isInteger(beat.year));
  assert.ok(Number.isInteger(beat.bpm) && beat.bpm >= 40 && beat.bpm <= 240);
  assert.ok([1, 2, 3, 4].includes(beat.bars));
  assert.equal(typeof beat.steps, 'string');
  const perBar = STEPS_PER_BAR[beat.steps]?.[beat.meter];
  assert.ok(perBar, 'meter and steps');

  const rows = Object.entries(beat.rows);
  assert.ok(rows.length);
  for (const [id, row] of rows) {
    assert.ok([...FEET, ...PERCUSSION, ...STICKS].includes(id), id);
    assert.equal(row.length, perBar * beat.bars, id);
    assert.match(row, /^[Xxog.]+$/, id);
    assert.match(row, /[Xxog]/, `${id} is silent`);
  }
  for (let i = 0; i < perBar * beat.bars; i++) {
    const hits = rows.filter(([, row]) => row[i] !== '.').map(([id]) => id);
    assert.ok(hits.filter((id) => STICKS.includes(id)).length <= 2, `step ${i}: ${hits}`);
    assert.ok(hits.filter((id) => HATS.includes(id)).length <= 1, `hats on step ${i}`);
  }
});

test('every beat can be found by one to three known tags, and every tag finds something', () => {
  const all = [...BEATS, ...require('../js/project.js').STARTERS];
  for (const b of all) assert.ok(b.tags.length >= 1 && b.tags.length <= 3 && new Set(b.tags).size === b.tags.length && b.tags.every((x) => TAGS.includes(x)), b.name);
  for (const tag of TAGS) assert.ok(all.some((b) => b.tags.includes(tag)), tag);
  for (const b of all) assert.equal(b.steps === 'triplet', b.tags.includes('Shuffle'), b.name);
});
