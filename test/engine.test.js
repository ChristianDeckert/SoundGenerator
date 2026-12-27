const test = require('node:test');
const assert = require('node:assert');
const { STYLES, INSTRUMENTS, NEUTRAL, SR, render } = require('../js/engine.js');
const { encodeWav24 } = require('../js/wav.js');
const { GM } = require('../js/exports.js');
const P = require('../js/project.js');

const peak = (x) => x.reduce((p, y) => Math.max(p, Math.abs(y)), 0);
const rms = (x) => Math.sqrt(x.reduce((e, y) => e + y * y, 0) / x.length);
// Differencing emphasises highs, so this ratio rises with spectral brightness.
const brightness = (x) => rms(x.map((y, i) => (i ? y - x[i - 1] : 0))) / rms(x);

for (const style of Object.keys(STYLES)) for (const id of Object.keys(INSTRUMENTS)) {
  test(`${style} ${id}`, () => {
    const hard = render(id, style);
    const soft = render(id, style, { velocity: 0.3 });
    for (const x of [hard.left, hard.right]) {
      assert.ok(x.every(Number.isFinite));
      assert.ok(peak(x) <= 1 && peak(x) > 0.2);
      assert.equal(x[0], 0);
      assert.ok(Math.abs(x.at(-1)) < 1e-4);
      assert.ok(Math.abs(x.reduce((a, b) => a + b, 0) / x.length) < 0.005, 'DC offset');
    }
    assert.ok(peak(soft.left) < peak(hard.left) * 0.35);
    assert.ok(brightness(soft.left) < brightness(hard.left), 'soft hits are darker');
    assert.deepEqual(render(id, style).left, hard.left);
    assert.notDeepEqual(render(id, style, { variation: 1 }).left, hard.left);
  });
}

test('every control at its limits stays in range', () => {
  for (const id of Object.keys(INSTRUMENTS)) for (const tweak of [
    { tune: -7, decay: 0.4, attack: 0, brightness: -1.5, room: 0 },
    { tune: 7, decay: 2.5, attack: 2, brightness: 1, room: 4 },
  ]) {
    assert.deepEqual(Object.keys(tweak).sort(), Object.keys(NEUTRAL).sort());
    const s = render(id, 'punchy', { tweak });
    assert.ok(peak(s.left) <= 1 && s.left.every(Number.isFinite));
  }
});

test('toms and cymbals keep their natural order', () => {
  const turns = (id) => {
    const x = render(id, 'punchy', { tweak: { room: 0 } }).left.subarray(4410, 13230);
    return x.reduce((c, y, i) => c + (i && y >= 0 !== x[i - 1] >= 0 ? 1 : 0), 0);
  };
  assert.ok(turns('tomHigh') > turns('tomMid') && turns('tomMid') > turns('tomFloor'));
  assert.ok(render('crash', 'punchy').left.length > render('china', 'punchy').left.length);
});

test('open hat rings longer than half-open, then closed', () => {
  const [open, half, closed] = ['hatOpen', 'hatHalf', 'hatClosed'].map((id) => render(id, 'punchy').left.length);
  assert.ok(open > half && half > closed);
});

// Frequency of the strongest partial near `expected`, from the phase it moves between two windows.
function pitchNear(x, expected, from) {
  const n = 16384, hop = 4096;
  const spectrum = (start, f) => {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) {
      const y = x[start + i] * (1 - Math.cos((2 * Math.PI * i) / n)), w = (2 * Math.PI * f * i) / SR;
      re += y * Math.cos(w); im -= y * Math.sin(w);
    }
    return [Math.hypot(re, im), Math.atan2(im, re)];
  };
  const start = Math.round(from * SR), turn = (spectrum(start + hop, expected)[1] - spectrum(start, expected)[1]) / (2 * Math.PI) - (expected * hop) / SR;
  return expected + ((turn - Math.round(turn)) * SR) / hop;
}

test('tuned sounds are in C and follow the tuning', () => {
  const C1 = 440 * 2 ** (-45 / 12), notes = { bass808: [C1, 0.3], bass808Hard: [C1, 0.3], rumble808: [C1, 0.3], synthBass: [2 * C1, 0.02], pluckedBass: [2 * C1, 0.12], bell: [16 * C1, 0.02], pluck: [8 * C1, 0.02], minorStab: [8 * C1, 0.02] };
  assert.deepEqual(Object.keys(INSTRUMENTS).filter((id) => INSTRUMENTS[id].tuned), Object.keys(notes));
  for (const style of Object.keys(STYLES)) for (const [id, [base, from]] of Object.entries(notes)) for (const tune of [0, -7, 7]) {
    const f = base * 2 ** (tune / 12), cents = 1200 * Math.log2(pitchNear(render(id, style, { tweak: { tune, room: 0 } }).left, f, from) / f);
    assert.ok(Math.abs(cents) < 4, `${style} ${id} ${tune}: ${cents.toFixed(1)} cents`);
  }
});

