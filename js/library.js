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

  function createLibrary({ element, guarded }) {
    let audio = null, playing = null, category = null, chosen = null, onPick = null, onImport = null, once = false;

    const preview = guarded(async (sample) => {
      audio ??= new AudioContext();
      const [bytes] = await Promise.all([load(sample), audio.resume()]);
      const buffer = await audio.decodeAudioData(bytes.slice().buffer);
      if (chosen !== sample || !$('library-dialog').open) return;
      playing?.stop();
      playing = new AudioBufferSourceNode(audio, { buffer });
      playing.connect(audio.destination);
      playing.start();
    });

    const use = guarded(async () => {
      if (!chosen) return;
      const sample = chosen, bytes = await load(sample);
      if (once) $('library-dialog').close();
      await onPick(new File([bytes], `${sample.name}.audio`));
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
        if (!chosen) choose(SAMPLES.find((s) => s.key === all[0].dataset.key));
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
      choose(SAMPLES.find((s) => s.key === all[to].dataset.key));
    }

    function choose(sample) {
      chosen = sample;
      for (const b of $('library-list').children) b.setAttribute('aria-pressed', b.dataset.key === sample?.key);
      makeReachable();
      $('library-use').disabled = !sample;
      if (sample) preview(sample);
    }

    function render() {
      const wanted = $('library-search').value.trim().toLowerCase();
      const found = SAMPLES.filter((s) => (!category || s.category === category) && `${s.name} ${t(s.category)} ${s.kit}`.toLowerCase().includes(wanted));
      $('library-categories').replaceChildren(...[null, ...CATEGORIES].map((c) => {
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
      $('library-empty').hidden = found.length > 0;
    }

    $('library-search').oninput = render;
    $('library-dialog').onkeydown = keydown;
    $('library-import').onclick = () => { if (once) $('library-dialog').close(); onImport(); };
    $('library-use').onclick = use;
    $('library-close').onclick = () => $('library-dialog').close();
    $('library-dialog').onclose = () => playing?.stop();

    // `pick` receives a File, like an import from disk. With `single` the dialog closes after one sound.
    return function open(pick, importFile, single = false) {
      onPick = pick;
      onImport = importFile;
      once = single;
      $('library-use').textContent = single ? t('Use sample') : t('Add sample');
      render();
      $('library-dialog').showModal();
    };
  }

  root.createLibrary = createLibrary;
})(self);
