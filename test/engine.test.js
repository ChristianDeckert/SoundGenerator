const test = require('node:test');
const assert = require('node:assert');
const { STYLES, INSTRUMENTS, NEUTRAL, SR, render } = require('../js/engine.js');
const { encodeWav24 } = require('../js/wav.js');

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

test('WAV is 24-bit stereo and keeps sample values', () => {
  const wav = new DataView(encodeWav24({ left: Float32Array.of(0, 1, -1), right: Float32Array.of(0.5, 0, -0.5), sampleRate: SR }));
  assert.equal(wav.byteLength, 44 + 18);
  assert.equal(wav.getUint32(40, true), 18);
  assert.equal(wav.getUint16(34, true), 24);
  const read = (i) => (wav.getInt16(44 + i * 3 + 1, true) << 8) | wav.getUint8(44 + i * 3);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(read), [0, 4194304, 8388607, 0, -8388607, -4194303]);
});
