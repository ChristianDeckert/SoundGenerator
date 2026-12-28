const test = require('node:test');
const assert = require('node:assert');
const K = require('../js/keysettings.js');
const { createKeys } = require('../js/keys.js');

const SR = 44100, keys = createKeys(SR);
const note = { at: 0, hold: 1.5, from: 0, to: 288, p: 57, v: 0.8, gain: 0.07 };
const hz = (p) => 440 * 2 ** ((p - 69) / 12);
const render = (settings, notes = [note], seconds = 1.7) => { const [left, right] = keys.render(settings, notes, Math.ceil((seconds + keys.tailOf(settings)) * SR), 1 / settings.moveSpeed); return { left, right }; };
const energy = (x, from = 0, to = x.length) => { let e = 0; for (let i = from; i < to; i++) e += x[i] * x[i]; return e / (to - from); };
const strength = (x, f, from, size) => { let a = 0, b = 0; for (let i = 0; i < size; i++) { const y = x[from + i] * Math.sin((Math.PI * i) / size) ** 2, w = (2 * Math.PI * f * i) / SR; a += y * Math.cos(w); b += y * Math.sin(w); } return a * a + b * b; };
const only = (layer, more = {}) => ({ ...K.settingsOf('grand'), piano: 0, attack: 1, padSwell: 1, [layer]: 0.8, ...more });
const LAYERS = ['piano', 'tines', 'organ', 'pad'];
const dB = (ratio) => 10 * Math.log10(ratio);

test('every preset is complete, valid, close in loudness, centered and silent at the end', () => {
  for (const id of Object.keys(K.PRESETS)) {
    const settings = K.settingsOf(id);
    assert.ok(K.valid(settings), id);
    assert.deepEqual(Object.keys(settings).sort(), ['preset', ...Object.keys(K.SETTINGS)].sort());
    const { left, right } = render(settings);
    let loudest = 0;
    for (let at = 0; at + 4410 < 1.5 * SR; at += 4410) loudest = Math.max(loudest, (energy(left, at, at + 4410) + energy(right, at, at + 4410)) / 2);
    assert.ok(Math.sqrt(loudest) > 0.04 && Math.sqrt(loudest) < 0.13, `${id}: ${Math.sqrt(loudest)}`);
    assert.ok(Math.abs(left.reduce((a, y) => a + y, 0) / left.length) < 1e-5, id);
    assert.ok(Math.abs(left.at(-1)) < 1e-3, id);
  }
  assert.ok(K.MAIN.every((id) => Object.hasOwn(K.SETTINGS, id)));
});

test('the four sounds play the right note, equally loud and on both sides', () => {
  for (const layer of LAYERS) for (const p of [40, 57, 72, 88]) {
    const { left, right } = render(only(layer, { padDetune: 0, bar16: 0 }), [{ ...note, p }]), at = (cents) => strength(left, hz(p) * 2 ** (cents / 1200), 4000, 32768);
    assert.ok(at(0) > 3 * Math.max(at(-30), at(30)) && at(0) > 100 * Math.max(at(-150), at(150)), `${layer} ${p}`);
    assert.ok(Math.abs(dB(energy(left) / energy(right))) < 2, `${layer} ${p}: ${dB(energy(left) / energy(right))}`);
  }
  const levels = LAYERS.map((layer) => dB(energy(render(only(layer)).left, 2000, 11000)));
  assert.ok(Math.max(...levels) - Math.min(...levels) < 4, levels.join());
});

test('no setting at its limit breaks the sound', () => {
  const all = { ...K.settingsOf('grand'), piano: 1, tines: 1, organ: 1, pad: 1, percussion: 1, release: 20 };
  const extremes = [all, { ...all, brightness: 1, touch: 1, movement: 1, move: 'rotary', moveSpeed: 12, vibrato: 1, age: 1, hammer: 1, bark: 1, bell: 1, click: 1 }];
  for (const base of extremes) for (const [id, x] of Object.entries(K.SETTINGS)) for (const v of x.choices ? Object.keys(x.choices) : [x.min, x.max]) {
    const { left, right } = render({ ...base, [id]: v }, [{ ...note, p: 24, hold: 0.2 }, { ...note, at: 0.05, p: 108, v: 1, hold: 0.1 }], 0.3);
    for (const x of [left, right]) for (const y of x) if (!(Math.abs(y) < 1)) assert.fail(`${id} ${v}: ${y}`);
  }
  for (const y of render({ ...all, piano: 0, tines: 0, organ: 0, pad: 0 }).left) if (Math.abs(y) > 1e-9) assert.fail('silence is not silent');
});

