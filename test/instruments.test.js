const test = require('node:test');
const assert = require('node:assert');
const M = require('../js/melody.js');
const { createInstruments } = require('../js/instruments.js');
const SR = 44100;
const create = () => createInstruments(SR, require('../js/synth.js').createSynth, require('../js/keys.js').createKeys, require('../js/guitar.js').createGuitar, require('../js/wind.js').createWind);

// Keys sound with the start of a note, and the whole note takes over while it plays.
test('the start of a held note is the same whether or not the rest is rendered', () => {
  const spt = 60 / 120 / 96, whole = create(), short = create();
  const sounds = Object.keys(M.INSTRUMENTS).flatMap((id) => (M.hasSynth(id) ? Object.keys(M.MAKERS[id].PRESETS).filter((_, i) => i % 4 === 0).map((preset) => [id, preset]) : [[id]]));
  for (const [instrument, preset] of sounds) {
    const tone = M.toneOf(instrument, preset), settings = { instrument, tone, notes: [{ t: 0, l: 2 / spt, p: 55, v: 110 }], ticks: 2 / spt, spt, swing: 0, humanize: 0, ...(preset && { lfoSeconds: M.MAKERS[instrument].swingSeconds(tone.synth, spt, 384) }) };
    const a = whole.renderLoop(settings), b = short.renderLoop({ ...settings, limit: 0.6 });
    assert.equal(b.left.length, Math.ceil(0.6 * SR));
    let peak = 0, apart = 0;
    for (let i = 0; i < 0.54 * SR; i++) { peak = Math.max(peak, Math.abs(a.left[i])); apart = Math.max(apart, Math.abs(a.left[i] - b.left[i]), Math.abs(a.right[i] - b.right[i])); }
    assert.ok(peak > 0.01 && apart < peak * 1e-3, `${instrument} ${preset ?? ''}: ${apart / peak}`);
  }
});
