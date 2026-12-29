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

  // Recordings of the user as { id, name, saved, seconds, edit }. edit: changes made to the sound, whose original is then stored beside the result. They belong to the browser and not to a project, which gets its own copy.
  function createRecordings() {
    const items = new Map(), unstored = new Map();

    async function refresh() {
      const stored = await settled((await database()).transaction('items', 'readonly').objectStore('items').getAll());
      for (const id of items.keys()) if (!unstored.has(id)) items.delete(id);
      for (const item of stored) items.set(item.id, item);
    }

    // Returns false when the browser could not store it. It can still be used until the page is closed.
    async function put(item, bytes, original) {
      const sound = { id: item.id, bytes, ...(original && { original }) };
      items.set(item.id, item);
      unstored.set(item.id, sound);
      try { await write((list, sounds) => { list.put(item); sounds.put(sound); }); } catch (error) { console.error(error); return false; }
      unstored.delete(item.id);
      navigator.storage?.persist?.().catch((error) => console.warn(error));
      return true;
    }

    async function rename(item, name) {
      const next = { ...item, name };
      if (!unstored.has(item.id)) await write((list) => list.put(next));
      items.set(item.id, next);
    }

    // Replaces the sound. When the browser cannot store it, the recording stays as it was.
    async function change(item, bytes, original) {
      if (unstored.has(item.id)) return put(item, bytes, original);
      await write((list, sounds) => { list.put(item); sounds.put({ id: item.id, bytes, ...(original && { original }) }); });
      items.set(item.id, item);
      return true;
    }

    async function remove(item) {
      if (!unstored.delete(item.id)) await write((list, sounds) => { list.delete(item.id); sounds.delete(item.id); });
      items.delete(item.id);
    }

    // Resolves to undefined when another tab has deleted it.
    const soundOf = async ({ id }) => unstored.get(id) ?? (await settled((await database()).transaction('sounds', 'readonly').objectStore('sounds').get(id)));
    const bytes = async (item) => (await soundOf(item))?.bytes;
    const original = async (item) => { const sound = await soundOf(item); return sound?.original ?? sound?.bytes; };
    const list = () => [...items.values()].sort((a, b) => b.saved - a.saved);
    return { refresh, put, change, rename, remove, bytes, original, list };
  }

  root.createRecordings = createRecordings;
})(self);
