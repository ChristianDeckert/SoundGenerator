(function (root) {
  'use strict';

  const P = root.DrumProject, M = root.DrumMelody;
  const { t } = root.DrumText;

  // The sound of a loop as a whole: a menu with the favorites and the ready-made sounds, the way back to where it came from, and saving it.
  function createSoundBox(app) {
    const { element, explain, commit, report, player, favorites } = app, boxes = new Set();

    const kept = () => favorites.own('sound');
    const itemOf = (loop) => (loop.sound && favorites.get(loop.sound)) || null;
    const nameOf = (instrument, preset) => t(preset ? M.MAKERS[instrument].PRESETS[preset].name : M.INSTRUMENTS[instrument].name);

    // What the knobs of a loop started from. effects: null when the sound brought none.
    function baseOf(loop) {
      const item = itemOf(loop), preset = loop.tone.synth?.preset;
      return item ? { item, name: item.name, ...P.soundFrom(item.project) }
        : { item, name: nameOf(loop.instrument, preset), instrument: loop.instrument, preset, tone: M.toneOf(loop.instrument, preset), effects: null };
    }

    function isChanged(loop) {
      const { tone, effects } = baseOf(loop);
      return !M.sameTone(loop.tone, tone) || (effects !== null && !M.sameTone(P.effectsOf(app.project(), loop.mixer), effects));
    }

    // Effects that were turned up without a favorite count as her own as well, once another sound replaces them.
    function losesEffects(loop, next) {
      const now = P.effectsOf(app.project(), loop.mixer);
      return next !== null && !M.sameTone(now, P.NEUTRAL_EFFECTS) && !M.sameTone(now, next);
    }

    // Redrawing can hide or disable the control that caused it. Only from the menu the focus goes to a menu again, because there the letter keys choose instead of playing.
    function keepingFocus(redraw) {
      const used = document.activeElement, from = [...boxes].find((b) => b.place.contains(used));
      redraw();
      // A control that was just hidden still counts as focused for a moment.
      if (!from || document.activeElement.offsetParent) return;
      const now = [...boxes].find((b) => b.select.offsetParent);
      (used === from.select ? now?.select : now?.keep)?.focus({ preventScroll: true });
    }

    // Whether generating new notes would replace some that were edited by hand.
    const atRisk = (l) => l.edited && l.style !== 'own' && l.notes.length > 0;

    // A loop that still has the name of its instrument or of a ready-made loop follows the new instrument, and so does a style that cannot be played on it.
    function fit(loop) {
      if ([...M.STARTERS, ...Object.values(M.INSTRUMENTS)].some((x) => t(x.name) === loop.name)) loop.name = nameOf(loop.instrument);
      if (M.styleFits(loop.style, loop.instrument)) return '';
      loop.style = M.FIRST_STYLE[M.INSTRUMENTS[loop.instrument].family][1];
      const lost = atRisk(loop);
      P.writeLoop(loop);
      return lost ? t('Your own notes were replaced. Undo brings them back') : '';
    }

    function hear(loop) {
      if (player.playing || app.starting || app.recorder.active) return;
      const first = loop.notes.toSorted((a, b) => a.t - b.t || a.p - b.p)[0] ?? { p: M.typedFrom(loop), v: 100, l: P.PPQ };
      player.auditionNote(loop, { ...first, l: Math.min(first.l, 2 * P.PPQ) }).catch(app.fail);
    }

    // Gives a loop another sound: { item } for a favorite, otherwise { instrument, preset }. changed(message, switched) redraws, with `switched` for another instrument.
    function take(loop, { item = null, instrument, preset }, changed) {
      const before = loop.instrument, old = itemOf(loop);
      const next = item ? { ...P.soundFrom(item.project), id: item.id }
        : { instrument, tone: M.toneOf(instrument, preset), effects: old ? P.NEUTRAL_EFFECTS : null };
      const removes = losesEffects(loop, next.effects), lost = isChanged(loop) || (removes && !old);
      let moved;
      try { moved = P.putSound(app.project(), loop, next); } catch (error) { keepingFocus(changed); app.fail(error); return; }
      const switched = loop.instrument !== before, notes = switched ? fit(loop) : '', name = item?.name ?? nameOf(instrument, preset);
      keepingFocus(() => changed([
        lost ? t('{name} chosen. Your own settings were replaced. Undo brings them back', { name }) : item ? t('{name} chosen, with its effects', { name })
          : removes ? t('{name} chosen. The effects of {other} were removed. Undo brings them back', { name, other: old.name }) : '',
        moved === null ? '' : t('The loop now has its own mixer number {n}, so the others keep their effects', { n: moved }), notes,
      ].filter(Boolean).join('. '), switched));
      hear(loop);
    }

    // ---- Saving ----

    const save = app.guarded(async (loop, name, changed) => {
      const item = await favorites.save('sound', name.slice(0, 40), P.soundAlone(app.project(), loop));
      if (!item) return;
      // Undo may have replaced the project in the meantime.
      const now = app.project().loops.find((l) => l.id === loop.id);
      if (now?.instrument === loop.instrument) now.sound = item.id;
      changed(t('Saved {name}. You find it in the Sound menu under Favorites', { name: item.name }));
    });

    const update = app.guarded(async (loop, item, changed) => {
      await favorites.update(item, P.soundAlone(app.project(), loop));
      changed(t('Updated {name}. Other loops that use it stay as they are', { name: item.name }));
    });

    const manage = app.guarded(async (action, item, changed) => { await action(item); changed(); });

    function openMine(loop, changed, x, y) {
      const item = itemOf(loop), { name } = item;
      app.openMenu([...(isChanged(loop) ? [[t('Update {name}', { name }), () => update(loop, item, changed)]] : []), [t('Save as new sound'), () => save(loop, name, changed)], null,
        [t('Rename'), () => manage(favorites.rename, item, changed)], [t('Delete'), () => manage(favorites.remove, item, changed)]], x, y);
    }

    // ---- The box ----

    function box(loop, changed) {
      const select = element('select'), keep = element('button', { className: 'keep' });
      const reset = app.mixer.resetButton('', () => take(loop, baseOf(loop), changed));
      select.setAttribute('aria-label', t('Sound'));
      explain(select, t('Sound'), t('your own and ready-made sounds. Choosing one replaces everything in Sound'));
      explain(keep, t('Save sound'), t('Keep this sound with its knobs and effects for other loops. Notes and volume stay with the loop'));
      const group = (label, entries) => { const g = element('optgroup', { label }); g.append(...entries.map(([value, textContent]) => element('option', { value, textContent }))); return g; };
      select.onchange = () => {
        const [kind, id] = select.value.split(':');
        take(loop, kind === 'own' ? { item: favorites.get(id) } : { instrument: loop.instrument, preset: id || undefined }, changed);
      };

      function refresh() {
        const ready = M.hasSynth(loop.instrument) ? Object.keys(M.MAKERS[loop.instrument].PRESETS) : [''];
        const { GROUPS, PRESETS } = M.MAKERS[loop.instrument] ?? {}, grouped = GROUPS ? Object.entries(GROUPS).map(([id, name]) => [t(name), ready.filter((preset) => PRESETS[preset].group === id)]) : [[t('Ready-made'), ready]];
        const base = baseOf(loop), own = isChanged(loop), sounds = kept(), other = (item) => { const [{ instrument }] = item.project.loops; return instrument === loop.instrument ? '' : ` · ${nameOf(instrument)}`; };
        select.replaceChildren(...(sounds.length ? [group(`★ ${t('Favorites')}`, sounds.map((item) => [`own:${item.id}`, item.name + other(item)]))] : []),
          ...grouped.map(([label, presets]) => group(label, presets.map((preset) => [`ready:${preset}`, nameOf(loop.instrument, preset)]))));
        select.value = base.item ? `own:${base.item.id}` : `ready:${base.preset ?? ''}`;
        if (own) select.selectedOptions[0].textContent = t('Changed: {name}', { name: base.name });
        select.title = select.selectedOptions[0].textContent;
        reset.title = t('Back to {name}', { name: base.name });
        reset.setAttribute('aria-label', reset.title);
        reset.disabled = !own;
        keep.textContent = base.item ? `★ ${t('Favorite')}` : `☆ ${t('Save sound')}`;
        keep.classList.toggle('kept', Boolean(base.item));
        if (base.item) keep.setAttribute('aria-haspopup', 'menu'); else keep.removeAttribute('aria-haspopup');
      }
      keep.onclick = () => {
        if (itemOf(loop)) app.openBelow(keep, (x, y) => openMine(loop, changed, x, y));
        else save(loop, t('My {name} |sound', { name: baseOf(loop).name }), changed);
      };
      refresh();
      const place = element('div', { className: 'sound-box' }, select, reset, keep);
      boxes.add({ place, select, keep, refresh });
      return place;
    }

    // The names and the changed marks in all boxes that are still on the page.
    function refresh() {
      for (const b of boxes) if (b.place.isConnected) b.refresh(); else boxes.delete(b);
    }

    return { baseOf, box, take, hear, atRisk, refresh };
  }

  root.createSoundBox = createSoundBox;
})(self);
