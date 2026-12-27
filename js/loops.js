(function (root) {
  'use strict';

  const { SR } = root.DrumEngine;
  const P = root.DrumProject;
  const NOTE_CACHE = 64, HOLD_SECONDS = 4, PREVIEW_SECONDS = 0.625;

  // Renders melodic loops in the background and keeps the newest version of each. While a changed loop is
  // still rendering, `ready` returns the previous version, so playback goes on.
  function createLoops({ getProject, onReady, onError }) {
    const source = `const instruments = (${root.createInstruments})(${SR});
      onmessage = ({ data }) => {
        try {
          const { left, right } = instruments.renderLoop(data);
          postMessage({ left, right }, [left.buffer, right.buffer]);
        } catch (error) { postMessage({ error: error.message }); }
      };`;
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const { SOUNDS } = root.createInstruments(SR);

    // One worker that asks `next` for a job whenever it is free.
    function createWorker(next) {
      const worker = new Worker(url);
      let job = null;
      const pump = () => { if (!job && (job = next())) worker.postMessage(job.settings); };
      const finish = (act) => { const done = job; job = null; act(done); pump(); };
      worker.onmessage = ({ data }) => finish((done) => {
        if (data.error) return done.failed(new Error(data.error));
        const buffer = new AudioBuffer({ length: data.left.length, numberOfChannels: 2, sampleRate: SR });
        buffer.copyToChannel(data.left, 0);
        buffer.copyToChannel(data.right, 1);
        done.done(buffer);
      });
      worker.onerror = (e) => { const error = new Error(e.message || 'Loop worker failed'); if (job) finish((done) => done.failed(error)); else onError(error); };
      return pump;
    }

    // ---- Whole loops ----

    const entries = new Map();

    function settingsOf(loop, project = getProject()) {
      const { instrument, tone, notes } = loop, ticks = P.loopTicks(loop);
      return { instrument, tone, notes: notes.filter((n) => n.t < ticks), ticks, spt: P.secondsPerTick(project), swing: project.swing, humanize: project.humanize };
    }

    const pump = createWorker(() => {
      const waiting = [...entries.values()].find((e) => e.next);
      if (!waiting) return null;
      const { settings, key } = waiting.next;
      waiting.next = null;
      waiting.running = key;
      return { settings, done(buffer) { waiting.key = key; waiting.buffer = buffer; settle(waiting, (w) => w.resolve(buffer)); onReady(); }, failed(error) { waiting.running = null; settle(waiting, (w) => w.reject(error)); } };
    });

    // A caller that asked for an outdated version waits for the newest one.
    function settle(entry, act) {
      if (entry.next) return;
      entry.running = null;
      entry.waiters.splice(0).forEach(act);
    }

    // `project` gives the tempo and feel. A preview may use other ones than the open project.
    function get(loop, project) {
      const settings = settingsOf(loop, project), key = JSON.stringify(settings);
      let entry = entries.get(loop.id);
      if (!entry) entries.set(loop.id, (entry = { key: null, buffer: null, next: null, running: null, waiters: [] }));
      if (entry.key === key && !entry.running) { entry.next = null; return Promise.resolve(entry.buffer); }
      if (entry.running === key) entry.next = null;
      else entry.next = { key, settings };
      return new Promise((resolve, reject) => { entry.waiters.push({ resolve, reject }); pump(); });
    }

    function tidy() {
      const ids = new Set(getProject().loops.map((l) => l.id));
      for (const [id, entry] of entries) if (!ids.has(id) && !entry.running && !entry.next) entries.delete(id);
    }

    // ---- Single notes ----

    // They have their own worker, so a key sounds at once while a long loop is still rendering.
    const cache = new Map();
    let urgent = [], spare = [];
    const pumpNotes = createWorker(() => urgent.shift() ?? spare.shift() ?? null);

    // The pitches that sound for one key: several when the playing style has a chord `shape`.
    const pitchesOf = (p, shape = [0]) => shape.map((x) => p + x).filter((pitch) => pitch === p || pitch <= 108);

    // Returns { buffer, ready }. `held` notes are long enough to be faded when the key is released.
    function note(loop, { pitches, v = 96, m }, held = false, soon = true) {
      const seconds = held ? HOLD_SECONDS : PREVIEW_SECONDS, spt = 0.5 / P.PPQ, l = Math.round(seconds / spt), { instrument, tone } = loop;
      const key = JSON.stringify([instrument, tone, pitches, v, Boolean(m), held]);
      let entry = cache.get(key);
      if (entry) cache.delete(key);
      else {
        entry = { buffer: null };
        entry.job = { settings: { instrument, tone: { ...tone }, notes: pitches.map((p) => ({ t: 0, l, p, v, ...(m && { m }) })), ticks: l, spt, swing: 0, humanize: 0 } };
        entry.ready = new Promise((resolve, reject) => {
          entry.job.done = (buffer) => { entry.buffer = buffer; resolve(buffer); };
          entry.job.failed = (error) => { cache.delete(key); reject(error); };
        });
        spare.push(entry.job);
      }
      cache.set(key, entry);
      if (cache.size > NOTE_CACHE) cache.delete(cache.keys().next().value);
      if (soon && spare.includes(entry.job)) { spare = spare.filter((j) => j !== entry.job); urgent.push(entry.job); }
      pumpNotes();
      return entry;
    }

    // Renders the notes of the typing keys ahead of time. Those of an earlier call that did not start yet are dropped.
    function prepare(loop, chords, v) {
      for (const [key, entry] of cache) if (spare.includes(entry.job)) cache.delete(key);
      spare = [];
      for (const pitches of chords) note(loop, { pitches, v }, true, false).ready.catch(onError);
    }

    return { get, note, prepare, pitchesOf, tidy, ready: (loop) => entries.get(loop.id)?.buffer ?? null, releaseOf: (loop) => SOUNDS[loop.instrument].release };
  }

  root.createLoops = createLoops;
})(self);
