(function (root) {
  'use strict';

  const { SR } = root.DrumEngine;
  const P = root.DrumProject, M = root.DrumMelody;
  const NOTE_CACHE = 64, HOLD_SECONDS = 4, START_SECONDS = 0.6, PREVIEW_SECONDS = 0.625;

  // Renders melodic loops in the background and keeps the newest version of each. While a changed loop is
  // still rendering, `ready` returns the previous version, so playback goes on.
  function createLoops({ getProject, onReady, onError }) {
    const source = `const instruments = (${root.createInstruments})(${SR}, ${root.createSynth}, ${root.createKeys}, ${root.createGuitar}, ${root.createWind});
      onmessage = ({ data }) => {
        const began = performance.now();
        try {
          const { left, right } = instruments.renderLoop(data);
          postMessage({ left, right, ms: performance.now() - began }, [left.buffer, right.buffer]);
        } catch (error) { postMessage({ error: error.message }); }
      };`;
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const { SOUNDS } = root.createInstruments(SR, root.createSynth, root.createKeys, root.createGuitar, root.createWind);

    // One worker that asks `next` for a job whenever it is free.
    function createWorker(next) {
      const worker = new Worker(url);
      let job = null;
      const pump = () => { if (!job && (job = next())) worker.postMessage(job.settings); };
      const finish = (act) => { const done = job; job = null; act(done); pump(); };
      worker.onmessage = ({ data }) => finish((done) => {
        if (data.error) return done.failed(new Error(data.error));
        root.DrumLog.add(done.what, `${done.settings.instrument}, ${done.settings.notes.length} notes: ${root.DrumLog.ms(data.ms)}`);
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

    // What only instruments with an adjustable sound need to know.
    const contextOf = (loop, spt) => (M.hasSynth(loop.instrument) ? { lfoSeconds: M.MAKERS[loop.instrument].swingSeconds(loop.tone.synth, spt, P.loopTicks(loop) / loop.bars), root: loop.key } : {});

    function settingsOf(loop, project = getProject()) {
      const { instrument, tone } = loop, spt = P.secondsPerTick(project);
      return { instrument, tone, notes: P.heardNotes(loop), ticks: P.loopTicks(loop), spt, swing: project.swing, humanize: project.humanize, ...contextOf(loop, spt) };
    }

    // Loops that someone waits for, in the order they are needed. All others follow.
    let preferred = [];
    function nextLoop() {
      const open = (e) => e?.next && !e.running, waiting = preferred.map((id) => entries.get(id)).find(open) ?? [...entries.values()].find(open);
      if (!waiting) return null;
      const { settings, key } = waiting.next;
      waiting.next = null;
      waiting.running = key;
      return { what: 'loop', settings, done(buffer) { waiting.key = key; waiting.buffer = buffer; settle(waiting, (w) => w.resolve(buffer)); onReady(waiting.id); }, failed(error) { settle(waiting, (w) => w.reject(error)); } };
    }
    // Half of the cores, because drums, single notes and the page need some as well.
    const pumps = Array.from({ length: Math.min(3, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2))) }, () => createWorker(nextLoop)), pump = () => { for (const start of pumps) start(); };
    function prefer(ids) { preferred = ids; }

    // A caller that asked for an outdated version waits for the newest one.
    function settle(entry, act) {
      entry.running = null;
      if (entry.next) return;
      entry.waiters.splice(0).forEach(act);
    }

    // `project` gives the tempo and feel. A preview may use other ones than the open project.
    function get(loop, project) {
      const settings = settingsOf(loop, project), key = JSON.stringify(settings);
      let entry = entries.get(loop.id);
      if (!entry) entries.set(loop.id, (entry = { id: loop.id, key: null, buffer: null, next: null, running: null, waiters: [] }));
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

    // They have their own workers, so a key sounds at once while a long loop is still rendering. What is urgent goes before what is only prepared.
    let holds = 0;
    function createQueue() {
      let urgent = [], spare = [];
      const pump = createWorker(() => { const job = urgent.shift() ?? (holds ? null : spare.shift()) ?? null; if (job) job.begun = true; return job; });
      return {
        want(job, soon) {
          if (job.begun || urgent.includes(job)) return;
          spare = spare.filter((j) => j !== job);
          (soon ? urgent : spare).push(job);
          pump();
        },
        drop() { const dropped = spare; spare = []; return dropped; },
        waits: (job) => spare.includes(job),
        pump,
      };
    }
    // While someone waits for a song, nothing is only prepared.
    function hold(on) { holds += on ? 1 : -1; if (!holds) { starts.pump(); whole.pump(); } }
    // Starts of notes are short, so that worker is never busy for long.
    const cache = new Map(), starts = createQueue(), whole = createQueue();

    // The pitches that sound for one key: several when the playing style has a chord `shape`.
    const pitchesOf = (p, shape = [0]) => shape.map((x) => p + x).filter((pitch) => pitch === p || pitch <= 108);

    function createPart(queue, key, settings) {
      const part = { buffer: null };
      part.ready = new Promise((resolve, reject) => {
        part.job = { what: settings.limit ? 'start' : 'note', key, queue, settings, begun: false, done(buffer) { part.buffer = buffer; resolve(buffer); }, failed(error) { cache.delete(key); reject(error); } };
      });
      return part;
    }

    // Returns { buffer, ready }. `held` notes are long enough to be faded when the key is released. They also have a `start` that is ready much sooner.
    function note(loop, { pitches, v = 96, m }, held = false, soon = true) {
      const seconds = held ? HOLD_SECONDS : PREVIEW_SECONDS, { instrument, tone } = loop;
      // Only instruments with an adjustable sound have something that follows the tempo.
      const spt = M.hasSynth(instrument) ? P.secondsPerTick(getProject()) : 0.5 / P.PPQ, l = Math.round(seconds / spt);
      const key = JSON.stringify([instrument, tone, pitches, v, Boolean(m), held, spt, loop.key]);
      let entry = cache.get(key);
      if (entry) cache.delete(key);
      else {
        const settings = { instrument, tone: { ...tone }, notes: M.heardNotes(instrument, tone, pitches.map((p) => ({ t: 0, l, p, v, ...(m && { m }) })), l), ticks: l, spt, swing: 0, humanize: 0, ...contextOf(loop, spt) };
        entry = createPart(held ? whole : starts, key, settings);
        if (held) {
          entry.start = createPart(starts, key, { ...settings, limit: START_SECONDS });
          // Whoever needs the start handles its failure.
          entry.start.ready.catch(() => {});
        }
      }
      cache.set(key, entry);
      if (cache.size > NOTE_CACHE) cache.delete(cache.keys().next().value);
      for (const { job } of entry.start ? [entry.start, entry] : [entry]) job.queue.want(job, soon);
      return entry;
    }

    // Renders the notes of the typing keys ahead of time. Those of an earlier call that did not start yet are dropped.
    function prepare(loop, chords, v) {
      const dropped = [...starts.drop(), ...whole.drop()];
      for (const pitches of chords) note(loop, { pitches, v }, true, false).ready.catch(onError);
      for (const job of dropped) if (!job.queue.waits(job) && !job.begun) cache.delete(job.key);
    }

    return { get, prefer, hold, note, prepare, pitchesOf, tidy, ready: (loop) => entries.get(loop.id)?.buffer ?? null, releaseOf: (loop) => (M.hasSynth(loop.instrument) ? loop.tone.synth.release / 4000 : SOUNDS[loop.instrument].release) };
  }

  root.createLoops = createLoops;
})(self);
