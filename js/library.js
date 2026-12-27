(function (root) {
  'use strict';

  const { t } = root.DrumText;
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

  function createLibrary({ element, guarded, recordings, locale, record, optionsOf }) {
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
      playing?.stop();
      playing = new AudioBufferSourceNode(audio, { buffer });
      playing.connect(audio.destination);
      playing.start();
    });

    const use = guarded(async () => {
      if (!chosen) return;
      const sample = chosen, bytes = await bytesOf(sample);
      if (once) $('library-dialog').close();
      await onPick(new File([bytes], `${sample.name}.audio`), sample);
    });

    // Tab reaches one sound of the list, the arrow keys reach the others.
    function makeReachable() {
      const all = [...$('library-list').children], one = all.find((b) => b.dataset.key === chosen?.key) ?? all[0];
      for (const b of all) b.tabIndex = b === one ? 0 : -1;
    }

    function keydown(e) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing) return;
      const all = [...$('library-list').children], at = all.indexOf(e.target);
      if (at < 0) {
        if (e.key !== 'ArrowDown' || e.target.closest('.dialog-end') || !all.length) return;
        e.preventDefault();
        all.find((b) => b.tabIndex === 0).focus();
        if (!chosen) choose(allSounds().find((s) => s.key === all[0].dataset.key));
        return;
      }
      if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) use(); return; }
      const below = all.findIndex((b) => b.offsetTop > all[0].offsetTop), columns = below < 0 ? all.length : below;
      const last = all.length - 1, lastRow = Math.floor(last / columns), row = Math.floor(at / columns);
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: at - columns, ArrowDown: row < lastRow ? Math.min(at + columns, last) : at, Home: 0, End: last }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      if (e.key === 'ArrowUp' && to < 0) { $('library-search').focus(); return; }
      if (to < 0 || to > last || to === at) return;
      all[to].focus();
      choose(allSounds().find((s) => s.key === all[to].dataset.key));
    }

    function choose(sample, listen = true) {
      chosen = sample;
      for (const b of $('library-list').children) b.setAttribute('aria-pressed', b.dataset.key === sample?.key);
      makeReachable();
      $('library-use').disabled = !sample;
      $('library-options').hidden = !sample?.recording;
      if (sample && listen) preview(sample);
    }

    function render() {
      const wanted = $('library-search').value.trim().toLowerCase();
      const found = allSounds().filter((s) => (!category || s.category === category) && `${s.name} ${t(s.category)} ${s.kit}`.toLowerCase().includes(wanted));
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
      if (!found.includes(chosen)) choose(null); else makeReachable();
      $('library-record').hidden = category !== RECORDINGS;
      $('library-empty').hidden = found.length > 0;
      $('library-empty').textContent = category === RECORDINGS && !own.length ? t('No recordings yet. Press Record vocals and sing along') : t('No sound matches this search.');
    }

    $('library-search').oninput = render;
    $('library-dialog').onkeydown = keydown;
    $('library-import').onclick = () => { if (once) $('library-dialog').close(); onImport(); };
    $('library-record').onclick = () => { $('library-dialog').close(); record(); };
    $('library-options').onclick = () => {
      const { recording } = chosen;
      playing?.stop();
      optionsOf($('library-options'), recording, () => { readRecordings(); choose(own.find((s) => s.recording.id === recording.id) ?? null, false); render(); });
    };
    $('library-use').onclick = use;
    $('library-close').onclick = () => $('library-dialog').close();
    $('library-dialog').onclose = () => playing?.stop();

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
