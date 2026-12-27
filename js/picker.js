(function (root) {
  'use strict';

  const M = root.DrumMelody;
  const { t } = root.DrumText;
  const $ = (id) => document.getElementById(id);

  // The list of ready-made loops. A click plays one, the letter keys and the small keyboard try its sound, and "Add loop" adds it.
  // draft(starter) returns { loop, bpm } as it would be added. There is one list, which moves between the page and the dialog.
  function createPicker({ app, draft, add, typed, press, release, releaseAll }) {
    const { element, player } = app, dialog = $('loop-dialog'), buttons = new Map();
    let family = Object.keys(M.FAMILIES)[0], chosen = null, playing = null;

    const nameOf = (s) => (s.style === 'own' ? t('Empty loop') : t(s.name));
    const describe = (s) => (s.style === 'own' ? t(M.INSTRUMENTS[s.instrument].name) : t('{instrument}, {style}', { instrument: t(M.INSTRUMENTS[s.instrument].name), style: t(M.STYLES[s.style].name) }));
    const say = (text) => { $('picked-hint').textContent = text; };

    function show() {
      for (const b of $('loop-families').children) b.setAttribute('aria-pressed', b.dataset.family === family);
      for (const [s, b] of buttons) {
        b.hidden = M.INSTRUMENTS[s.instrument].family !== family;
        b.setAttribute('aria-pressed', s === chosen?.starter);
        b.classList.toggle('playing', Boolean(playing) && s === chosen?.starter);
      }
      $('loop-pick').disabled = !chosen;
      $('mini-keys').classList.toggle('off', !chosen);
      $('picked-name').textContent = chosen ? nameOf(chosen.starter) : t('Click a loop to hear it');
    }

    function hush() {
      const run = playing;
      playing = null;
      run?.voice?.stop(player.now());
    }

    const listen = app.guarded(async () => {
      hush();
      const run = (playing = {}), { starter, bpm } = chosen;
      show();
      say(t('Preparing the sound'));
      try {
        const sound = player.preview({ bpm, wanted: () => playing === run, onended: () => { if (playing === run) { playing = null; show(); } } });
        // The preview has stopped whatever was playing.
        app.showPlaying();
        run.voice = await sound;
        if (run.voice) say(describe(starter));
      } catch (error) {
        if (playing !== run) { console.warn(error); return; }
        playing = null; show(); say(error.message);
        throw error;
      }
    });

    function choose(starter) {
      if (chosen?.starter === starter && playing) { hush(); show(); return; }
      releaseAll(performance.now());
      if (chosen?.starter !== starter) {
        chosen = { starter, ...draft(starter) };
        player.invite(chosen.loop);
        typed.prepare();
      }
      if (starter.style !== 'own') return listen();
      hush(); show();
      say(t('Try the sound with the keys A to K'));
    }

    function take() {
      const { starter } = chosen;
      close();
      dialog.close();
      add(starter);
    }

    // Everything that ends the choice comes through here.
    function close() {
      if (!chosen) return;
      releaseAll(performance.now());
      hush();
      chosen = null;
      player.invite(null);
      typed.prepare();
      show(); say('');
    }

    function place(where) { if ($('loop-picker').parentElement !== where) where.append($('loop-picker')); }

    // ---- Wiring ----

    $('loop-families').append(...Object.entries(M.FAMILIES).map(([id, name]) => {
      const b = element('button', { textContent: t(name), onclick: () => { family = id; show(); } });
      b.dataset.family = id;
      return b;
    }));
    for (const s of [...M.EMPTY, ...M.STARTERS]) {
      const b = element('button', { textContent: nameOf(s), className: s.style === 'own' ? 'empty' : '', title: describe(s), onclick: (e) => { if (e.detail < 2) choose(s); }, ondblclick: () => { if (chosen?.starter !== s) choose(s); take(); } });
      buttons.set(s, b);
      $('loop-starters').append(b);
    }
    $('loop-pick').onclick = take;
    // One octave, labelled with the letters that play it.
    [...typed.LETTERS.slice(0, 13)].forEach((letter, i) => {
      const b = element('button', { textContent: letter.toUpperCase(), tabIndex: -1, className: [1, 3, 6, 8, 10].includes(i % 12) ? 'black' : '' });
      b.onpointerdown = (e) => { if (e.button !== 0 || !chosen) return; b.setPointerCapture(e.pointerId); hush(); show(); press(e.pointerId, typed.first(chosen.loop) + i, e); };
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, (e) => release(e.pointerId, e.timeStamp));
      $('mini-keys').append(b);
    });
    $('loop-add').onclick = () => { place(dialog); show(); dialog.showModal(); };
    $('loop-dialog-close').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { close(); place($('loop-empty')); });
    dialog.addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) typed.type(e); });

    show();
    return {
      close, hush() { if (playing) { hush(); show(); } },
      get loop() { return chosen?.loop ?? null; },
      // On the page while there is no loop yet.
      embed() { if (!dialog.open) { place($('loop-empty')); show(); } },
      showKeys(pitches) { if (chosen) [...$('mini-keys').children].forEach((b, i) => b.classList.toggle('down', pitches.has(typed.first(chosen.loop) + i))); },
    };
  }

  root.createLoopPicker = createPicker;
})(self);
