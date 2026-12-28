const test = require('node:test');
const assert = require('node:assert');
const { finder } = require('../js/search.js');
const { moveBy, sortEntries } = require('../js/sorting.js');

test('a search needs every word, in any order, whatever the case and accents', () => {
  const loop = 'Stadium riff Jalapeño Guitar Power chords';
  for (const query of ['', '  ', 'riff', 'GUITAR stadium', ' jalapeno  riff ', 'JALAPEÑO', 'jalapen\u0303o', 'chor gui']) assert.ok(finder(query)(loop), query);
  for (const query of ['piano', 'riff piano', 'stadiumriff']) assert.ok(!finder(query)(loop), query);
  assert.ok(finder('gitarre fur')('Für Gitarre'));
});

test('moving an item keeps the others in order and stops at the ends', () => {
  const list = ['a', 'b', 'c'];
  assert.ok(moveBy(list, 'a', 1));
  assert.deepEqual(list, ['b', 'a', 'c']);
  assert.ok(moveBy(list, 'c', -1));
  assert.deepEqual(list, ['b', 'c', 'a']);
  assert.ok(!moveBy(list, 'b', -1) && !moveBy(list, 'a', 1));
  assert.deepEqual(list, ['b', 'c', 'a']);
});

test('the menu can only move an item where there is room', () => {
  const moves = [], can = (list, item) => sortEntries(list, item, (by) => moves.push(by)).map(([, action]) => { action?.(); return Boolean(action); });
  assert.deepEqual(can(['a', 'b'], 'a'), [false, true]);
  assert.deepEqual(can(['a', 'b'], 'b'), [true, false]);
  assert.deepEqual(can(['a'], 'a'), [false, false]);
  assert.deepEqual(moves, [1, -1]);
});
