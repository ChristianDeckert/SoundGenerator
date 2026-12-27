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
    let audio = null, playing = null, category = null, chosen = null, onPick = null, once = false;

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

    function choose(sample) {
      chosen = sample;
      for (const b of $('library-list').children) b.setAttribute('aria-pressed', b.dataset.key === sample?.key);
      $('library-use').disabled = !sample;
      if (sample) preview(sample);
    }

    function render() {
      const wanted = $('library-search').value.trim().toLowerCase();
      const found = SAMPLES.filter((s) => (!category || s.category === category) && `${s.name} ${t(s.category)} ${s.kit}`.toLowerCase().includes(wanted));
      $('library-categories').replaceChildren(...[null, ...CATEGORIES].map((c) => {
        const b = element('button', { textContent: c ? t(c) : t('All'), onclick: () => { category = c; render(); } });
        b.setAttribute('aria-pressed', c === category);
        return b;
      }));
      $('library-list').replaceChildren(...found.map((s) => {
        const b = element('button', { onclick: (e) => { if (e.detail === 2) use(); else choose(s); } }, element('span', { textContent: s.name }), element('small', { textContent: category ? s.kit : t(s.category) }));
        b.dataset.key = s.key;
        b.setAttribute('aria-pressed', s === chosen);
        return b;
      }));
      if (!found.includes(chosen)) choose(null);
      $('library-empty').hidden = found.length > 0;
    }

    $('library-search').oninput = render;
    $('library-use').onclick = use;
    $('library-close').onclick = () => $('library-dialog').close();
    $('library-dialog').onclose = () => playing?.stop();

    // `pick` receives a File, like an import from disk. With `single` the dialog closes after one sound.
    return function open(pick, single = false) {
      onPick = pick;
      once = single;
      $('library-use').textContent = single ? t('Use sound') : t('Add sound');
      render();
      $('library-dialog').showModal();
    };
  }

  root.createLibrary = createLibrary;
})(self);
