const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/project.js');
const M = require('../js/melody.js');
const engine = require('../js/engine.js');

const workers = [];
Object.assign(globalThis, {
  self: globalThis, DrumEngine: { SR: 44100, NEUTRAL: P.NEUTRAL ?? engine.NEUTRAL ?? {} }, DrumProject: P, DrumMelody: M, createDrumEngine() {},
  createInstruments: require('../js/instruments.js').createInstruments, createSynth: require('../js/synth.js').createSynth, createKeys: require('../js/keys.js').createKeys, createGuitar: require('../js/guitar.js').createGuitar, createWind: require('../js/wind.js').createWind,
  Worker: class { constructor() { workers.push(this); this.jobs = []; this.done = 0; } postMessage(job) { this.jobs.push(job); } finish() { if (this.done === this.jobs.length) return; this.done++; this.onmessage({ data: { left: new Float32Array(4), right: new Float32Array(4) } }); } },
  AudioBuffer: class { copyToChannel() {} },
});
require('../js/perflog.js');
require('../js/loops.js');
require('../js/sounds.js');

const settle = () => new Promise((done) => { setImmediate(done); });

test('a pressed drum overtakes everything that is only prepared, even when it already waits there', async () => {
  workers.length = 0;
  const sounds = DrumSounds.createSounds(), spec = (instrument) => ({ instrument, style: '80s', velocity: 0.8, variation: 0, tweak: {} }), [reserved, ...others] = workers;
  for (let i = 0; i < 20; i++) sounds.get(spec(`drum${i}`));
  assert.equal(reserved.jobs.length, 0);
  assert.ok(others.every((w) => w.jobs.length === 1));
  const pressed = sounds.get(spec('drum19'), true);
  assert.deepEqual(reserved.jobs.map((j) => j.spec.instrument), ['drum19']);
  reserved.finish();
  assert.ok(await pressed);
  assert.equal(reserved.jobs.length, 1);
  assert.ok(sounds.ready(spec('drum19')));
});

test('a pressed key gets the start of its note first, and preparing again drops only what is no longer wanted', async () => {
  workers.length = 0;
  const project = P.newProject(), loop = P.newLoop(project, M.STARTERS[0]);
  const loops = createLoops({ getProject: () => project, onReady() {}, onError(error) { throw error; } }), [starts, whole] = workers.slice(-2);
  const pitch = (job) => job.settings?.notes[0].p ?? job.notes[0].p;
  loops.prepare(loop, [[60], [61], [62], [63]], 110);
  const key = loops.note(loop, { pitches: [63], v: 110 }, true);
  starts.finish(); whole.finish();
  assert.deepEqual([starts.jobs.map(pitch), whole.jobs.map(pitch)], [[60, 63], [60, 63]]);
  assert.ok(starts.jobs[1].limit < 1 && whole.jobs[1].limit === undefined);
  starts.finish();
  await settle();
  assert.ok(key.start.buffer && !key.buffer);
  loops.prepare(loop, [[62], [70]], 110);
  for (let i = 0; i < 6; i++) { starts.finish(); whole.finish(); }
  assert.deepEqual([...new Set(whole.jobs.map(pitch))].sort(), [60, 62, 63, 70]);
  assert.ok(await key.ready);
});
