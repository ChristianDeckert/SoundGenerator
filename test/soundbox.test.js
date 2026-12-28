const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/project.js');
const M = require('../js/melody.js');
const { t } = require('../js/i18n.js');

Object.assign(globalThis, { self: globalThis, DrumProject: P, DrumMelody: M, DrumSynth: require('../js/synthsettings.js'), DrumText: { t }, document: { activeElement: null, body: null } });
require('../js/soundbox.js');

const NEUTRAL = P.NEUTRAL_EFFECTS, HERS = { ...NEUTRAL, low: 3, reverb: 0.27 }, OTHERS = { ...NEUTRAL, delay: 0.4 };

function setup(instrument = 'piano') {
  const project = P.newProject(), loop = P.newLoop(project, { ...M.STARTERS[0], instrument, style: 'own' }), said = [], items = new Map();
  project.loops.push(loop); project.loop = loop.id;
  const box = createSoundBox({ project: () => project, fail(error) { throw error; }, player: { playing: true }, guarded: (f) => f, favorites: { own: () => [...items.values()], get: (id) => items.get(id) ?? null } });
  const effects = (values) => { project.mixer.strips[loop.mixer] = { ...P.stripOf(project, loop.mixer), ...values }; };
  const favorite = (name, values) => {
    const from = P.newProject(), kept = P.newLoop(from, { ...M.STARTERS[0], instrument: 'romanesco', style: 'own' });
    from.loops.push(kept); from.loop = kept.id;
    from.mixer.strips[kept.mixer] = { ...P.stripOf(from, kept.mixer), ...values };
    const item = { id: `f${name}`, name, project: P.soundAlone(from, kept) };
    items.set(item.id, item);
    return item;
  };
  const take = (choice) => { box.take(loop, choice, (text) => said.push(text)); return said.at(-1); };
  return { loop, effects, favorite, take, now: () => P.effectsOf(project, loop.mixer) };
}

test('a favorite says that it replaces effects that were set by hand', () => {
  const { effects, favorite, take, now } = setup(), item = favorite('Saws', OTHERS);
  effects(HERS);
  assert.match(take({ item }), /^Saws chosen\. Your own settings were replaced\. Undo/);
  assert.deepEqual(now(), OTHERS);
});

test('a favorite replaces nothing worth a warning when the effects are neutral or the same', () => {
  for (const before of [NEUTRAL, OTHERS]) {
    const { effects, favorite, take } = setup(), item = favorite('Saws', OTHERS);
    effects(before);
    assert.equal(take({ item }), 'Saws chosen, with its effects');
  }
});

test('leaving a favorite says that its effects are gone, and only then', () => {
  for (const choice of [{ instrument: 'romanesco', preset: 'brass' }, { instrument: 'piano' }]) {
    const { effects, favorite, take, now } = setup();
    take({ item: favorite('Saws', OTHERS) });
    assert.match(take(choice), /chosen\. The effects of Saws were removed\. Undo/);
    assert.deepEqual(now(), NEUTRAL);
    effects(HERS);
    assert.equal(take({ instrument: 'strings' }), '');
    assert.deepEqual(now(), HERS);
  }
  const { favorite, take } = setup();
  take({ item: favorite('Dry', NEUTRAL) });
  assert.equal(take({ instrument: 'piano' }), '');
  take({ item: favorite('Saws', OTHERS) });
  assert.equal(take({ item: favorite('Dry', NEUTRAL) }), 'Dry chosen, with its effects');
});
