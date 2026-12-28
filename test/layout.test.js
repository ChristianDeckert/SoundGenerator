const test = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = (file) => readFileSync(join(__dirname, '..', file), 'utf8');
const html = read('index.html'), css = read('css/style.css');
// These ask something and close with their answers.
const QUESTIONS = ['confirm-dialog', 'name-dialog'];

test('every window has the same title bar with a × and no second close button', () => {
  const dialogs = [...html.matchAll(/<dialog id="([^"]+)"[^>]*>([\s\S]*?)<\/dialog>/g)].filter(([, id]) => !QUESTIONS.includes(id));
  assert.ok(dialogs.length >= 7);
  for (const [, id, inside] of dialogs) {
    assert.match(inside, /^\s*<header class="dialog-head"><h2 id="[^"]+">[^<]+<\/h2><button class="shut quiet icon" title="Close" aria-label="Close">×<\/button><\/header>/, id);
    assert.doesNotMatch(inside, />Close<\/button>/, id);
  }
});

test('sizes and corners that have a shared value use it', () => {
  const root = css.match(/:root \{([\s\S]*?)\n\}/)[1], rules = css.replace(root, '');
  const values = (names) => names.map((n) => root.match(new RegExp(`--${n}: (\\d+px)`))[1]);
  for (const [property, names] of [['font-size', ['small', 'label', 'body', 'heading', 'large', 'display']], ['border-radius', ['round-s', 'round', 'round-l']]]) {
    for (const value of values(names)) assert.ok(!rules.includes(`${property}: ${value};`), `${property}: ${value} has a shared value`);
  }
});
