const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { DE } = require('../js/i18n.js');
const P = require('../js/project.js');
const { INSTRUMENTS } = require('../js/engine.js');
const M = require('../js/melody.js');
const { TAGS } = require('../js/beats.js');
const { BLOCK_EFFECTS } = require('../js/blockfx.js');
const { SETTINGS } = require('../js/audioedit.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const missing = (texts) => [...new Set(texts)].filter((x) => !Object.hasOwn(DE, x));

test('every text used by the code has a German version', () => {
  const texts = fs.readdirSync(path.join(__dirname, '../js')).filter((f) => f !== 'i18n.js').flatMap((f) => {
    const code = read(`js/${f}`);
    return [...code.matchAll(/\bt\((?:[^'"()]*\? )?'((?:[^'\\]|\\.)*)'(?: : '((?:[^'\\]|\\.)*)')?/g)].flatMap((m) => [m[1], m[2]]).concat([...code.matchAll(/\bt\("([^"]*)"/g)].map((m) => m[1])).filter(Boolean);
  });
  assert.ok(texts.length > 100);
  assert.deepEqual(missing(texts), []);
  assert.deepEqual(missing(Object.values(SETTINGS).flatMap((x) => [x.name, x.hint])), []);
  assert.deepEqual(missing(Object.values(BLOCK_EFFECTS).flatMap((e) => [e.name, e.hint, ...Object.values(e.settings).flatMap((x) => [x.name, x.hint])])), []);
  assert.deepEqual(missing([...Object.values(INSTRUMENTS), ...Object.values(P.STEPS), ...P.STARTERS].map((x) => x.name)), []);
  assert.deepEqual(missing(Object.values(INSTRUMENTS).map((i) => i.category)), []);
});

test('every melodic instrument, style, progression and loop has a German name', () => {
  const named = [M.INSTRUMENTS, M.STYLES, M.PROGRESSIONS, M.STARTERS].flatMap((x) => Object.values(x)).map((x) => x.name);
  assert.deepEqual(missing([...named, ...Object.values(M.FAMILIES), ...TAGS, 'Major', 'Minor']), []);
});

test('every knob, choice, group and preset of the adjustable instruments has a German text', () => {
  for (const { SECTIONS, SETTINGS, PRESETS, GROUPS = {} } of Object.values(M.MAKERS)) {
    assert.deepEqual(missing([...SECTIONS, ...Object.values(PRESETS)].map((x) => x.name).concat(Object.values(GROUPS))), []);
    assert.deepEqual(missing(Object.values(SETTINGS).flatMap((x) => [x.name, x.hint, ...(x.alone ? [x.alone] : []), ...Object.values(x.choices ?? {})])), []);
  }
});

test('every text on the page has a German version', () => {
  const body = read('index.html').replace(/^[\s\S]*<body[^>]*>/, '').replace(/<script[\s\S]*?<\/script>/g, '');
  const texts = [...body.matchAll(/>([^<]+)</g)].map((m) => m[1].trim()).concat([...body.matchAll(/ (?:title|aria-label|data-hint|placeholder)="([^"]*)"/g)].map((m) => m[1]));
  const neutral = /^$|^[↶↷+⋯×]$|^\d+$|^1\.1\.1$|^\.$|^[›?M]$|BroccoLoops|Christian Deckert/;
  assert.deepEqual(missing(texts.filter((x) => !neutral.test(x))), []);
});

test('translations keep their placeholders', () => {
  const holes = (x) => [...x.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
  for (const [en, de] of Object.entries(DE)) assert.equal(holes(de), holes(en), en);
});

test('every slider, menu and knob explains itself at the bottom of the page', () => {
  const page = read('index.html').split('<dialog')[0];
  for (const line of page.split('\n')) if (/<select |<input [^>]*type="(range|number)"/.test(line)) assert.ok(/data-hint="/.test(line), line.trim());
  for (const f of ['controls', 'beatview', 'mixer', 'song', 'loopview', 'synthview']) {
    const code = read(`js/${f}.js`);
    for (const line of code.split('\n')) if (/min: .*neutral: .*show: /.test(line)) assert.ok(/ hint\b/.test(line), line.trim());
  }
  for (const [, hint, label] of page.matchAll(/<label class="field"[^>]* data-hint="([^"]*)">([^<]+?) </g)) assert.equal(DE[hint].split(':')[0], DE[label]);
  const hints = ['beatview', 'loopview'].flatMap((f) => [...read(`js/${f}.js`).matchAll(/ id: '\w+', label: '[^']*',(.*)/g)].map(([line, rest]) => { const m = / hint: '([^']*)'/.exec(rest); assert.ok(m, line); return m[1]; }));
  const labels = ['beatview', 'loopview'].flatMap((f) => [...read(`js/${f}.js`).matchAll(/ id: '\w+', label: '([^']*)'/g)].map((m) => m[1]));
  assert.ok(hints.length > 9 && labels.includes('Grit'));
  assert.deepEqual(missing([...hints, ...labels]), []);
});
