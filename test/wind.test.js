const test = require('node:test');
const assert = require('node:assert');
const M = require('../js/melody.js');
const W = require('../js/windsettings.js');
const { createInstruments } = require('../js/instruments.js');
const { createSynth } = require('../js/synth.js');
const { createKeys } = require('../js/keys.js');
const { createGuitar } = require('../js/guitar.js');
const { createWind } = require('../js/wind.js');

const SR = 44100, SPT = 60 / 120 / 96, SECOND = 192, fresh = () => createInstruments(SR, createSynth, createKeys, createGuitar, createWind), instruments = fresh();
const note = { t: 0, l: 1.5 * SECOND, p: 69, v: 100 };
const hz = (p) => 440 * 2 ** ((p - 69) / 12);
const render = (settings, notes = [note], more = {}, by = instruments) => by.renderLoop({ instrument: 'zucchini', tone: { ...M.toneOf('zucchini'), space: 0, synth: settings }, notes, ticks: Math.max(...notes.map((n) => n.t + n.l)), spt: SPT, swing: 0, humanize: 0, lfoSeconds: W.swingSeconds(settings), root: 9, ...more });
const energy = (x, from = 0, to = x.length) => { let e = 0; for (let i = Math.round(from); i < Math.round(to); i++) e += x[i] * x[i]; return e / (to - from); };
const strength = (x, f, from, size) => { let a = 0, b = 0; for (let i = 0; i < size; i++) { const y = x[from + i] * Math.sin((Math.PI * i) / size) ** 2, w = (2 * Math.PI * f * i) / SR; a += y * Math.cos(w); b += y * Math.sin(w); } return a * a + b * b; };
const dB = (ratio) => 10 * Math.log10(ratio);
const VOICES = Object.keys(W.SETTINGS.voice.choices);
// Nothing that bends the pitch or adds other tones.
const plain = (voice, more = {}) => ({ ...W.settingsOf('trumpet'), voice, breath: 0, tongue: 0, vibrato: 0, swell: 0, musette: 0, keys: 0, drones: 0, ...more });

test('every preset is complete, valid, close in loudness, centered and silent at the end', () => {
  for (const id of Object.keys(W.PRESETS)) {
    const settings = W.settingsOf(id), { left, right } = render(settings);
    assert.ok(W.valid(settings) && Object.hasOwn(W.GROUPS, W.PRESETS[id].group), id);
    assert.deepEqual(Object.keys(settings).sort(), ['preset', ...Object.keys(W.SETTINGS)].sort());
    let loudest = 0;
    for (let at = 0; at + 4410 < 1.5 * SR; at += 4410) loudest = Math.max(loudest, (energy(left, at, at + 4410) + energy(right, at, at + 4410)) / 2);
    assert.ok(Math.sqrt(loudest) > 0.04 && Math.sqrt(loudest) < 0.13, `${id}: ${Math.sqrt(loudest)}`);
    assert.ok(Math.abs(dB(energy(left) / energy(right))) < 2, id);
    assert.ok(Math.abs(left.reduce((a, y) => a + y, 0) / left.length) < 1e-5 && Math.abs(left.at(-1)) < 1e-3, id);
  }
  assert.ok(W.MAIN.every((id) => Object.hasOwn(W.SETTINGS, id)));
});

test('every instrument plays the right note in every octave, without wrong tones', () => {
  for (const voice of VOICES) for (const p of [45, 57, 69, 84, 96]) {
    const x = render(plain(voice), [{ ...note, p }]).left, at = (f) => strength(x, f, 6000, 32768), f = hz(p), tones = (cents) => at(f * 2 ** (cents / 1200)) + at(2 * f * 2 ** (cents / 1200)) + at(3 * f * 2 ** (cents / 1200));
    assert.ok(tones(0) > 3 * Math.max(tones(-30), tones(30)) && tones(0) > 100 * Math.max(tones(-150), tones(150)), `${voice} ${p}`);
    const wrong = Math.max(...Array.from({ length: 12 }, (_, k) => at((k + 0.5) * f)));
    assert.ok(dB(wrong / tones(0)) < -45, `${voice} ${p}: ${dB(wrong / tones(0))}`);
  }
});

test('no setting at its limit breaks the sound', () => {
  for (const voice of VOICES) {
    const all = { ...W.settingsOf('trumpet'), voice, players: 'two', power: 1, breath: 1, tongue: 1, growl: 1, scoop: 1, fall: 1, hand: 1, reed8: 1, reed16: 1, reed4: 1, musette: 1, keys: 1, drones: 1, grace: 1, vibrato: 1, touch: 1, release: 15 };
    for (const [id, x] of Object.entries(W.SETTINGS)) if (id !== 'voice' && W.fits(x, all)) for (const v of x.choices ? Object.keys(x.choices) : [x.min, x.max]) {
      const { left, right } = render({ ...all, [id]: v }, [{ t: 0, l: 40, p: 21, v: 127 }, { t: 40, l: 20, p: 108, v: 127 }, { t: 60, l: 2, p: 70, v: 1 }]);
      for (const y of [...left, ...right]) if (!(Math.abs(y) < 1)) assert.fail(`${voice} ${id} ${v}: ${y}`);
    }
  }
});

