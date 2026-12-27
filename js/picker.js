(function (root) {
  'use strict';

  const M = root.DrumMelody;
  const { t } = root.DrumText;
  const $ = (id) => document.getElementById(id);

  // The list of ready-made loops. A click plays one, the letter keys and the small keyboard try its sound, and "Add loop" adds it.
  // draft(starter) returns { loop, bpm } as it would be added. There is one list, which moves between the page and the dialog.
  function createPicker({ app, draft, add, typed, press, release, releaseAll }) {
    const { element, player, favorites } = app, dialog = $('loop-dialog'), buttons = new Map(), kept = new Map();
    let family = Object.keys(M.FAMILIES)[0], chosen = null, playing = null;

    const isEmpty = (s) => s.style === 'own' && !s.item;
    const nameOf = (s) => (s.item ? s.name : isEmpty(s) ? t('Empty loop') : t(s.name));
    const describe = (s) => (isEmpty(s) ? t(M.INSTRUMENTS[s.instrument].name) : t('{instrument}, {style}', { instrument: t(M.INSTRUMENTS[s.instrument].name), style: t(M.STYLES[s.style].name) }));
    const say = (text) => { $('picked-hint').textContent = text; };

    const cardOf = (starter) => kept.get(starter) ?? buttons.get(starter);

    function show() {
      for (const b of $('loop-families').children) b.setAttribute('aria-pressed', b.dataset.family === family);
      let any = false;
      for (const [s, b] of [...kept, ...buttons]) {
        const star = !s.item && !isEmpty(s) && favorites.has('loop', s);
        b.hidden = family === 'mine' ? !s.item && !star : M.INSTRUMENTS[s.instrument].family !== family;
        any ||= !b.hidden;
        b.classList.toggle('favorite', star || Boolean(s.item));
        b.setAttribute('aria-pressed', s === chosen?.starter);
        b.classList.toggle('playing', Boolean(playing) && s === chosen?.starter);
      }
      keys.reach();
      $('loops-none').hidden = any;
      $('loop-pick').disabled = !chosen;
      const own = chosen?.starter.item;
      $('loop-star').hidden = !chosen || Boolean(own) || isEmpty(chosen.starter);
      $('loop-rename').hidden = $('loop-delete').hidden = !own;
      if (chosen && !own) {
        const on = favorites.has('loop', chosen.starter);
        $('loop-star').textContent = on ? '★' : '☆';
        $('loop-star').setAttribute('aria-pressed', on);
      }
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
        app.stopPlaying();
        const sound = player.preview({ bpm, wanted: () => playing === run, onended: () => { if (playing === run) { playing = null; show(); } } });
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
      if (!isEmpty(starter)) return listen();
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

    function card(s) {
      return element('button', { textContent: nameOf(s), className: isEmpty(s) ? 'empty' : '', title: describe(s), onclick: (e) => { if (e.detail < 2) choose(s); }, ondblclick: () => { if (chosen?.starter !== s) choose(s); take(); } });
    }

    const keys = root.createListKeys({
      areas: [dialog, $('loop-empty')], list: $('loop-starters'), above: () => $('loop-families').querySelector('[aria-pressed=true]'), use: take,
      choose: (b) => choose([...kept, ...buttons].find(([, x]) => x === b)[0]),
    });

    // Loops the user has kept come first.
    function refresh() {
      const before = chosen?.starter.item?.id;
      for (const b of kept.values()) b.remove();
      kept.clear();
      for (const item of favorites.own('loop')) {
        const [{ instrument, style }] = item.project.loops, s = { item, name: item.name, instrument, style, bpm: item.project.bpm };
        kept.set(s, card(s));
      }
      $('loop-starters').prepend(...kept.values());
      if (before) {
        const same = [...kept.keys()].find((s) => s.item.id === before);
        if (same) { hush(); chosen = { starter: same, ...draft(same) }; player.invite(chosen.loop); } else close();
      }
      show();
    }

    const manage = (action) => app.guarded(async () => {
      try { await action(chosen.starter.item); } catch (error) { say(error.message); throw error; }
    });

    function place(where) { if ($('loop-picker').parentElement !== where) where.append($('loop-picker')); }

    // ---- Wiring ----

    $('loop-families').append(...[...Object.entries(M.FAMILIES).map(([id, name]) => [id, t(name)]), ['mine', `★ ${t('Favorites')}`]].map(([id, textContent]) => {
      const b = element('button', { textContent, onclick: () => { family = id; show(); } });
      b.dataset.family = id;
      return b;
    }));
    for (const s of [...M.EMPTY, ...M.STARTERS]) {
      const b = card(s);
      buttons.set(s, b);
      $('loop-starters').append(b);
    }
    $('loop-pick').onclick = take;
    $('loop-star').onclick = () => { favorites.toggle('loop', chosen.starter); show(); if (cardOf(chosen.starter).hidden) close(); };
    $('loop-rename').onclick = manage(favorites.rename);
    $('loop-delete').onclick = manage(favorites.remove);
    // One octave, labelled with the letters that play it.
    [...typed.LETTERS.slice(0, 13)].forEach((letter, i) => {
      const b = element('button', { textContent: letter.toUpperCase(), tabIndex: -1, className: [1, 3, 6, 8, 10].includes(i % 12) ? 'black' : '' });
      b.onpointerdown = (e) => { if (e.button !== 0 || !chosen) return; b.setPointerCapture(e.pointerId); hush(); show(); press(e.pointerId, typed.first(chosen.loop) + i, e); };
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, (e) => release(e.pointerId, e.timeStamp));
      $('mini-keys').append(b);
    });
    $('loop-add').onclick = () => { place(dialog); show(); dialog.showModal(); $('loop-families').querySelector('[aria-pressed=true]').focus(); };
    $('loop-dialog-close').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { close(); place($('loop-empty')); });
    dialog.addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) typed.type(e); });

    refresh();
    return {
      close, refresh, hush() { if (playing) { hush(); show(); } },
      get loop() { return chosen?.loop ?? null; },
      // On the page while there is no loop yet.
      embed() { if (!dialog.open) { place($('loop-empty')); show(); } },
      showKeys(pitches) { if (chosen) [...$('mini-keys').children].forEach((b, i) => b.classList.toggle('down', pitches.has(typed.first(chosen.loop) + i))); },
    };
  }

  root.createLoopPicker = createPicker;
})(self);
