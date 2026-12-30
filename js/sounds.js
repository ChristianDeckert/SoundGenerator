(function (root) {
  'use strict';

  const { SR, NEUTRAL } = root.DrumEngine;
  const LAYERS = [0.2, 0.4, 0.6, 0.8, 1];
  const VARIATIONS = 4;
  const CACHE_SIZE = 700;

  // Pages opened from disk may not load worker files, so the workers are built from the engine's own source.
  function createSounds() {
    const source = `const engine = (${root.createDrumEngine})();
      const samples = new Map();
      onmessage = ({ data: { spec, sample } }) => {
        if (sample) { samples.set(sample.id, sample); return; }
        const began = performance.now();
        try {
          const { left, right } = spec.sample ? engine.renderSample(samples.get(spec.sample), spec.style, spec) : engine.render(spec.instrument, spec.style, spec);
          postMessage({ left, right, ms: performance.now() - began }, [left.buffer, right.buffer]);
        } catch (error) { postMessage({ error: error.message }); }
      };`;
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const urgent = [], queue = [], cache = new Map();
    // The first one only does what someone waits for. A cymbal keeps a worker busy so long that a key would sound late.
    const workers = Array.from({ length: 1 + Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) }, (_, index) => {
      const slot = { worker: new Worker(url), job: null, reserved: index === 0 };
      const finish = (settle) => { const job = slot.job; slot.job = null; settle(job); pump(); };
      slot.worker.onmessage = ({ data }) => finish((job) => {
        if (data.error) return job.reject(new Error(data.error));
        root.DrumLog.add('drum', `${job.spec.sample ? 'sample' : job.spec.instrument}: ${root.DrumLog.ms(data.ms)}, waited ${root.DrumLog.ms(job.begun - job.asked)}${job.soon ? ', urgent' : ''}`);
        const buffer = new AudioBuffer({ length: data.left.length, numberOfChannels: 2, sampleRate: SR });
        buffer.copyToChannel(data.left, 0);
        buffer.copyToChannel(data.right, 1);
        job.resolve(buffer);
      });
      slot.worker.onerror = (e) => finish((job) => job?.reject(new Error(e.message || 'Sound worker failed')));
      return slot;
    });

    function pump() {
      for (const slot of workers) {
        if (slot.job) continue;
        slot.job = urgent.shift() ?? (slot.reserved ? null : queue.shift()) ?? null;
        if (!slot.job) continue;
        slot.job.begun = performance.now();
        slot.worker.postMessage({ spec: slot.job.spec });
      }
    }

    function render(spec, soon = false) {
      return new Promise((resolve, reject) => {
        (soon ? urgent : queue).push({ spec, resolve, reject, soon, asked: performance.now() });
        pump();
      });
    }

    function hurry(spec) {
      const at = queue.findIndex((job) => job.spec === spec);
      if (at < 0) return;
      const [job] = queue.splice(at, 1);
      job.soon = true;
      urgent.push(job);
      pump();
    }

    const keyOf = (s) => [s.instrument, s.sample, s.style, s.velocity, s.variation, ...Object.keys(NEUTRAL).map((k) => s.tweak[k])].join('/');

    function get(spec, soon) {
      const key = keyOf(spec);
      let entry = cache.get(key);
      if (entry) { cache.delete(key); if (soon) hurry(entry.spec); }
      else {
        entry = { buffer: null, spec };
        entry.promise = render(spec, soon).then(
          (buffer) => (entry.buffer = buffer),
          (error) => { cache.delete(key); throw error; });
      }
      cache.set(key, entry);
      if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value);
      return entry.promise;
    }

    function addSample(id, { left, right }) {
      for (const { worker } of workers) worker.postMessage({ sample: { id, left, right } });
    }

    return { get, render, addSample, ready: (spec) => cache.get(keyOf(spec))?.buffer ?? null };
  }

  // Tone comes from the nearest rendered layer; the exact level comes from this extra gain.
  function layerOf(velocity) {
    const v = velocity / 127;
    const layer = LAYERS.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
    return { layer, gain: (v / layer) ** 1.35 };
  }

  Object.assign(root, { DrumSounds: { createSounds, layerOf, VARIATIONS } });
})(self);
