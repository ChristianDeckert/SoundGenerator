(function (root) {
  'use strict';

  const P = root.DrumProject, { INSTRUMENTS } = root.DrumEngine;
  const { layerOf, VARIATIONS } = root.DrumSounds;
  const { dragToSort, sortWithKeys, sortEntries, moveBy } = root.DrumSorting;
  const { t, locale } = root.DrumText;
  const $ = (id) => document.getElementById(id);
  const signed = (v) => `${v > 0 ? '+' : ''}${v.toLocaleString(locale)}`;
  const seconds = (v) => `${v.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s`;

  // The Beat workspace: its patterns, the grid with its rows, and the sound of the selected row.
  function createBeatView(app) {
    const { element, report, commit, guarded, explain, percent, setHome, homing, keepFocus, refocus, nameOf, player, sounds, samples, phone, pattern, recorder, openMenu, openBelow, openLibrary, askName, listenEntries, toggleMute, toggleSolo, panKnob, volumeKnob, mixerBox } = app;
    const project = () => app.project();
    const CONTROLS = [
      { id: 'tune', label: 'Tuning', min: -7, max: 7, step: 0.5, show: (v) => t('{n} semitones', { n: signed(v) }), hint: 'makes the sound higher or lower' },
      { id: 'decay', label: 'Decay', min: 0.4, max: 2.5, step: 0.05, show: percent, hint: 'how long the sound rings. Short is tight, long is big' },
      { id: 'attack', label: 'Attack', min: 0, max: 2, step: 0.05, show: percent, hint: 'how hard the very start of the hit clicks' },
      { id: 'brightness', label: 'Brightness', min: -1.5, max: 1, step: 0.1, show: signed, hint: 'makes the sound duller or brighter' },
      { id: 'room', label: 'Room', min: 0, max: 4, step: 0.1, show: percent, hint: 'how much room you hear around the sound' },
    ];

    let active = null, selection = new Set(), clipboard = null, preview = null, auditionVelocity = 110, painting = null;

    const activeRow = () => project().rows.find((r) => r.id === active);
    const notesOf = (id) => (pattern().notes[id] ??= {});

    function render() { renderPatterns(); renderRows(); showActive(); }

    // ---- Patterns ----

    async function renamePattern(p) {
      const name = await askName(t('Rename pattern'), p.name);
      if (name) { p.name = name; commit(); app.renderAll(); }
    }

    function openPatternMenu(x, y) {
      const p = pattern();
      openMenu([[t('Rename'), () => renamePattern(p)], [t('Duplicate'), () => addPattern(p)], [t('Add to song'), () => app.songView.append(p)], [t('Save to favorites'), () => saveBeat(p)],
        ...sortEntries(project().patterns, p, (by) => movePattern(p, by), phone.matches),
        ...(project().patterns.length > 1 ? [null, [t('Delete'), deletePattern]] : [])], x, y);
    }

    function renderPatterns() {
      const focused = $('patterns').contains(document.activeElement);
      keepFocus($('patterns'), () => $('patterns').replaceChildren(...project().patterns.map((p) => {
        const b = element('button', { className: 'source', textContent: p.name, title: t('{name}. Double-click to rename, right-click for options, drag to reorder', { name: p.name }) });
        const open = () => { project().current = p.id; commit(); app.renderAll(); $('patterns').querySelector('[aria-pressed=true]').focus(); };
        // The first click redraws the buttons, so a dblclick event would never reach this one.
        b.onclick = (e) => { if (e.detail === 2) renamePattern(p); else open(); };
        b.oncontextmenu = (e) => { e.preventDefault(); open(); openPatternMenu(e.clientX, e.clientY); };
        b.onpointerdown = (e) => pressPattern(e, p, b);
        b.onkeydown = (e) => sortWithKeys(e, (by) => movePattern(p, by));
        b.dataset.pattern = p.id;
        b.setAttribute('aria-pressed', p.id === project().current);
        if (p.id !== project().current) return b;
        const more = element('button', { className: 'more', textContent: '⋯', title: t('Rename, duplicate, move or delete this pattern'), onclick: () => openBelow(more, openPatternMenu) });
        more.setAttribute('aria-label', t('Pattern options'));
        more.setAttribute('aria-haspopup', 'menu');
        return element('div', { className: 'source-row' }, b, more);
      })));
      // Copying or deleting a pattern takes the focused button away.
      if (focused && !$('patterns').contains(document.activeElement)) $('patterns').querySelector('[aria-pressed=true]').focus();
    }

    function pressPattern(e, p, button) {
      // On touch screens the list scrolls, and the menu has entries for moving.
      if (e.button !== 0 || e.pointerType === 'touch') return;
      const items = () => [...$('patterns').children];
      dragToSort(e, {
        items, item: items().find((x) => x.contains(button)), handle: button, press() {}, cancel: renderPatterns,
        sorted() {
          const order = [...$('patterns').querySelectorAll('[data-pattern]')].map((b) => b.dataset.pattern);
          project().patterns.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
          patternsMoved(p);
        },
      });
    }

    function movePattern(p, by) { if (moveBy(project().patterns, p, by)) patternsMoved(p); }

    function patternsMoved(p) {
      commit(); renderPatterns();
      $('patterns').querySelector(`[data-pattern="${p.id}"]`).focus();
    }

    function addPattern(from) {
      const p = P.newPattern(project(), from);
      project().patterns.push(p);
      project().current = p.id;
      commit(); app.renderAll();
    }
    $('pattern-new').onclick = () => { const { meter, steps, bars } = pattern(); addPattern({ meter, steps, bars }); };
    const deletePattern = guarded(async () => {
      const gone = pattern(), index = project().patterns.indexOf(gone), removed = project().song.clips.filter((c) => c.pattern === gone.id).length;
      if (!(await app.favorites.confirmDeletion(gone.name, removed))) return;
      project().patterns.splice(index, 1);
      project().current = (project().patterns[index] ?? project().patterns[index - 1]).id;
      project().song.clips = project().song.clips.filter((c) => c.pattern !== gone.id);
      if (project().backing === gone.id) project().backing = null;
      commit(); app.renderAll();
      report(removed ? t('Deleted pattern {name} and its {n} blocks in the song. Undo brings them back', { name: gone.name, n: removed }) : t('Deleted pattern {name}. Undo brings it back', { name: gone.name }));
    });
    const saveBeat = guarded(async (p) => {
      if (!P.rowsWithSteps(project(), p).length) { report(t('This beat is still empty'), true); return; }
      const item = await app.favorites.save('beat', p.name.length > 2 ? p.name : t('My beat'), P.beatAlone(project(), p));
      if (item) report(t('Saved {name}. You find it in Starter beats, Favorites', { name: item.name }));
    });
    function addBeat(starter) {
      const added = starter.item ? P.addKeptBeat(project(), starter.item.project, starter.name) : P.addStarter(project(), starter);
      // The tempo belongs to the whole project, so an arranged song keeps its own.
      const retime = starter.bpm && !project().song.clips.length && !project().loops.length;
      if (retime) project().bpm = starter.bpm;
      commit(); app.renderAll();
      const facts = { beat: starter.artist ? t('Like {artist}: {track}', starter) : starter.item ? starter.name : t(starter.name), name: added.name, bpm: starter.bpm };
      report(retime ? t('{beat} added as pattern {name}, tempo set to {bpm} BPM', facts) : starter.bpm ? t('{beat} added as pattern {name}. It was made for {bpm} BPM', facts) : t('{beat} added as pattern {name}', facts));
    }

    // ---- Grid ----

    function renderRows() {
      const grid = P.gridOf(pattern());
      $('sheet').style.setProperty('--steps', grid.length);
      renderRuler(grid);
      keepFocus($('rows'), () => $('rows').replaceChildren(...project().rows.map((row, index) => {
        const led = element('button', { className: 'led', title: t('Click: mute. Right-click: solo') });
        led.setAttribute('aria-label', t(project().solo === row.id ? '{name}, solo' : '{name} on', { name: nameOf(row) }));
        led.classList.toggle('solo', project().solo === row.id);
        led.setAttribute('aria-pressed', P.audible(project(), row));
        led.onclick = () => { toggleMute(project(), row); commit(); renderRows(); };
        led.oncontextmenu = (e) => { e.preventDefault(); toggleSolo(project(), row); commit(); renderRows(); };

        const key = P.ROW_KEYS[index];
        const name = element('button', { className: 'name', textContent: nameOf(row), title: nameOf(row) });
        name.dataset.hint = t('Click to hear it, drag to move it, right-click for options');
        if (key) name.append(element('kbd', { textContent: key.toUpperCase() }));
        name.oncontextmenu = (e) => { e.preventDefault(); openRowMenu(row, e.clientX, e.clientY); };
        name.onpointerdown = (e) => pressRow(e, row, name);
        name.onclick = (e) => { if (e.detail === 0) strike(row, e); };
        name.onkeydown = (e) => { if (!recorder.active) sortWithKeys(e, (by) => moveRow(row, by)); };

        const pick = element('button', { className: 'pick' }, element('kbd', { textContent: P.SELECTED_KEY.toUpperCase() }));
        pick.setAttribute('aria-label', t('Select {name}', { name: nameOf(row) }));
        pick.onclick = (e) => {
          if (e.shiftKey || e.metaKey || e.ctrlKey) { if (!selection.delete(row.id)) selection.add(row.id); } else selection = new Set([row.id]);
          if (selection.has(row.id)) active = row.id;
          showActive();
        };

        const steps = element('div', { className: 'lane' });
        grid.forEach((cell, i) => {
          const b = element('button', { className: `step${cell.group % 2 ? ' odd' : ''}`, tabIndex: i ? -1 : 0 });
          b.dataset.tick = cell.tick;
          paintStep(b, row);
          steps.append(b);
        });
        const el = element('div', { className: 'row' }, element('div', { className: 'head' }, led, panKnob(row), volumeKnob(row), mixerBox(row, nameOf(row)), name, pick), steps);
        el.dataset.row = row.id;
        return el;
      })));
      showSelection();
      renderGraph();
    }

    // Bar, beat within the bar and step within the beat, for every step of the grid.
    function positions(grid) {
      let bar = 0, beat = 0, step = 0;
      return grid.map((cell) => {
        if (cell.bar) { bar++; beat = 0; }
        if (cell.beat) { beat++; step = 0; }
        return { bar, beat, step: ++step };
      });
    }

    function renderRuler(grid) {
      const at = positions(grid);
      $('ruler').replaceChildren(...grid.flatMap((cell, i) => {
        if (!cell.beat) return [];
        const next = grid.findIndex((c, j) => j > i && c.beat);
        const mark = element('span', { textContent: cell.bar ? at[i].bar : `${at[i].bar}.${at[i].beat}`, className: cell.bar ? 'bar' : '' });
        mark.style.gridColumn = `span ${(next < 0 ? grid.length : next) - i}`;
        return [mark];
      }));
    }

    const velocityAt = (row, tick) => recorder.stepOf(row.id, tick) ?? pattern().notes[row.id]?.[tick];
    const stepAt = (row, tick) => $('rows').querySelector(`[data-row="${row.id}"] [data-tick="${tick}"]`);

    function paintStep(b, row) {
      const velocity = velocityAt(row, b.dataset.tick);
      b.classList.toggle('on', Boolean(velocity));
      b.style.setProperty('--v', velocity ? velocity / 127 : 0);
      b.setAttribute('aria-pressed', Boolean(velocity));
      b.setAttribute('aria-label', t(velocity ? '{name}, step {n}: velocity {v}' : '{name}, step {n}', { name: nameOf(row), n: b.dataset.tick / P.stepTicks(pattern()) + 1, v: velocity }));
    }

    function rowTitle(row, index) {
      const key = P.ROW_KEYS[index]?.toUpperCase(), selected = P.SELECTED_KEY.toUpperCase();
      const keys = row.id !== active ? key && t('key {key}', { key }) : key ? t('key {key} or {selected}', { key, selected }) : t('key {key}', { key: selected });
      return `${nameOf(row)}${keys ? ` (${keys})` : ''}. ${t('Right-click for options, drag to reorder')}`;
    }

    function showSelection() {
      for (const el of $('rows').children) {
        const name = el.querySelector('.name'), pick = el.querySelector('.pick'), index = project().rows.findIndex((r) => r.id === el.dataset.row);
        name.classList.toggle('active', el.dataset.row === active);
        name.title = rowTitle(project().rows[index], index);
        pick.setAttribute('aria-pressed', selection.has(el.dataset.row));
        pick.title = el.dataset.row === active ? t('The key {key} plays the selected row. Shift-click to select several', { key: P.SELECTED_KEY.toUpperCase() }) : t('Select row. Shift-click to select several');
      }
    }

    function renderGraph() {
      const row = activeRow();
      $('graph-name').textContent = row ? t('Velocity: {name}', { name: nameOf(row) }) : t('Velocity');
      $('graph').replaceChildren(...P.gridOf(pattern()).map((cell) => {
        const bar = element('i'), v = row && velocityAt(row, cell.tick);
        bar.style.setProperty('--v', v ? v / 127 : 0);
        return element('div', { className: `level${cell.group % 2 ? ' odd' : ''}` }, bar);
      }));
    }

    // ---- Step editing ----

    function setStep(button, on) {
      const id = button.closest('.row').dataset.row, tick = button.dataset.tick;
      if (Boolean(pattern().notes[id]?.[tick]) === on) return;
      const notes = notesOf(id);
      if (on) notes[tick] = P.DEFAULT_VELOCITY; else delete notes[tick];
      paintStep(button, project().rows.find((r) => r.id === id));
      if (id === active) renderGraph();
    }

    function activateRowOf(step) {
      const id = step.closest('.row').dataset.row;
      if (id !== active) { activate(id); showActive(); }
    }

    $('rows').addEventListener('contextmenu', (e) => { if (e.target.closest('.step')) e.preventDefault(); });
    $('rows').addEventListener('pointerdown', (e) => {
      const step = e.target.closest('.step');
      // A touch may be the start of a scroll, so touches set steps on release (the click below).
      if (!step || e.pointerType === 'touch' || (e.button !== 0 && e.button !== 2)) return;
      painting = { on: e.button === 0 && !step.classList.contains('on'), row: step.parentElement };
      activateRowOf(step);
      setStep(step, painting.on);
    });
    $('rows').addEventListener('click', (e) => {
      const step = e.target.closest('.step');
      if (!step || e.pointerType !== 'touch') return;
      activateRowOf(step);
      setStep(step, !step.classList.contains('on'));
      commit();
    });
    window.addEventListener('pointermove', (e) => {
      if (!painting) return;
      const step = document.elementFromPoint(e.clientX, e.clientY)?.closest('.step');
      if (step && step.parentElement === painting.row) setStep(step, painting.on);
    });
    window.addEventListener('pointerup', () => { if (painting) { painting = null; commit(); } });
    window.addEventListener('pointercancel', () => { if (painting) { painting = null; app.revert(); } });
    $('rows').addEventListener('keydown', (e) => {
      const step = e.target.closest('.step');
      if (!step) return;
      if (e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); nudgeLevel(step, e.key === 'ArrowUp' ? 8 : -8); return; }
      if (e.key === 'Enter') { e.preventDefault(); setStep(step, !step.classList.contains('on')); commit(); return; }
      const at = [...step.parentElement.children].indexOf(step), row = step.closest('.row');
      const next = { ArrowLeft: step.previousSibling, ArrowRight: step.nextSibling,
        ArrowUp: row.previousSibling?.querySelectorAll('.step')[at], ArrowDown: row.nextSibling?.querySelectorAll('.step')[at] }[e.key];
      if (next) { e.preventDefault(); next.focus(); }
    });

    function nudgeLevel(step, by) {
      const row = project().rows.find((r) => r.id === step.closest('.row').dataset.row), { tick } = step.dataset, notes = pattern().notes[row.id];
      if (!notes?.[tick]) return;
      activateRowOf(step);
      notes[tick] = Math.min(127, Math.max(1, notes[tick] + by));
      paintStep(step, row);
      renderGraph();
      app.commitOnRelease(step.getAttribute('aria-label'));
    }

    const graphTwice = app.pressedTwice($('graph'));
    function dragLevel(e) {
      const row = activeRow(), box = $('graph').getBoundingClientRect(), grid = P.gridOf(pattern());
      const index = Math.floor(((e.clientX - box.left) / box.width) * grid.length);
      const cell = grid[index];
      if (!row || !cell || !pattern().notes[row.id]?.[cell.tick]) return;
      const top = parseFloat(getComputedStyle($('graph')).paddingTop), v = graphTwice() ? P.DEFAULT_VELOCITY : app.levelAt((box.bottom - e.clientY) / (box.height - top), e, P.DEFAULT_VELOCITY);
      pattern().notes[row.id][cell.tick] = v;
      $('graph').children[index].firstChild.style.setProperty('--v', v / 127);
      paintStep(stepAt(row, cell.tick), row);
      report(t('{name}, step {n}: velocity {v}', { name: nameOf(row), n: index + 1, v }));
    }
    $('graph').style.setProperty('--normal', P.DEFAULT_VELOCITY / 127);
    $('graph').onpointerdown = (e) => { $('graph').setPointerCapture(e.pointerId); $('graph').onpointermove = dragLevel; dragLevel(e); };
    $('graph').onpointerup = () => { $('graph').onpointermove = null; commit(); };
    $('graph').onpointercancel = () => { $('graph').onpointermove = null; app.revert(); };

    // ---- Rows ----

    function pressRow(e, row, name) {
      if (e.button !== 0) return;
      // A click would come too late for the beat.
      if (recorder.active) return strike(row, e);
      dragToSort(e, {
        items: () => [...$('rows').children], item: name.closest('.row'), handle: name, press: () => hit(row), cancel: renderRows,
        sorted(els) {
          const order = els.map((r) => r.dataset.row);
          project().rows.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
          rowsMoved(row);
        },
      });
    }

    function moveRow(row, by) { if (moveBy(project().rows, row, by)) rowsMoved(row); }

    function rowsMoved(row) {
      commit(); renderRows();
      $('rows').children[project().rows.indexOf(row)].querySelector('.name').focus();
    }

    function activate(id) { active = id; selection = new Set(id ? [id] : []); }

    function addRow(instrument) {
      const row = P.newRow(instrument, project());
      project().rows.push(row);
      activate(row.id); commit(); renderRows(); showActive();
    }

    let importInto = null;
    function chooseAudio(row = null) {
      importInto = row?.id ?? null;
      $('audio-file').multiple = !row;
      $('audio-file').click();
    }

    // Returns the name of the new sound, or null when the file cannot be used.
    async function useFile(file, target, problems) {
      report(t('Importing {name}', { name: app.titleOf(file) }));
      const id = P.newId('s'), name = app.titleOf(file);
      if (!(await app.importFile(id, file, false, problems))) return null;
      await recorder.finish();
      const row = project().rows.find((r) => r.id === target);
      if (row) replaceRow(row, 'sample', id, name);
      else {
        const fresh = P.newSampleRow(id, name, project());
        project().rows.push(fresh);
        activate(fresh.id); commit(); renderRows(); showActive();
      }
      return name;
    }

    async function useFiles(files, target) {
      const added = [], problems = [];
      for (const file of files) { const name = await useFile(file, target, problems); if (name) added.push(name); }
      app.reportImport(added, problems);
    }

    const importAudio = guarded(async (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      await useFiles(files, importInto);
    });

    const duplicateRow = guarded((row) => {
      const copy = { ...structuredClone(row), id: P.newId('r'), name: P.uniqueName(nameOf(row).replace(/ \d+$/, ''), project().rows.map((r) => ({ name: nameOf(r) }))) };
      P.ownChannel(project(), copy);
      project().rows.splice(project().rows.indexOf(row) + 1, 0, copy);
      for (const p of project().patterns) if (p.notes[row.id]) p.notes[copy.id] = { ...p.notes[row.id] };
      activate(copy.id); commit(); renderRows(); showActive();
      report(t('{name} copied', { name: nameOf(row) }));
    });

    function deleteRow(row) {
      const index = project().rows.indexOf(row);
      project().rows.splice(index, 1);
      for (const p of project().patterns) delete p.notes[row.id];
      if (project().solo === row.id) project().solo = null;
      activate((project().rows[index] ?? project().rows[index - 1])?.id ?? null);
      commit(); renderRows(); showActive(); refocus($('rows').querySelector(`[data-row="${active}"] .name`));
      report(t('Deleted {name} from every pattern. Undo brings it back', { name: nameOf(row) }));
    }

    function replaceRow(row, instrument, sample, name = INSTRUMENTS[instrument]?.name) {
      if (P.isSample(row) || row.name === P.infoOf(row).name) row.name = name;
      row.instrument = instrument;
      if (sample) row.sample = sample; else delete row.sample;
      row.tweaks = {};
      activate(row.id); commit(); renderRows(); showActive();
    }

    // Entries for all generated sounds, under the categories of the sample library.
    function generatedEntries(use) {
      const all = Object.entries(INSTRUMENTS);
      return [...new Set(all.map(([, i]) => i.category))].flatMap((category) => [t(category), ...all.filter(([, i]) => i.category === category).map(([id, i]) => [t(i.name), () => use(id)])]);
    }

    function openRowMenu(row, x, y) {
      if (!selection.has(row.id)) { activate(row.id); showActive(); }
      const again = (items) => () => openMenu(items, x, y);
      openMenu([
        [t('Rename'), async () => { const name = await askName(t('Rename row'), nameOf(row)); if (name) { row.name = name; commit(); renderRows(); showActive(); } }],
        [t('Replace sound'), again([[t('Sample library'), () => openLibrary((file) => useFiles([file], row.id), () => chooseAudio(row), { single: true })], [t('Import audio file (WAV, MP3)'), () => chooseAudio(row)], null, ...generatedEntries((id) => replaceRow(row, id))])],
        ...listenEntries(project(), row, () => { commit(); renderRows(); }),
        null,
        [t('Reset sound'), () => { delete row.tweaks[P.tweakKey(project(), row)]; commit(); showActive(); }],
        [t('Download WAV'), () => app.downloadRow(row)],
        null,
        [t('Copy steps'), TOOLS.copy],
        [t('Paste steps'), TOOLS.paste],
        [t('Fill steps'), again([[t('Every step'), () => fill(1)], [t('Every 2 steps'), () => fill(2)], [t('Every 4 steps'), () => fill(4)], [t('Every 8 steps'), () => fill(8)]])],
        [t('Clear steps'), TOOLS.clear],
        null,
        [t('Duplicate'), () => duplicateRow(row)],
        ...sortEntries(project().rows, row, (by) => moveRow(row, by)),
        [t('Delete'), () => deleteRow(row)],
      ], x, y);
    }

    const TOOLS = {
      copy() {
        clipboard = project().rows.filter((r) => selection.has(r.id)).map((r) => ({ ...pattern().notes[r.id] }));
        report(clipboard.length ? t('Copied {n} rows', { n: clipboard.length }) : t('Select a row first'));
      },
      paste() {
        if (!clipboard?.length) return report(t('Copy a row first'));
        let moved = 0;
        project().rows.filter((r) => selection.has(r.id)).forEach((r, i) => {
          const result = P.snap(clipboard[i % clipboard.length], P.stepTicks(pattern()), P.patternTicks(pattern()));
          pattern().notes[r.id] = result.notes;
          moved += result.moved;
        });
        commit(); renderRows();
        report(moved ? t('Pasted; {n} steps moved to fit this grid', { n: moved }) : t('Pasted'));
      },
      clear() {
        const { notes } = pattern(), filled = [...selection].filter((id) => Object.keys(notes[id] ?? {}).length);
        if (!filled.length) return report(t('There was nothing to clear'));
        for (const id of filled) delete notes[id];
        commit(); renderRows();
        report(t('Steps cleared. Undo brings them back'));
      },
    };

    function fill(every) {
      for (const id of selection) {
        const old = notesOf(id);
        pattern().notes[id] = Object.fromEntries(P.gridOf(pattern()).filter((_, i) => i % every === 0).map(({ tick }) => [tick, old[tick] ?? P.DEFAULT_VELOCITY]));
      }
      commit(); renderRows();
    }

    // ---- Selected drum ----

    function showActive() {
      const row = activeRow();
      showSelection();
      renderGraph();
      app.mixer.renderRow();
      $('selected').textContent = row ? nameOf(row) : t('No sound selected');
      for (const id of ['row-options', ...CONTROLS.map((c) => c.id)]) $(id).disabled = !row;
      $('row-controls').replaceChildren(...(row && phone.matches ? [[t('Pan'), panKnob(row)], [t('Volume'), volumeKnob(row)], [t('Mixer'), mixerBox(row, nameOf(row))]] : [])
        .map(([label, control]) => element('span', {}, control, label)));
      if (!row) return;
      const { tweak } = P.soundOf(project(), row);
      // Recorded audio can be shortened, but there is nothing to lengthen it with.
      $('decay').max = P.isSample(row) ? 1 : CONTROLS.find((c) => c.id === 'decay').max;
      const standard = P.soundOf(project(), { ...row, tweaks: {} }).tweak;
      for (const c of CONTROLS) { setHome($(c.id), standard[c.id]); $(c.id).value = tweak[c.id]; showValue(c, tweak[c.id]); }
      refreshPreview();
    }

    // The variation that was heard last.
    const variationOf = (row) => (preview?.row === row.id ? preview.variation : 0);

    // Slider drags outpace rendering, so only the newest request is kept while one is running.
    let rendering = false, again = false;
    const refreshPreview = guarded(async () => {
      if (rendering) { again = true; return; }
      rendering = true;
      try {
        do {
          again = false;
          const row = activeRow();
          if (!row) return;
          if (P.isSample(row) && !samples.has(row.sample)) { clearPreview(t('Audio file missing')); return; }
          const variation = variationOf(row);
          const buffer = await sounds.render({ ...player.spec(row, layerOf(auditionVelocity).layer, variation), velocity: auditionVelocity / 127 }, true);
          showPreview(row, buffer, variation);
        } while (again);
      } finally { rendering = false; }
    });

    function clearPreview(text) {
      preview = null;
      $('info').textContent = text;
      $('wave').width = $('wave').width;
    }

    function showPreview(row, buffer, variation) {
      if (row.id !== active) return;
      preview = { row: row.id, buffer, variation, velocity: auditionVelocity };
      $('info').textContent = `${P.isSample(row) ? t('Imported audio') : t('Variation {n} of {all}', { n: variation + 1, all: VARIATIONS })}, ${seconds(buffer.duration)}`;
      drawWave();
    }

    function drawWave() {
      if (!preview) return;
      const left = preview.buffer.getChannelData(0), right = preview.buffer.getChannelData(1);
      const canvas = $('wave'), dpr = devicePixelRatio || 1;
      const w = (canvas.width = canvas.clientWidth * dpr), h = (canvas.height = canvas.clientHeight * dpr);
      const g = canvas.getContext('2d');
      g.fillStyle = '#b8d4e4';
      for (let x = 0; x < w; x++) {
        let low = 0, high = 0;
        const end = Math.floor(((x + 1) * left.length) / w);
        for (let i = Math.floor((x * left.length) / w); i < end; i++) {
          const y = (left[i] + right[i]) / 2;
          low = Math.min(low, y); high = Math.max(high, y);
        }
        g.fillRect(x, (h / 2) * (1 - high), 1, Math.max(dpr, (h / 2) * (high - low)));
      }
    }

    const hit = guarded(async (row, select = true) => {
      if (select && active !== row.id) { activate(row.id); showActive(); }
      const { variation } = await player.audition(row, auditionVelocity);
      if (active === row.id) { preview = { ...preview, row: row.id, variation }; refreshPreview(); }
    });

    // Keys leave the selection alone, so the key of the selected row can be played in turns with the letters.
    function strike(row, e) { hit(row, e.type !== 'keydown'); recorder.hit(row, e); }

    function showValue(c, v) { $(`${c.id}-value`).textContent = c.show(v); $(c.id).setAttribute('aria-valuetext', c.show(v)); }
    function addSlider(c, onInput, onChange, marked = false) {
      const label = element('label', {}, element('span', {}, t(c.label), element('output', { id: `${c.id}-value` })),
        element('input', { type: 'range', id: c.id, min: c.min, max: c.max, step: c.step }));
      explain(label, t(c.label), t(c.hint));
      $('controls').append(label);
      if (marked) { homing($(c.id)); label.title = t('Double-click to reset'); }
      $(c.id).oninput = (e) => onInput(Number(e.target.value));
      $(c.id).onchange = onChange;
    }

    addSlider({ id: 'velocity', label: 'Preview velocity', min: 1, max: 127, step: 1, hint: 'how hard a sound hits when you try it. Your beat stays as it is' }, (v) => { auditionVelocity = v; $('velocity-value').textContent = v; refreshPreview(); }, null, true);
    setHome($('velocity'), auditionVelocity);
    $('velocity').value = $('velocity-value').textContent = auditionVelocity;
    for (const c of CONTROLS) addSlider(c, (v) => {
      const row = activeRow(), { tweak } = P.soundOf(project(), row);
      row.tweaks[P.tweakKey(project(), row)] = { ...tweak, [c.id]: v };
      showValue(c, v);
      refreshPreview();
    }, commit, true);

    // The same two buttons are below the last row and at the bottom of the grid.
    for (const b of document.querySelectorAll('[data-add=generated]')) b.onclick = (e) => openBelow(e.currentTarget, (x, y) => openMenu(generatedEntries(addRow), x, y));
    for (const b of document.querySelectorAll('[data-add=sample]')) b.onclick = () => openLibrary((file) => useFiles([file]), chooseAudio);
    $('pattern-to-song').onclick = () => app.songView.append(pattern());
    $('audio-file').onchange = importAudio;
    $('row-options').onclick = (e) => openBelow(e.currentTarget, (x, y) => openRowMenu(activeRow(), x, y));

    return {
      render, showActive, drawWave, activeRow, positions, strike, renamePattern, addBeat, variationOf, tools: TOOLS,
      velocity: () => auditionVelocity,
      rowOfKey: (key) => P.rowOfKey(project(), key, active),
      // Another state of the project can lack the selected rows.
      keepSelection() {
        if (!activeRow()) active = project().rows[0]?.id ?? null;
        selection = new Set([...selection].filter((id) => project().rows.some((r) => r.id === id)));
        if (!selection.size && active) selection.add(active);
      },
      paint(row, tick) { paintStep(stepAt(row, tick), row); if (row.id === active) renderGraph(); },
      // Unlike a full redraw, this keeps the keyboard focus.
      repaint() {
        for (const el of $('rows').children) for (const b of el.querySelectorAll('.step')) paintStep(b, project().rows.find((r) => r.id === el.dataset.row));
        renderGraph();
      },
      showPlayhead(index, count) {
        const head = $('playhead'), lane = $('graph');
        head.hidden = index === null;
        if (index === null) return;
        const width = lane.offsetWidth / count;
        head.style.width = `${width}px`;
        head.style.transform = `translateX(${lane.offsetLeft + index * width}px)`;
      },
    };
  }

  root.createBeatView = createBeatView;
})(self);
