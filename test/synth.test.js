const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/project.js');
const M = require('../js/melody.js');
const S = require('../js/synthsettings.js');
const { createInstruments } = require('../js/instruments.js');
const { createSynth } = require('../js/synth.js');
const { createKeys } = require('../js/keys.js');
const { createGuitar } = require('../js/guitar.js');
const { createWind } = require('../js/wind.js');

const SR = 44100, SPT = 60 / 120 / P.PPQ;
const instruments = createInstruments(SR, createSynth, createKeys, createGuitar, createWind);
const plain = { ...S.settingsOf('classic'), voices: 1, detune: 0, sub: 0, filter: 'low12', cutoff: 16000, resonance: 0, velocityTrack: 0, filterAmount: 0, attack: 1, sustain: 1 };
const render = (synth, notes, more = {}) => instruments.renderLoop({ instrument: 'romanesco', tone: { ...M.toneOf('romanesco'), space: 0, synth }, notes, ticks: 192, spt: SPT, swing: 0, humanize: 0, lfoSeconds: 1 / synth.lfoSpeed, ...more });
const note = { t: 0, l: 180, p: 57, v: 100 };
const energy = (x, from = 0, to = x.length) => x.slice(from, to).reduce((e, y) => e + y * y, 0) / (to - from);
const strength = (x, f, from, size) => { let a = 0, b = 0; for (let i = 0; i < size; i++) { const y = x[from + i] * Math.sin((Math.PI * i) / size) ** 2, w = (2 * Math.PI * f * i) / SR; a += y * Math.cos(w); b += y * Math.sin(w); } return a * a + b * b; };
const hz = (p) => 440 * 2 ** ((p - 69) / 12);
const project = (preset) => { const p = P.newProject(); p.loops.push(P.newLoop(p, { ...M.STARTERS[0], instrument: 'romanesco', style: 'wide', preset })); p.loop = p.loops[0].id; return p; };

test('every preset is complete, valid, close in loudness and silent at the end', () => {
  for (const id of Object.keys(S.PRESETS)) {
    const synth = S.settingsOf(id);
    assert.ok(S.valid(synth), id);
    assert.deepEqual(Object.keys(synth).sort(), ['preset', ...Object.keys(S.SETTINGS)].sort());
    const { left, right } = render(synth, [note]);
    let loudest = 0;
    for (let at = 0; at + 4410 < SR; at += 4410) loudest = Math.max(loudest, (energy(left, at, at + 4410) + energy(right, at, at + 4410)) / 2);
    assert.ok(loudest > 0.02 ** 2 && loudest < 0.2 ** 2, `${id}: ${Math.sqrt(loudest)}`);
    assert.ok(Math.abs(left.at(-1)) < 1e-4, id);
  }
  for (const s of M.STARTERS) if (s.preset) assert.ok(Object.hasOwn(M.MAKERS[s.instrument].PRESETS, s.preset), s.name);
});

test('no setting at its limit breaks the sound', () => {
  for (const base of ['classic', 'squelch']) for (const p of [24, 60, 108]) for (const [id, x] of Object.entries(S.SETTINGS)) for (const v of x.choices ? Object.keys(x.choices) : x.toggle ? [true, false] : [x.min, x.max]) {
    for (const extra of [{}, { resonance: 1, sync: 1, lfoAmount: 1, filterAmount: 1, lfoSpeed: 20 }]) {
      const { left, right } = render({ ...S.settingsOf(base), release: 20, ...extra, [id]: v }, [{ ...note, p, l: 30, v: 127 }], { ticks: 48 });
      for (const y of [...left, ...right]) if (!(Math.abs(y) < 1)) assert.fail(`${base} ${p} ${id} ${v}: ${y}`);
    }
  }
});

