(function () {
  'use strict';

  const { STYLES, INSTRUMENTS, NEUTRAL, SR } = self.DrumEngine;
  const P = self.DrumProject, X = self.DrumExport;
  const { t, locale } = self.DrumText;
  const { BEATS } = self.DrumBeats;
  const { createSounds, layerOf, VARIATIONS } = self.DrumSounds;
  const $ = (id) => document.getElementById(id);
  const STORAGE = 'rock-drum-project', PREFERENCES = 'broccoloops-preferences';
  const phone = matchMedia('(max-width: 760px)');
  const percent = (v) => `${Math.round(v * 100)}%`;
  const signed = (v) => `${v > 0 ? '+' : ''}${v.toLocaleString(locale)}`;
  const seconds = (v) => `${v.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} s`;
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  const CONTROLS = [
    { id: 'tune', label: 'Tuning', min: -7, max: 7, step: 0.5, show: (v) => t('{n} semitones', { n: signed(v) }), hint: 'makes the sound higher or lower' },
    { id: 'decay', label: 'Decay', min: 0.4, max: 2.5, step: 0.05, show: percent, hint: 'how long the sound rings. Short is tight, long is big' },
    { id: 'attack', label: 'Attack', min: 0, max: 2, step: 0.05, show: percent, hint: 'how hard the very start of the hit clicks' },
    { id: 'brightness', label: 'Brightness', min: -1.5, max: 1, step: 0.1, show: signed, hint: 'makes the sound duller or brighter' },
    { id: 'room', label: 'Room', min: 0, max: 4, step: 0.1, show: percent, hint: 'how much room you hear around the sound' },
  ];

  let project, savedState, active, clipboard = null, preview = null, auditionVelocity = 110;
  let selection = new Set(), past = [], future = [], taps = [], tapped = null, savedContent = '', painting = null;
  // The mixer opens in the space below the timeline; the grid already shows the selected row's channel.
  const mixerOpen = { beat: false, melody: false, song: !matchMedia('(max-width: 760px)').matches };
  let tab = 'beat', scope = 'pattern', songView, loopView, mixerView, soundBox, recorder;
  const SCOPES = { beat: 'pattern', melody: 'jam', song: 'song' };

  const pattern = () => project.patterns.find((p) => p.id === project.current);
  const nameOf = (row) => (P.isSample(row) || row.chords ? row.name : t(row.name));
  const activeRow = () => project.rows.find((r) => r.id === active);
  const notesOf = (id) => (pattern().notes[id] ??= {});

  const SAVE_SOUND = ' save', DELETE_SOUND = ' delete';
  // unsaved: why the browser does not keep the project at the moment. It joins every other message, or one about success would hide it.
  let fading = null, standing = '', unsaved = '';
  // An open window covers the page, so each has a line of its own.
  const STATUS_LINES = ['status', 'export-status', 'library-status', 'mic-status', 'projects-hint'];
  const restingText = (id) => ({ status: standing, 'projects-hint': t('Saved in this browser only. Use Save as file for a backup') })[id] ?? '';
  function report(message, isError = false) {
    if (unsaved && message !== unsaved) { message = [message, unsaved].filter(Boolean).join('. '); isError = true; }
    for (const id of STATUS_LINES) {
      $(id).textContent = message || restingText(id);
      $(id).classList.toggle('error', isError);
    }
    clearTimeout(fading);
    // The status covers the hint line, so good news makes room again. Errors stay until the next action.
    if (message && !isError) fading = setTimeout(() => { for (const id of STATUS_LINES) if (id !== 'export-status') $(id).textContent = restingText(id); }, 6000);
  }
  // Shows a message that stays, and comes back after others, until it is replaced or cleared.
  function hold(message) { standing = message; if (message) report(message); }

  function fail(error) { console.error(error); report(problemOf(error), true); }
  const problemOf = (error) => (error.plain ? error.message : t("That didn't work: {problem}", { problem: t(error.message) }));
  const guarded = (action) => async (...args) => { try { return await action(...args); } catch (error) { fail(error); } };

  // Settings of this browser, not of the project. stars: ready-made beats and loops marked as favorites. mic: the chosen microphone. boost: its volume in decibels. shift: milliseconds by which recordings are moved earlier. panes: widths of panels that are not standard.
  const preferences = { countIn: true, overwrite: true, snap: true, music: true, mic: { id: '', label: '' }, boost: 0, shift: 0, stars: [], panes: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFERENCES)) ?? {};
    for (const [key, ok] of Object.entries({ countIn: (v) => typeof v === 'boolean', overwrite: (v) => typeof v === 'boolean', snap: (v) => typeof v === 'boolean', music: (v) => typeof v === 'boolean', mic: (v) => typeof v?.id === 'string' && typeof v.label === 'string', panes: self.DrumPanes.valid, boost: (v) => v >= -12 && v <= 24, shift: (v) => Math.abs(v) <= 1000, stars: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string') })) {
      if (key in saved) { if (ok(saved[key])) preferences[key] = saved[key]; else console.error(`Ignored the stored setting ${key}`, saved[key]); }
    }
  } catch (error) { console.error(error); }
  function savePreferences() {
    try { localStorage.setItem(PREFERENCES, JSON.stringify(preferences)); } catch (error) { fail(new Error(t('the browser could not store this setting ({problem})', { problem: error.message }))); }
  }

  const sounds = createSounds();
  const samples = self.createDrumSamples(sounds);
  const loops = self.createLoops({ getProject: () => project, onReady: () => player.refreshLoops(), onError: (error) => fail(error) });
  const hasAudio = (row) => !P.isSample(row) || samples.has(row.sample);
  const missing = (row, clip, loop) => report(loop ? t('Still preparing {name}; it joins in a moment', { name: loop.name }) : !row ? t('An audio file on the timeline is missing')
      : P.isSample(row) && !samples.has(row.sample) ? t('The audio file of {name} is missing. Use Options, Replace sound', { name: row.name })
        : t('Still preparing {name}; it joins in a moment', { name: nameOf(row) }));
  const player = self.createDrumPlayer({
    sounds, samples, loops, getProject: () => project, getPattern: pattern, hasAudio, onMissing: missing,
    onError: (error) => { showPlaying(); fail(error); },
    onEnd: () => showPlaying(),
    onBegin: () => recorder.firstBeat(),
    onBroken: (error) => {
      if (recorder.active) { console.error(error); recorder.finish(problemOf(error), true); return; }
      player.stop(); showPlaying(); fail(error);
    },
    onInterrupted: () => { if (recorder.active) recorder.finish(t('The sound was interrupted, so recording stopped'), true); },
  });

  // ---- Project state ----

  function store() {
    projects.show();
    try {
      localStorage.setItem(STORAGE, savedState);
      if (unsaved) { unsaved = ''; report(''); }
    } catch (error) {
      console.error(error);
      unsaved = t("That didn't work: {problem}", { problem: t('the browser could not keep your changes ({problem}). Use Save as file', { problem: error.message }) });
      report(unsaved, true);
    }
  }

  function prepare() {
    player.sync();
    player.warm('pattern').catch(fail);
    if (project.loops.length) player.warm('jam').catch(fail);
    if (project.song.clips.length) player.warm('song').catch(fail);
    loops.tidy();
  }

  // Returns whether there is a new step to undo. What is only selected or listened to is stored, but it is none.
  function commit() {
    const state = JSON.stringify(project);
    if (state === savedState) return false;
    report('');
    const content = P.contentOf(project), changed = content !== savedContent;
    if (changed) {
      past.push(savedState);
      if (past.length > 200) past.shift();
      future = [];
    }
    savedState = state;
    savedContent = content;
    store();
    showHistory();
    prepare();
    mixerView.sync();
    soundBox.refresh();
    return changed;
  }

  function adopt(next, { remember = true } = {}) {
    recorder.finish();
    // Its entries would change the project that is replaced here.
    closeMenu();
    loopView.closePicker();
    if (remember && savedState) { past.push(savedState); future = []; }
    project = next;
    savedState = JSON.stringify(project);
    savedContent = P.contentOf(project);
    store();
    if (!activeRow()) active = project.rows[0]?.id ?? null;
    selection = new Set([...selection].filter((id) => project.rows.some((r) => r.id === id)));
    if (!selection.size && active) selection.add(active);
    renderAll();
    prepare();
  }

  // The project continues as a saved copy. The steps to undo belong to it from now on, or undoing would lead back to the original.
  function become(id) {
    const rename = (state) => state.replaceAll(`"id":"${project.id}"`, `"id":"${id}"`);
    past = past.map(rename); future = future.map(rename); savedState = rename(savedState);
    project.id = id;
    store();
  }

  const CONTENT = { beat: (p) => [p.patterns, p.rows], melody: (p) => p.loops.map(({ along, ...l }) => l), song: (p) => p.song };
  function travel(from, to, done, doneIn) {
    settleTempo();
    if (!from.length) return;
    const before = project;
    to.push(savedState);
    adopt(JSON.parse(from.pop()), { remember: false });
    const places = Object.keys(CONTENT).filter((k) => JSON.stringify(CONTENT[k](before)) !== JSON.stringify(CONTENT[k](project)));
    report(places.length && !places.includes(tab) ? t(doneIn, { place: t({ beat: 'Beat', melody: 'Melody', song: 'Song' }[places[0]]) }) : t(done));
  }
  const undo = () => travel(past, future, 'Undone', 'Undone in {place}'), redo = () => travel(future, past, 'Done again', 'Done again in {place}');

  function showHistory() { $('undo').disabled = recorder.active || !past.length; $('redo').disabled = recorder.active || !future.length; recorder.show(); }

  // ---- Rendering ----

  function element(tag, props = {}, ...children) {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...children);
    return el;
  }

  // Redraws a place without losing the keyboard focus in it.
  function keepFocus(place, draw) {
    const controls = () => [...place.querySelectorAll('button, input, select, .knob')], before = controls(), at = before.indexOf(document.activeElement);
    draw();
    if (at >= 0 && controls().length === before.length) controls()[at].focus({ preventScroll: true });
  }

  // For what takes the focused button away. Without a place on the page, the arrow keys would do nothing.
  function refocus(el) { if (document.activeElement === document.body) el?.focus({ preventScroll: true }); }

  function renderAll() { showSettings(); renderSounds(); showHistory(); renderTab(); }

  function renderTab() {
    if (tab === 'song') songView.render();
    else if (tab === 'melody') loopView.render();
    else { renderPatterns(); renderRows(); showActive(); }
    $('mixer-view').hidden = !mixerOpen[tab];
    document.body.classList.toggle('mixing', mixerOpen[tab]);
    $('mixer-toggle').setAttribute('aria-pressed', mixerOpen[tab]);
    mixerView.render();
    // The open mixer takes room from the notes.
    if (tab === 'melody') loopView.renderRoll();
    showPlaying();
  }

  // While recording, another workspace first ends the take and keeps it. While playing, playback moves on to what the other workspace plays.
  async function openTab(next) {
    if (recorder.active) {
      if (next === tab) return;
      await recorder.finish();
    }
    closeMenu();
    loopView.releaseAll(performance.now());
    loopView.closePicker();
    const moves = next !== tab && (player.playing || starting);
    if (moves) { starting = null; player.stop(); report(''); }
    if (next !== tab) window.scrollTo(0, 0);
    tab = next;
    scope = SCOPES[tab];
    document.body.dataset.tab = tab;
    // One sound list for both workspaces, because the sound applies to the whole project.
    (tab === 'song' ? document.querySelector('.song .toolbar') : $('sound-anchor')).append($('sound-field'));
    document.querySelectorAll('[data-tab-button]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tabButton === tab));
    showSettings(); renderTab(); showHint(); recorder.show();
    if (!moves) return;
    showPlaying();
    if (scope === 'pattern' || (scope === 'jam' ? project.loops.length : project.song.clips.length)) startPlaying();
  }

  function toggleMixer() {
    mixerOpen[tab] = !mixerOpen[tab];
    renderTab();
    if (mixerOpen[tab]) $('mixer-view').scrollIntoView({ block: 'nearest' });
    else if (tab === 'beat') drawWave();
  }

  const meterOf = (where) => (where === 'song' ? project.song : where === 'melody' ? loopView.current() ?? pattern() : pattern()).meter;

  function showSettings() {
    const p = pattern();
    $('bpm').value = project.bpm;
    $('swing').value = project.swing;
    $('humanize').value = project.humanize;
    $('metronome').setAttribute('aria-pressed', project.metronome);
    $('meter').value = meterOf(tab);
    $('bars').value = p.bars;
    $('steps').value = p.steps;
    $('steps').querySelector('[value=triplet]').disabled = !P.allowsTriplets(p.meter);
    $('swing').disabled = p.steps === 'triplet';
  }

  function renderSounds() {
    const options = (list) => list.map(([id, name]) => element('option', { value: id, textContent: name }));
    const group = (label, list) => { const g = element('optgroup', { label }); g.append(...options(list)); return g; };
    const own = project.kits.some((k) => k.id === project.sound);
    $('sound').replaceChildren(
      ...options(Object.entries(STYLES).map(([id, s]) => [id, s.name])),
      ...(project.kits.length ? [group(t('My sounds'), project.kits.map((k) => [k.id, k.name]))] : []),
      group(t('Manage'), [[SAVE_SOUND, t('Save as my sound')], ...(own ? [[DELETE_SOUND, t('Delete my sound')]] : [])]));
    $('sound').value = project.sound;
  }

  async function renamePattern(p) {
    const name = await askName(t('Rename pattern'), p.name);
    if (name) { p.name = name; commit(); renderAll(); }
  }

  function openPatternMenu(x, y) {
    const p = pattern();
    openMenu([[t('Rename'), () => renamePattern(p)], [t('Duplicate'), () => addPattern(p)], [t('Add to song'), () => songView.append(p)], [t('Save to favorites'), () => saveBeat(p)],
      ...(project.patterns.length > 1 ? [null, [t('Delete'), deletePattern]] : [])], x, y);
  }

  function renderPatterns() {
    const focused = $('patterns').contains(document.activeElement);
    keepFocus($('patterns'), () => $('patterns').replaceChildren(...project.patterns.map((p) => {
      const b = element('button', { className: 'source', textContent: p.name, title: t('{name}. Double-click to rename, right-click for options', { name: p.name }) });
      const open = () => { project.current = p.id; commit(); renderAll(); $('patterns').querySelector('[aria-pressed=true]').focus(); };
      // The first click redraws the buttons, so a dblclick event would never reach this one.
      b.onclick = (e) => { if (e.detail === 2) renamePattern(p); else open(); };
      b.oncontextmenu = (e) => { e.preventDefault(); open(); openPatternMenu(e.clientX, e.clientY); };
      b.setAttribute('aria-pressed', p.id === project.current);
      if (p.id !== project.current) return b;
      const more = element('button', { className: 'more', textContent: '⋯', title: t('Rename, duplicate or delete this pattern'), onclick: () => openBelow(more, openPatternMenu) });
      more.setAttribute('aria-label', t('Pattern options'));
      more.setAttribute('aria-haspopup', 'menu');
      return element('div', { className: 'source-row' }, b, more);
    })));
    // Copying or deleting a pattern takes the focused button away.
    if (focused && !$('patterns').contains(document.activeElement)) $('patterns').querySelector('[aria-pressed=true]').focus();
  }

  // What a control does, for the line at the bottom. Its tooltip only shows the value and how to change it.
  function explain(el, label, hint) { el.dataset.hint = `${label}: ${hint}`; }

  // How close, as a share of the whole range, a dragged control has to come to its default to land on it. Arrow keys still reach every value.
  const SNAP = 0.03;

  // Marks the default of a slider, which can change with the selected sound.
  function setHome(input, value) {
    input.dataset.home = value;
    input.parentElement.style.setProperty('--home', (value - input.min) / (input.max - input.min));
  }

  // How much slower a control moves while Shift is held.
  const FINE = 0.2;

  // Everything the wheel can turn, and the one the current scroll gesture began on. Empty when it began elsewhere, so scrolling a panel past a knob leaves the knob alone.
  const turnable = new WeakSet();
  let turning = null, lastWheel = { timeStamp: -Infinity };

  // Passive, because a blocking listener here would slow down all scrolling.
  window.addEventListener('wheel', (e) => {
    const under = e.composedPath().find((node) => turnable.has(node) && !node.disabled) ?? null;
    // A trackpad keeps sending events while it glides to a stop, so only a pause ends a gesture.
    // The notches of a slowly turned wheel lie further apart. While the pointer rests, they still scroll the panel they began on.
    const resting = !turning && e.clientX === lastWheel.clientX && e.clientY === lastWheel.clientY;
    if (e.timeStamp - lastWheel.timeStamp > (resting ? 1000 : 200)) {
      const sideways = !e.shiftKey && Math.abs(e.deltaX) > Math.abs(e.deltaY);
      // An event that cannot be cancelled belongs to a scroll the browser is still carrying out.
      turning = e.cancelable && !e.ctrlKey && !e.metaKey && !sideways ? under : null;
    } else if (turning && !turning.isConnected && under) turning = under; // Redrawn in the middle of the gesture.
    lastWheel = e;
  }, { capture: true, passive: true });

  // Lets the mouse wheel turn a control the pointer is over, if the scroll gesture began there.
  // share: one step of the control as a share of its range. read, write: its position from 0 to 1. done: the wheel has come to rest.
  function wheelTurns(el, { share, read, write, done }) {
    let turn = null, rest = null;
    turnable.add(el);
    el.addEventListener('wheel', (e) => {
      if (!turning || el.disabled || !e.cancelable || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (turning !== el) return;
      // With Shift, some systems scroll sideways instead.
      const moved = (e.deltaY || (e.shiftKey ? e.deltaX : 0)) * (e.deltaMode ? 33 : 1);
      turn = clamp((turn ?? read()) - moved / 100 * Math.max(0.05, share) * (e.shiftKey ? FINE : 1), 0, 1);
      write(turn);
      clearTimeout(rest);
      rest = setTimeout(() => { turn = null; done(); }, 250);
    }, { passive: false });
  }

  // Puts the slider into a box that shows its default. To be called before the slider gets its own listeners, so they read the value it landed on.
  function homing(input, snap = SNAP) {
    const box = element('div', { className: 'homing' });
    let held = false;
    input.replaceWith(box);
    box.append(input);
    input.addEventListener('pointerdown', () => {
      held = true;
      for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { held = false; }, { once: true });
    });
    input.addEventListener('input', () => { if (held && Math.abs(input.value - input.dataset.home) <= snap * (input.max - input.min)) input.value = input.dataset.home; });
    const reset = () => {
      if (input.disabled) return;
      input.value = input.dataset.home;
      for (const type of ['input', 'change']) input.dispatchEvent(new Event(type));
    };
    input.addEventListener('dblclick', reset);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); reset(); } });
    const range = input.max - input.min;
    wheelTurns(input, {
      share: input.step / range,
      read: () => (input.value - input.min) / range,
      write: (turn) => { input.value = Number(input.min) + turn * range; input.dispatchEvent(new Event('input')); },
      done: () => input.dispatchEvent(new Event('change')),
    });
    return box;
  }

  function knob(target, field, label, { min, max, neutral, show, owner, hint, log = false, step = 0.01 }) {
    const el = element('div', { className: 'knob', tabIndex: 0 }, element('i'));
    explain(el, label, hint);
    el.setAttribute('role', 'slider');
    const toTurn = (v) => (log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min));
    const fromTurn = (x) => (log ? min * (max / min) ** x : min + x * (max - min));
    const home = toTurn(neutral), grain = Math.round(1 / step);
    el.style.setProperty('--home', `${home * 270 - 135}deg`);
    // The lit ring starts at the left, or in the middle for settings that go both ways.
    const start = min < 0 ? toTurn(0) : 0;
    const set = (value) => { target[field] = Math.round(clamp(value, min, max) * grain) / grain; draw(); player.sync(); };
    const draw = () => {
      const v = target[field], text = `${label}: ${show(v)}`;
      el.style.setProperty('--turn', `${toTurn(v) * 270 - 135}deg`);
      el.style.setProperty('--from', `${Math.min(start, toTurn(v)) * 270 - 135}deg`);
      el.style.setProperty('--lit', `${Math.abs(toTurn(v) - start) * 270}deg`);
      el.classList.toggle('home', v === neutral);
      el.title = `${text}. ${t('Drag up or down, double-click to reset')}`;
      for (const [k, x] of Object.entries({ label: `${owner}, ${label}`, valuemin: min, valuemax: max, valuenow: v, valuetext: show(v) })) el.setAttribute(`aria-${k}`, x);
      return text;
    };
    draw();
    let shown = target[field];
    // commit() clears the footer, so the new value is shown again afterwards.
    const finish = () => { commit(); if (target[field] !== shown) report(`${owner}, ${draw()}`); shown = target[field]; };
    el.onpointerdown = (e) => {
      if (e.button !== 0) return;
      let y = e.clientY, turn = toTurn(target[field]);
      el.setPointerCapture(e.pointerId);
      el.onpointermove = (m) => { 
        turn = clamp(turn + (y - m.clientY) / 150 * (m.shiftKey ? FINE : 1), 0, 1);
        y = m.clientY;
        set(!m.shiftKey && Math.abs(turn - home) <= SNAP ? neutral : fromTurn(turn));
        report(`${owner}, ${draw()}`);
      };
    };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; finish(); };
    el.ondblclick = () => { set(neutral); finish(); };
    el.onkeydown = (e) => {
      const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      // Settings with few values are counted through one by one.
      const turned = by && ((max - min) / step <= 48 ? target[field] + by * step : fromTurn(clamp(toTurn(target[field]) + by / 30 * (e.shiftKey ? FINE : 1), 0, 1)));
      const next = by ? (Math.abs(turned - target[field]) < step ? target[field] + by * step : turned) : { Home: fromTurn(0), End: fromTurn(1), Enter: neutral }[e.key];
      // Home would also move the start of the song.
      if (next !== undefined) { e.preventDefault(); e.stopPropagation(); set(next); finish(); }
    };
    wheelTurns(el, { share: step / (max - min), read: () => toTurn(target[field]), write: (turn) => { set(fromTurn(turn)); report(`${owner}, ${draw()}`); }, done: finish });
    return el;
  }

  const showPan = (v) => (v ? t(v < 0 ? '{n}% left' : '{n}% right', { n: Math.round(Math.abs(v) * 100) }) : t('center'));
  const panKnob = (row) => knob(row, 'pan', t('Pan'), { min: -1, max: 1, neutral: 0, show: showPan, owner: nameOf(row), hint: t('moves the sound to the left or right speaker') });
  const volumeKnob = (row) => knob(row, 'volume', t('Volume'), { min: 0, max: 1.5, neutral: 1, show: percent, owner: nameOf(row), hint: row.notes ? t('how loud this loop is compared to the rest') : t('how loud this sound is compared to the others') });

  // after: redraws what shows the channel, which commit() leaves alone while it has the keyboard focus.
  function mixerBox(target, owner, hint = t('Mixer number: everything with the same number shares one mixer channel'), after = () => {}) {
    const input = element('input', { type: 'number', className: 'mixer-number', min: 1, max: 99, value: target.mixer });
    input.setAttribute('aria-label', t('{name} mixer number', { name: owner }));
    const set = (v) => {
      target.mixer = clamp(Math.round(Number(v)) || target.mixer, 1, 99);
      input.value = target.mixer;
      if (!commit()) return;
      after();
      const names = mixerView.othersOn(target);
      if (names) report(t('Mixer {n} is shared with {names}, including its effects', { n: target.mixer, names }));
    };
    input.onchange = () => set(input.value);
    const arrow = (text, by, label) => {
      const b = element('button', { textContent: text, tabIndex: -1, onclick: () => set(target.mixer + by) });
      b.setAttribute('aria-label', label);
      return b;
    };
    const box = element('div', { className: 'mixer' }, input, element('div', {}, arrow('▴', 1, t('Next mixer number')), arrow('▾', -1, t('Previous mixer number'))));
    box.dataset.hint = hint;
    return box;
  }

  // For beat rows and song tracks. The light of a sound that solo silences switches solo off.
  const toggleMute = (place, item) => { if (place.solo) { place.solo = null; item.muted = false; } else item.muted = !item.muted; };
  const toggleSolo = (place, item) => { place.solo = place.solo === item.id ? null : item.id; };
  const listenEntries = (place, item, done) => [[t('Mute'), () => { place.solo = null; item.muted = !item.muted; done(); }, Boolean(item.muted)], [t('Solo'), () => { toggleSolo(place, item); done(); }, place.solo === item.id]];

  function renderRows() {
    const grid = P.gridOf(pattern());
    $('sheet').style.setProperty('--steps', grid.length);
    renderRuler(grid);
    keepFocus($('rows'), () => $('rows').replaceChildren(...project.rows.map((row, index) => {
      const led = element('button', { className: 'led', title: t('Click: mute. Right-click: solo') });
      led.setAttribute('aria-label', t(project.solo === row.id ? '{name}, solo' : '{name} on', { name: nameOf(row) }));
      led.classList.toggle('solo', project.solo === row.id);
      led.setAttribute('aria-pressed', P.audible(project, row));
      led.onclick = () => { toggleMute(project, row); commit(); renderRows(); };
      led.oncontextmenu = (e) => { e.preventDefault(); toggleSolo(project, row); commit(); renderRows(); };

      const key = P.ROW_KEYS[index];
      const name = element('button', { className: 'name', textContent: nameOf(row), title: nameOf(row) });
      name.dataset.hint = t('Click to hear it, drag to move it, right-click for options');
      if (key) name.append(element('kbd', { textContent: key.toUpperCase() }));
      name.oncontextmenu = (e) => { e.preventDefault(); openRowMenu(row, e.clientX, e.clientY); };
      name.onpointerdown = (e) => startRowDrag(e, row, name);
      name.onclick = (e) => { if (e.detail === 0) strike(row, e); };
      name.onkeydown = (e) => {
        if (!recorder.active && e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); moveRow(row, index + (e.key === 'ArrowUp' ? -1 : 1)); }
      };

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
      const name = el.querySelector('.name'), pick = el.querySelector('.pick'), index = project.rows.findIndex((r) => r.id === el.dataset.row);
      name.classList.toggle('active', el.dataset.row === active);
      name.title = rowTitle(project.rows[index], index);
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

  // Whether this press is the second of a double-click. The browser only says so after both have already changed something.
  function pressedTwice(area) {
    let last = null;
    area.addEventListener('pointerdown', (e) => {
      const twice = Boolean(last) && e.timeStamp - last.timeStamp < 400 && Math.hypot(e.clientX - last.clientX, e.clientY - last.clientY) < 8;
      last = twice ? null : e;
      area.dataset.twice = twice;
    }, true);
    return () => area.dataset.twice === 'true';
  }
  // The velocity at a height from 0 to 1. Close to the default it lands on it, unless Shift is held.
  function levelAt(height, e, normal) {
    const v = clamp(Math.round(height * 127), 1, 127);
    return !e.shiftKey && Math.abs(v - normal) <= SNAP * 127 ? normal : v;
  }

  const graphTwice = pressedTwice($('graph'));
  function dragLevel(e) {
    const row = activeRow(), box = $('graph').getBoundingClientRect(), grid = P.gridOf(pattern());
    const index = Math.floor(((e.clientX - box.left) / box.width) * grid.length);
    const cell = grid[index];
    if (!row || !cell || !pattern().notes[row.id]?.[cell.tick]) return;
    const top = parseFloat(getComputedStyle($('graph')).paddingTop), v = graphTwice() ? P.DEFAULT_VELOCITY : levelAt((box.bottom - e.clientY) / (box.height - top), e, P.DEFAULT_VELOCITY);
    pattern().notes[row.id][cell.tick] = v;
    $('graph').children[index].firstChild.style.setProperty('--v', v / 127);
    paintStep(stepAt(row, cell.tick), row);
    report(t('{name}, step {n}: velocity {v}', { name: nameOf(row), n: index + 1, v }));
  }
  $('graph').style.setProperty('--normal', P.DEFAULT_VELOCITY / 127);
  $('graph').onpointerdown = (e) => { $('graph').setPointerCapture(e.pointerId); $('graph').onpointermove = dragLevel; dragLevel(e); };
  $('graph').onpointerup = $('graph').onpointercancel = () => { $('graph').onpointermove = null; commit(); };

  // ---- Rows ----

  function startRowDrag(e, row, name) {
    if (e.button !== 0) return;
    // A click would come too late for the beat.
    if (recorder.active) return strike(row, e);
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

  const titleOf = (file) => file.name.replace(/\.[^.]+$/, '').slice(0, 40) || t('Imported sound');

  // Adds the reason to `problems` and returns false when the file cannot be used.
  async function importFile(id, file, whole, problems) {
    try { await samples.add(id, file.name, await file.arrayBuffer(), whole); } catch (error) { console.error(error); problems.push(error.message); return false; }
    try { await samples.keep(id); } catch (error) {
      console.error(error);
      problems.push(t('{name} works until you close this page, because the browser could not store it. Use Save as file to keep it', { name: file.name }));
    }
    return true;
  }

  function reportImport(added, problems) {
    const done = added.length ? t('Imported {names}', { names: added.join(', ') }) : '';
    if (done || problems.length) report([done, ...problems].filter(Boolean).join('. '), problems.length > 0);
  }

  // Returns the name of the new sound, or null when the file cannot be used.
  async function useFile(file, target, problems) {
    report(t('Importing {name}', { name: titleOf(file) }));
    const id = P.newId('s'), name = titleOf(file);
    if (!(await importFile(id, file, false, problems))) return null;
    await recorder.finish();
    const row = project.rows.find((r) => r.id === target);
    if (row) replaceRow(row, 'sample', id, name);
    else {
      const fresh = P.newSampleRow(id, name, project);
      project.rows.push(fresh);
      activate(fresh.id); commit(); renderRows(); showActive();
    }
    return name;
  }

  async function useFiles(files, target) {
    const added = [], problems = [];
    for (const file of files) { const name = await useFile(file, target, problems); if (name) added.push(name); }
    reportImport(added, problems);
  }

  const importAudio = guarded(async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    await useFiles(files, importInto);
  });

  const duplicateRow = guarded((row) => {
    const copy = { ...structuredClone(row), id: P.newId('r'), name: P.uniqueName(nameOf(row).replace(/ \d+$/, ''), project.rows.map((r) => ({ name: nameOf(r) }))) };
    P.ownChannel(project, copy);
    project.rows.splice(project.rows.indexOf(row) + 1, 0, copy);
    for (const p of project.patterns) if (p.notes[row.id]) p.notes[copy.id] = { ...p.notes[row.id] };
    activate(copy.id); commit(); renderRows(); showActive();
    report(t('{name} copied', { name: nameOf(row) }));
  });

  function deleteRow(row) {
    const index = project.rows.indexOf(row);
    project.rows.splice(index, 1);
    for (const p of project.patterns) delete p.notes[row.id];
    if (project.solo === row.id) project.solo = null;
    activate((project.rows[index] ?? project.rows[index - 1])?.id ?? null);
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

  let opener = null;
  function openMenu(items, x, y) {
    opener = document.activeElement;
    $('menu').replaceChildren(...items.map((item) => {
      if (!item) return element('hr');
      if (typeof item === 'string') return element('h3', { textContent: item });
      const [label, action, checked] = item;
      const b = element('button', { textContent: label, disabled: !action, onclick: () => { dismissMenu(); action(); } });
      b.setAttribute('role', checked === undefined ? 'menuitem' : 'menuitemcheckbox');
      if (checked !== undefined) b.setAttribute('aria-checked', checked);
      return b;
    }));
    // A window lies above the page, so its menus have to be inside it.
    (document.querySelector('dialog[open]') ?? document.body).append($('menu'));
    $('menu').classList.toggle('checks', items.some((item) => Array.isArray(item) && item[2] !== undefined));
    const close = element('button', { className: 'close', textContent: '×', title: t('Close'), onclick: dismissMenu }), first = $('menu').firstChild, firstEntry = $('menu').querySelector('button:enabled') ?? close;
    close.setAttribute('role', 'menuitem');
    close.setAttribute('aria-label', t('Close'));
    const top = element('div', { className: 'menu-top' });
    top.setAttribute('role', 'none');
    first.before(top);
    top.append(first, close);
    $('menu').hidden = false;
    const box = $('menu').getBoundingClientRect();
    $('menu').style.left = `${Math.max(4, Math.min(x, innerWidth - box.width - 4))}px`;
    $('menu').style.top = `${Math.max(4, Math.min(y, innerHeight - box.height - 4))}px`;
    firstEntry.focus();
  }
  $('menu').onkeydown = (e) => {
    if (e.key === 'Tab') { e.preventDefault(); dismissMenu(); return; }
    const entries = [...$('menu').querySelectorAll('button:not(.close):enabled')], at = entries.indexOf(document.activeElement), last = entries.length - 1;
    const to = { ArrowUp: at > 0 ? at - 1 : last, ArrowDown: at < last ? at + 1 : 0, Home: 0, End: last }[e.key];
    if (to === undefined || !entries.length || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    e.preventDefault(); e.stopPropagation();
    entries[to].focus();
  };
  // Entries for all generated sounds, under the categories of the sample library.
  function generatedEntries(use) {
    const all = Object.entries(INSTRUMENTS);
    return [...new Set(all.map(([, i]) => i.category))].flatMap((category) => [t(category), ...all.filter(([, i]) => i.category === category).map(([id, i]) => [t(i.name), () => use(id)])]);
  }
  function closeMenu() { $('menu').hidden = true; }
  function dismissMenu() { if ($('menu').hidden) return; closeMenu(); opener.focus(); }
  // A press outside only closes the menu. Passed on, it would also set a step, draw a note or place a block.
  let swallowing = false;
  window.addEventListener('pointerdown', (e) => {
    swallowing = !$('menu').hidden && !$('menu').contains(e.target);
    if (!swallowing) return;
    e.preventDefault(); e.stopPropagation();
    dismissMenu();
  }, true);
  window.addEventListener('click', (e) => {
    if (!swallowing || e.detail === 0) return;
    swallowing = false;
    e.preventDefault(); e.stopPropagation();
  }, true);

  function openRowMenu(row, x, y) {
    if (!selection.has(row.id)) { activate(row.id); showActive(); }
    const again = (items) => () => openMenu(items, x, y);
    openMenu([
      [t('Rename'), async () => { const name = await askName(t('Rename row'), nameOf(row)); if (name) { row.name = name; commit(); renderRows(); showActive(); } }],
      [t('Replace sound'), again([[t('Sample library'), () => openLibrary((file) => useFiles([file], row.id), () => chooseAudio(row), { single: true })], [t('Import audio file (WAV, MP3)'), () => chooseAudio(row)], null, ...generatedEntries((id) => replaceRow(row, id))])],
      ...listenEntries(project, row, () => { commit(); renderRows(); }),
      null,
      [t('Reset sound'), () => { delete row.tweaks[P.tweakKey(project, row)]; commit(); showActive(); }],
      [t('Download WAV'), () => downloadRow(row)],
      null,
      [t('Copy steps'), TOOLS.copy],
      [t('Paste steps'), TOOLS.paste],
      [t('Fill steps'), again([[t('Every step'), () => fill(1)], [t('Every 2 steps'), () => fill(2)], [t('Every 4 steps'), () => fill(4)], [t('Every 8 steps'), () => fill(8)]])],
      [t('Clear steps'), TOOLS.clear],
      null,
      [t('Duplicate'), () => duplicateRow(row)],
      [t('Delete'), () => deleteRow(row)],
    ], x, y);
  }

  const openBelow = (button, open) => { const b = button.getBoundingClientRect(); open(b.left, b.bottom + 4); opener = button; };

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
      report(clipboard.length ? t('Copied {n} rows', { n: clipboard.length }) : t('Select a row first'));
    },
    paste() {
      if (!clipboard?.length) return report(t('Copy a row first'));
      let moved = 0;
      project.rows.filter((r) => selection.has(r.id)).forEach((r, i) => {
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
    mixerView.renderRow();
    $('selected').textContent = row ? nameOf(row) : t('No sound selected');
    for (const id of ['row-options', ...CONTROLS.map((c) => c.id)]) $(id).disabled = !row;
    $('row-controls').replaceChildren(...(row && phone.matches ? [[t('Pan'), panKnob(row)], [t('Volume'), volumeKnob(row)], [t('Mixer'), mixerBox(row, nameOf(row))]] : [])
      .map(([label, control]) => element('span', {}, control, label)));
    if (!row) return;
    const { tweak } = P.soundOf(project, row);
    // Recorded audio can be shortened, but there is nothing to lengthen it with.
    $('decay').max = P.isSample(row) ? 1 : CONTROLS.find((c) => c.id === 'decay').max;
    const standard = P.soundOf(project, { ...row, tweaks: {} }).tweak;
    for (const c of CONTROLS) { setHome($(c.id), standard[c.id]); $(c.id).value = tweak[c.id]; showValue(c, tweak[c.id]); }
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
        if (P.isSample(row) && !samples.has(row.sample)) { clearPreview(t('Audio file missing')); return; }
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

  // ---- Transport ----

  function showPlaying() {
    const labels = { pattern: [t('Play beat'), t('Stop beat')], jam: [t('Play melody'), t('Stop melody')], song: [t('Play song'), t('Stop song')] };
    const busy = player.playing || recorder.active;
    $('play-label').textContent = busy ? labels[player.mode ?? scope][1] : labels[scope][0];
    $('play').setAttribute('aria-pressed', busy);
  }

  // The start that is still being prepared. A newer one, or null, calls it off.
  let starting = null;
  function stopPlaying() {
    if (starting) { starting = null; report(''); }
    player.stop();
    showPlaying();
  }
  // Returns whether it plays.
  const startPlaying = guarded(async () => {
    const mine = (starting = {}), wanted = () => starting === mine;
    report(t('Preparing the sound'));
    try { await player.play(scope, scope === 'song' && songView.cursor < P.songTicks(project) ? songView.cursor : 0, { wanted }); } catch (error) {
      if (!wanted()) { console.warn(error); return; }
      starting = null;
      throw error;
    }
    if (!wanted()) return false;
    starting = null;
    report('');
    showPlaying();
    return true;
  });
  const togglePlay = guarded(async () => {
    if (starting) return;
    if (recorder.active) return recorder.finish();
    if (player.playing) player.stop();
    else {
      if (scope === 'song' && !project.song.clips.length) { report(t('The song is empty. Place a pattern on a track first')); return; }
      if (scope === 'jam' && !project.loops.length) { report(t('Add a loop first')); return; }
      return startPlaying();
    }
    showPlaying();
  });

  // With the mouse still down, a note or block could be half moved.
  let pointers = new Set();
  window.addEventListener('pointerdown', (e) => pointers.add(e.pointerId), true);
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => pointers.delete(e.pointerId), true);
  const toggleRecord = guarded(async (vocals = false) => {
    settleTempo();
    if (recorder.active) return recorder.finish();
    if (!starting && !pointers.size) await recorder.start(vocals);
  });

  const setPreference = (key) => () => { preferences[key] = !preferences[key]; savePreferences(); $('record-options').focus(); };
  const clearAll = guarded(async () => {
    const beat = tab === 'beat', what = beat ? pattern() : loopView.current();
    if (!(beat ? Object.values(what.notes) : [what.notes]).some((notes) => Object.keys(notes).length)) { report(t('There was nothing to clear')); return; }
    const text = beat ? t('All its hits are removed, also where it plays in the song. Undo brings them back.') : t('All its notes are removed, also where it plays in the song. Undo brings them back.');
    if (!(await favorites.confirmClearing(what.name, text))) return;
    if (beat) what.notes = {}; else Object.assign(what, { notes: [], edited: true });
    commit();
    app.repaint();
    report(t('Everything cleared. Undo brings it back'));
  });
  function openRecordMenu(x, y) {
    openMenu([...(tab !== 'song' ? [[t('Record vocals'), () => toggleRecord(true)], null] : []), [t('Count in one bar'), setPreference('countIn'), preferences.countIn],
      ...(tab !== 'song' ? [[t('Each round replaces the one before'), setPreference('overwrite'), preferences.overwrite]] : []),
      ...(tab === 'melody' ? [[t('Snap notes to the grid'), setPreference('snap'), preferences.snap]] : []),
      [t('Play the music while recording vocals'), setPreference('music'), preferences.music], [t('Microphone settings'), mic.openSettings]], x, y);
  }

  function drawPlayhead() {
    const at = player.position(), grid = P.gridOf(pattern());
    const here = at?.mode === 'pattern' && at.pattern === project.current && at.index < grid.length ? at.index : null;
    if (tab === 'beat') {
      const head = $('playhead'), lane = $('graph');
      head.hidden = here === null;
      if (here !== null) {
        const width = lane.offsetWidth / grid.length;
        head.style.width = `${width}px`;
        head.style.transform = `translateX(${lane.offsetLeft + here * width}px)`;
      }
    } else if (tab === 'song') songView.showPlayhead(at?.mode === 'song' ? at.tick : null);
    else loopView.showPlayhead(at?.mode === 'jam' ? at.tick : null);
    recorder.animate(at?.mode === 'song' ? at.tick : null);
    mixerView.animate();
    const beatsLeft = recorder.counting ? player.countdown() : 0, what = at?.mode ?? scope;
    const { bar, beat, step } = what === 'song' ? P.songPosition(project, at?.tick ?? songView.cursor)
      : what === 'jam' ? P.positionIn(meterOf('melody'), (at?.tick ?? 0) % (loopView.current() ? P.loopTicks(loopView.current()) : P.patternTicks(pattern()))) : positions(grid)[here ?? 0], text = beatsLeft ? String(beatsLeft) : `${bar}.${beat}.${step}`;
    if ($('position').textContent !== text) $('position').textContent = text;
    requestAnimationFrame(drawPlayhead);
  }

  // Tapping is one change, however many taps it takes.
  function settleTempo() { if (tapped === null) return; clearTimeout(tapped); tapped = null; setBpm(project.bpm); }
  function setBpm(value) {
    const bpm = Math.round(Number(value));
    if (!Number.isFinite(bpm) || !value) { $('bpm').value = project.bpm; return report(t('Enter a tempo from 40 to 240 BPM'), true); }
    project.bpm = clamp(bpm, 40, 240);
    $('bpm').value = project.bpm;
    commit();
    if (tab === 'song') songView.render();
    if (project.bpm !== bpm) report(t('Tempo is limited to 40 to 240 BPM'));
  }

  function tap() {
    const now = performance.now();
    if (taps.length && now - taps.at(-1) > 2000) taps = [];
    taps = [...taps, now].slice(-6);
    if (taps.length > 2) {
      project.bpm = $('bpm').value = clamp(Math.round(60000 / ((now - taps[0]) / (taps.length - 1))), 40, 240);
      clearTimeout(tapped);
      tapped = setTimeout(settleTempo, 1000);
    } else report(t('Keep tapping in time'));
  }

  function changeGrid(field, value) {
    if (field === 'meter' && scope === 'jam' && loopView.current()) return loopView.changeMeter(value);
    if (field === 'meter' && scope === 'song') { project.song.meter = value; commit(); renderTab(); return; }
    const p = pattern();
    p[field] = value;
    let note = '';
    if (p.steps === 'triplet' && !P.allowsTriplets(p.meter)) { p.steps = '16'; note = `${t('Triplets are not available in this time signature, so steps are now 16th notes.')} `; }
    const moved = P.snapPattern(p);
    if (moved) note += t('{n} steps moved to fit the new grid. Undo restores them', { n: moved });
    commit(); showSettings(); renderTab(); report(note);
  }

  // ---- Files ----

  function saveFile(parts, name, type) {
    const url = URL.createObjectURL(new Blob(parts, { type }));
    element('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    report(t('Saved {name}', { name }));
  }
  const safe = (name) => name.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'Drum';
  const soundName = () => STYLES[project.sound]?.name ?? project.kits.find((k) => k.id === project.sound).name;
  const wavOf = (buffer) => self.encodeWav24({ left: buffer.getChannelData(0), right: buffer.getChannelData(1), sampleRate: SR });
  const EXPORT_SCOPES = {
    pattern: { name: () => `Pattern-${safe(pattern().name)}`, ticks: () => P.patternTicks(pattern()), meter: () => pattern().meter, events: () => P.events(project, pattern()), passes: () => [] },
    loop: { name: () => safe(loopView.current().name), ticks: () => P.loopTicks(loopView.current()), meter: () => meterOf('melody'), events: () => [], passes: () => P.loopPasses(project) },
    jam: { name: () => (P.jamOf(project).loops.length > 1 ? 'Loops' : safe(loopView.current().name)), ticks: () => P.jamOf(project).ticks, meter: () => P.jamOf(project).meter, events: () => [], passes: () => P.jamPasses(project) },
    song: { name: () => 'Song', ticks: () => P.songTicks(project), meter: () => project.song.meter, events: () => P.songEvents(project), passes: () => P.songLoops(project) },
  };
  const exported = () => EXPORT_SCOPES[$('export-scope').value];
  const exportsSong = () => $('export-scope').value === 'song';
  const projectFile = () => (projects.named() ? safe(projects.nameOfOpen()) : null);
  const exportName = () => `${[projectFile(), exported().name()].filter(Boolean).join('_')}_${project.bpm}bpm`;
  const hitName = (row, clip) => (row ? nameOf(row) : project.song.audio.find((a) => a.id === clip.audio)?.name ?? 'Audio');

  async function mixdown(options = {}) {
    const ticks = exported().ticks();
    // Mixing keeps the page busy, so playback would stutter.
    stopPlaying();
    report(t('Preparing the sound'));
    const hits = await player.hits($('export-scope').value, hitName);
    if (!hits.length) throw new Error(t('there is nothing audible to export'));
    return X.mixdown({
      hits, seconds: ticks * P.secondsPerTick(project), loop: !exportsSong() && $('loop').checked, mixer: project.mixer, secondsPerTick: P.secondsPerTick(project),
      onProgress: (n, all) => report(t('Mixed {n} of {all} tracks', { n, all })), ...options,
    });
  }

  const EXPORTS = {
    async mix() {
      const { mix } = await mixdown();
      saveFile([self.encodeWav24(mix)], `${exportName()}.wav`, 'audio/wav');
    },
    async stems() {
      let files = [];
      const onTrack = (k) => {
        const loud = Math.max(k.left.reduce((m, y) => Math.max(m, Math.abs(y)), 0), k.right.reduce((m, y) => Math.max(m, Math.abs(y)), 0));
        if (loud <= 1) files.push({ name: `${exportName()}/${String(k.mixer).padStart(2, '0')}_${k.names.map(safe).join('+').slice(0, 80)}.wav`, data: self.encodeWav24(k) });
      };
      const { peak } = await mixdown({ onTrack });
      // All tracks are turned down together, so their balance stays the same.
      if (peak > 0.97) { files = []; await mixdown({ onTrack, scale: 0.97 / (peak * 1.1) }); }
      saveFile(X.zip(files), `${exportName()}_tracks.zip`, 'application/zip');
    },
    async midi() {
      const { events, passes, ticks, meter } = exported(), hits = events(), melodies = P.loopNotes(project, passes());
      if (!hits.length && !melodies.length) throw new Error(t('there are no notes to export'));
      saveFile([X.midi(project, { events: hits, melodies, ticks: ticks(), meter: meter() })], `${exportName()}.mid`, 'audio/midi');
    },
    async kit() {
      const layers = Number($('kit-layers').value), variations = Number($('kit-variations').value);
      const rows = $('kit-which').value === 'rack' ? project.rows
        : Object.keys(INSTRUMENTS).map((id) => ({ instrument: id, name: INSTRUMENTS[id].name, tweaks: {} }));
      if (!rows.length) throw new Error(t('there are no rows to export'));
      const folder = `${safe(soundName())}-kit`, used = new Set(), jobs = [];
      for (const row of rows) {
        let name = safe(nameOf(row)), n = 2;
        while (used.has(name.toLowerCase())) name = `${safe(nameOf(row))}-${n++}`;
        used.add(name.toLowerCase());
        const takes = P.isSample(row) ? 1 : variations;
        for (let l = 1; l <= layers; l++) for (let v = 0; v < takes; v++) {
          jobs.push({ name: `${folder}/${name}${layers > 1 ? `_v${l}` : ''}${takes > 1 ? `_rr${v + 1}` : ''}.wav`, spec: player.spec(row, l / layers, v) });
        }
      }
      let done = 0;
      const files = await Promise.all(jobs.map(async ({ name, spec }) => {
        const data = wavOf(await sounds.render(spec));
        report(t('Rendered {n} of {all} sounds', { n: ++done, all: jobs.length }));
        return { name, data };
      }));
      saveFile(X.zip(files), `${folder}.zip`, 'application/zip');
    },
  };

  const openFile = guarded(async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw new Error(t('{name} is not a project file', { name: file.name })); }
    const { audio = {}, ...next } = P.validate(data);
    // A file may be older than the project saved in the browser, so it never replaces that one.
    next.id = P.newId('j');
    const ids = P.samplesIn(next);
    await samples.unpack(audio);
    if ([...ids].some((id) => !samples.has(id))) throw new Error(t('{name} does not contain all of its imported audio', { name: file.name }));
    let unsaved = false;
    try { for (const id of ids) await samples.keep(id); } catch (error) {
      console.error(error);
      unsaved = true;
    }
    if (!(await projects.leave())) return;
    projects.close();
    adopt(next);
    report([t('Opened {name}. Undo returns to your previous project', { name: file.name }), ...(unsaved ? [t('The browser could not store its imported audio, so keep the project file')] : [])].join('. '), unsaved);
  });

  // For a kept beat, which must not be added with silent drums.
  async function loadAudio(kept) {
    const names = P.namesOfAudio(kept, await samples.load(P.samplesIn(kept)));
    if (names.length) throw new Error(t('the browser no longer has the audio of {names}', { names: names.join(', ') }));
  }

  // Stays until the first click or key.
  function welcome() {
    hold(t('Welcome! Press Play to hear the example song. To start your own, open the menu at the top left and choose New project'));
    const done = () => { for (const type of ['pointerdown', 'keydown']) window.removeEventListener(type, done, true); hold(''); report(''); };
    for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, done, true);
  }

  // Keeps a copy of a project that cannot be read. The original makes room first, because both may not fit.
  function setAside(text) {
    try {
      localStorage.removeItem(STORAGE);
      localStorage.setItem(`${STORAGE}-unreadable`, text);
      return true;
    } catch (error) { console.error(error); return false; }
  }

  function restore() {
    let text = null;
    try {
      text = localStorage.getItem(STORAGE);
      if (text) return { next: P.validate(JSON.parse(text)) };
    } catch (error) {
      console.error(error);
      return { next: P.newProject(), problem: [t('Your last project could not be loaded, so this is a new one: {problem}', { problem: error.message }), text && !setAside(text) && t('The browser had no room to keep a copy of it')].filter(Boolean).join('. ') };
    }
    return { next: self.DrumDemo.createDemo(self.DrumDemo.DEMOS[0]), first: true };
  }

  // ---- Wiring ----

  const options = (select, entries) => select.append(...entries.map(([value, textContent]) => element('option', { value, textContent })));
  options($('meter'), Object.keys(P.METERS).map((m) => [m, m]));
  options($('steps'), Object.entries(P.STEPS).map(([id, s]) => [id, t(s.name)]));
  addSlider({ id: 'velocity', label: 'Preview velocity', min: 1, max: 127, step: 1, hint: 'how hard a sound hits when you try it. Your beat stays as it is' }, (v) => { auditionVelocity = v; $('velocity-value').textContent = v; refreshPreview(); }, null, true);
  setHome($('velocity'), auditionVelocity);
  $('velocity').value = $('velocity-value').textContent = auditionVelocity;
  for (const c of CONTROLS) addSlider(c, (v) => {
    const row = activeRow(), { tweak } = P.soundOf(project, row);
    row.tweaks[P.tweakKey(project, row)] = { ...tweak, [c.id]: v };
    showValue(c, v);
    refreshPreview();
  }, commit, true);

  $('play').onclick = togglePlay;
  $('record-options').onclick = (e) => openBelow(e.currentTarget, openRecordMenu);
  $('tap').onclick = tap;
  $('bpm').onchange = (e) => setBpm(e.target.value);
  $('meter').onchange = (e) => changeGrid('meter', e.target.value);
  $('bars').onchange = (e) => changeGrid('bars', Number(e.target.value));
  $('steps').onchange = (e) => changeGrid('steps', e.target.value);
  for (const [id, home] of [['swing', 0], ['humanize', 15]]) {
    homing($(id));
    setHome($(id), home);
    $(id).oninput = (e) => { project[id] = Number(e.target.value); report(`${id === 'swing' ? t('Swing') : t('Humanize')}: ${e.target.value}%`); };
    $(id).onchange = commit;
  }
  $('pattern-clear').onclick = $('loop-clear').onclick = clearAll;
  $('mixer-toggle').onclick = toggleMixer;
  $('help').onclick = showHelp;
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
  function deletePattern() {
    const gone = pattern(), index = project.patterns.indexOf(gone);
    project.patterns.splice(index, 1);
    project.current = (project.patterns[index] ?? project.patterns[index - 1]).id;
    const blocks = project.song.clips.length;
    project.song.clips = project.song.clips.filter((c) => c.pattern !== gone.id);
    const removed = blocks - project.song.clips.length;
    commit(); renderAll();
    report(removed ? t('Deleted pattern {name} and its {n} blocks in the song. Undo brings them back', { name: gone.name, n: removed }) : t('Deleted pattern {name}. Undo brings it back', { name: gone.name }));
  }
  const saveBeat = guarded(async (p) => {
    if (!P.rowsWithSteps(project, p).length) { report(t('This beat is still empty'), true); return; }
    const item = await favorites.save('beat', p.name.length > 2 ? p.name : t('My beat'), P.beatAlone(project, p));
    if (item) report(t('Saved {name}. You find it in Starter beats, Favorites', { name: item.name }));
  });
  function addBeat(starter) {
    const added = starter.item ? P.addKeptBeat(project, starter.item.project, starter.name) : P.addStarter(project, starter);
    // The tempo belongs to the whole project, so an arranged song keeps its own.
    const retime = starter.bpm && !project.song.clips.length && !project.loops.length;
    if (retime) project.bpm = starter.bpm;
    commit(); renderAll();
    const facts = { beat: starter.artist ? t('Like {artist}: {track}', starter) : starter.item ? starter.name : t(starter.name), name: added.name, bpm: starter.bpm };
    report(retime ? t('{beat} added as pattern {name}, tempo set to {bpm} BPM', facts) : starter.bpm ? t('{beat} added as pattern {name}. It was made for {bpm} BPM', facts) : t('{beat} added as pattern {name}', facts));
  }
  // The same two buttons are below the last row and at the bottom of the grid.
  for (const b of document.querySelectorAll('[data-add=generated]')) b.onclick = (e) => openBelow(e.currentTarget, (x, y) => openMenu(generatedEntries(addRow), x, y));
  for (const b of document.querySelectorAll('[data-add=sample]')) b.onclick = () => openLibrary((file) => useFiles([file]), chooseAudio);
  $('pattern-to-song').onclick = () => songView.append(pattern());
  $('audio-file').onchange = importAudio;
  $('sound').onchange = (e) => {
    const id = e.target.value;
    e.target.value = project.sound;
    if (id === SAVE_SOUND) saveSound();
    else if (id === DELETE_SOUND) deleteSound();
    else { project.sound = id; commit(); renderSounds(); if (tab === 'beat') showActive(); }
  };

  const saveSound = guarded(async () => {
    const name = await askName(t('Name your version of this sound'), t('My {name}', { name: soundName() }));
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
    report(t('Saved {name} with this project', { name }));
  });
  function deleteSound() {
    const kit = project.kits.find((k) => k.id === project.sound);
    project.kits.splice(project.kits.indexOf(kit), 1);
    for (const row of project.rows) delete row.tweaks[kit.id];
    project.sound = kit.base;
    commit(); renderSounds(); showActive();
    report(t('Deleted {name}. Undo brings it back', { name: kit.name }));
  }
  const downloadRow = guarded(async (row) => {
    const variation = preview?.row === row.id ? preview.variation : 0;
    const buffer = await sounds.render({ ...player.spec(row, 1, variation), velocity: auditionVelocity / 127 }, true);
    saveFile([wavOf(buffer)], P.isSample(row) ? `${safe(nameOf(row))}_v${auditionVelocity}.wav` : `${safe(nameOf(row))}_${safe(soundName())}_v${auditionVelocity}_rr${variation + 1}.wav`, 'audio/wav');
  });

  const saveAsFile = guarded(async () => saveFile([JSON.stringify({ ...project, audio: samples.pack(P.samplesIn(project)) }, null, 1)], `${projectFile() ?? 'drum-project'}.json`, 'application/json'));
  $('file').onchange = openFile;
  $('export').onclick = () => {
    $('export-scope').options[0].textContent = t('Pattern {name}', { name: pattern().name });
    const [, alone, together] = $('export-scope').options, loop = loopView.current();
    alone.textContent = loop ? t('Loop {name}', { name: loop.name }) : '';
    alone.hidden = alone.disabled = together.hidden = together.disabled = !loop;
    $('export-scope').value = scope === 'jam' && !loop ? 'pattern' : scope;
    showExportScope(); report(''); $('export-dialog').showModal();
  };
  const showExportScope = () => { $('loop').closest('label').hidden = exportsSong(); };
  $('export-scope').onchange = showExportScope;
  document.querySelectorAll('[data-export]').forEach((b) => {
    b.onclick = guarded(async () => {
      const all = document.querySelectorAll('[data-export]');
      all.forEach((x) => { x.disabled = true; });
      try { await EXPORTS[b.dataset.export](); } finally { all.forEach((x) => { x.disabled = false; }); }
    });
  });

  $('row-options').onclick = (e) => openBelow(e.currentTarget, (x, y) => openRowMenu(activeRow(), x, y));

  function fitFolds() { document.querySelectorAll('.fold').forEach((f) => { f.open = !phone.matches; }); }
  phone.addEventListener('change', () => { fitFolds(); renderTab(); });
  fitFolds();

  const mod = /Mac|iP/.test(navigator.platform) ? '⌘' : t('Ctrl');
  const SHORTCUTS = [
    [t('Everywhere'), [
      [t('Start or stop'), t('Space')], [t('Record or stop recording'), 'R'], [t('Record vocals, also from Beat and Melody'), 'V'], [t('Start the recording over'), t('Delete key')], [t('Beat, Melody or Song'), '1', '2', '3'], [t('Show or hide the mixer'), 'M'],
      [t('My projects'), `${mod} O`], [t('Save project'), `${mod} S`], [t('Undo'), `${mod} Z`], [t('Redo'), `${mod} ⇧ Z`], [t('Turn the knob under the pointer'), t('Mouse wheel')], [t('Turn the selected knob'), '↑', '↓'], [t('Turn it slowly'), '⇧'], [t('Reset a knob'), t('Double-click'), '⏎'], [t('Close a menu, window or panel'), 'Esc'], [t('This list'), '?'],
    ]],
    [t('Melody'), [
      [t('Play notes'), 'A – L', 'W E', 'T Y U'], [t('Add a note'), t('Click')], [t('Move a note'), t('Drag')], [t('Change its length'), t('Drag its right edge')], [t('Delete notes'), t('Right-click')],
      [t('Move the selected note'), '←', '→', '↑', '↓'], [t('Select another note'), '⌥ ←', '⌥ →'], [t('Letter keys in another octave'), t('Page up'), t('Page down')], [t('Loop options'), t('Right-click the name')],
    ]],
    [t('Beat'), [
      [t('Play one of the first nine sounds'), 'A – L'], [t('Play the selected row'), P.SELECTED_KEY.toUpperCase()], [t('Set steps'), t('Click or drag')], [t('Clear steps'), t('Right-click')],
      [t('Move between steps'), '←', '→', '↑', '↓'], [t('Set or clear the focused step'), t('Enter')], [t('Solo a sound'), t('Right-click the light')], [t('Row options'), t('Right-click the name')],
      [t('Select several rows'), t('⇧ click the selector')], [t('Rename a pattern'), t('Double-click its name')], [t('Copy or paste rows'), `${mod} C`, `${mod} V`], [t('Clear selected rows'), t('Delete key')], [t('Move a row'), '⌥ ↑', '⌥ ↓'],
    ]],
    [t('Song'), [
      [t('Place the chosen block'), t('Click a track')], [t('Edit a pattern'), t('Double-click')], [t('Copy while moving'), t('⌥ drag')], [t('Select several blocks'), t('⇧ click')], [t('Fade a block in or out'), t('Drag its dots')],
      [t('Repeat blocks'), `${mod} D`], [t('Copy or paste blocks'), `${mod} C`, `${mod} V`], [t('Select all blocks'), `${mod} A`], [t('Delete blocks'), t('Delete key')],
      [t('Move the selected blocks'), '←', '→', '↑', '↓'], [t('Loop a section'), t('Drag in the ruler')], [t('Back to the start'), t('Home key')],
    ]],
    [t('Sample library'), [
      [t('Next or previous sound'), '←', '→', '↑', '↓'], [t('Play the sound again'), t('Space')], [t('Add the sound'), t('Enter')],
    ]],
  ];
  $('shortcuts').replaceChildren(...SHORTCUTS.map(([title, entries]) => element('section', {}, element('h3', { textContent: title }),
    ...entries.map(([what, ...keys]) => element('p', {}, element('span', { textContent: what }), element('span', {}, ...keys.map((k) => element('kbd', { textContent: k }))))))));
  function showHelp() { $('help-dialog').showModal(); }

  // Like FL Studio's hint panel: explains whatever is under the pointer or focused.
  function showHint(target) {
    const el = target?.closest?.('[title], [data-hint]');
    $('hint').textContent = el ? el.dataset.hint || el.title
      : tab === 'melody' ? t('Melody: make loops. Point at anything to see what it does') : tab === 'song' ? t('Song: arrange your parts. Point at anything to see what it does') : t('Beat: build a pattern. Point at anything to see what it does');
  }
  document.addEventListener('pointerover', (e) => showHint(e.target));
  document.addEventListener('focusin', (e) => showHint(e.target));

  const typing = (el) => el.matches('input:not([type=range]):not([type=checkbox]), textarea') || (el.matches('select') && el === document.activeElement);
  // A dropdown gives the focus back once its list was used, so that the next key plays. Reached with Tab, it keeps the focus while keys step through the closed list.
  // Safari leaves out pointer events after its list was open, so nothing here may depend on seeing a click.
  let byTab = false, steppedAt = -Infinity;
  const inDropdown = () => document.activeElement.matches('select') && !document.activeElement.closest('dialog');
  for (const type of ['pointerdown', 'mousedown']) window.addEventListener(type, () => { byTab = false; }, true);
  window.addEventListener('keydown', (e) => {
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    if (e.key === 'Tab') { byTab = true; return; }
    if (!inDropdown() || (CSS.supports('selector(select:open)') && document.activeElement.matches(':open'))) return;
    if (byTab) { steppedAt = performance.now(); return; }
    // Closing the list without a new value fires no event, so the focus is only given back at the next key.
    document.activeElement.blur();
    if (!e.metaKey && !e.ctrlKey && !/^F\d+$/.test(e.key)) e.preventDefault();
  }, true);
  // Before the handler of the dropdown: a redraw or a dialog it opens would give the focus back to it.
  window.addEventListener('change', (e) => {
    const el = e.target;
    // A key changes a closed list at once. A choice from an open one takes longer.
    if (!el.matches('select') || el.closest('dialog') || (byTab && performance.now() - steppedAt < 100)) return;
    el.blur();
    // Some browsers focus the dropdown only after its list has closed.
    setTimeout(() => { if (document.activeElement === el) el.blur(); });
  }, true);
  // Escape closes the topmost menu or window, one per press. The browser never gets it: it would also leave full screen or empty a search field.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (!$('menu').hidden) dismissMenu();
    else if (document.querySelector('dialog[open]')) document.querySelector('dialog[open]').close();
    else if (tab === 'song' && !recorder.active) songView.deselect();
  }, true);
  // Windows with a × also close with a press outside. Questions and names wait for an answer.
  for (const shut of document.querySelectorAll('dialog .shut')) {
    const dialog = shut.closest('dialog');
    const outside = (e) => { const b = dialog.getBoundingClientRect(); return e.target === dialog && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom); };
    let pressed = false;
    shut.onclick = () => dialog.close();
    dialog.addEventListener('pointerdown', (e) => { pressed = outside(e); });
    dialog.addEventListener('click', (e) => { if (pressed && outside(e)) dialog.close(); pressed = false; });
  }
  // A number that was typed is done with Enter, so that the next key plays again.
  window.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('input[type=number]') && !e.target.closest('dialog')) e.target.blur(); });
  window.addEventListener('storage', (e) => { if (e.key === STORAGE && e.newValue !== null) report(t('BroccoLoops is also open in another tab and was changed there. The last change in either tab is the one that stays, so close one of them'), true); });
  window.addEventListener('keydown', (e) => {
    const file = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && { s: projects.save, o: projects.browse }[e.key.toLowerCase()];
    if (file) {
      e.preventDefault();
      if (!e.repeat && !recorder.active && $('menu').hidden && !document.querySelector('dialog[open]')) file();
      return;
    }
    if (typing(e.target) || document.querySelector('dialog[open]') || (!$('menu').hidden && !recorder.active)) return;
    const key = e.key.toLowerCase(), held = e.metaKey || e.ctrlKey || e.altKey, row = tab === 'beat' && P.rowOfKey(project, key, active);
    if ((key === 'r' || key === 'v') && !held) { if (!e.repeat) toggleRecord(key === 'v'); return; }
    const place = { 1: 'beat', 2: 'melody', 3: 'song' }[key];
    // While recording, only what plays, stops or leaves works. Everything else could change the project.
    if (recorder.active) {
      if (held) return;
      if (key === ' ') e.preventDefault();
      if (e.repeat) return;
      if (key === ' ') togglePlay();
      else if (key === 'backspace' || key === 'delete') recorder.startOver();
      else if (place) openTab(place);
      else if (tab === 'melody') { if (!loopView.moveKey(e)) loopView.type(e); }
      else if (row) strike(row, e);
      return;
    }
    if (tab === 'song' && songView.keydown(e)) return;
    if (tab === 'melody' && loopView.keydown(e)) return;
    if (e.metaKey || e.ctrlKey) {
      const action = { z: e.shiftKey ? redo : undo, y: redo, ...(tab === 'beat' && { c: TOOLS.copy, v: TOOLS.paste }) }[key];
      if (action) { e.preventDefault(); action(); }
      return;
    }
    if (e.altKey || e.repeat) return;
    if (e.key === ' ') { e.preventDefault(); togglePlay(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { if (tab === 'beat') TOOLS.clear(); return; }
    if (place) { openTab(place); return; }
    const command = { m: toggleMixer, '?': showHelp }[key];
    if (command) { command(); return; }
    if (row) strike(row, e);
  });
  // Keys are released even when a dialog has opened in the meantime. While Cmd is held, macOS does not report released keys at all.
  window.addEventListener('keyup', (e) => loopView.release(e.code, e.timeStamp));
  window.addEventListener('keydown', (e) => { if (e.key === 'Meta') loopView.releaseAll(e.timeStamp); }, true);
  window.addEventListener('blur', () => loopView.releaseAll(performance.now()));
  // Browsers press the focused button when Space is released; here Space only starts and stops.
  window.addEventListener('keyup', (e) => { if (e.key === ' ' && !typing(e.target) && !$('menu').contains(e.target) && !document.querySelector('dialog[open]')) e.preventDefault(); });
  self.DrumPanes.createPanes({ preferences, savePreferences, redraw() { if (tab === 'beat') drawWave(); else if (tab === 'melody') loopView.renderRoll(); } });

  const recordings = self.createRecordings();
  const openLibrary = self.createLibrary({ element, guarded, recordings, locale, stopPlaying, record: () => toggleRecord(true), optionsOf: openRecordingMenu });
  function openRecordingMenu(button, item, refresh) {
    const then = (action) => guarded(async () => { await action(); refresh(); });
    openBelow(button, (x, y) => openMenu([
      [t('Rename'), then(async () => { const name = await askName(t('Rename'), item.name); if (name) await recordings.rename(item, P.uniqueName(name, recordings.list().filter((r) => r.id !== item.id))); })],
      [t('Save as WAV'), then(async () => {
        const bytes = await recordings.bytes(item);
        if (!bytes) throw new Error(t('{name} could not be loaded from the library', { name: item.name }));
        saveFile([bytes], `${item.name}.wav`, 'audio/wav');
      })],
      null, [t('Delete'), then(async () => { if (await favorites.confirmRemoval(item.name)) await recordings.remove(item); })],
    ], x, y));
  }
  const shelf = self.createShelf({ samples, onChange: () => { loopView.refreshPicker(); if (project) { projects.show(); soundBox.refresh(); } } });
  const favorites = self.createFavorites({ element, shelf, preferences, savePreferences, askName });
  const projects = self.createProjects({ element, guarded, report, shelf, favorites, samples, recorder: () => recorder, askName, openMenu, openBelow, getProject: () => project, adopt, become, openTab, saveAsFile, chooseFile: () => $('file').click() });
  const openBeats = self.createBeatPicker({ element, guarded, player, showPlaying, favorites, loadAudio, getProject: () => project, add: addBeat, stopPlaying });
  $('starter').onclick = guarded(async () => { await recorder.finish(); openBeats(); });
  const app = {
    project: () => project, commit, report, guarded, element, explain, percent, knob, homing, setHome, mixerBox, nameOf, fail, panKnob, volumeKnob, listenEntries, toggleMute, toggleSolo, refocus, pressedTwice, levelAt, showSettings, openTab,
    get mixer() { return mixerView; }, get soundBox() { return soundBox; }, get starting() { return Boolean(starting); }, startPlaying,
    get instrumentControls() { return loopView.controls; },
    get songSelection() { return tab === 'song' && songView.chosen.clips.length ? songView.chosen : null; },
    editSource: (clip) => songView.editSource(clip), deselectBlocks: () => songView.deselect(),
    activeRow: () => (tab === 'beat' ? activeRow() : tab === 'melody' ? loopView.current() : null), stripPlace: () => $(tab === 'melody' ? 'loop-strip' : 'row-strip'), renamePattern, openMenu, openBelow, openLibrary, askName, importFile, recordings, titleOf, reportImport, player, samples,
    openRecording: (recording) => openLibrary((file, sound) => songView.addSound(file, sound), () => $('song-file').click(), { single: true, label: t('Add to song'), recording }),
    editPattern(id) { project.current = id; commit(); openTab('beat'); },
    editLoop(id) { project.loop = id; commit(); openTab('melody'); },
    get songView() { return songView; }, get loopView() { return loopView; }, get mic() { return mic; }, get recorder() { return recorder; },
    preferences, savePreferences, favorites, hold, phone, hasAudio, missing, pattern, toggleRecord, showPlaying, stopPlaying, keepFocus, showHistory, closeMenu,
    tab: () => tab, scope: () => scope, loop: () => loopView.current(), velocity: () => auditionVelocity,
    paint(row, tick) { paintStep(stepAt(row, tick), row); if (row.id === active) renderGraph(); },
    // Unlike a full redraw, this keeps the keyboard focus.
    repaint() {
      if (tab === 'melody') loopView.render();
      if (tab !== 'beat') return;
      for (const el of $('rows').children) for (const b of el.querySelectorAll('.step')) paintStep(b, project.rows.find((r) => r.id === el.dataset.row));
      renderGraph();
    },
    revert() { adopt(JSON.parse(savedState), { remember: false }); },
  };
  const mic = self.createMicrophone(app);
  recorder = self.createRecorder(app);
  songView = self.createSongView(app);
  soundBox = self.createSoundBox(app);
  loopView = self.createLoopView(app);
  mixerView = self.createMixerView(app);
  document.querySelectorAll('[data-tab-button]').forEach((b) => { b.onclick = () => openTab(b.dataset.tabButton); });

  guarded(async () => {
    const { next, problem, first } = restore();
    let trouble = problem;
    try {
      const names = P.namesOfAudio(next, await samples.load(P.samplesIn(next)));
      if (names.length) trouble = t('The browser no longer has the audio of {names}. Import it again or open a saved project', { names: names.join(', ') });
    } catch (error) {
      console.error(error);
      if (P.samplesIn(next).size) trouble = t('Your imported audio could not be loaded: {problem}', { problem: error.message });
    }
    try {
      const unreadable = await shelf.refresh();
      if (unreadable.length) trouble ??= t('These could not be read and are not shown: {names}', { names: unreadable.join(', ') });
      // Audio of saved projects stays. If they cannot be read, nothing is deleted.
      if (!problem) await samples.tidy(new Set([...P.samplesIn(next), ...shelf.audio()]));
    } catch (error) {
      console.error(error);
      trouble ??= t('Your saved projects could not be loaded: {problem}', { problem: error.message });
    }
    try { await recordings.refresh(); } catch (error) {
      console.error(error);
      trouble ??= t('Your recordings could not be loaded: {problem}', { problem: error.message });
    }
    adopt(next, { remember: false });
    if (first) await openTab('song');
    if (trouble) report(trouble, true);
    else if (first) welcome();
    showHint();
    requestAnimationFrame(drawPlayhead);
    // Not fatal: the first sound tries again and shows the problem.
    setTimeout(() => player.prepare().catch((error) => console.warn(error)), 300);
  })();
})();
