(function (root) {
  'use strict';

  const { t } = root.DrumText;
  const { finder } = root.DrumSearch;
  const $ = (id) => document.getElementById(id);
  const waiting = new Map();

  // Samples come as scripts, because a page opened from disk may not read other files.
  root.DrumLibrary = { deliver(key, data) { waiting.get(key)?.(data); } };

  const SAMPLES = root.DRUM_LIBRARY.flatMap(({ kit, category, files }) => files.map((name) => ({ kit, category, name, key: `${kit}/${category}/${name}` })));
  const ORDER = ['Kick', 'Snare', 'Clap', 'HiHat', 'Cymbal', 'Toms', 'Sticks', 'Percussions', '808', 'Bass', 'Instruments', 'FX'];
  // A category that is not in the list comes last.
  const CATEGORIES = [...new Set(SAMPLES.map((s) => s.category))].sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));

  const loads = new Map();
  function load({ key, name }) {
    if (!loads.has(key)) {
      const loading = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const done = (settle) => { waiting.delete(key); script.remove(); settle(); };
        let data = null;
        waiting.set(key, (text) => { data = text; });
        script.onload = () => done(() => (data === null ? script.onerror() : resolve(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)))));
        script.onerror = () => done(() => reject(new Error(t('{name} could not be loaded from the library', { name }))));
        script.src = `library/${key.split('/').map(encodeURIComponent).join('/')}.js`;
        document.head.append(script);
      });
      loads.set(key, loading);
      loading.catch(() => loads.delete(key));
    }
    return loads.get(key);
  }

  const RECORDINGS = 'Recordings';

  function createLibrary({ element, guarded, recordings, locale, stopPlaying, record, optionsOf, edit }) {
    let audio = null, playing = null, category = null, chosen = null, onPick = null, onImport = null, once = false, own = [];

    const allSounds = () => [...own, ...SAMPLES];
    const day = (time) => new Date(time).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
    function readRecordings() { own = recordings.list().map((item) => ({ kit: day(item.saved), category: RECORDINGS, name: item.name, key: `recording/${item.id}`, recording: item })); }

    async function bytesOf(sound) {
      if (!sound.recording) return load(sound);
      const bytes = await recordings.bytes(sound.recording);
      if (!bytes) throw new Error(t('{name} could not be loaded from the library', { name: sound.name }));
      return new Uint8Array(bytes);
    }

    const preview = guarded(async (sample) => {
      audio ??= new AudioContext();
      const [bytes] = await Promise.all([bytesOf(sample), audio.resume()]);
      const buffer = await audio.decodeAudioData(bytes.slice().buffer);
      if (chosen !== sample || !$('library-dialog').open) return;
      hush();
      stopPlaying();
      const source = playing = new AudioBufferSourceNode(audio, { buffer });
      source.onended = () => { if (playing === source) hush(); };
      source.connect(audio.destination);
      source.start();
      showPlaying();
    });

    function hush() {
      const source = playing;
      playing = null;
      source?.stop();
      showPlaying();
    }
    function showPlaying() { for (const b of $('library-list').children) b.classList.toggle('playing', Boolean(playing) && b.dataset.key === chosen?.key); }

    const use = guarded(async () => {
      if (!chosen) return;
      const sample = chosen, bytes = await bytesOf(sample);
      if (once) $('library-dialog').close();
      await onPick(new File([bytes], `${sample.name}.audio`), sample);
    });

    const keys = root.createListKeys({
      areas: [$('library-dialog')], list: $('library-list'), above: () => $('library-search'), use,
      choose: (b) => choose(allSounds().find((s) => s.key === b.dataset.key)),
    });

    function choose(sample, listen = true) {
      if (listen && sample && sample === chosen && playing) return hush();
      if (sample !== chosen) hush();
      chosen = sample;
      for (const b of $('library-list').children) b.setAttribute('aria-pressed', b.dataset.key === sample?.key);
      keys.reach();
      $('library-use').disabled = !sample;
      for (const id of ['library-edit', 'library-options']) $(id).hidden = !sample?.recording;
      if (sample && listen) preview(sample);
    }

    function render() {
      const matches = finder($('library-search').value);
      const found = allSounds().filter((s) => (!category || s.category === category) && matches(`${s.name} ${t(s.category)} ${s.kit}`));
      $('library-categories').replaceChildren(...[null, RECORDINGS, ...CATEGORIES].map((c) => {
        const b = element('button', { textContent: c ? t(c) : t('All'), onclick: () => { category = c; render(); $('library-categories').querySelector('[aria-pressed=true]').focus(); } });
        b.setAttribute('aria-pressed', c === category);
        return b;
      }));
      $('library-list').replaceChildren(...found.map((s) => {
        const b = element('button', { onclick: (e) => { b.focus(); if (e.detail === 2) use(); else choose(s); } }, element('span', { textContent: s.name }), element('small', { textContent: category ? s.kit : t(s.category) }));
        b.dataset.key = s.key;
        b.setAttribute('aria-pressed', s === chosen);
        return b;
      }));
      if (!found.includes(chosen)) choose(null); else keys.reach();
      showPlaying();
      $('library-record').hidden = category !== RECORDINGS;
      $('library-empty').hidden = found.length > 0;
      $('library-empty').textContent = category === RECORDINGS && !own.length ? t('No recordings yet. Press Record vocals and sing along') : t('No sound matches this search.');
    }

    $('library-search').oninput = render;
    $('library-import').onclick = () => { if (once) $('library-dialog').close(); onImport(); };
    $('library-record').onclick = () => { $('library-dialog').close(); record(); };
    // Shows the recordings again after one of them was changed. id: the one to choose.
    const reread = (id) => { readRecordings(); choose(own.find((s) => s.recording.id === id) ?? null, false); render(); };
    $('library-options').onclick = () => {
      const { recording } = chosen;
      hush();
      optionsOf($('library-options'), recording, () => reread(recording.id));
    };
    $('library-edit').onclick = () => { hush(); edit(chosen.recording, reread); };
    $('library-use').onclick = use;
    $('library-dialog').onclose = hush;

    // `pick` receives a File, like an import from disk, and the chosen sound. With `single` the dialog closes after one sound. `recording` is shown as chosen.
    return function open(pick, importFile, { single = false, label = single ? t('Use sample') : t('Add sample'), recording = null } = {}) {
      onPick = pick;
      onImport = importFile;
      once = single;
      $('library-use').textContent = label;
      readRecordings();
      if (recording) { category = RECORDINGS; $('library-search').value = ''; choose(own.find((s) => s.recording.id === recording.id), false); }
      render();
      $('library-dialog').showModal();
    };
  }

  root.createLibrary = createLibrary;
})(self);
