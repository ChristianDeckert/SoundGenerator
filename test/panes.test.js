'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PANES, valid, fit } = require('../js/panes.js');

test('panels keep their width while there is room and shrink together when there is not', () => {
  const home = fit({}, 1280);
  for (const [id, p] of Object.entries(PANES)) assert.equal(home[id], p.home, id);
  assert.equal(fit({ sources: 400 }, 1920).sources, 400);
  const wide = Object.fromEntries(Object.entries(PANES).map(([id, p]) => [id, p.max]));
  for (let width = 761; width < 2600; width += 7) {
    const out = fit(wide, width), song = out.sources + out.tracks + out.inspector;
    for (const [id, p] of Object.entries(PANES)) assert.ok(out[id] >= p.min && out[id] <= p.max, `${id} at ${width}`);
    assert.ok(width - song >= 298 || song === PANES.sources.min + PANES.tracks.min + PANES.inspector.min, `timeline at ${width}`);
  }
});

test('only sensible stored widths are used', () => {
  assert.ok(valid({}) && valid({ sources: 300 }));
  for (const bad of [null, 5, { sources: 5 }, { sources: 'x' }, { sources: null }, { toString: 200 }]) assert.ok(!valid(bad));
});
