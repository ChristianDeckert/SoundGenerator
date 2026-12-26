const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const list = (dir, end) => fs.readdirSync(path.join(root, dir), { recursive: true }).filter((f) => f.toLowerCase().endsWith(end)).map((f) => f.slice(0, -end.length)).sort();

test('the library holds every file in samples/ (run tools/build-library.js after changing it)', () => {
  const box = {};
  new Function('self', fs.readFileSync(path.join(root, 'library/index.js'), 'utf8'))(box);
  const listed = box.DRUM_LIBRARY.flatMap(({ kit, category, files }) => files.map((f) => `${kit}/${category}/${f}`)).sort();
  assert.deepEqual(listed, list('samples', '.wav'));
  assert.deepEqual(list('library', '.js').filter((f) => f !== 'index'), listed);
});
