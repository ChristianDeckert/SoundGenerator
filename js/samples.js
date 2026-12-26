(function (root) {
  'use strict';

  const { SR } = root.DrumEngine;
  const MAX_BYTES = 20 * 1024 * 1024, MAX_SECONDS = 30, DAY = 86400000;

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
    return opening;
  }
  const files = async (mode) => (await database()).transaction('files', mode).objectStore('files');

  async function decode(bytes, name) {
    let audio;
    try { audio = await new OfflineAudioContext(2, 1, SR).decodeAudioData(bytes.slice(0)); } catch {
      throw new Error(`${name} could not be read as audio. Use a WAV or MP3 file`);
    }
    if (audio.duration > MAX_SECONDS) throw new Error(`${name} is ${Math.round(audio.duration)} seconds long; the limit is ${MAX_SECONDS}`);
    const left = audio.getChannelData(0), right = audio.getChannelData(audio.numberOfChannels > 1 ? 1 : 0);
    let peak = 0;
    for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    if (!peak) throw new Error(`${name} contains only silence`);
    // MP3 files start with a short encoder delay that would make every hit late.
    let start = 0;
    while (Math.max(Math.abs(left[start]), Math.abs(right[start])) < peak * 0.003) start++;
    start = Math.max(0, start - 32);
    return { left: left.slice(start), right: right.slice(start) };
  }

  function toBase64(bytes) {
    const view = new Uint8Array(bytes);
    let text = '';
    for (let i = 0; i < view.length; i += 32768) text += String.fromCharCode(...view.subarray(i, i + 32768));
    return btoa(text);
  }
  const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;

  // Original file bytes are kept, so nothing degrades when projects are saved and reopened.
  function createSamples(sounds) {
    const loaded = new Map();

    async function add(id, name, bytes) {
      if (bytes.byteLength > MAX_BYTES) throw new Error(`${name} is larger than ${MAX_BYTES / 1048576} MB`);
      sounds.addSample(id, await decode(bytes, name));
      loaded.set(id, { id, name, bytes });
    }

    async function keep(id) {
      await settled((await files('readwrite')).put({ ...loaded.get(id), added: Date.now() }));
    }

    async function load(ids) {
      const missing = [];
      for (const id of ids) {
        if (loaded.has(id)) continue;
        const file = await settled((await files('readonly')).get(id));
        if (file) await add(id, file.name, file.bytes); else missing.push(id);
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
        const file = loaded.get(id);
        if (!file) throw new Error('an imported audio file is missing. Replace or delete its row first');
        return [id, { name: file.name, data: toBase64(file.bytes) }];
      }));
    }

    async function unpack(packed) {
      for (const [id, { name, data }] of Object.entries(packed)) {
        let bytes;
        try { bytes = fromBase64(data); } catch { throw new Error(`the audio of ${name} is damaged in this project file`); }
        if (!loaded.has(id)) await add(id, name, bytes);
      }
    }

    return { add, keep, load, tidy, pack, unpack, has: (id) => loaded.has(id) };
  }

  root.createDrumSamples = createSamples;
})(self);