test('the knobs do what they say', () => {
  const after = (settings, notes = [note]) => render({ ...plain, ...settings }, notes).left;
  const f = hz(57), high = (x) => strength(x, f * 12, 8000, 16384) / strength(x, f, 8000, 16384);
  assert.ok(high(after({ filter: 'low24', cutoff: 500 })) < high(after({})) / 1000);
  assert.ok(high(after({ filter: 'high', cutoff: 3000 })) > high(after({})) * 10);
  assert.ok(strength(after({ transpose: 12 }), f * 2, 8000, 16384) > 100 * strength(after({ transpose: 12 }), f, 8000, 16384));
  assert.ok(energy(after({ attack: 800 }), 0, 4000) < energy(after({ attack: 800 }), 30000, 34000) / 50);
  assert.ok(energy(after({ decay: 100, sustain: 0 }), 20000, 24000) < 1e-6);
  const wide = render({ ...plain, voices: 6, detune: 0.4, width: 1 }, [note]), narrow = render({ ...plain, voices: 6, detune: 0.4, width: 0 }, [note]);
  assert.ok(wide.left.some((y, i) => Math.abs(y - wide.right[i]) > 0.01) && narrow.left.every((y, i) => Math.abs(y - narrow.right[i]) < 1e-6));
  const wobble = after({ lfoTarget: 'level', lfoShape: 'square', lfoSpeed: 2, lfoAmount: 1 });
  assert.ok(energy(wobble, 14000, 20000) < energy(wobble, 3000, 9000) / 1000);
});

test('one-note mode plays the top note and slides between notes that overlap', () => {
  const notes = [{ t: 0, l: 100, p: 57, v: 100 }, { t: 96, l: 90, p: 69, v: 100 }], from = Math.round(96 * SPT * SR);
  const slide = render({ ...plain, mono: true, glide: 300, glideHeld: true }, notes).left, jump = render({ ...plain, mono: true, glide: 0 }, notes).left;
  assert.ok(strength(jump, hz(69), from + 1000, 4000) > 5 * strength(slide, hz(69), from + 1000, 4000));
  assert.ok(strength(slide, hz(69), from + 16000, 8000) > 100 * strength(slide, hz(63), from + 16000, 8000));
  const chord = render({ ...plain, mono: true }, [57, 64].map((p) => ({ ...note, p }))).left;
  assert.ok(strength(chord, hz(64), 8000, 16384) > 1000 * strength(chord, hz(57), 8000, 16384));
});

test('a held note comes back when a shorter one over it ends, and an unfinished slide goes on from where it is', () => {
  const at = (ticks) => Math.round(ticks * SPT * SR), both = [{ t: 0, l: 180, p: 57, v: 100 }, { t: 48, l: 24, p: 69, v: 100 }], x = render({ ...plain, mono: true }, both).left;
  assert.ok(strength(x, hz(69), at(50), 8000) > 0.3 * strength(x, hz(57), at(100), 8000));
  assert.ok(strength(x, hz(57), at(100), 16384) > 1000 * strength(x, hz(63), at(100), 16384));
  const slide = [[0, 48], [48, 72], [96, 71]].map(([t, p]) => ({ t, l: 60, p, v: 100 })), y = render({ ...plain, mono: true, glide: 1000 }, slide).left;
  // After a quarter of a second of one second, the first slide has got to 54.
  assert.ok(strength(y, hz(54.5), at(96), 3000) > 20 * strength(y, hz(71), at(96), 3000));
});

test('voices are balanced between left and right, and a slow LFO does not make the synth louder', () => {
  for (let voices = 1; voices <= 8; voices++) {
    const { left, right } = render({ ...plain, voices, detune: 0.5, width: 1 }, [note]);
    assert.ok(Math.abs(10 * Math.log10(energy(left) / energy(right))) < 1, `${voices} voices`);
  }
  const loud = (lfoSeconds) => { const x = render({ ...plain, lfoTarget: 'level', lfoShape: 'square', lfoInvert: true, lfoAmount: 0.8 }, [{ ...note, l: 1500 }], { ticks: 1536, lfoSeconds }).left; let most = 0; for (let i = 0; i + 4410 < x.length; i += 4410) most = Math.max(most, energy(x, i, i + 4410)); return Math.sqrt(most); };
  assert.ok(Math.abs(loud(8) / loud(0.5) - 1) < 0.2);
});

