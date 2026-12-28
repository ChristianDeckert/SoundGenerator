(function (root) {
  'use strict';

  const M = root.DrumMelody;
  const { t } = root.DrumText;
  const $ = (id) => document.getElementById(id);

  const INTROS = {
    romanesco: 'A synth you shape yourself. Click a sound to hear it, then turn its knobs.',
    kohlrabi: 'Pianos, organs and pads you mix yourself. Click a sound to hear it, then turn its knobs.',
    jalapeno: 'A guitar with pedals, amp and speaker. Click a sound to hear it, then build your own.',
  };

  const ABOUT = { romanesco: 'Synth with oscillators and filter', kohlrabi: 'Pianos, organs and pads', jalapeno: 'Guitar with pedals and amp' };

  // The list of ready-made loops, together with the loops and sounds the user has kept. A click plays one, the letter keys and the small keyboard try its sound, and the main button adds it.
  // draft(starter) returns { loop, strip, bpm } as it would be added, where strip holds the effects of its channel. There is one list, which moves between the page and the dialog.
  function createPicker({ app, draft, add, typed, press, release, releaseAll }) {
    const { element, player, favorites, soundBox } = app, dialog = $('loop-dialog'), buttons = new Map(), kept = new Map();
    let chip = Object.keys(M.MAKERS)[0], chosen = null, playing = null;

    const isEmpty = (s) => s.style === 'own' && !s.item;
    const isSound = (s) => s.item?.kind === 'sound';
    // Nothing to listen to yet: their sound is tried with the keys.
    const isSilent = (s) => isEmpty(s) || isSound(s);
    const nameOf = (s) => (s.item ? s.name : isEmpty(s) ? t(M.hasSynth(s.instrument) ? 'Start from scratch' : 'Empty loop') : t(s.name));
    const describe = (s) => (isSound(s) ? t('Own sound: {instrument}', { instrument: t(M.INSTRUMENTS[s.instrument].name) }) : isEmpty(s) ? t(M.INSTRUMENTS[s.instrument].name) : t('{instrument}, {style}', { instrument: t(M.INSTRUMENTS[s.instrument].name), style: t(M.STYLES[s.style].name) }));
    const say = (text) => { $('picked-hint').textContent = text; };

    const cardOf = (starter) => kept.get(starter) ?? buttons.get(starter);

    function show() {
      // There is one box of examples. It opens below the row whose button is chosen, so the other row closes.
      const row = M.hasSynth(chip) ? $('loop-makers') : $('loop-families');
      if (row.nextElementSibling !== $('loop-examples')) row.after($('loop-examples'));
      for (const b of chips) b.setAttribute('aria-pressed', b.dataset.chip === chip);
      let any = false;
      for (const [s, b] of [...kept, ...buttons]) {
        const star = !s.item && !isEmpty(s) && favorites.has('loop', s);
        b.hidden = chip === 'mine' ? !s.item && !star : M.chipOf(s.instrument) !== chip;
        any ||= !b.hidden;
        b.classList.toggle('favorite', star || (Boolean(s.item) && !isSound(s)));
        b.setAttribute('aria-pressed', s === chosen?.starter);
        b.classList.toggle('playing', Boolean(playing) && s === chosen?.starter);
      }
      keys.reach();
      $('loops-none').hidden = any;
      $('loops-intro').hidden = !INTROS[chip];
      $('loops-intro').textContent = INTROS[chip] ? t(INTROS[chip]) : '';
      $('loop-pick').disabled = !chosen;
      $('loop-pick').textContent = (chosen ? M.hasSynth(chosen.starter.instrument) : INTROS[chip]) ? t('Add and open knobs') : t('Add loop');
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
        player.invite(chosen.loop, chosen.strip);
        typed.prepare();
      }
      if (!isSilent(starter)) return listen();
      hush(); show();
      soundBox.hear(chosen.loop);
      say(t('Try the sound with the keys A to K'));
    }

    function take() {
      const { starter } = chosen, sounding = Boolean(playing);
      close();
      dialog.close();
      add(starter, sounding);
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
      return element('button', { textContent: nameOf(s), className: isEmpty(s) ? 'empty' : isSound(s) ? 'sound' : '', title: describe(s), onclick: (e) => { if (e.detail < 2) choose(s); }, ondblclick: () => { if (chosen?.starter !== s) choose(s); take(); } });
    }

    const keys = root.createListKeys({
      areas: [dialog, $('loop-empty')], list: $('loop-starters'), above: () => chips.find((b) => b.dataset.chip === chip), use: take,
      choose: (b) => choose([...kept, ...buttons].find(([, x]) => x === b)[0]),
    });

    // What the user has kept comes first.
    function refresh() {
      const before = chosen?.starter.item?.id;
      for (const b of kept.values()) b.remove();
      kept.clear();
      for (const item of [...favorites.own('loop'), ...favorites.own('sound')]) {
        const [{ instrument, style }] = item.project.loops, s = { item, name: item.name, instrument, style, bpm: item.project.bpm };
        kept.set(s, card(s));
      }
      $('loop-starters').prepend(...kept.values());
      if (before) {
        const same = [...kept.keys()].find((s) => s.item.id === before);
        if (same) { hush(); chosen = { starter: same, ...draft(same) }; player.invite(chosen.loop, chosen.strip); } else close();
      }
      show();
    }

    const manage = (action) => app.guarded(async () => {
      try { await action(chosen.starter.item); app.repaint(); } catch (error) { say(error.message); throw error; }
    });

    function place(where) { if ($('loop-picker').parentElement !== where) where.append($('loop-picker')); }

    // ---- Wiring ----

    function chipButton(id, ...content) {
      const b = element('button', { onclick: () => { chip = id; show(); } }, ...content);
      b.dataset.chip = id;
      if (id !== 'mine') b.dataset.icon = M.hasSynth(id) ? M.INSTRUMENTS[id].family : id;
      return b;
    }
    $('loop-makers').append(...Object.keys(M.MAKERS).map((id) => chipButton(id, element('strong', { textContent: t(M.INSTRUMENTS[id].name) }), element('small', { textContent: t(ABOUT[id]) }))));
    $('loop-families').append(...[...Object.entries(M.FAMILIES).map(([id, name]) => [id, t(name)]), ['mine', `★ ${t('Favorites')}`]].map(([id, name]) => chipButton(id, name)));
    const chips = [...$('loop-makers').children, ...$('loop-families').children];
    for (const s of [...M.EMPTY, ...M.STARTERS]) {
      const b = card(s);
      buttons.set(s, b);
      $('loop-starters').append(b);
    }
    $('loop-pick').onclick = take;
    $('loop-star').onclick = () => { favorites.toggle('loop', chosen.starter); show(); if (cardOf(chosen.starter).hidden) close(); };
    $('loop-rename').onclick = manage(favorites.rename);
    $('loop-delete').onclick = manage(favorites.remove);
    const miniKeys = root.createMiniKeys({ element, place: $('mini-keys'), typed, loop: () => chosen?.loop ?? null, press(...key) { hush(); show(); press(...key); }, release });
    function open() { place(dialog); show(); dialog.showModal(); chips.find((b) => b.dataset.chip === chip).focus(); }
    $('loop-add').onclick = open;
    for (const [button, maker] of [['synth-add', 'romanesco'], ['keys-add', 'kohlrabi'], ['guitar-add', 'jalapeno']]) $(button).onclick = () => {
      close();
      chip = maker;
      open();
      const first = M.STARTERS.find((s) => s.instrument === maker);
      cardOf(first).focus();
      choose(first);
    };
    $('loop-dialog-close').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { close(); place($('loop-empty')); });
    dialog.addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) typed.type(e); });

    refresh();
    return {
      close, refresh, hush() { if (playing) { hush(); show(); } },
      get loop() { return chosen?.loop ?? null; },
      // On the page while there is no loop yet.
      embed() { if (!dialog.open) { place($('loop-empty')); show(); } },
      showKeys: miniKeys.show,
    };
  }

  root.createLoopPicker = createPicker;
})(self);
