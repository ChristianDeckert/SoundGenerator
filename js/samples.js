(function (root) {
  'use strict';

  const { SR } = root.DrumEngine;
  const { t } = root.DrumText;
  const MAX_BYTES = 150 * 1024 * 1024, SHORT_SECONDS = 30, LONG_SECONDS = 600, PEAK_SIZE = 512, DAY = 86400000;

  const settled = (request) => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  let opening = null;
  function database() {
    opening ??= (() => {
      const request = indexedDB.open('rock-drum-audio', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files', { keyPath: 'id' });
      return settled(request);
    })();
    opening.catch(() => { opening = null; });
    return opening;
  }
  const files = async (mode) => (await database()).transaction('files', mode).objectStore('files');

  // `whole` audio is for the timeline: it may be long, and its start is never trimmed so it stays in sync.
  async function decode(bytes, name, whole) {
    let audio;
    try { audio = await new OfflineAudioContext(2, 1, SR).decodeAudioData(bytes.slice(0)); } catch {
      throw new Error(t('{name} could not be read as audio. Use a WAV or MP3 file', { name }));
    }
    const limit = whole ? LONG_SECONDS : SHORT_SECONDS;
    if (audio.duration > limit) throw new Error(t('{name} is {n} seconds long; the limit is {limit}', { name, n: Math.round(audio.duration), limit }));
    if (whole) return audio;
    const left = audio.getChannelData(0), right = audio.getChannelData(audio.numberOfChannels > 1 ? 1 : 0);
    let peak = 0;
    for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    if (!peak) throw new Error(t('{name} contains only silence', { name }));
    // MP3 files start with a short encoder delay that would make every hit late.
    let start = 0;
    while (Math.max(Math.abs(left[start]), Math.abs(right[start])) < peak * 0.003) start++;
    start = Math.max(0, start - 32);
    const buffer = new AudioBuffer({ length: left.length - start, numberOfChannels: 2, sampleRate: SR });
    buffer.copyToChannel(left.subarray(start), 0);
    buffer.copyToChannel(right.subarray(start), 1);
    return buffer;
  }

  function peaksOf(buffer) {
    const x = buffer.getChannelData(0), peaks = new Float32Array(Math.ceil(x.length / PEAK_SIZE));
    for (let i = 0; i < x.length; i++) { const k = (i / PEAK_SIZE) | 0; peaks[k] = Math.max(peaks[k], Math.abs(x[i])); }
    return peaks;
  }

  function toBase64(bytes) {
    const view = new Uint8Array(bytes);
    let text = '';
    for (let i = 0; i < view.length; i += 32768) text += String.fromCharCode(...view.subarray(i, i + 32768));
    return btoa(text);
  }
  function fromBase64(text) {
    const raw = atob(text), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes.buffer;
  }

  // Original file bytes are kept, so nothing degrades when projects are saved and reopened.
  function createSamples(sounds) {
    const loaded = new Map();

    async function add(id, name, bytes, whole = false) {
      if (bytes.byteLength > MAX_BYTES) throw new Error(t('{name} is larger than {n} MB', { name, n: MAX_BYTES / 1048576 }));
      const buffer = await decode(bytes, name, whole);
      if (!whole) sounds.addSample(id, { left: buffer.getChannelData(0), right: buffer.getChannelData(1) });
      loaded.set(id, { file: { id, name, bytes, whole }, buffer, peaks: peaksOf(buffer) });
    }

    async function keep(id) {
      const store = await files('readwrite'), { transaction } = store;
      store.put({ ...loaded.get(id).file, added: Date.now() });
      // A full disk can fail the transaction after the request has succeeded.
      await new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onabort = transaction.onerror = () => reject(transaction.error); });
    }

    async function load(ids) {
      const missing = [];
      for (const id of ids) {
        if (loaded.has(id)) continue;
        const file = await settled((await files('readonly')).get(id));
        if (file) await add(id, file.name, file.bytes, file.whole); else missing.push(id);
      }
      return missing;
    }

    // Recent files stay, because undo or another open tab may still need them.
    async function tidy(used) {
      const store = await files('readwrite');
      for (const file of await settled(store.getAll())) {
        if (!used.has(file.id) && file.added < Date.now() - DAY) store.delete(file.id);
      }
    }

    function pack(ids) {
      return Object.fromEntries([...ids].map((id) => {
        const file = loaded.get(id)?.file;
        if (!file) throw new Error(t('an imported audio file is missing. Replace or delete it first'));
        return [id, { name: file.name, whole: file.whole, data: toBase64(file.bytes) }];
      }));
    }

    async function unpack(packed) {
      for (const [id, { name, data, whole }] of Object.entries(packed)) {
        let bytes;
        try { bytes = fromBase64(data); } catch { throw new Error(t('the audio of {name} is damaged in this project file', { name })); }
        if (!loaded.has(id)) await add(id, name, bytes, whole === true);
      }
    }

    return { add, keep, load, tidy, pack, unpack, has: (id) => loaded.has(id), buffer: (id) => loaded.get(id)?.buffer, peaks: (id) => loaded.get(id)?.peaks, PEAK_SIZE };
  }

  root.createDrumSamples = createSamples;
})(self);
