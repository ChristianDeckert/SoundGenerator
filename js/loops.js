(function (root) {
  'use strict';

  const { SR } = root.DrumEngine;
  const P = root.DrumProject;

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
    const worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
    const entries = new Map(), urgent = [];
    let job = null;

    function settingsOf(loop, project = getProject()) {
      const { instrument, tone, notes } = loop, ticks = P.loopTicks(loop);
      return { instrument, tone, notes: notes.filter((n) => n.t < ticks), ticks, spt: P.secondsPerTick(project), swing: project.swing, humanize: project.humanize };
    }

    function pump() {
      if (job) return;
      job = urgent.shift() ?? null;
      if (!job) {
        const waiting = [...entries.values()].find((e) => e.next);
        if (!waiting) return;
        const { settings, key } = waiting.next;
        waiting.next = null;
        job = { settings, done(buffer) { waiting.key = key; waiting.buffer = buffer; settle(waiting, (w) => w.resolve(buffer)); onReady(); }, failed(error) { waiting.running = null; settle(waiting, (w) => w.reject(error)); } };
        waiting.running = key;
      }
      worker.postMessage(job.settings);
    }

    // A caller that asked for an outdated version waits for the newest one.
    function settle(entry, act) {
      if (entry.next) return;
      entry.running = null;
      entry.waiters.splice(0).forEach(act);
    }

    function finish(act) { const done = job; job = null; act(done); pump(); }
    worker.onmessage = ({ data }) => finish((done) => {
      if (data.error) return done.failed(new Error(data.error));
      const buffer = new AudioBuffer({ length: data.left.length, numberOfChannels: 2, sampleRate: SR });
      buffer.copyToChannel(data.left, 0);
      buffer.copyToChannel(data.right, 1);
      done.done(buffer);
    });
    worker.onerror = (e) => { const error = new Error(e.message || 'Loop worker failed'); if (job) finish((done) => done.failed(error)); else onError(error); };

    function get(loop) {
      const settings = settingsOf(loop), key = JSON.stringify(settings);
      let entry = entries.get(loop.id);
      if (!entry) entries.set(loop.id, (entry = { key: null, buffer: null, next: null, running: null, waiters: [] }));
      if (entry.key === key && !entry.running) { entry.next = null; return Promise.resolve(entry.buffer); }
      if (entry.running === key) entry.next = null;
      else entry.next = { key, settings };
      return new Promise((resolve, reject) => { entry.waiters.push({ resolve, reject }); pump(); });
    }

    // One note with the sound of a loop, or a chord when `shape` adds intervals, to hear it while playing and editing.
    function note(loop, { p, v = 96, m }, shape = [0]) {
      const notes = shape.map((x) => p + x).filter((pitch) => pitch === p || pitch <= 108).map((pitch) => ({ t: 0, l: 120, p: pitch, v, ...(m && { m }) }));
      const settings = { ...settingsOf(loop), notes, ticks: 120, spt: 0.5 / P.PPQ, swing: 0, humanize: 0 };
      return new Promise((resolve, reject) => { urgent.push({ settings, done: resolve, failed: reject }); pump(); });
    }

    function tidy() {
      const ids = new Set(getProject().loops.map((l) => l.id));
      for (const [id, entry] of entries) if (!ids.has(id) && !entry.running && !entry.next) entries.delete(id);
    }

    return { get, note, tidy, ready: (loop) => entries.get(loop.id)?.buffer ?? null };
  }

  root.createLoops = createLoops;
})(self);
