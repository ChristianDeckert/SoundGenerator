(function (root) {
  'use strict';

  const P = root.DrumProject;
  const { t } = root.DrumText;

  const settled = (request) => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  let opening = null;
  function database() {
    opening ??= (() => {
      const request = indexedDB.open('broccoloops-shelf', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('items', { keyPath: 'id' });
      return settled(request);
    })();
    opening.catch(() => { opening = null; });
    return opening;
  }

  // What is kept in this browser: whole projects, and single beats, loops and sounds. Those are small projects too, so all are checked and upgraded alike.
  // An item is { id, kind: 'project' | 'beat' | 'loop' | 'sound', name, saved, project, audio }. audio lists the imported files it needs, which samples.js stores.
  function createShelf({ samples, onChange }) {
    let items = new Map(), protectedAudio = new Set();

    async function write(action) {
      const store = (await database()).transaction('items', 'readwrite').objectStore('items');
      action(store);
      // Only a completed transaction is stored: a full disk shows up here and not in the request.
      await new Promise((resolve, reject) => {
        store.transaction.oncomplete = resolve;
        store.transaction.onabort = store.transaction.onerror = () => reject(store.transaction.error ?? new Error(t('the browser did not store it')));
      });
    }

    // Returns the names of what cannot be read. It stays stored, and so does its audio.
    async function refresh() {
      const stored = await settled((await database()).transaction('items', 'readonly').objectStore('items').getAll()), unreadable = [];
      items = new Map();
      protectedAudio = new Set(stored.flatMap((item) => item.audio));
      for (const item of stored) {
        try { P.validate(item.project); items.set(item.id, item); } catch (error) { console.error(item.name, error); unreadable.push(item.name); }
      }
      onChange();
      return unreadable;
    }

    async function put({ id, kind, name, project }) {
      const audio = [...P.samplesIn(project)], item = { id, kind, name, saved: Date.now(), project: structuredClone(project), audio };
      if (audio.some((a) => !samples.has(a))) throw new Error(t('an imported audio file is missing. Replace or delete it first'));
      for (const a of audio) await samples.keep(a);
      await write((store) => store.put(item));
      items.set(id, item);
      onChange();
      // Without this the browser may clear everything when the disk runs low.
      navigator.storage?.persist?.().catch((error) => console.warn(error));
      return item;
    }

    async function rename(item, name) {
      const next = { ...item, name };
      await write((store) => store.put(next));
      items.set(item.id, next);
      onChange();
    }

    async function remove(item) {
      await write((store) => store.delete(item.id));
      items.delete(item.id);
      onChange();
    }

    const list = (kind) => [...items.values()].filter((item) => item.kind === kind).sort((a, b) => b.saved - a.saved);
    return { refresh, put, rename, remove, list, get: (id) => items.get(id), audio: () => protectedAudio };
  }

  root.createShelf = createShelf;
})(self);