test('the arpeggiator plays held chords note by note, within the loop, and MIDI gets the same notes', () => {
  const chord = [60, 64, 67].map((p) => ({ t: 0, l: 96, p, v: 90 })), play = (more) => S.arpeggiate(chord, { arp: 'up', arpRate: '1/16', arpRange: 1, arpGate: 0.5, ...more }, 384);
  assert.deepEqual(play().map((n) => [n.t, n.l, n.p]), [[0, 12, 60], [24, 12, 64], [48, 12, 67], [72, 12, 60]]);
  assert.deepEqual(play({ arp: 'down' }).map((n) => n.p), [67, 64, 60, 67]);
  assert.deepEqual(play({ arp: 'upDown', arpRate: '1/16T' }).map((n) => n.p), [60, 64, 67, 64, 60, 64]);
  assert.deepEqual(play({ arpRange: 2 }).map((n) => n.p), [60, 64, 67, 72]);
  assert.ok(play({ arp: 'random', arpRange: 4 }).every((n) => [0, 4, 7].includes(n.p % 12)));
  assert.equal(S.arpeggiate(chord, { arp: 'off' }, 384), chord);
  for (const arpRate of Object.keys(S.SETTINGS.arpRate.choices)) for (let t = 0; t < 384; t += 6) {
    const heard = S.arpeggiate([{ t, l: 6, p: 60, v: 90 }], { arp: 'up', arpRate, arpRange: 1, arpGate: 1 }, 384);
    assert.ok(heard.length === 1 && heard[0].t < 384, `${arpRate} at ${t}`);
  }
  const p = project('running'), [loop] = p.loops, heard = P.heardNotes(loop);
  assert.ok(heard.length > loop.notes.length && heard.every((n) => n.t < P.loopTicks(loop)));
  assert.equal(P.loopNotes(p, P.jamPasses(p)).length, heard.length);
});

test('an LFO in time with the song follows tempo and time signature', () => {
  assert.equal(S.swingSeconds({ lfoSync: 'free', lfoSpeed: 4 }, SPT, 384), 0.25);
  assert.equal(S.swingSeconds({ lfoSync: '1/4' }, SPT, 384), 0.5);
  assert.equal(S.swingSeconds({ lfoSync: '4bars' }, SPT, 288), 6);
});

test('the synth is saved with the project, and damaged settings are refused', () => {
  const p = project('wobble');
  assert.equal(p.loops[0].tone.synth.preset, 'wobble');
  assert.deepEqual(P.validate(JSON.parse(JSON.stringify(p))).loops[0].tone, p.loops[0].tone);
  for (const change of [{ preset: 'toString' }, { cutoff: 5 }, { voices: 2.5 }, { filter: 'constructor' }, { mono: 1 }, { detune: null }]) {
    const damaged = JSON.parse(JSON.stringify(p));
    Object.assign(damaged.loops[0].tone.synth, change);
    assert.throws(() => P.validate(damaged), JSON.stringify(change));
  }
  const missing = JSON.parse(JSON.stringify(p));
  delete missing.loops[0].tone.synth;
  assert.throws(() => P.validate(missing));
});

test('a loop from before the synth had a knob gets its value from the preset', () => {
  for (const preset of ['classic', 'sunrise']) {
    const p = project(preset), { synth } = p.loops[0].tone, whole = structuredClone(synth);
    synth.cutoff = whole.cutoff = 777;
    delete synth.phaserSpeed; delete synth.lfoSpeed;
    assert.deepEqual(P.validate(p).loops[0].tone.synth, whole);
  }
  const broken = (change) => { const p = project('classic'); change(p.loops[0].tone); return () => P.validate(p); };
  for (const change of [(t) => { t.synth.phaserSpeed = 'fast'; }, (t) => { t.synth.phaserSpeed = null; }, (t) => { t.synth.preset = 'nope'; }, (t) => { delete t.synth.preset; }, (t) => { t.synth = null; }, (t) => { delete t.synth; }]) assert.throws(broken(change), /loops/);
});
