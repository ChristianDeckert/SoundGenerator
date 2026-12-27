const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { DE } = require('../js/i18n.js');
const P = require('../js/project.js');
const { INSTRUMENTS } = require('../js/engine.js');
const M = require('../js/melody.js');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const missing = (texts) => [...new Set(texts)].filter((x) => !Object.hasOwn(DE, x));

test('every text used by the code has a German version', () => {
  const texts = fs.readdirSync(path.join(__dirname, '../js')).filter((f) => f !== 'i18n.js').flatMap((f) => {
    const code = read(`js/${f}`);
    return [...code.matchAll(/\bt\((?:[^'"()]*\? )?'((?:[^'\\]|\\.)*)'(?: : '((?:[^'\\]|\\.)*)')?/g)].flatMap((m) => [m[1], m[2]]).concat([...code.matchAll(/\bt\("([^"]*)"/g)].map((m) => m[1])).filter(Boolean);
  });
  assert.ok(texts.length > 100);
  assert.deepEqual(missing(texts), []);
  assert.deepEqual(missing([...Object.values(INSTRUMENTS), ...Object.values(P.STEPS), ...P.STARTERS].map((x) => x.name)), []);
});

test('every melodic instrument, style, progression and loop has a German name', () => {
  const named = [M.INSTRUMENTS, M.STYLES, M.PROGRESSIONS, M.STARTERS].flatMap((x) => Object.values(x)).map((x) => x.name);
  assert.deepEqual(missing([...named, ...Object.values(M.FAMILIES), 'Major', 'Minor']), []);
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
