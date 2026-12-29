(function (root) {
  'use strict';

  const P = root.DrumProject, M = root.DrumMelody;
  const { t, locale } = root.DrumText;
  const { dragToSort, sortWithKeys, sortEntries, moveBy } = root.DrumSorting;
  const $ = (id) => document.getElementById(id);
  const STEP = P.PPQ / 4, EDGE = 7, LOWEST = 21, HIGHEST = 108;
  const TYPED = 'awsedftgyhujkolp', KEY_VELOCITY = 110, NORMAL_VELOCITY = 96, VELOCITY_STEP = 8;
  // Around the selected note: how far a finger may miss it, and how far it may shake before that is a drag.
  const REACH = 22, HANDLE = 14, HANDLE_HEIGHT = 26, SHAKE = 8;
  const isBlack = (p) => [1, 3, 6, 8, 10].includes(p % 12);
  const noteName = (p) => `${M.KEYS[p % 12]}${Math.floor(p / 12) - 1}`;

  // The Melody workspace: loops for piano, guitar, strings, bass and synths, with a generator and a piano roll.
  function createLoopView(app) {
    const { element, report, commit, player } = app, { atRisk } = app.soundBox;
    let selected = null, drag = null, tap = null, byFinger = false, lastLength = P.PPQ / 2, view = null, drawn = '', listed = null, written = '', picker = null, synthOpen = false, refreshKeys = null;
    const keys = new Map(), synthView = root.createSynthView(app, () => { clearTimeout(refreshKeys); refreshKeys = setTimeout(prepareKeys, 300); }, toneKnobs);

    const project = () => app.project();
    const loop = () => project().loops.find((l) => l.id === project().loop) ?? null;
    const family = (l) => M.INSTRUMENTS[l.instrument].family;
    const hear = (note) => player.auditionNote(loop(), note).catch(app.fail);
    // What the keys play: the loop that is being tried out in the list of loops, or the open one.
    const sounding = () => picker?.loop ?? loop();
    const chordOf = (p) => player.pitchesOf(p, M.STYLES[sounding().style].shape).filter((x) => x >= LOWEST && x <= HIGHEST);
    // With the notes that are being recorded right now.
    const shown = (l) => [...visible(l), ...app.recorder.notesOf(l)];
    const option = (value, textContent) => element('option', { value, textContent });
    const group = (label, options) => { const g = element('optgroup', { label }); g.append(...options); return g; };
    const majorMinor = (mode) => t(mode === 'minor' ? 'Minor' : 'Major');

    // ---- Drawing ----

    function render() {
      const l = loop();
      if (selected && !l?.notes.includes(selected)) selected = null;
      renderList();
      $('loop-empty').hidden = Boolean(l);
      const knobs = Boolean(l) && M.hasSynth(l.instrument) && synthOpen;
      for (const id of ['loop-tools', 'loop-editor', 'note-tools']) $(id).hidden = !l;
      $('roll-scroller').hidden = !l;
      $('all-knobs').hidden = !l || !M.hasSynth(l.instrument);
      $('all-knobs').textContent = knobs ? `${t('Fewer knobs')} ▾` : `${t('All knobs')} ▴`;
      $('all-knobs').setAttribute('aria-expanded', knobs);
      // All knobs include the few that are shown otherwise.
      $('loop-tone').hidden = knobs;
      $('synth-modules').hidden = $('synth-keys').hidden = !knobs;
      $('loop-editor').classList.toggle('open', knobs);
      if (!l) { picker.embed(); return; }
      renderTools(l);
      renderLoop(l);
      renderSound(l);
      if (knobs) synthView.render(l); else $('loop-tone').replaceChildren(...soundControls(l, sounded), toneKnobs(l));
      renderRoll(true);
      prepareKeys();
    }

    function prepareKeys() { const l = sounding(); if (l) player.prepareNotes(l, [...TYPED].map((_, i) => chordOf(typedFrom(l) + i)).filter((x) => x.length), KEY_VELOCITY); }

    // How far the letter keys were moved from where they start. Only for this visit: the notes of the loop stay as they are.
    const moves = new Map();
    // Where they start also depends on the instrument and the octave of the loop, so the end of the keyboard is only checked here.
    function typedFrom(l) {
      let from = M.typedFrom(l) + (moves.get(l.id) ?? 0);
      while (from < LOWEST) from += 12;
      while (from + 12 > HIGHEST) from -= 12;
      return from;
    }
    function moveTyped(by) {
      const l = sounding(), next = typedFrom(l) + by;
      if (!canType(next)) return;
      releaseAll(performance.now());
      moves.set(l.id, next - M.typedFrom(l));
      $('octave-here').hidden = true;
      prepareKeys();
      showPressed();
      if (!picker.loop) reveal(next, next + 12);
      report(t('The letter keys play from {note}', { note: noteName(next) }));
    }
    const canType = (from) => from >= LOWEST && from + 12 <= HIGHEST;
    // Offers the octave under the pointer to the letters, over its whole height so that it can be reached from every key.
    function offerOctave(e) {
      const p = view.high - Math.floor((e.clientY - $('roll-keys').getBoundingClientRect().top) / view.row), from = p - (p % 12), here = $('octave-here'), now = typedFrom(loop());
      here.hidden = e.pointerType !== 'mouse' || e.buttons > 0 || from === now || !canType(from);
      if (here.hidden) return;
      const scroller = $('roll-scroller'), top = Math.max((view.high - from - 11) * view.row, scroller.scrollTop), end = Math.min((view.high - from + 1) * view.row, scroller.scrollTop + roomOf(scroller.clientHeight));
      here.style.height = `${end - top}px`;
      here.style.setProperty('--top', `${top}px`);
      here.onclick = () => moveTyped(from - typedFrom(loop()));
    }
    function openOctaves(e) {
      e.preventDefault();
      // A finger that holds a key plays a long note.
      if (e.pointerType === 'touch' || document.body.classList.contains('locked')) return;
      const now = typedFrom(loop()), octaves = [];
      for (let from = HIGHEST - 12; from >= LOWEST; from -= 12) octaves.push([noteName(from), () => moveTyped(from - now), from === now]);
      $('octave-here').hidden = true;
      app.openMenu([t('Letter keys play from'), ...octaves], e.clientX, e.clientY);
    }
    // Returns whether the key moves the letters. A slider uses the same keys for itself.
    function moveKey(e) {
      const by = { PageUp: 12, PageDown: -12 }[e.key];
      if (!by || !loop() || e.target.type === 'range') return false;
      e.preventDefault();
      moveTyped(by);
      return true;
    }

    function led(on, label, toggle, only) {
      const b = element('button', { className: 'led', title: t('Plays along: on or off. Right-click: only this one') });
      b.setAttribute('aria-label', t('{name} on', { name: label }));
      b.setAttribute('aria-pressed', on);
      b.onclick = () => { const message = toggle(); commit(); renderList(); report(message); };
      b.oncontextmenu = (e) => { e.preventDefault(); only(); commit(); renderList(); };
      return b;
    }

    // The selected loop plays anyway, whatever its own switch says.
    function alone(l, beat = null) {
      for (const other of project().loops) if (other.id !== project().loop) other.along = other === l;
      project().backing = beat;
    }

    function openLed(label) {
      const b = led(true, label, () => {}, () => alone(loop()));
      b.title = t('The selected loop always plays');
      b.setAttribute('aria-disabled', true);
      b.onclick = () => report(t('The selected loop always plays'));
      return b;
    }

    function renderList() {
      const jam = P.jamOf(project());
      $('jam-to-song').hidden = jam.loops.length + (jam.beat ? 1 : 0) < 2;
      app.keepFocus($('loop-list'), () => $('loop-list').replaceChildren(...project().loops.map((l) => {
        const b = element('button', { className: `source${M.hasSynth(l.instrument) ? ' synth' : ''}`, textContent: l.name, title: t('{name}. Double-click to rename, right-click for options, drag to reorder', { name: l.name }) });
        b.dataset.icon = M.INSTRUMENTS[l.instrument].family;
        b.setAttribute('aria-pressed', l.id === project().loop);
        // The first click redraws the list, so a dblclick event would never reach this button.
        b.onclick = (e) => { if (e.detail === 2) rename(l); else open(l); };
        b.oncontextmenu = (e) => { e.preventDefault(); open(l); openOptions(e.clientX, e.clientY); };
        b.onpointerdown = (e) => pressLoop(e, l, b);
        b.onkeydown = (e) => { if (!app.recorder.active) sortWithKeys(e, (by) => moveLoop(l, by)); };
        const item = element('div', { className: 'loop-item' }, l.id === project().loop ? openLed(l.name) : led(l.along, l.name, () => { l.along = !l.along; return ''; }, () => alone(l)), b);
        item.dataset.loop = l.id;
        return item;
      })));
      renderBeats();
      if (project().loop !== listed) showOpen();
      listed = project().loop;
    }

    // The beats of the Beat tab. One at a time can play along, to find a melody that suits it.
    function renderBeats() {
      $('jam-beats').hidden = !loop();
      app.keepFocus($('beat-list'), () => $('beat-list').replaceChildren(...project().patterns.map((p) => {
        const on = p.id === project().backing, toggle = () => {
          project().backing = on ? null : p.id;
          return on ? t('{name} no longer plays along', { name: p.name }) : P.rowsWithSteps(project(), p).length ? t('{name} plays along with the melody', { name: p.name }) : t('This beat is still empty');
        };
        const press = () => { const message = toggle(); commit(); renderList(); report(message); };
        const b = element('button', { className: 'source pattern', textContent: p.name, title: t('{name}. Click to let it play along, double-click to edit it', { name: p.name }) });
        b.setAttribute('aria-pressed', on);
        // The first click redraws the list, so a dblclick event would never reach this button. It has also switched the beat, which the second one takes back.
        b.onclick = (e) => { press(); if (e.detail === 2 && !app.phone.matches) app.editPattern(p.id); };
        b.oncontextmenu = (e) => { e.preventDefault(); app.openMenu([[on ? t('Stop playing along') : t('Play along'), press], [t('Edit pattern'), () => app.editPattern(p.id)]], e.clientX, e.clientY); };
        return element('div', { className: 'loop-item' }, led(on, p.name, toggle, () => alone(null, p.id)), b);
      })));
    }

    // A finger scrolls the list. It moves loops with the menu.
    function pressLoop(e, l, button) {
      if (e.button !== 0 || e.pointerType === 'touch' || app.recorder.active) return;
      dragToSort(e, {
        items: () => [...$('loop-list').children], item: button.closest('.loop-item'), handle: button, press: () => {}, cancel: renderList,
        sorted(els) {
          const order = els.map((el) => el.dataset.loop);
          project().loops.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
          loopsMoved(l);
        },
      });
    }

    function moveLoop(l, by) { if (moveBy(project().loops, l, by)) loopsMoved(l); }

    function loopsMoved(l) {
      commit(); renderList();
      $('loop-list').children[project().loops.indexOf(l)].querySelector('.source').focus();
    }

    // The list scrolls by itself: a new loop is added at its end, and the settings below take more or less of its height.
    function showOpen() {
      const open = $('loop-list').querySelector('[aria-pressed="true"].source');
      if (!open) return;
      const { top, bottom } = open.getBoundingClientRect(), list = $('loop-list').getBoundingClientRect();
      $('loop-list').scrollTop += Math.max(0, bottom - list.bottom) + Math.min(0, top - list.top);
    }

    function renderTools(l) {
      $('loop-instrument').value = l.instrument;
      $('loop-style').replaceChildren(...Object.entries(M.STYLES).filter(([id]) => M.styleFits(id, l.instrument)).map(([id, s]) => option(id, t(s.name))));
      $('loop-style').value = l.style;
      $('loop-key').value = l.key;
      $('loop-progression').querySelector('[value=""]').hidden = l.progression !== null;
      $('loop-progression').value = l.progression ?? '';
      $('loop-bars').value = l.bars;
      $('loop-energy').value = l.energy;
      $('loop-energy').setAttribute('aria-valuetext', app.percent(l.energy));
      $('loop-idea').disabled = $('loop-energy').disabled = l.style === 'own';
    }

    // The keyboard is always there from end to end. The rows are as high as they need to be for two octaves to fit.
    function layout(l) {
      const box = $('roll-scroller').getBoundingClientRect(), steps = P.loopTicks(l) / STEP, side = $('roll-keys').offsetWidth, pitches = shown(l).map((n) => n.p);
      const low = Math.min(LOWEST, ...pitches), high = Math.max(HIGHEST, ...pitches), room = roomOf(box.height);
      return { loop: l.id, low, high, rows: high - low + 1, row: Math.min(18, Math.max(11, Math.floor(room / 25))), step: Math.max(9, (box.width - side - 14) / steps), steps };
    }
    const roomOf = (height) => height - $('roll-chords').offsetHeight - $('roll-velocity').offsetHeight - 14;

    // Scrolls until the pitches from `low` to `high` are in view, with a little space around them. `center` also moves when they already are.
    function reveal(low, high, center = false) {
      const scroller = $('roll-scroller'), room = roomOf(scroller.clientHeight), top = (view.high - high) * view.row, bottom = (view.high - low + 1) * view.row, edge = view.row * 2;
      if (center) scroller.scrollTop = (top + bottom - room) / 2;
      else if (top - edge < scroller.scrollTop) scroller.scrollTop = top - edge;
      else if (bottom + edge > scroller.scrollTop + room) scroller.scrollTop = bottom + edge - room;
    }
    function isShown(p) { const s = $('roll-scroller'), y = (view.high - p) * view.row; return y >= s.scrollTop && y + view.row <= s.scrollTop + roomOf(s.clientHeight); }
    // Where most of the notes are.
    function revealNotes(l) {
      const pitches = visible(l).map((n) => n.p).sort((a, b) => a - b), rows = Math.floor(roomOf($('roll-scroller').clientHeight) / view.row);
      const low = pitches[0], high = pitches.at(-1), middle = !pitches.length ? M.RANGES[family(l)].middle : high - low < rows ? (low + high) / 2 : pitches[pitches.length >> 1];
      reveal(middle, middle, true);
    }
    const visible = (l) => l.notes.filter((n) => n.t < P.loopTicks(l));

    function canvas(el, width, height) {
      const scale = Math.min(devicePixelRatio || 1, 2), g = el.getContext('2d');
      el.width = Math.round(width * scale); el.height = Math.round(height * scale);
      el.style.width = `${width}px`; el.style.height = `${height}px`;
      g.scale(scale, scale);
      return g;
    }

    // follow: the notes may have been replaced, so they are brought into view. While they are drawn by hand, nothing may scroll.
    function renderRoll(follow = false) {
      const l = loop();
      if (!l || !$('roll-scroller').offsetWidth) return;
      const before = view, scroller = $('roll-scroller'), pitches = visible(l).map((n) => n.p), now = pitches.join(), replaced = follow && now !== written;
      const middle = before && before.high - (scroller.scrollTop + roomOf(scroller.clientHeight) / 2) / before.row;
      view = layout(l);
      written = now;
      const bar = (P.loopTicks(l) / l.bars / STEP) * view.step;
      $('roll-chords').replaceChildren(...l.chords.map((chord, i) => {
        const s = element('select', { title: t('Chord in bar {n}', { n: i + 1 }) }), list = M.CHOICES[l.mode];
        s.setAttribute('aria-label', t('Chord in bar {n}', { n: i + 1 }));
        s.append(...(list.includes(chord) ? list : [chord, ...list]).map((c) => option(c, M.chordName(c, l.key))));
        s.value = chord;
        s.style.width = `${bar - 4}px`;
        s.onchange = () => changeChord(i, s.value);
        return s;
      }));
      drawKeys(l);
      draw();
      if (before?.loop !== l.id) revealNotes(l);
      else if (before.row !== view.row || before.high !== view.high) scroller.scrollTop = (view.high - middle) * view.row - roomOf(scroller.clientHeight) / 2;
      if (replaced && pitches.some((p) => !isShown(p))) revealNotes(l);
    }

    function drawKeys(l) {
      const w = $('roll-keys').offsetWidth, g = canvas($('roll-keys'), w, view.rows * view.row), pressed = new Set([...keys.values()].flatMap((k) => k.pitches));
      const accent = getComputedStyle(document.body).getPropertyValue('--accent'), from = typedFrom(l), size = Math.min(11, view.row - 1), black = Math.round(w * 0.6);
      const y = (p) => (view.high - p) * view.row;
      g.textBaseline = 'middle';
      g.fillStyle = '#0b0d0e'; g.fillRect(0, 0, w, view.rows * view.row);
      for (const dark of [false, true]) for (let p = view.low; p <= view.high; p++) {
        if (isBlack(p) !== dark) continue;
        // A white key also reaches half behind the black ones beside it.
        const top = y(p) - (!dark && isBlack(p + 1) && p < view.high ? view.row / 2 : 0), end = y(p) + view.row + (!dark && isBlack(p - 1) && p > view.low ? view.row / 2 : 0), long = dark ? black : w - 1;
        const shine = g.createLinearGradient(0, 0, long, 0);
        for (const [at, color] of dark ? [[0, '#15181a'], [0.82, '#3a4246'], [0.9, '#565f64'], [1, '#0d0f10']] : [[0, '#b9c0c3'], [0.2, '#e9edee'], [0.96, '#f4f6f6'], [1, '#aab2b6']]) shine.addColorStop(at, color);
        g.fillStyle = pressed.has(p) ? accent : shine;
        g.beginPath(); g.roundRect(0, top + 0.5, long, end - top - 1, [0, 3, 3, 0]); g.fill();
      }
      for (let p = view.low; p <= view.high; p++) {
        const letter = TYPED[p - from];
        if (letter) {
          g.font = `600 ${size}px system-ui`; g.textAlign = 'center';
          g.fillStyle = isBlack(p) ? '#dfe5e7' : '#8a5a1c';
          g.fillText(letter.toUpperCase(), isBlack(p) ? black - 9 : black + (w - black) / 2 - (p % 12 === 0 ? 4 : 0), y(p) + view.row / 2 + 0.5);
        }
        if (p % 12 === 0) {
          g.font = `700 ${size}px system-ui`; g.textAlign = 'left'; g.fillStyle = '#22282b';
          g.fillText(noteName(p), 5, y(p) + view.row / 2 + 0.5);
        }
      }
    }

    function draw() {
      const l = loop(), { step, row, rows, high, low, steps } = view, width = steps * step, g = canvas($('roll'), width, rows * row);
      const accent = getComputedStyle(document.body).getPropertyValue('--accent'), barSteps = steps / l.bars, beats = P.beatsIn(l.meter, 0, P.loopTicks(l));
      g.fillStyle = '#1f2427'; g.fillRect(0, 0, width, rows * row);
      l.chords.forEach((name, bar) => {
        const { offset, tones } = M.parse(name), inside = tones.map((x) => (l.key + offset + x) % 12);
        for (let p = low; p <= high; p++) {
          g.fillStyle = inside.includes(p % 12) ? '#33403c' : isBlack(p) ? '#1b1f22' : '#24292c';
          g.fillRect(bar * barSteps * step, (high - p) * row, barSteps * step, row - 1);
        }
      });
      for (let p = low; p <= high; p++) if (p % 12 === 0) { g.fillStyle = '#ffffff30'; g.fillRect(0, (high - p + 1) * row - 1, width, 1); }
      for (let i = 0; i <= steps; i++) { g.fillStyle = '#ffffff0a'; g.fillRect(i * step, 0, 1, rows * row); }
      for (const b of beats) { g.fillStyle = b.bar ? '#0b0d0e' : '#ffffff1c'; g.fillRect((b.tick / STEP) * step - (b.bar ? 1 : 0), 0, b.bar ? 2 : 1, rows * row); }
      for (const n of shown(l)) {
        const { x, y, w } = boxOf(n);
        g.globalAlpha = (n.m ? 0.35 : 0.55) + (0.45 * n.v) / 127;
        g.fillStyle = n === selected ? '#fff' : accent;
        g.beginPath(); g.roundRect(x + 1, y + 1, w, row - 2, Math.min(3, row / 3)); g.fill();
      }
      g.globalAlpha = 1;
      if (selected && byFinger) {
        const x = handleAt(selected), y = boxOf(selected).y + row / 2;
        g.fillStyle = '#fff'; g.strokeStyle = '#14181a';
        g.beginPath(); g.roundRect(x, y - HANDLE_HEIGHT / 2, HANDLE, HANDLE_HEIGHT, 5); g.fill(); g.stroke();
        g.fillStyle = '#14181a';
        for (const line of [5, 8]) g.fillRect(x + line, y - 6, 1, 12);
      }
      showSelected();
      const v = canvas($('roll-velocity'), width, 56);
      v.fillStyle = '#14171a'; v.fillRect(0, 0, width, 56);
      for (const n of shown(l)) { v.fillStyle = n === selected ? '#fff' : accent; const h = (n.v / 127) * 52; v.globalAlpha = 0.75; v.fillRect((n.t / STEP) * step + 1, 56 - h, Math.max(3, step * 0.6), h); }
      v.globalAlpha = 1;
      v.fillStyle = '#ffffff66'; v.fillRect(0, Math.round(56 - (NORMAL_VELOCITY / 127) * 52), width, 1);
    }

    const TONE = [
      { id: 'brightness', label: 'Brightness', hint: 'makes the sound duller or brighter' },
      { id: 'ring', label: 'Sustain', hint: 'how long the notes keep sounding' },
      { id: 'drive', label: 'Grit', hint: 'makes the instrument rougher, like a distorted guitar' },
      { id: 'chorus', label: 'Chorus', hint: 'makes it wide and soft, as if several played at once' },
      { id: 'space', label: 'Room', hint: 'puts the instrument into a room, from dry to spacious' },
    ];
    // The Gain of an amplifier is the same setting as Grit, and the synth has its own knobs for brightness and length.
    const hasTone = (l, id) => !(M.hasAmp(l.instrument) ? ['drive'] : M.hasSynth(l.instrument) ? M.MAKERS[l.instrument].REPLACED : []).includes(id);
    function renderLoop(l) {
      $('loop-name').textContent = l.name;
      $('loop-info').textContent = `${M.KEYS[l.key]} ${majorMinor(l.mode)}`;
      const labelled = (label, control) => element('span', {}, control, element('span', { textContent: label }));
      app.mixer.replace($('loop-controls'), labelled(t('Pan'), app.panKnob(l)), labelled(t('Volume'), app.volumeKnob(l)));
    }

    function renderSound(l) {
      app.mixer.replace($('loop-sound-box'), app.soundBox.box(l, sounded));
    }

    function ampControls(l, changed) {
      const home = app.soundBox.baseOf(l).tone, dial = (v) => (v * 10).toFixed(1);
      const type = element('select', { className: 'amp-type' }, ...Object.entries(M.AMPS).map(([id, name]) => option(id, t(name))));
      type.value = l.tone.amp;
      type.setAttribute('aria-label', t('Amp type'));
      app.explain(type, t('Amp type'), t('from clean to heavily distorted. Gain sets how much'));
      type.onchange = () => { l.tone.amp = type.value; changed(); };
      const setting = (field, label, hint) => [field, t(label), { min: 0, max: 1, neutral: home[field], show: dial, hint: t(hint) }];
      return element('div', { className: 'amp' }, type, app.mixer.knobs(l.tone, t('Amp'), [
        setting('drive', 'Gain', 'how strongly the amp distorts'), setting('bass', 'Bass', 'more or less low end, for a thick or tight sound'),
        setting('middle', 'Middle', 'turn it down for metal, up for solos that cut through'), setting('treble', 'Treble', 'more or less bite'),
        setting('presence', 'Presence', 'the sparkle and sizzle at the very top'),
      ]));
    }

    // What only some instruments have.
    const soundControls = (l, changed) => (M.hasSynth(l.instrument) ? [synthView.controls(l)] : M.hasAmp(l.instrument) ? [ampControls(l, changed)] : []);

    function toneKnobs(l) {
      const home = app.soundBox.baseOf(l).tone;
      return app.mixer.knobs(l.tone, l.name, TONE.filter(({ id }) => hasTone(l, id))
        .map(({ id, label, hint }) => [id, t(label), { min: 0, max: 1, neutral: home[id], show: app.percent, hint: t(hint) }]));
    }

    // ---- Changing loops ----

    const changed = (note = '') => { commit(); render(); app.showSettings(); if (note) report(note); };
    function sounded(note, switched = false) {
      if (switched) showSynth();
      changed(note);
      if (switched) toKnobs();
    }
    // Stays open for other instruments, which have no knobs to show, so that undo leads back to the knobs.
    function showSynth() { synthOpen ||= M.hasSynth(loop().instrument); selected = null; }
    // On a phone the knobs begin below the settings of the loop.
    function toKnobs() { if (app.phone.matches && !$('synth-modules').hidden) $('loop-sound').scrollIntoView(); }
    const open = (l) => { project().loop = l.id; selected = null; changed(); };

    async function rename(l) {
      const name = await app.askName(t('Rename loop'), l.name);
      if (name) { l.name = name; changed(); }
    }

    const isSound = (starter) => starter.item?.kind === 'sound';
    // The first loop of a new project sets the tempo it feels right at.
    function setsTempo(starter) { const { loops, song, patterns } = project(); return (starter.style !== 'own' || starter.item) && !isSound(starter) && !loops.length && !song.clips.length && patterns.length === 1; }

    // The loop, and the channel it brings with it: null when that is neutral.
    function make(starter) {
      const { item, name, instrument } = starter;
      if (!item) return { loop: P.newLoop(project(), starter, loop()), strip: null };
      const strip = P.stripOfKept(item.project);
      if (!isSound(starter)) return { loop: P.keptLoop(project(), item.project, name), strip };
      const empty = P.newLoop(project(), { name, instrument, style: 'own', progression: 'pop', key: 0, bars: 4 }, loop());
      return { loop: { ...empty, tone: P.soundFrom(item.project).tone, sound: item.id }, strip };
    }
    // Always the same id, so of several quick clicks only the newest is rendered.
    const draft = (starter) => { const made = make(starter); return { loop: { ...made.loop, id: 'preview' }, strip: made.strip, bpm: setsTempo(starter) ? starter.bpm : project().bpm }; };

    // sounding: the preview was playing, so the melody goes on.
    const add = app.guarded(async (starter, sounding = false) => {
      const { loops, mixer } = project(), like = loop(), empty = starter.style === 'own' && (!starter.item || isSound(starter)), retime = setsTempo(starter);
      const { loop: made, strip } = make(starter), { name } = made, synth = M.hasSynth(made.instrument);
      if (strip && P.freeLoopMixer(project()) === null) throw new Error(t('there is no free mixer number left. Delete a loop first'));
      P.clearLeftover(project(), made.mixer);
      if (strip) mixer.strips[made.mixer] = strip;
      if (retime) project().bpm = starter.bpm;
      loops.push(made);
      project().loop = made.id;
      showSynth();
      const added = retime ? t('{name} added, tempo set to {bpm} BPM', { name, bpm: starter.bpm }) : t('{name} added', { name });
      const note = synth ? [added, t('Turn the knobs and play with the keys A to K')].join('. ') : empty ? t('Empty loop added. Click in the grid to add notes')
        : starter.item ? [added, like && clash()].filter(Boolean).join('. ') : like ? t('{name} added with the key and chords of {other}, so they fit together', { name, other: like.name }) : added;
      changed(note);
      toKnobs();
      // Starting clears the message.
      if (sounding && await app.startPlaying()) report(note);
    });

    function rewrite(note = '', lost = atRisk(loop())) {
      P.writeLoop(loop());
      changed(lost ? t('Your own notes were replaced. Undo brings them back') : note);
    }

    // Loops with different chords sound wrong together, and nothing else on the screen would say why.
    function clash() {
      const l = loop(), chords = (x) => x.chords.map((c) => M.chordName(c, x.key)).join();
      return project().loops.some((o) => o !== l && o.along && chords(o) !== chords(l)) ? t('Other loops still play different chords. Choose Options, Use these chords in all loops') : '';
    }

    // What to say about notes that no longer had a place.
    const lost = (n) => (n ? t('Notes that did not fit: {n}. Undo brings them back', { n }) : '');

    function shift(l, by) {
      const before = l.notes.length;
      l.notes = l.notes.map((n) => ({ ...n, p: n.p + by })).filter((n) => n.p >= 12 && n.p <= HIGHEST);
      return lost(before - l.notes.length);
    }

    function changeKey(key) {
      const l = loop(), by = ((key - l.key + 17) % 12) - 5;
      l.key = key;
      if (!l.edited) return rewrite(clash());
      changed([shift(l, by), clash()].filter(Boolean).join('. '));
    }

    function changeOctave(by) {
      const l = loop(), next = l.octave + by;
      if (Math.abs(next) > 2) return report(t('The loop cannot go any further'));
      l.octave = next;
      if (!l.edited) return rewrite();
      changed(shift(l, by * 12));
    }

    function changeBars(bars) {
      const l = loop(), before = P.loopTicks(l);
      l.chords = M.fitChords(l.progression ? M.PROGRESSIONS[l.progression].chords : l.chords, bars);
      l.bars = bars;
      if (!l.edited) return rewrite();
      const after = P.loopTicks(l), notes = l.notes.filter((n) => n.t < before);
      l.notes = [];
      for (let at = 0; at < after; at += before) l.notes.push(...notes.map((n) => ({ ...n, t: n.t + at })).filter((n) => n.t < after));
      changed(lost(notes.filter((n) => n.t >= after).length));
    }

    function changeProgression(id) {
      const l = loop(), { mode, chords } = M.PROGRESSIONS[id];
      Object.assign(l, { progression: id, mode, chords: M.fitChords(chords, l.bars) });
      rewrite(clash());
    }

    function changeChord(bar, chord) {
      const l = loop();
      l.chords[bar] = chord;
      l.progression = null;
      if (!l.edited || l.style === 'own') return rewrite(clash());
      const own = l.notes, size = P.loopTicks(l) / l.bars, inBar = (n) => n.t >= bar * size && n.t < (bar + 1) * size;
      P.writeLoop(l);
      l.notes = [...own.filter((n) => !inBar(n)), ...l.notes.filter(inBar)];
      l.edited = true;
      changed(t('New notes in bar {n}. The other bars keep yours', { n: bar + 1 }));
    }

    function newIdea() {
      const l = loop(), lost = l.edited, before = JSON.stringify(l.notes);
      for (let tries = 0; tries < 20; tries++) {
        l.seed++;
        P.writeLoop(l);
        if (JSON.stringify(l.notes) !== before) return changed(lost ? t('Your own notes were replaced. Undo brings them back') : t('Here is another version'));
      }
      changed(t('This style has only one version. Try another style or move Fullness'));
    }

    function shareChords() {
      const l = loop(), others = project().loops.filter((o) => o !== l), lost = others.some(atRisk);
      if (!others.length) return report(t('There are no other loops yet'));
      for (const o of others) {
        Object.assign(o, { key: l.key, mode: l.mode, progression: l.progression, chords: [...l.chords], bars: l.bars, meter: l.meter });
        P.writeLoop(o);
      }
      changed(lost ? t('All loops use these chords now. Your own notes in them were replaced. Undo brings them back') : t('All loops use these chords now'));
    }

    const duplicate = app.guarded(() => {
      const l = loop(), copy = { ...structuredClone(l), id: P.newId('l'), name: P.uniqueName(t('{name} copy', { name: l.name }).slice(0, 40), project().loops), along: false };
      P.ownChannel(project(), copy);
      project().loops.splice(project().loops.indexOf(l) + 1, 0, copy);
      project().loop = copy.id;
      changed(t('{name} copied', { name: l.name }));
    });

    const keep = app.guarded(async () => {
      const l = loop();
      if (!l.notes.length) { report(t('This loop is still empty'), true); return; }
      const item = await app.favorites.save('loop', l.name, P.loopAlone(project(), l));
      if (item) report(t('Saved {name}. You find it in Add loop, Favorites', { name: item.name }));
    });

    const remove = app.guarded(async () => {
      const l = loop(), { loops, song } = project(), at = loops.indexOf(l), gone = song.clips.filter((c) => c.loop === l.id).length;
      if (!(await app.favorites.confirmDeletion(l.name, gone))) return;
      loops.splice(at, 1);
      project().loop = (loops[at] ?? loops[at - 1])?.id ?? null;
      song.clips = song.clips.filter((c) => c.loop !== l.id);
      changed(gone ? t('Deleted {name} and its {n} blocks in the song. Undo brings them back', { name: l.name, n: gone }) : t('Deleted {name}. Undo brings it back', { name: l.name }));
    });

    function openOptions(x, y) {
      app.openMenu([[t('Rename'), () => rename(loop())], [t('Duplicate'), duplicate], [t('Add to song'), () => app.songView.appendLoop(loop())], [t('Save loop to favorites'), keep], [t('Play only this loop'), () => { alone(loop()); commit(); renderList(); }], null,
        [t('All notes one octave higher'), () => changeOctave(1)], [t('All notes one octave lower'), () => changeOctave(-1)], [t('Use these chords in all loops'), shareChords], null, ...sortEntries(project().loops, loop(), (by) => moveLoop(loop(), by), app.phone.matches), [t('Delete'), remove]], x, y);
    }

    // ---- Piano roll ----

    const roll = $('roll');
    const at = (e) => { const b = roll.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top, tick: ((e.clientX - b.left) / view.step) * STEP, pitch: view.high - Math.floor((e.clientY - b.top) / view.row) }; };
    const noteAt = ({ tick, pitch }) => visible(loop()).findLast((n) => n.p === pitch && tick >= n.t && tick < n.t + Math.max(n.l, STEP / 2));
    const snap = (tick) => Math.floor(tick / STEP) * STEP;
    function erase(note) { const l = loop(); l.notes.splice(l.notes.indexOf(note), 1); l.edited = true; if (selected === note) selected = null; }
    function addNote(tick, p) { selected = { t: tick, l: lastLength, p, v: NORMAL_VELOCITY }; loop().notes.push(selected); loop().edited = true; }

    const boxOf = (n) => ({ x: (n.t / STEP) * view.step, y: (view.high - n.p) * view.row, w: Math.max(4, (n.l / STEP) * view.step - 1) });
    // The handle stays inside the grid, also for a note at its end.
    const handleAt = (n) => { const { x, w } = boxOf(n); return Math.min(x + w, view.steps * view.step - HANDLE); };
    // What a finger that starts here drags: the length or the place of the selected note, or nothing, so that it scrolls.
    function grabAt({ x, y }) {
      if (!selected) return null;
      const box = boxOf(selected), handle = handleAt(selected);
      if (Math.abs(y - box.y - view.row / 2) > REACH) return null;
      if (x >= handle && x < handle + HANDLE + REACH) return 'resize';
      return x >= Math.min(box.x, handle - REACH) - REACH / 2 && x < handle ? 'move' : null;
    }
    // Browsers decide when a touch starts whether it may scroll, so touch-action would come too late.
    roll.addEventListener('touchstart', (e) => { if (drag || (e.touches.length === 1 && grabAt(at(e.touches[0])))) e.preventDefault(); }, { passive: false });

    function touchRoll(e) {
      const point = at(e);
      byFinger = true;
      // The first finger again: what came before has ended, even if its end was missed because the workspace was left.
      if (e.isPrimary) drag = tap = null;
      if (drag) return;
      // A second finger is no tap.
      if (tap) { tap = null; return; }
      tap = { id: e.pointerId, x: e.clientX, y: e.clientY, point, mode: grabAt(point), note: selected };
    }
    function moveTouch(e) {
      if (e.pointerId !== tap.id || tap.moved || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < SHAKE) return;
      tap.moved = true;
      if (tap.mode) { drag = { id: tap.id, mode: tap.mode, note: tap.note, from: tap.point, before: { ...tap.note } }; tap = null; }
    }
    function endTap(e) {
      const { id, moved, point } = tap;
      if (e.pointerId !== id) return;
      tap = null;
      if (moved) return;
      const note = noteAt(point);
      if (note) selected = note; else addNote(snap(point.tick), point.pitch);
      hear(selected);
      commit(); renderRoll();
    }

    roll.addEventListener('contextmenu', (e) => e.preventDefault());
    roll.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return touchRoll(e);
      byFinger = false;
      const point = at(e), note = noteAt(point);
      roll.setPointerCapture(e.pointerId);
      if (e.button === 2) { drag = { id: e.pointerId, mode: 'erase' }; if (note) { erase(note); draw(); } return; }
      if (e.button !== 0) return;
      if (note) {
        selected = note;
        const right = ((note.t + note.l) / STEP) * view.step - point.x;
        drag = { id: e.pointerId, mode: right < Math.min(EDGE, ((note.l / STEP) * view.step) / 2) ? 'resize' : 'move', note, from: point, before: { ...note } };
      } else {
        addNote(snap(point.tick), point.pitch);
        drag = { id: e.pointerId, mode: 'move', note: selected, from: point, before: { ...selected } };
      }
      hear(selected);
      draw();
    });
    roll.addEventListener('pointermove', (e) => {
      if (!view || !loop()) return;
      if (tap) moveTouch(e);
      if (drag && e.pointerId !== drag.id) return;
      const point = at(e);
      if (!drag) {
        const note = e.pointerType !== 'touch' && noteAt(point);
        roll.style.cursor = !note ? 'copy' : ((note.t + note.l) / STEP) * view.step - point.x < EDGE ? 'ew-resize' : 'grab';
        return;
      }
      if (drag.mode === 'erase') { const note = noteAt(point); if (note) { erase(note); draw(); } return; }
      const { note, before, from } = drag, rows = e.pointerType === 'touch' ? Math.round((from.y - point.y) / view.row) : point.pitch - from.pitch, by = Math.round((point.tick - from.tick) / STEP) * STEP, end = P.loopTicks(loop());
      const next = drag.mode === 'resize' ? { l: Math.min(end - note.t, Math.max(STEP, before.l + by)) }
        : { t: Math.min(end - STEP, Math.max(0, before.t + by)), p: Math.min(view.high, Math.max(view.low, before.p + rows)) };
      if (Object.entries(next).every(([k, v]) => note[k] === v)) return;
      const heard = next.p !== undefined && next.p !== note.p;
      Object.assign(note, next);
      if (drag.mode === 'resize') lastLength = note.l;
      loop().edited = true;
      if (heard) hear(note);
      draw();
    });
    roll.addEventListener('pointerup', (e) => {
      if (drag?.id === e.pointerId) { drag = null; commit(); renderRoll(); }
      else if (tap) endTap(e);
    });
    roll.addEventListener('pointercancel', (e) => {
      if (tap?.id === e.pointerId) tap = null;
      if (drag?.id === e.pointerId) { drag = null; app.revert(); }
    });

    // ---- The selected note ----

    const lengthOf = (n) => Math.min(n.l, P.loopTicks(loop()) - n.t);
    const inSteps = (ticks) => (ticks / STEP).toLocaleString(locale, { maximumFractionDigits: 2 });
    function describe(n) {
      const { bar, beat, step } = P.positionIn(loop().meter, n.t);
      return t('{note} at {place}, length {n}, velocity {v}', { note: noteName(n.p), place: `${bar}.${beat}.${step}`, n: inSteps(lengthOf(n)), v: n.v });
    }
    function showSelected() {
      $('note-info').textContent = selected ? describe(selected) : t('Click or tap in the grid to add a note');
      for (const id of ['note-shorter', 'note-longer', 'note-delete']) $(id).disabled = !selected;
    }
    function revealSelected() {
      reveal(selected.p, selected.p);
      const scroller = $('roll-scroller'), room = scroller.clientWidth - $('roll-keys').offsetWidth, { x, w } = boxOf(selected);
      if (x < scroller.scrollLeft) scroller.scrollLeft = x;
      else if (x + Math.min(w, room) > scroller.scrollLeft + room) scroller.scrollLeft = x + Math.min(w, room) - room;
    }
    // The message comes last, because storing the change clears it.
    function noteChanged(message, held = false) {
      if (selected) hear(selected);
      if (!held) commit();
      renderRoll();
      if (selected) revealSelected();
      if (held) app.commitOnRelease(message); else report(message);
    }
    function changeLength(by, held) {
      const now = lengthOf(selected), next = by < 0 ? Math.min(now, Math.max(STEP, now - STEP)) : Math.min(P.loopTicks(loop()) - selected.t, now + STEP);
      if (next !== now) { selected.l = lastLength = next; loop().edited = true; }
      noteChanged(`${t('Length')}: ${inSteps(next)}`, held);
    }
    function changeVelocity(by, held) {
      const next = Math.min(127, Math.max(1, selected.v + by * VELOCITY_STEP));
      if (next !== selected.v) { selected.v = next; loop().edited = true; }
      noteChanged(`${t('Velocity')}: ${next}`, held);
    }
    function deleteSelected() {
      erase(selected);
      noteChanged(t('Note deleted. Undo brings it back'));
      roll.focus({ preventScroll: true });
    }
    function addAfter() {
      const l = loop(), tick = selected ? Math.ceil((selected.t + selected.l) / STEP) * STEP : 0, pitch = selected?.p ?? M.RANGES[family(l)].middle;
      if (tick >= P.loopTicks(l)) return report(t('There is no room after this note'));
      const there = noteAt({ tick, pitch });
      if (there) selected = there; else addNote(tick, pitch);
      noteChanged(describe(selected));
    }

    const velocityTwice = app.pressedTwice($('roll-velocity'));
    function setVelocity(e) {
      const b = $('roll-velocity').getBoundingClientRect(), tick = ((e.clientX - b.left) / view.step) * STEP, notes = visible(loop());
      if (!notes.length) return;
      const near = notes.reduce((a, n) => (Math.abs(n.t - tick) < Math.abs(a.t - tick) ? n : a)).t;
      if (Math.abs(near - tick) > STEP * 1.5) return;
      const v = velocityTwice() ? NORMAL_VELOCITY : app.levelAt((b.bottom - e.clientY) / 52, e, NORMAL_VELOCITY);
      for (const n of notes) if (n.t === near) n.v = v;
      loop().edited = true;
      report(`${t('Velocity')}: ${v}`);
      draw();
    }
    $('roll-velocity').onpointerdown = (e) => { if (e.button !== 0) return; $('roll-velocity').setPointerCapture(e.pointerId); $('roll-velocity').onpointermove = setVelocity; setVelocity(e); };
    $('roll-velocity').onpointerup = () => { $('roll-velocity').onpointermove = null; commit(); };
    $('roll-velocity').onpointercancel = () => { $('roll-velocity').onpointermove = null; app.revert(); };

    // ---- Playing ----

    // `id` is the key code or the pointer, because a letter can change while it is held down.
    function press(id, p, e) {
      if (keys.has(id) || p < LOWEST || p > HIGHEST) return;
      const pitches = chordOf(p), sound = player.press(sounding(), pitches, KEY_VELOCITY);
      keys.set(id, { pitches, sound, lift: app.recorder.press(pitches, KEY_VELOCITY, e) });
      showPressed();
    }
    function release(id, stamp) {
      const key = keys.get(id);
      if (!key) return;
      keys.delete(id);
      key.sound.release();
      key.lift(stamp);
      showPressed();
    }
    function showPressed() {
      const pressed = new Set([...keys.values()].map((k) => k.pitches[0]));
      if (picker.loop) { picker.showKeys(pressed); return; }
      synthKeys.show(pressed);
      if (loop() && view && $('roll-scroller').offsetWidth) drawKeys(loop());
    }
    const releaseAll = (stamp) => { for (const id of [...keys.keys()]) release(id, stamp); };

    $('roll-keys').onpointerdown = (e) => {
      if (e.button !== 0) return;
      $('roll-keys').setPointerCapture(e.pointerId);
      press(e.pointerId, view.high - Math.floor((e.clientY - $('roll-keys').getBoundingClientRect().top) / view.row), e);
    };
    $('roll-keys').onpointermove = offerOctave;
    $('roll-keys').oncontextmenu = openOctaves;
    $('roll-scroller').addEventListener('scroll', () => { $('octave-here').hidden = true; });
    $('roll-keys').onpointerleave = (e) => { if (e.relatedTarget !== $('octave-here')) $('octave-here').hidden = true; };
    $('octave-here').onpointerleave = (e) => { if (e.relatedTarget !== $('roll-keys')) $('octave-here').hidden = true; };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('roll-keys').addEventListener(type, (e) => release(e.pointerId, e.timeStamp));

    // Returns whether the key plays a note.
    function type(e) {
      const at = e.key.length === 1 ? TYPED.indexOf(e.key.toLowerCase()) : -1;
      if (at < 0 || !sounding()) return false;
      if (!e.repeat) { picker.hush(); press(e.code, typedFrom(sounding()) + at, e); }
      return true;
    }

    // ---- Keyboard ----

    function keydown(e) {
      const l = loop(), key = e.key.toLowerCase();
      if (e.metaKey || e.ctrlKey) return false;
      if (!l) return !e.altKey && type(e);
      if (moveKey(e)) return true;
      if (e.target === roll && key === 'enter' && !e.altKey && !e.shiftKey) { e.preventDefault(); if (!e.repeat) addAfter(); return true; }
      const move = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] }[key];
      if (e.target === roll && move) {
        e.preventDefault();
        if (e.shiftKey && !e.altKey) {
          if (!selected) report(t('Select a note first'));
          else if (move[0]) changeLength(move[0], true);
          else changeVelocity(move[1], true);
          return true;
        }
        const notes = visible(l).sort((a, b) => a.t - b.t || a.p - b.p);
        if (!selected || e.altKey) selected = notes[Math.min(notes.length - 1, Math.max(0, notes.indexOf(selected) + (move[0] || move[1])))] ?? null;
        else {
          const next = { t: Math.min(P.loopTicks(l) - STEP, Math.max(0, selected.t + move[0] * STEP)), p: Math.min(HIGHEST, Math.max(LOWEST, selected.p + move[1])) };
          if (next.t !== selected.t || next.p !== selected.p) { Object.assign(selected, next); l.edited = true; }
          renderRoll();
          app.commitOnRelease();
        }
        if (selected) { hear(selected); draw(); revealSelected(); }
        return true;
      }
      if ((key === 'delete' || key === 'backspace') && selected) { deleteSelected(); return true; }
      return !e.altKey && type(e);
    }

    // ---- Wiring ----

    const typed = { LETTERS: TYPED, first: typedFrom, type, prepare: prepareKeys };
    picker = root.createLoopPicker({ app, draft, add, press, release, releaseAll, typed });
    const synthKeys = root.createMiniKeys({ element, place: $('synth-keys'), typed, loop: () => ($('synth-keys').hidden ? null : loop()), press, release });

    const makers = Object.keys(M.MAKERS), instruments = (chip) => Object.entries(M.INSTRUMENTS).filter(([id]) => M.chipOf(id) === chip).map(([id, i]) => option(id, t(i.name)));
    $('loop-instrument').append(group(t('Shape it yourself'), makers.flatMap(instruments)), ...M.READY_FAMILIES.map((id) => group(t(M.FAMILIES[id]), instruments(id))));
    $('loop-key').append(...M.KEYS.map((name, i) => option(i, name)));
    $('loop-progression').append(option('', t('Own chords')), ...['major', 'minor'].map((mode) => group(majorMinor(mode), Object.entries(M.PROGRESSIONS).filter(([, p]) => p.mode === mode).map(([id, p]) => option(id, t(p.name))))));
    $('loop-bars').append(...[1, 2, 4, 8, 12].map((n) => option(n, n)));
    $('loop-instrument').onchange = (e) => app.soundBox.take(loop(), { instrument: e.target.value }, sounded);
    $('loop-style').onchange = (e) => {
      const l = loop(), lost = l.edited && l.notes.length > 0 && e.target.value !== 'own';
      l.style = e.target.value;
      rewrite('', lost);
    };
    $('loop-key').onchange = (e) => changeKey(Number(e.target.value));
    $('loop-progression').onchange = (e) => changeProgression(e.target.value);
    $('loop-bars').onchange = (e) => changeBars(Number(e.target.value));
    app.homing($('loop-energy'));
    app.setHome($('loop-energy'), 0.5);
    $('loop-energy').oninput = (e) => { const shown = app.percent(Number(e.target.value)); e.target.setAttribute('aria-valuetext', shown); report(`${t('Fullness')}: ${shown}`); };
    $('loop-energy').onchange = (e) => { loop().energy = Number(e.target.value); rewrite(); };
    $('loop-idea').onclick = newIdea;
    $('note-shorter').onclick = () => changeLength(-1);
    $('note-longer').onclick = () => changeLength(1);
    $('note-delete').onclick = deleteSelected;
    $('loop-to-song').onclick = () => app.songView.appendLoop(loop());
    $('all-knobs').onclick = () => { synthOpen = $('synth-modules').hidden; render(); };
    for (const [id, by, sign] of [['octave-down', -12, '▾'], ['octave-up', 12, '▴']]) { $(id).textContent = sign; $(id).onclick = () => moveTyped(by); }
    new ResizeObserver(showOpen).observe($('loop-list'));
    $('jam-to-song').onclick = () => app.songView.appendJam();
    $('loop-options').onclick = (e) => app.openBelow(e.currentTarget, openOptions);

    return {
      controls: { soundControls, toneKnobs },
      render, renderRoll: () => renderRoll(), prepareKeys, keydown, moveKey, type, release, releaseAll, add, closePicker: () => picker.close(), refreshPicker: () => picker.refresh(), rename,
      current: loop,
      changeMeter(meter) { const l = loop(); if (l) { l.meter = meter; rewrite(); } },
      showPlayhead(tick) {
        const head = $('roll-playhead'), l = loop();
        head.hidden = tick === null || !l || !view;
        if (!head.hidden) head.style.transform = `translateX(${((tick % P.loopTicks(l)) / STEP) * view.step}px)`;
        if (!l || $('roll-scroller').hidden || !app.recorder.includes(l)) return;
        const notes = app.recorder.notesOf(l), text = notes.map((n) => `${n.t}/${n.l}/${n.p}`).join();
        if (text === drawn) return;
        drawn = text;
        draw();
        if (notes.length) reveal(notes.at(-1).p, notes.at(-1).p);
      },
    };
  }

  root.createLoopView = createLoopView;
})(self);
