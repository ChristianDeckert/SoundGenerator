const test = require('node:test');
const assert = require('node:assert');
const { SR } = require('../js/engine.js');
const P = require('../js/project.js');
const M = require('../js/melody.js');
const T = require('../js/take.js');
const { createInstruments } = require('../js/instruments.js');
const { createSynth } = require('../js/synth.js');
const { createKeys } = require('../js/keys.js');
const { createGuitar } = require('../js/guitar.js');
const { createWind } = require('../js/wind.js');

// The few parts of a browser that the recorder and the loop renderer touch.
const elements = new Map();
const elementOf = (id) => {
  if (!elements.has(id)) elements.set(id, { id, dataset: {}, setAttribute() {}, focus() {}, blur() {}, matches: () => false, classList: { toggle() {} } });
  return elements.get(id);
};
const workers = [];
Object.assign(globalThis, {
  self: globalThis, DrumEngine: { SR }, DrumProject: P, DrumTake: T, DrumText: { t: (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, k) => values[k]) }, createInstruments, createSynth, createKeys, createGuitar, createWind, DrumMelody: M, DrumSynth: require('../js/synthsettings.js'),
  document: { getElementById: elementOf, querySelectorAll: () => [], addEventListener() {}, body: elementOf('body'), activeElement: elementOf('body') },
  addEventListener() {},
  Worker: class { constructor() { workers.push(this); } postMessage(job) { this.job = job; } },
  AudioBuffer: class { constructor({ length }) { this.length = length; } copyToChannel() {} },
});
globalThis.window = globalThis;
globalThis.encodeWav24 = ({ mono }) => mono.slice();
require('../js/perflog.js');
require('../js/loops.js');
require('../js/recorder.js');

const settle = () => new Promise((done) => { setImmediate(done); });
function setup() {
  const project = P.newProject(), loop = P.newLoop(project, M.STARTERS[0]), said = [], calls = [], before = workers.length;
  project.loops.push(loop); project.loop = loop.id;
  const loops = createLoops({ getProject: () => project, onReady() {}, onError(error) { throw error; } }), worker = workers[before];
  let saved = JSON.stringify(project);
  const player = {
    playing: true, mode: 'jam', warm: (scope) => { calls.push(scope); return loops.get(loop); }, record: () => calls.push(['record', loops.ready(loop)]),
    stop() { player.playing = false; calls.push('stop'); }, tickAtEvent: (stamp) => stamp, catchUp: (notes) => calls.push(['catchUp', notes.length]), noteOf: () => ({ buffer: {} }), prepareRows() {},
  };
  const app = {
    tab: () => 'melody', scope: () => 'jam', project: () => project, loop: () => loop, phone: { matches: false }, preferences: { countIn: true, snap: true }, player, mic: { supported: () => true, release() {} },
    report: (text) => said.push(text), hold() {}, hideLoading() {}, showPlaying() {}, showHistory() {}, closeMenu() {}, repaint() {}, fail(error) { throw error; }, guarded: (f) => f, loopView: { prepareKeys() {} },
    commit() { const next = JSON.stringify(project), changed = next !== saved; saved = next; return changed; },
  };
  const render = (length) => worker.onmessage({ data: { left: new Float32Array(length), right: new Float32Array(length) } });
  return { project, loop, loops, worker, app, calls, said, render, recorder: createRecorder(app) };
}

test('joining playback with a new loop waits until its current notes are rendered', async () => {
  const { loop, loops, worker, app, calls, render, recorder } = setup();
  let started = recorder.start();
  await settle();
  assert.deepEqual([calls, recorder.active, loops.ready(loop)], [['loop'], true, null]);
  render(111);
  await started;
  assert.equal(calls[1][1].length, 111);
  recorder.finish();
  // Changed while it was not playing, so what is there is outdated.
  loop.notes = []; calls.length = 0; app.player.playing = true;
  started = recorder.start();
  await settle();
  assert.deepEqual([calls, worker.job.notes], [['loop'], []]);
  render(222);
  await started;
  assert.equal(calls.at(-1)[1].length, 222);
});

test('the first beat of running playback does not start a take that still waits to join it', async () => {
  const { calls, render, recorder } = setup(), started = recorder.start();
  await settle();
  recorder.firstBeat();
  assert.equal(elementOf('record').dataset.state, 'ready');
  render(111);
  await started;
  assert.deepEqual([calls.length, elementOf('record').dataset.state], [2, 'on']);
});

test('a take cancelled while the loop is still being rendered never starts', async () => {
  const { calls, render, said, recorder } = setup(), started = recorder.start();
  await settle();
  recorder.finish();
  render(111);
  await started;
  assert.deepEqual([calls, recorder.active, said.at(-1)], [['loop', 'stop'], false, 'Recording cancelled']);
});

test('a take that changes nothing does not offer undo', async () => {
  const { loop, app, calls, render, said, recorder } = setup();
  loop.edited = true; loop.notes = [{ t: 0, l: 48, p: 60, v: 96 }];
  app.commit();
  for (const [end, text] of [[50, 'These notes were already there'], [90, 'Recorded 1 note. Undo removes it']]) {
    app.player.playing = true;
    const started = recorder.start();
    await settle();
    if (end === 50) render(9);
    await started;
    recorder.press([60], 96, { timeStamp: 1 })(end);
    assert.deepEqual(calls.at(-1), ['catchUp', 1]);
    recorder.finish();
    assert.equal(said.at(-1), text);
  }
});

test('vocals go to the library, begin at the first beat and leave the project alone', async () => {
  const { app, project, recorder } = setup(), before = JSON.stringify(project), kept = [], opened = [];
  let sound = null, clock = 0;
  Object.assign(app, { tab: () => 'beat', scope: () => 'pattern', pattern: () => project.patterns[0], songView: { cursor: 0, showTake() {} }, recordings: { list: () => [{ name: 'Vocals 1' }], async put(item, wav) { kept.push([item, wav]); return true; } }, openRecording: (item) => opened.push(item) });
  app.preferences.music = true;
  app.mic = { supported: () => true, release() {}, async open({ onSound }) { sound = onSound; return { delay: 0 }; } };
  Object.assign(app.player, { playing: false, now: () => clock, outputDelay: () => 0, masterDelay: () => 0, async play(scope) { assert.equal(scope, 'pattern'); return 3; } });
  app.preferences.shift = 0;
  const vocals = createRecorder(app);
  await vocals.start(true);
  assert.equal(elementOf('record').dataset.state, 'ready');
  vocals.firstBeat();
  assert.equal(elementOf('record').dataset.state, 'on');
  const frames = Float32Array.from({ length: 6 * SR }, (_, i) => (i === 3 * SR ? 0.5 : 0.01));
  for (let at = 0; at < frames.length; at += 1024) sound(at, frames.slice(at, at + 1024));
  clock = 5;
  await vocals.finish();
  const [[item, wav]] = kept;
  assert.deepEqual([item.name, item.seconds, wav.length, wav[0]], ['Vocals 2', 2, 2 * SR, 0.5]);
  assert.deepEqual(opened, [item]);
  assert.equal(JSON.stringify(project), before);
  assert.equal(vocals.active, false);
  assert.equal(recorder.active, false);
});