const NEW = ['handClap', 'fingerSnap', 'tambourine', 'cowbell', 'claves', 'bass808', 'bass808Hard', 'rumble808', 'synthBass', 'pluckedBass', 'bell', 'pluck', 'minorStab'];

test('claps, percussion, basses and tones start at once and follow every control', () => {
  const energy = (x) => x.reduce((e, y) => e + y * y, 0);
  for (const id of NEW) {
    const shape = (tweak) => render(id, 'punchy', { tweak: { room: 0, ...tweak } }).left, x = shape();
    assert.ok(x.findIndex((y) => Math.abs(y) > 0.05 * peak(x)) < 0.003 * SR, `${id} starts late`);
    assert.ok(shape({ decay: 2 }).length > x.length * 1.2 && shape({ decay: 0.5 }).length < x.length, `${id} decay`);
    assert.ok(brightness(shape({ brightness: 1 })) > 1.02 * brightness(x) && brightness(shape({ brightness: -1 })) < brightness(x), `${id} brightness`);
    const bite = (y) => brightness(y.subarray(0, 220)) * Math.sqrt(energy(y.subarray(0, 220)) / energy(y));
    assert.ok(bite(shape({ attack: 2 })) > 1.1 * bite(x) && bite(shape({ attack: 0 })) < bite(x), `${id} attack`);
    assert.ok(shape({ attack: 0 }).findIndex((y) => Math.abs(y) > 0.05 * peak(x)) < 0.003 * SR, `${id} starts late without attack`);
    const { left, right } = render(id, 'punchy', { tweak: { room: 3 } });
    assert.ok(rms(left.map((y, i) => y - right[i])) > 0.02 * rms(left), `${id} room`);
  }
});

test('every reference sound gives the new instruments its own character', () => {
  for (const id of NEW) {
    const all = Object.keys(STYLES).map((style) => { const { left } = render(id, style, { tweak: { room: 0 } }); return [brightness(left), left.length]; });
    const apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(Math.log(v / b[i])))) > 0.05;
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) assert.ok(apart(a, b), `${id}: ${a} and ${b}`);
  }
});

test('a hand clap is several bursts, and distortion thickens the 808', () => {
  const clap = render('handClap', '80s', { tweak: { room: 0 } }).left, level = (ms) => rms(clap.subarray((ms / 1000) * SR, ((ms + 2) / 1000) * SR));
  for (const at of [0, 10.5, 21]) assert.ok(level(at + 0.5) > 1.6 * level(at + 8), `burst at ${at} ms`);
  for (const style of Object.keys(STYLES)) {
    const [clean, hard] = ['bass808', 'bass808Hard'].map((id) => brightness(render(id, style).left.subarray(0.1 * SR)));
    assert.ok(hard > 1.2 * clean, style);
  }
});

test('the 808 rumble holds its tone first and then flutters', () => {
  for (const style of Object.keys(STYLES)) {
    const x = render('rumble808', style, { tweak: { room: 0, tune: 12 } }).left, C2 = 880 * 2 ** (-45 / 12), size = Math.round(SR / C2);
    const swing = (from, to) => { const all = []; for (let i = Math.round(from * SR); i < to * SR; i += size) all.push(rms(x.subarray(i, i + size))); return Math.max(...all) / Math.min(...all); };
    assert.ok(swing(0.05, 0.11) < 2, `${style} start: ${swing(0.05, 0.11)}`);
    assert.ok(swing(0.25, 0.4) > 3, `${style} flutter: ${swing(0.25, 0.4)}`);
  }
});

test('every instrument has its own MIDI note, below those of samples', () => {
  assert.deepEqual(Object.keys(GM).sort(), Object.keys(INSTRUMENTS).sort());
  assert.equal(new Set(Object.values(GM)).size, Object.keys(GM).length);
  assert.ok(Object.values(GM).every((note) => note >= 26 && note < 84));
});

test('new projects start with the same ten sounds, and rows of every instrument are valid', () => {
  const p = P.newProject();
  assert.deepEqual(p.rows.map((r) => r.instrument), ['kick', 'snare', 'hatClosed', 'hatOpen', 'tomHigh', 'tomMid', 'tomFloor', 'crash', 'ride', 'sideStick']);
  for (const id of Object.keys(INSTRUMENTS)) if (!p.rows.some((r) => r.instrument === id)) p.rows.push(P.newRow(id, p));
  P.validate(p);
});

test('WAV is 24-bit stereo and keeps sample values', () => {
  const wav = new DataView(encodeWav24({ left: Float32Array.of(0, 1, -1), right: Float32Array.of(0.5, 0, -0.5), sampleRate: SR }));
  assert.equal(wav.byteLength, 44 + 18);
  assert.equal(wav.getUint32(40, true), 18);
  assert.equal(wav.getUint16(34, true), 24);
  const read = (i) => (wav.getInt16(44 + i * 3 + 1, true) << 8) | wav.getUint8(44 + i * 3);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(read), [0, 4194304, 8388607, 0, -8388607, -4194303]);
});