test('every setting that is shown can be heard, and the hidden ones change nothing', () => {
  const two = [{ ...note, v: 70, l: SECOND * 0.8 }, { ...note, t: SECOND * 0.8, l: SECOND * 0.7, p: 73, v: 120 }];
  for (const voice of VOICES) {
    const base = { ...W.settingsOf('trumpet'), voice, breath: 0.4, vibrato: 0.6, grace: 0 };
    for (const section of W.SECTIONS) for (const [id, x] of Object.entries(section.settings)) if (id !== 'voice') {
      const [a, ...others] = (x.choices ? Object.keys(x.choices) : [x.min, x.max]).map((v) => { const { left } = render({ ...base, [id]: v }, two); const x = new Float32Array(4 * SR); x.set(left.subarray(0, x.length)); return x; });
      const shown = W.fits(section, base) && W.fits(x, base);
      for (const b of others) {
        let apart = -Infinity;
        for (let i = 0; i + 2205 <= a.length; i += 2205) apart = Math.max(apart, dB((energy(a.subarray(i, i + 2205).map((y, k) => y - b[i + k])) + 1e-15) / Math.max(energy(a, i, i + 2205), energy(b, i, i + 2205), 1e-9)));
        assert.ok(shown ? apart > -20 : apart < -55, `${voice} ${id}: ${apart}`);
      }
    }
  }
});

test('more air is brighter, and mutes and breath do what they say', () => {
  const high = (x) => strength(x, hz(69) * 7, 8000, 16384) / strength(x, hz(69), 8000, 16384);
  for (const [voice, times] of [['trumpet', 4], ['trombone', 4], ['horn', 4], ['sax', 4], ['clarinet', 4], ['accordion', 1.8]]) assert.ok(high(render(plain(voice, { power: 0.9 })).left) > times * high(render(plain(voice, { power: 0.1 })).left), voice);
  assert.ok(high(render(plain('trumpet', { mute: 'straight' })).left) > 3 * high(render(plain('trumpet')).left));
  assert.ok(high(render(plain('trumpet', { mute: 'cup' })).left) < high(render(plain('trumpet')).left) / 3);
  // Between two overtones there is only air.
  const between = (breath) => { const x = render(plain('flute', { breath })).left; let sum = 0; for (let f = 2800; f < 3000; f += 7) sum += strength(x, f, 8000, 16384); return sum; };
  assert.ok(between(1) > 1000 * between(0));
});

test('a slurred note goes on without a gap, a repeated one is started anew', () => {
  const quietest = (p, gap = 0) => {
    const x = render(plain('trumpet', { tongue: 0.5, attack: 8 }), [{ ...note, l: SECOND / 2 - gap }, { ...note, t: SECOND / 2, l: SECOND / 2, p }]).left;
    let least = Infinity;
    for (let at = 0.4 * SR; at < 0.6 * SR; at += 200) least = Math.min(least, energy(x, at, at + 400));
    return dB(least / energy(x, 0.2 * SR, 0.35 * SR));
  };
  assert.ok(quietest(72) > -9, quietest(72));
  assert.ok(quietest(69) < quietest(72) && quietest(72, 40) < -25);
});

test('the drones hum the key note through the pauses of the melody', () => {
  const tune = [{ ...note, l: 40, p: 76 }, { ...note, t: 150, l: 40, p: 76 }], hum = (root, drones = 0.8) => { const x = render(plain('bagpipes', { drones }), tune, { root }).left; return (p) => strength(x, hz(p), 0.15 * SR, 32768); };
  for (const root of [0, 5, 9, 11]) { const low = 45 + ((root + 3) % 12), at = hum(root); for (const p of [low, low - 12]) assert.ok(at(p) > 50 * Math.max(at(p - 1), at(p + 1)), `${root} ${p}`); }
  assert.ok(hum(9)(45) > 1000 * hum(9, 0)(45));
  // The piper holds the first note until the second one begins.
  const x = render(plain('bagpipes'), tune).left;
  assert.ok(dB(energy(x, 0.5 * SR, 0.7 * SR) / energy(x, 0.05 * SR, 0.2 * SR)) > -3);
});

test('grace notes come before strong notes first', () => {
  const heard = (grace, v) => { const x = render(plain('whistle', { grace }), [{ ...note, p: 74, v }]).left; return strength(x, hz(81), 0, 1500) / strength(x, hz(74), 0, 1500); };
  assert.ok(heard(0.4, 127) > 3 && heard(0.4, 60) < 0.5 && heard(1, 60) > 3 && heard(0, 127) < 0.5);
});

test('a note is the same whether others were played before or it is held for longer', () => {
  for (const id of ['trumpet', 'pan', 'fullAccordion']) {
    const settings = { ...W.settingsOf(id), swell: 0 }, by = fresh(), once = render(settings, [note], {}, by).left.slice(0, SR);
    render(settings, [{ ...note, p: 50 }, { ...note, p: 62, l: 4 * SECOND }], {}, by);
    assert.deepEqual(render(settings, [{ ...note, l: 2 * SECOND }], {}, by).left.slice(0, SR), once, id);
  }
});

test('MIDI files name the instrument, and damaged settings are refused', () => {
  assert.deepEqual(['trumpet', 'coolJazz', 'section', 'horns', 'flute', 'highland', 'musette', 'bluesHarp'].map((id) => W.gmOf(W.settingsOf(id))), [56, 59, 61, 60, 73, 109, 21, 22]);
  const settings = W.settingsOf('sax');
  for (const change of [{ preset: 'toString' }, { voice: 'constructor' }, { voice: 'kazoo' }, { release: 1 }, { breath: null }, { power: '0.5' }, { hand: NaN }]) assert.ok(!W.valid({ ...settings, ...change }), JSON.stringify(change));
  const { power, ...missing } = settings;
  assert.ok(!W.valid(missing) && !W.valid(null));
});
