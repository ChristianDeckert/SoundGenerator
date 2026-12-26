(function () {
  'use strict';

  const { STYLES, INSTRUMENTS, NEUTRAL, SR } = self.DrumEngine;
  const P = self.DrumProject, X = self.DrumExport;
  const { createSounds, layerOf, VARIATIONS } = self.DrumSounds;
  const $ = (id) => document.getElementById(id);
  const STORAGE = 'rock-drum-project';
  const phone = matchMedia('(max-width: 760px)');
  const AUDITION_KEYS = 'asdfghjkl';
  const percent = (v) => `${Math.round(v * 100)}%`;
  const signed = (v) => `${v > 0 ? '+' : ''}${v}`;
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  const CONTROLS = [
    { id: 'tune', label: 'Tuning', min: -7, max: 7, step: 0.5, show: (v) => `${signed(v)} semitones` },
    { id: 'decay', label: 'Decay', min: 0.4, max: 2.5, step: 0.05, show: percent },
    { id: 'attack', label: 'Attack', min: 0, max: 2, step: 0.05, show: percent },
    { id: 'brightness', label: 'Brightness', min: -1.5, max: 1, step: 0.1, show: signed },
    { id: 'room', label: 'Room', min: 0, max: 4, step: 0.1, show: percent },
  ];

  let project, savedState, active, clipboard = null, preview = null, auditionVelocity = 110;
  let selection = new Set(), past = [], future = [], taps = [], painting = null;

  const pattern = () => project.patterns.find((p) => p.id === project.current);
  const activeRow = () => project.rows.find((r) => r.id === active);
  const notesOf = (id) => (pattern().notes[id] ??= {});

  function report(message, isError = false) {
    for (const id of ['status', 'export-status']) {
      $(id).textContent = message;
      $(id).classList.toggle('error', isError);
    }
  }
  function fail(error) { console.error(error); report(`That didn't work: ${error.message}`, true); }
  const guarded = (action) => async (...args) => { try { return await action(...args); } catch (error) { fail(error); } };

  const sounds = createSounds();
  const samples = self.createDrumSamples(sounds);
  const player = self.createDrumPlayer({
    sounds, getProject: () => project, getPattern: pattern,
    hasAudio: (row) => !P.isSample(row) || samples.has(row.sample),
    onError: (error) => { showPlaying(); fail(error); },
    onMissing: (row) => report(P.isSample(row) && !samples.has(row.sample) ? `The audio file of ${row.name} is missing. Use Row options, Replace sound` : `Still preparing ${row.name}; it joins in a moment`),
  });

  // ---- Project state ----

  function store() {
    try { localStorage.setItem(STORAGE, savedState); } catch (error) {
      fail(new Error(`the browser could not keep your changes (${error.message}). Use Save project`));
    }
  }

  function commit() {
    const state = JSON.stringify(project);
    if (state === savedState) return;
    report('');
    past.push(savedState);
    if (past.length > 200) past.shift();
    future = [];
    savedState = state;
    store();
    showHistory();
    player.sync();
    player.warm().catch(fail);
  }

  function adopt(next, { remember = true } = {}) {
    if (remember && savedState) { past.push(savedState); future = []; }
    project = next;
    savedState = JSON.stringify(project);
    store();
    if (!activeRow()) active = project.rows[0]?.id ?? null;
    selection = new Set([...selection].filter((id) => project.rows.some((r) => r.id === id)));
    if (!selection.size && active) selection.add(active);
    renderAll();
    player.sync();
    player.warm().catch(fail);
  }

  function travel(from, to) {
    if (!from.length) return;
    to.push(savedState);
    adopt(JSON.parse(from.pop()), { remember: false });
  }
  const undo = () => travel(past, future), redo = () => travel(future, past);

  function showHistory() { $('undo').disabled = !past.length; $('redo').disabled = !future.length; }

  // ---- Rendering ----

  function element(tag, props = {}, ...children) {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...children);
    return el;
  }

  function renderAll() { showSettings(); renderSounds(); renderPatterns(); renderRows(); showActive(); showHistory(); }

  function showSettings() {
    const p = pattern();
    $('bpm').value = project.bpm;
    $('swing').value = project.swing;
    $('humanize').value = project.humanize;
    $('metronome').setAttribute('aria-pressed', project.metronome);
    $('meter').value = p.meter;
    $('bars').value = p.bars;
    $('steps').value = p.steps;
    $('steps').querySelector('[value=triplet]').disabled = !P.allowsTriplets(p.meter);
    $('swing').disabled = p.steps === 'triplet';
  }

  function renderSounds() {
    const all = [...Object.entries(STYLES).map(([id, s]) => ({ id, name: s.name })), ...project.kits];
    $('sound').replaceChildren(...all.map(({ id, name }) => {
      const b = element('button', { textContent: name, onclick: guarded(async () => { project.sound = id; commit(); renderSounds(); showActive(); }) });
      b.setAttribute('aria-pressed', project.sound === id);
      return b;
    }));
    $('delete-sound').hidden = !project.kits.some((k) => k.id === project.sound);
  }

  function renderPatterns() {
    $('patterns').replaceChildren(...project.patterns.map((p) => {
      const b = element('button', { textContent: p.name, onclick: () => { project.current = p.id; commit(); renderAll(); } });
      b.setAttribute('aria-pressed', p.id === project.current);
      return b;
    }));
    $('pattern-delete').disabled = project.patterns.length < 2;
  }

  function knob(row, field, label, min, max, neutral, show) {
    const el = element('div', { className: 'knob', tabIndex: 0 });
    el.setAttribute('role', 'slider');
    const set = (value) => { row[field] = Math.round(clamp(value, min, max) * 100) / 100; draw(); player.sync(); };
    const draw = () => {
      const v = row[field], text = `${label}: ${show(v)}`;
      el.style.setProperty('--turn', `${((v - min) / (max - min)) * 270 - 135}deg`);
      el.title = text;
      for (const [k, x] of Object.entries({ label: `${row.name} ${label}`, valuemin: min, valuemax: max, valuenow: v, valuetext: show(v) })) el.setAttribute(`aria-${k}`, x);
      return text;
    };
    draw();
    el.onpointerdown = (e) => {
      if (e.button !== 0) return;
      const y = e.clientY, from = row[field];
      el.setPointerCapture(e.pointerId);
      el.onpointermove = (m) => { set(from + ((y - m.clientY) / 150) * (max - min)); report(`${row.name}, ${draw()}`); };
    };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; commit(); };
    el.ondblclick = () => { set(neutral); commit(); };
    el.onkeydown = (e) => {
      const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      if (by) { e.preventDefault(); set(row[field] + by * 0.05); commit(); }
    };
    return el;
  }

  const panKnob = (row) => knob(row, 'pan', 'Pan', -1, 1, 0, (v) => (v ? `${Math.round(Math.abs(v) * 100)}% ${v < 0 ? 'left' : 'right'}` : 'center'));
  const volumeKnob = (row) => knob(row, 'volume', 'Volume', 0, 1.5, 1, percent);

  function mixerBox(row) {
    const input = element('input', { type: 'number', className: 'mixer-number', min: 1, max: 99, value: row.mixer, title: 'Mixer number: rows sharing a number export together' });
    input.setAttribute('aria-label', `${row.name} mixer number`);
    const set = (v) => { row.mixer = clamp(Math.round(Number(v)) || row.mixer, 1, 99); input.value = row.mixer; commit(); };
    input.onchange = () => set(input.value);
    const arrow = (text, by, label) => {
      const b = element('button', { textContent: text, tabIndex: -1, onclick: () => set(row.mixer + by) });
      b.setAttribute('aria-label', label);
      return b;
    };
    return element('div', { className: 'mixer' }, input, element('div', {}, arrow('▴', 1, 'Next mixer number'), arrow('▾', -1, 'Previous mixer number')));
  }

  function renderRows() {
    const grid = P.gridOf(pattern());
    $('sheet').style.setProperty('--steps', grid.length);
    renderRuler(grid);
    $('rows').replaceChildren(...project.rows.map((row, index) => {
      const led = element('button', { className: 'led', title: 'Click: mute. Right-click: solo' });
      led.setAttribute('aria-label', `${row.name} on`);
      led.setAttribute('aria-pressed', P.audible(project, row));
      led.onclick = () => {
        if (project.solo) { project.solo = null; row.muted = false; } else row.muted = !row.muted;
        commit(); renderRows();
      };
      led.oncontextmenu = (e) => { e.preventDefault(); project.solo = project.solo === row.id ? null : row.id; commit(); renderRows(); };

      const key = AUDITION_KEYS[index];
      const name = element('button', { className: 'name', textContent: row.name, title: `${row.name}${key ? ` (key ${key.toUpperCase()})` : ''}. Right-click for options, drag to reorder` });
      name.oncontextmenu = (e) => { e.preventDefault(); openRowMenu(row, e.clientX, e.clientY); };
      name.onpointerdown = (e) => startRowDrag(e, row, name);
      name.onclick = (e) => { if (e.detail === 0) hit(row); };
      name.onkeydown = (e) => {
        if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); moveRow(row, index + (e.key === 'ArrowUp' ? -1 : 1)); }
      };

      const pick = element('button', { className: 'pick', title: 'Select row. Shift-click to select several' });
      pick.setAttribute('aria-label', `Select ${row.name}`);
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
      const el = element('div', { className: 'row' }, element('div', { className: 'head' }, led, panKnob(row), volumeKnob(row), mixerBox(row), name, pick), steps);
      el.dataset.row = row.id;
      return el;
    }));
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

  function paintStep(b, row) {
    const velocity = pattern().notes[row.id]?.[b.dataset.tick];
    b.classList.toggle('on', Boolean(velocity));
    b.style.setProperty('--v', velocity ? velocity / 127 : 0);
    b.setAttribute('aria-pressed', Boolean(velocity));
    b.setAttribute('aria-label', `${row.name}, step ${b.dataset.tick / P.stepTicks(pattern()) + 1}${velocity ? `, velocity ${velocity}` : ''}`);
  }

  function showSelection() {
    for (const el of $('rows').children) {
      el.querySelector('.pick').setAttribute('aria-pressed', selection.has(el.dataset.row));
      el.querySelector('.name').classList.toggle('active', el.dataset.row === active);
    }
  }

  function renderGraph() {
    const row = activeRow();
    $('graph-name').textContent = row ? `Velocity: ${row.name}` : 'Velocity';
    $('graph').replaceChildren(...P.gridOf(pattern()).map((cell) => {
      const bar = element('i'), v = row && pattern().notes[row.id]?.[cell.tick];
      bar.style.setProperty('--v', v ? v / 127 : 0);
      return element('div', { className: `level${cell.group % 2 ? ' odd' : ''}` }, bar);
    }));
  }

  // ---- Step editing ----

  function setStep(button, on) {
    const id = button.closest('.row').dataset.row, notes = notesOf(id), tick = button.dataset.tick;
    if (Boolean(notes[tick]) === on) return;
    if (on) notes[tick] = P.DEFAULT_VELOCITY; else delete notes[tick];
    paintStep(button, project.rows.find((r) => r.id === id));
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
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { if (painting) { painting = null; commit(); } });
  $('rows').addEventListener('keydown', (e) => {
    const step = e.target.closest('.step');
    if (!step) return;
    if (e.key === 'Enter') { e.preventDefault(); setStep(step, !step.classList.contains('on')); commit(); return; }
    const at = [...step.parentElement.children].indexOf(step), row = step.closest('.row');
    const next = { ArrowLeft: step.previousSibling, ArrowRight: step.nextSibling,
      ArrowUp: row.previousSibling?.querySelectorAll('.step')[at], ArrowDown: row.nextSibling?.querySelectorAll('.step')[at] }[e.key];
    if (next) { e.preventDefault(); next.focus(); }
  });

  function dragLevel(e) {
    const row = activeRow(), box = $('graph').getBoundingClientRect(), grid = P.gridOf(pattern());
    const index = Math.floor(((e.clientX - box.left) / box.width) * grid.length);
    const cell = grid[index];
    if (!row || !cell || !pattern().notes[row.id]?.[cell.tick]) return;
    const v = clamp(Math.round((1 - (e.clientY - box.top) / box.height) * 127), 1, 127);
    pattern().notes[row.id][cell.tick] = v;
    $('graph').children[index].firstChild.style.setProperty('--v', v / 127);
    paintStep($('rows').querySelector(`[data-row="${row.id}"] [data-tick="${cell.tick}"]`), row);
    report(`${row.name}, step ${index + 1}: velocity ${v}`);
  }
  $('graph').onpointerdown = (e) => { $('graph').setPointerCapture(e.pointerId); $('graph').onpointermove = dragLevel; dragLevel(e); };
  $('graph').onpointerup = $('graph').onpointercancel = () => { $('graph').onpointermove = null; commit(); };

  // ---- Rows ----

  function startRowDrag(e, row, name) {
    if (e.button !== 0) return;
    const y = e.clientY, el = name.closest('.row');
    let moved = false;
    name.setPointerCapture(e.pointerId);
    name.onpointermove = (m) => {
      if (!moved && Math.abs(m.clientY - y) < 8) return;
      moved = true;
      el.classList.add('dragging');
      const target = [...$('rows').children].find((r) => { const b = r.getBoundingClientRect(); return m.clientY >= b.top && m.clientY < b.bottom; });
      if (!target || target === el) return;
      // Moving the element drops its pointer capture, so it is taken again.
      const below = el.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING;
      target[below ? 'after' : 'before'](el);
      name.setPointerCapture(m.pointerId);
    };
    name.onpointerup = () => {
      name.onpointermove = name.onpointerup = null;
      if (!moved) return hit(row);
      const order = [...$('rows').children].map((r) => r.dataset.row);
      project.rows.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      commit(); renderRows();
    };
    name.onpointercancel = () => { name.onpointermove = name.onpointerup = null; renderRows(); };
  }

  function moveRow(row, to) {
    if (to < 0 || to >= project.rows.length) return;
    project.rows.splice(project.rows.indexOf(row), 1);
    project.rows.splice(to, 0, row);
    commit(); renderRows();
    $('rows').children[to].querySelector('.name').focus();
  }

  function activate(id) { active = id; selection = new Set(id ? [id] : []); }

  function addRow(instrument) {
    const row = P.newRow(instrument, project);
    project.rows.push(row);
    activate(row.id); commit(); renderRows(); showActive();
  }

  let importInto = null;
  function chooseAudio(row = null) {
    importInto = row?.id ?? null;
    $('audio-file').multiple = !row;
    $('audio-file').click();
  }

  const importAudio = guarded(async (e) => {
    const chosen = [...e.target.files], target = importInto;
    e.target.value = '';
    const added = [], problems = [];
    for (const file of chosen) {
      report(`Importing ${file.name}`);
      const id = P.newId('s');
      try { await samples.add(id, file.name, await file.arrayBuffer()); } catch (error) { console.error(error); problems.push(error.message); continue; }
      try { await samples.keep(id); } catch (error) {
        console.error(error);
        problems.push(`${file.name} works until you close this page, because the browser could not store it. Use Save project to keep it`);
      }
      const name = file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Imported sound';
      const row = project.rows.find((r) => r.id === target);
      if (row) replaceRow(row, 'sample', id, name);
      else {
        const fresh = P.newSampleRow(id, name, project);
        project.rows.push(fresh);
        activate(fresh.id); commit(); renderRows(); showActive();
      }
      added.push(name);
    }
    if (problems.length) report([added.length ? `Imported ${added.join(', ')}` : '', ...problems].filter(Boolean).join('. '), true);
    else if (added.length) report(`Imported ${added.join(', ')}`);
  });

  function duplicateRow(row) {
    const copy = { ...structuredClone(row), id: P.newId('r'), name: `${row.name} 2` };
    project.rows.splice(project.rows.indexOf(row) + 1, 0, copy);
    for (const p of project.patterns) if (p.notes[row.id]) p.notes[copy.id] = { ...p.notes[row.id] };
    activate(copy.id); commit(); renderRows(); showActive();
  }

  function deleteRow(row) {
    const index = project.rows.indexOf(row);
    project.rows.splice(index, 1);
    for (const p of project.patterns) delete p.notes[row.id];
    if (project.solo === row.id) project.solo = null;
    activate((project.rows[index] ?? project.rows[index - 1])?.id ?? null);
    commit(); renderRows(); showActive();
    report(`Deleted ${row.name} from every pattern. Undo brings it back`);
  }

  function replaceRow(row, instrument, sample, name = INSTRUMENTS[instrument]?.name) {
    if (P.isSample(row) || row.name === P.infoOf(row).name) row.name = name;
    row.instrument = instrument;
    if (sample) row.sample = sample; else delete row.sample;
    row.tweaks = {};
    activate(row.id); commit(); renderRows(); showActive();
  }

  function openMenu(items, x, y) {
    $('menu').replaceChildren(...items.map(([label, action]) => {
      const b = element('button', { textContent: label, onclick: () => { closeMenu(); action(); } });
      b.setAttribute('role', 'menuitem');
      return b;
    }));
    $('menu').hidden = false;
    const box = $('menu').getBoundingClientRect();
    $('menu').style.left = `${Math.max(4, Math.min(x, innerWidth - box.width - 4))}px`;
    $('menu').style.top = `${Math.max(4, Math.min(y, innerHeight - box.height - 4))}px`;
    $('menu').firstChild.focus();
  }
  function closeMenu() { $('menu').hidden = true; }

  function openRowMenu(row, x, y) {
    openMenu([
      ['Rename', async () => { const name = await askName('Rename row', row.name); if (name) { row.name = name; commit(); renderRows(); showActive(); } }],
      ['Replace sound', () => openMenu([['Import audio file (WAV, MP3)', () => chooseAudio(row)], ...Object.entries(INSTRUMENTS).map(([id, i]) => [i.name, () => replaceRow(row, id)])], x, y)],
      ['Duplicate', () => duplicateRow(row)],
      ['Delete', () => deleteRow(row)],
    ], x, y);
  }
  window.addEventListener('pointerdown', (e) => { if (!e.target.closest('#menu')) closeMenu(); });

  function askName(title, initial) {
    const dialog = $('name-dialog');
    $('name-title').textContent = title;
    $('name-input').value = initial;
    dialog.returnValue = '';
    dialog.showModal();
    $('name-input').select();
    // Enter submits through the first button, which is Cancel, so it is handled here.
    $('name-input').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); if ($('name-input').value.trim()) dialog.close('ok'); } };
    return new Promise((done) => { dialog.onclose = () => done(dialog.returnValue === 'ok' ? $('name-input').value.trim() : null); });
  }

  const TOOLS = {
    copy() {
      clipboard = project.rows.filter((r) => selection.has(r.id)).map((r) => ({ ...pattern().notes[r.id] }));
      report(clipboard.length ? `Copied ${clipboard.length} row${clipboard.length > 1 ? 's' : ''}` : 'Select a row first');
    },
    paste() {
      if (!clipboard?.length) return report('Copy a row first');
      let moved = 0;
      project.rows.filter((r) => selection.has(r.id)).forEach((r, i) => {
        const result = P.snap(clipboard[i % clipboard.length], P.stepTicks(pattern()));
        pattern().notes[r.id] = result.notes;
        moved += result.moved;
      });
      commit(); renderRows();
      report(moved ? `Pasted; ${moved} steps moved to fit this grid` : 'Pasted');
    },
    clear() { for (const id of selection) pattern().notes[id] = {}; commit(); renderRows(); },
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
    $('selected').textContent = row?.name ?? 'No drum selected';
    for (const id of ['reset', 'download', 'row-options', ...CONTROLS.map((c) => c.id)]) $(id).disabled = !row;
    $('row-controls').replaceChildren(...(row && phone.matches ? [['Pan', panKnob(row)], ['Volume', volumeKnob(row)], ['Mixer', mixerBox(row)]] : [])
      .map(([label, control]) => element('span', {}, control, label)));
    if (!row) return;
    const { tweak } = P.soundOf(project, row);
    // Recorded audio can be shortened, but there is nothing to lengthen it with.
    $('decay').max = P.isSample(row) ? 1 : CONTROLS.find((c) => c.id === 'decay').max;
    for (const c of CONTROLS) { $(c.id).value = tweak[c.id]; $(`${c.id}-value`).textContent = c.show(tweak[c.id]); }
    refreshPreview();
  }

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
        if (P.isSample(row) && !samples.has(row.sample)) { clearPreview('Audio file missing'); return; }
        const variation = preview?.row === row.id ? preview.variation : 0;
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
    $('info').textContent = `${P.isSample(row) ? 'Imported audio' : `Variation ${variation + 1} of ${VARIATIONS}`}, ${buffer.duration.toFixed(2)} s`;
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

  const hit = guarded(async (row) => {
    if (active !== row.id) { activate(row.id); showActive(); }
    const { variation } = await player.audition(row, auditionVelocity);
    if (active === row.id) { preview = { ...preview, row: row.id, variation }; refreshPreview(); }
  });

  function addSlider(c, onInput, onChange) {
    $('controls').append(element('label', {}, element('span', {}, c.label, element('output', { id: `${c.id}-value` })),
      element('input', { type: 'range', id: c.id, min: c.min, max: c.max, step: c.step })));
    $(c.id).oninput = (e) => onInput(Number(e.target.value));
    $(c.id).onchange = onChange;
  }

  // ---- Transport ----

  function showPlaying() {
    $('play-label').textContent = player.playing ? 'Stop' : 'Play';
    $('play').setAttribute('aria-pressed', player.playing);
  }

  let starting = false;
  const togglePlay = guarded(async () => {
    if (starting) return;
    if (player.playing) player.stop();
    else {
      starting = true;
      report('Preparing the drums');
      try { await player.play(); } finally { starting = false; }
      report('');
    }
    showPlaying();
  });

  function drawPlayhead() {
    const at = player.position(), head = $('playhead'), grid = P.gridOf(pattern()), lane = $('graph');
    const here = at?.pattern === project.current && at.index < grid.length ? at.index : null;
    head.hidden = here === null;
    if (here !== null) {
      const width = lane.offsetWidth / grid.length;
      head.style.width = `${width}px`;
      head.style.transform = `translateX(${lane.offsetLeft + here * width}px)`;
    }
    const { bar, beat, step } = positions(grid)[here ?? 0], text = `${bar}.${beat}.${step}`;
    if ($('position').textContent !== text) $('position').textContent = text;
    requestAnimationFrame(drawPlayhead);
  }

  function setBpm(value) {
    const bpm = Math.round(Number(value));
    if (!Number.isFinite(bpm) || !value) { $('bpm').value = project.bpm; return report('Enter a tempo from 40 to 240 BPM', true); }
    project.bpm = clamp(bpm, 40, 240);
    $('bpm').value = project.bpm;
    commit();
    if (project.bpm !== bpm) report('Tempo is limited to 40 to 240 BPM');
  }

  function tap() {
    const now = performance.now();
    if (taps.length && now - taps.at(-1) > 2000) taps = [];
    taps = [...taps, now].slice(-6);
    if (taps.length > 2) setBpm(60000 / ((now - taps[0]) / (taps.length - 1)));
    else report('Keep tapping in time');
  }

  function changeGrid(field, value) {
    const p = pattern();
    p[field] = value;
    let note = '';
    if (p.steps === 'triplet' && !P.allowsTriplets(p.meter)) { p.steps = '16'; note = 'Triplets are not available in this time signature, so steps are now 16th notes. '; }
    const moved = P.snapPattern(p);
    if (moved) note += `${moved} steps moved to fit the new grid. Undo restores them`;
    commit(); showSettings(); renderRows(); report(note);
  }

  // ---- Files ----

  function saveFile(parts, name, type) {
    const url = URL.createObjectURL(new Blob(parts, { type }));
    element('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    report(`Saved ${name}`);
  }
  const safe = (name) => name.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'Drum';
  const soundName = () => STYLES[project.sound]?.name ?? project.kits.find((k) => k.id === project.sound).name;
  const wavOf = (buffer) => self.encodeWav24({ left: buffer.getChannelData(0), right: buffer.getChannelData(1), sampleRate: SR });
  const patternName = () => `Pattern-${pattern().name}_${project.bpm}bpm`;

  const EXPORTS = {
    async mix() {
      const { mix } = await mixPattern();
      saveFile([self.encodeWav24(mix)], `${patternName()}.wav`, 'audio/wav');
    },
    async stems() {
      const { tracks } = await mixPattern();
      const files = tracks.map((t) => ({ name: `${patternName()}/${String(t.mixer).padStart(2, '0')}_${[...new Set([...t.rows].map((r) => safe(r.name)))].join('+').slice(0, 80)}.wav`, data: self.encodeWav24(t) }));
      saveFile(X.zip(files), `${patternName()}_tracks.zip`, 'application/zip');
    },
    async midi() {
      if (!P.events(project, pattern()).length) throw new Error('this pattern has no audible steps');
      saveFile([X.midi(project, pattern())], `${patternName()}.mid`, 'audio/midi');
    },
    async kit() {
      const layers = Number($('kit-layers').value), variations = Number($('kit-variations').value);
      const rows = $('kit-which').value === 'rack' ? project.rows
        : Object.keys(INSTRUMENTS).map((id) => ({ instrument: id, name: INSTRUMENTS[id].name, tweaks: {} }));
      if (!rows.length) throw new Error('there are no rows to export');
      const folder = `${safe(soundName())}-kit`, used = new Set(), jobs = [];
      for (const row of rows) {
        let name = safe(row.name), n = 2;
        while (used.has(name.toLowerCase())) name = `${safe(row.name)}-${n++}`;
        used.add(name.toLowerCase());
        const takes = P.isSample(row) ? 1 : variations;
        for (let l = 1; l <= layers; l++) for (let v = 0; v < takes; v++) {
          jobs.push({ name: `${folder}/${name}${layers > 1 ? `_v${l}` : ''}${takes > 1 ? `_rr${v + 1}` : ''}.wav`, spec: player.spec(row, l / layers, v) });
        }
      }
      let done = 0;
      const files = await Promise.all(jobs.map(async ({ name, spec }) => {
        const data = wavOf(await sounds.render(spec));
        report(`Rendered ${++done} of ${jobs.length} sounds`);
        return { name, data };
      }));
      saveFile(X.zip(files), `${folder}.zip`, 'application/zip');
    },
  };

  async function mixPattern() {
    report('Rendering the pattern');
    const hits = await player.patternHits();
    if (!hits.length) throw new Error('this pattern has no audible steps');
    return X.mixdown(hits, P.patternTicks(pattern()) * P.secondsPerTick(project), $('loop').checked);
  }

  const openFile = guarded(async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw new Error(`${file.name} is not a drum project file`); }
    const { audio = {}, ...next } = P.validate(data);
    const ids = P.samplesIn(next);
    await samples.unpack(audio);
    if ([...ids].some((id) => !samples.has(id))) throw new Error(`${file.name} does not contain all of its imported audio`);
    let unsaved = '';
    try { for (const id of ids) await samples.keep(id); } catch (error) {
      console.error(error);
      unsaved = '. The browser could not store its imported audio, so keep the project file';
    }
    adopt(next);
    report(`Opened ${file.name}. Undo returns to your previous project${unsaved}`, Boolean(unsaved));
  });

  function restore() {
    let text = null;
    try {
      text = localStorage.getItem(STORAGE);
      if (text) return { next: P.validate(JSON.parse(text)) };
    } catch (error) {
      console.error(error);
      if (text) localStorage.setItem(`${STORAGE}-unreadable`, text);
      return { next: P.newProject(), problem: `Your last project could not be loaded, so this is a new one: ${error.message}` };
    }
    return { next: P.newProject() };
  }

  // ---- Wiring ----

  const options = (select, entries) => select.append(...entries.map(([value, textContent]) => element('option', { value, textContent })));
  options($('meter'), Object.keys(P.METERS).map((m) => [m, m]));
  options($('steps'), Object.entries(P.STEPS).map(([id, s]) => [id, s.name]));
  options($('starter'), [['', 'Add starter beat'], ...P.STARTERS.map((s, i) => [i, s.name])]);
  options($('add'), [['', 'Add instrument'], ['import', 'Import audio file (WAV, MP3)'], ...Object.entries(INSTRUMENTS).map(([id, i]) => [id, i.name])]);

  addSlider({ id: 'velocity', label: 'Preview velocity', min: 1, max: 127, step: 1 }, (v) => { auditionVelocity = v; $('velocity-value').textContent = v; refreshPreview(); }, null);
  $('velocity').value = $('velocity-value').textContent = auditionVelocity;
  for (const c of CONTROLS) addSlider(c, (v) => {
    const row = activeRow(), { tweak } = P.soundOf(project, row);
    row.tweaks[P.tweakKey(project, row)] = { ...tweak, [c.id]: v };
    $(`${c.id}-value`).textContent = c.show(v);
    refreshPreview();
  }, commit);

  $('play').onclick = togglePlay;
  $('tap').onclick = tap;
  $('bpm').onchange = (e) => setBpm(e.target.value);
  $('meter').onchange = (e) => changeGrid('meter', e.target.value);
  $('bars').onchange = (e) => changeGrid('bars', Number(e.target.value));
  $('steps').onchange = (e) => changeGrid('steps', e.target.value);
  for (const id of ['swing', 'humanize']) {
    $(id).oninput = (e) => { project[id] = Number(e.target.value); report(`${id === 'swing' ? 'Swing' : 'Humanize'}: ${e.target.value}%`); };
    $(id).onchange = commit;
  }
  $('metronome').onclick = () => { project.metronome = !project.metronome; commit(); showSettings(); };
  $('undo').onclick = undo;
  $('redo').onclick = redo;

  function addPattern(from) {
    const p = P.newPattern(project, from);
    project.patterns.push(p);
    project.current = p.id;
    commit(); renderAll();
  }
  $('pattern-new').onclick = () => { const { meter, steps, bars } = pattern(); addPattern({ meter, steps, bars }); };
  $('pattern-copy').onclick = () => addPattern(pattern());
  $('pattern-delete').onclick = () => {
    const gone = pattern(), index = project.patterns.indexOf(gone);
    project.patterns.splice(index, 1);
    project.current = (project.patterns[index] ?? project.patterns[index - 1]).id;
    commit(); renderAll();
    report(`Deleted pattern ${gone.name}. Undo brings it back`);
  };
  $('starter').onchange = (e) => {
    const starter = P.STARTERS[e.target.value];
    e.target.value = '';
    const added = P.addStarter(project, starter);
    commit(); renderAll();
    report(`${starter.name} added as pattern ${added.name}`);
  };
  $('add').onchange = (e) => { const id = e.target.value; e.target.value = ''; if (id === 'import') chooseAudio(); else addRow(id); };
  $('audio-file').onchange = importAudio;
  $('fill').onchange = (e) => { const every = Number(e.target.value); e.target.value = ''; fill(every); };
  document.querySelectorAll('[data-tool]').forEach((b) => { b.onclick = TOOLS[b.dataset.tool]; });

  $('save-sound').onclick = guarded(async () => {
    const name = await askName('Name your version of this sound', `My ${soundName()}`);
    if (!name) return;
    const tweaks = {}, base = project.kits.find((k) => k.id === project.sound);
    Object.assign(tweaks, structuredClone(base?.tweaks ?? {}));
    const id = P.newId('k');
    const own = project.rows.filter((r) => !P.isSample(r) && r.tweaks[project.sound]);
    for (const row of [...own].reverse()) tweaks[row.instrument] = { ...row.tweaks[project.sound] };
    for (const row of own) row.tweaks[id] = { ...row.tweaks[project.sound] };
    project.kits.push({ id, name, base: base?.base ?? project.sound, tweaks });
    project.sound = id;
    commit(); renderSounds(); showActive();
    report(`Saved ${name} with this project`);
  });
  $('delete-sound').onclick = () => {
    const kit = project.kits.find((k) => k.id === project.sound);
    project.kits.splice(project.kits.indexOf(kit), 1);
    for (const row of project.rows) delete row.tweaks[kit.id];
    project.sound = kit.base;
    commit(); renderSounds(); showActive();
    report(`Deleted ${kit.name}. Undo brings it back`);
  };
  $('reset').onclick = () => { const row = activeRow(); delete row.tweaks[P.tweakKey(project, row)]; commit(); showActive(); };
  $('download').onclick = guarded(async () => {
    const row = activeRow(), variation = preview?.row === row.id ? preview.variation : 0;
    const buffer = await sounds.render({ ...player.spec(row, 1, variation), velocity: auditionVelocity / 127 }, true);
    saveFile([wavOf(buffer)], P.isSample(row) ? `${safe(row.name)}_v${auditionVelocity}.wav` : `${safe(row.name)}_${safe(soundName())}_v${auditionVelocity}_rr${variation + 1}.wav`, 'audio/wav');
  });

  $('new').onclick = () => { adopt(P.newProject(project.kits)); report('Started a new project. Undo returns to the previous one'); };
  $('save').onclick = guarded(async () => saveFile([JSON.stringify({ ...project, audio: samples.pack(P.samplesIn(project)) }, null, 1)], 'drum-project.json', 'application/json'));
  $('open').onclick = () => $('file').click();
  $('file').onchange = openFile;
  $('export').onclick = () => { $('export-pattern').textContent = pattern().name; report(''); $('export-dialog').showModal(); };
  $('export-close').onclick = () => $('export-dialog').close();
  document.querySelectorAll('[data-export]').forEach((b) => {
    b.onclick = guarded(async () => {
      const all = document.querySelectorAll('[data-export]');
      all.forEach((x) => { x.disabled = true; });
      try { await EXPORTS[b.dataset.export](); } finally { all.forEach((x) => { x.disabled = false; }); }
    });
  });

  $('row-options').onclick = (e) => { const b = e.currentTarget.getBoundingClientRect(); openRowMenu(activeRow(), b.left, b.bottom + 4); };

  function fitFolds() { document.querySelectorAll('.fold').forEach((f) => { f.open = !phone.matches; }); }
  phone.addEventListener('change', () => { fitFolds(); renderRows(); showActive(); });
  fitFolds();

  const typing = (el) => el.matches('input:not([type=range]):not([type=checkbox]), select, textarea');
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
    if (typing(e.target) || document.querySelector('dialog[open]')) return;
    const key = e.key.toLowerCase();
    if (e.metaKey || e.ctrlKey) {
      const action = { z: e.shiftKey ? redo : undo, y: redo, c: TOOLS.copy, v: TOOLS.paste }[key];
      if (action) { e.preventDefault(); action(); }
      return;
    }
    if (e.altKey || e.repeat) return;
    if (e.key === ' ') { e.preventDefault(); togglePlay(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { TOOLS.clear(); return; }
    const row = AUDITION_KEYS.includes(key) && project.rows[AUDITION_KEYS.indexOf(key)];
    if (row) hit(row);
  });
  // Browsers press the focused button when Space is released; here Space only starts and stops.
  window.addEventListener('keyup', (e) => { if (e.key === ' ' && !typing(e.target) && !document.querySelector('dialog[open]')) e.preventDefault(); });
  window.addEventListener('resize', drawWave);

  guarded(async () => {
    const { next, problem } = restore();
    let trouble = problem;
    try {
      const missing = await samples.load(P.samplesIn(next));
      const names = next.rows.filter((r) => missing.includes(r.sample)).map((r) => r.name);
      if (names.length) trouble = `The browser no longer has the audio of ${names.join(', ')}. Use Row options, Replace sound, or open a saved project`;
      if (!problem) await samples.tidy(P.samplesIn(next));
    } catch (error) {
      console.error(error);
      if (P.samplesIn(next).size) trouble = `Your imported audio could not be loaded: ${error.message}`;
    }
    adopt(next, { remember: false });
    if (trouble) report(trouble, true);
    requestAnimationFrame(drawPlayhead);
  })();
})();
