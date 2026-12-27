(function (root) {
  'use strict';

  const settled = (request) => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  // The sound is kept apart from the list, so the list opens fast however long the recordings are.
  let opening = null;
  function database() {
    opening ??= (() => {
      const request = indexedDB.open('broccoloops-recordings', 1);
      request.onupgradeneeded = () => { for (const name of ['items', 'sounds']) request.result.createObjectStore(name, { keyPath: 'id' }); };
      return settled(request);
    })();
    opening.catch(() => { opening = null; });
    return opening;
  }

  async function write(action) {
    const change = (await database()).transaction(['items', 'sounds'], 'readwrite');
    action(change.objectStore('items'), change.objectStore('sounds'));
    // Only a completed transaction is stored: a full disk shows up here and not in the request.
    await new Promise((resolve, reject) => { change.oncomplete = resolve; change.onabort = change.onerror = () => reject(change.error); });
  }

  // Recordings of the user as { id, name, saved, seconds }. They belong to the browser and not to a project, which gets its own copy.
  function createRecordings() {
    const items = new Map(), unstored = new Map();

    async function refresh() {
      const stored = await settled((await database()).transaction('items', 'readonly').objectStore('items').getAll());
      for (const id of items.keys()) if (!unstored.has(id)) items.delete(id);
      for (const item of stored) items.set(item.id, item);
    }

    // Returns false when the browser could not store it. It can still be used until the page is closed.
    async function put(item, bytes) {
      items.set(item.id, item);
      unstored.set(item.id, bytes);
      try { await write((list, sounds) => { list.put(item); sounds.put({ id: item.id, bytes }); }); } catch (error) { console.error(error); return false; }
      unstored.delete(item.id);
      navigator.storage?.persist?.().catch((error) => console.warn(error));
      return true;
    }

    async function rename(item, name) {
      const next = { ...item, name };
      if (!unstored.has(item.id)) await write((list) => list.put(next));
      items.set(item.id, next);
    }

    async function remove(item) {
      if (!unstored.delete(item.id)) await write((list, sounds) => { list.delete(item.id); sounds.delete(item.id); });
      items.delete(item.id);
    }

    // Resolves to undefined when another tab has deleted it.
    const bytes = async ({ id }) => unstored.get(id) ?? (await settled((await database()).transaction('sounds', 'readonly').objectStore('sounds').get(id)))?.bytes;
    const list = () => [...items.values()].sort((a, b) => b.saved - a.saved);
    return { refresh, put, rename, remove, bytes, list };
  }

  root.createRecordings = createRecordings;
})(self);