test('every setting can be heard', () => {
  const base = { ...K.settingsOf('grand'), piano: 0.6, tines: 0.6, organ: 0.6, pad: 0.6, movement: 0.5, padSwell: 20, moveSpeed: 3 }, soft = [{ ...note, v: 0.4 }];
  // How long a swing takes is worked out by the caller.
  for (const section of K.SECTIONS) for (const [id, x] of Object.entries(section.settings)) if (id !== 'moveSync') {
    const own = LAYERS.includes(section.id) ? only(section.id, { padSwell: 20 }) : base;
    const values = x.choices ? Object.keys(x.choices) : [x.min, x.max], [a, ...others] = values.map((v) => render({ ...own, [id]: v }, soft).left.slice(0, 1.6 * SR));
    for (const b of others) { const gap = a.map((y, i) => y - b[i]); let apart = -Infinity; for (let i = 0; i + 4410 <= a.length; i += 4410) apart = Math.max(apart, dB(energy(gap, i, i + 4410) / energy(a, i, i + 4410))); assert.ok(apart > -20, `${id}: ${apart}`); }
  }
});

test('the knobs do what they say', () => {
  const f = hz(57), high = (x) => strength(x, f * 12, 3000, 16384) / strength(x, f, 3000, 16384);
  for (const layer of ['piano', 'tines', 'pad']) assert.ok(high(render(only(layer, { brightness: 0.1 })).left) < high(render(only(layer, { brightness: 0.9 })).left) / 5, layer);
  const octave = (bar4) => { const x = render(only('organ', { bar4 })).left; return strength(x, f * 2, 8000, 16384) / strength(x, f, 8000, 16384); };
  assert.ok(octave(1) > 1000 * octave(0));
  assert.ok(high(render(only('piano', { felt: 1 })).left) < high(render(only('piano')).left) / 5);
  const late = (settings) => energy(render(settings).left, SR, 1.4 * SR);
  for (const layer of ['piano', 'tines']) assert.ok(late(only(layer, { ring: 1 })) > 3 * late(only(layer, { ring: 0 })), layer);
  const swell = render(only('pad', { padSwell: 1500 })).left;
  assert.ok(energy(swell, 0, 6000) < energy(swell, 50000, 60000) / 30);
  const touch = (v, value) => energy(render(only('piano', { touch: value }), [{ ...note, v, gain: 0.1 * v ** 1.3 }]).left);
  assert.ok(Math.abs(dB(touch(1, 0) / touch(0.4, 0))) < 1 && dB(touch(1, 1) / touch(0.4, 1)) > 15);
  const held = (release) => { const x = render(only('organ', { release })).left; return energy(x, 1.6 * SR, 1.65 * SR); };
  assert.ok(held(1500) > 100 * held(50));
  const tremolo = render(only('organ', { movement: 1, moveSpeed: 1 })).left;
  assert.ok(energy(tremolo, 0.45 * SR, 0.55 * SR) < energy(tremolo, 0.95 * SR, 1.05 * SR) / 10);
});

test('a note is the same whether it was played before or held for longer', () => {
  for (const id of ['dream', 'gospel', 'glass']) {
    const settings = K.settingsOf(id), short = { ...note, hold: 0.4 }, fresh = createKeys(SR), n = Math.round(0.4 * SR);
    const once = fresh.render(settings, [short], n, 1)[0];
    fresh.render(settings, [{ ...note, hold: 6 }], n, 1);
    assert.deepEqual(fresh.render(settings, [short], n, 1)[0], once, id);
  }
});

test('a movement in time with the song follows tempo and time signature', () => {
  const tick = 60 / 120 / 96;
  assert.equal(K.swingSeconds({ moveSync: 'free', moveSpeed: 4 }, tick, 384), 0.25);
  assert.equal(K.swingSeconds({ moveSync: '1/4' }, tick, 384), 0.5);
  assert.equal(K.swingSeconds({ moveSync: '4bars' }, tick, 288), 6);
  for (const sync of Object.keys(K.SETTINGS.moveSync.choices)) assert.ok(K.swingSeconds({ moveSync: sync, moveSpeed: 1 }, tick, 384) > 0, sync);
});

test('damaged settings are refused', () => {
  const settings = K.settingsOf('lofi');
  for (const change of [{ preset: 'toString' }, { preset: undefined }, { release: 1 }, { move: 'constructor' }, { felt: null }, { age: '0.5' }, { bell: NaN }]) assert.ok(!K.valid({ ...settings, ...change }), JSON.stringify(change));
  const { felt, ...missing } = settings;
  assert.ok(!K.valid(missing) && !K.valid(null) && !K.valid(undefined));
});

test('MIDI files name the loudest of the four sounds', () => {
  assert.deepEqual(['grand', 'stage', 'gospel', 'church', 'warm'].map((id) => K.gmOf(K.settingsOf(id))), [0, 4, 16, 19, 89]);
});
