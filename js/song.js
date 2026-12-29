(function (root) {
  'use strict';

  const P = root.DrumProject, { INSTRUMENTS } = root.DrumMelody;
  const { dragToSort, sortWithKeys, sortEntries, moveBy } = root.DrumSorting;
  const { t } = root.DrumText;
  const { BLOCK_EFFECTS, toggleEffect, settingOf, sharedSweep, speedOf, isReversed } = root.DrumBlockEffects;
  const { toOriginal, fresh } = root.DrumAudioEdit;
  const $ = (id) => document.getElementById(id);
  const BEAT = P.PPQ, STEP = P.PPQ / 4;
  const EXTRA_BARS = 8, MIN_BARS = 32;
  const FADES = { fadeIn: 'Fade in', fadeOut: 'Fade out' };

  const ICONS = {
    reverse: 'M9 5l-5.5 5L9 15zM16.5 5L11 10l5.5 5z',
    half: 'M4 15a7.2 7.2 0 1 1 12 0M10 11.5L6.5 7.5',
    stutter: 'M3 4.5v11M6.5 4.5v11M10 4.5v11M13.5 7v6M17 9v2',
    chop: 'M3 5.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M3 14.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6.6 7L17 15.5M6.6 13L17 4.5',
    tapeStop: 'M2.5 5h15v10.5h-15zM5 9.5a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M11.8 9.5a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M6.5 15.5L7.5 13h5l1 2.5',
    opening: 'M2.5 15.5C8 15.5 9.5 14 11.5 9.5S14.5 4.5 17.5 4.5',
    closing: 'M2.5 4.5C5.5 4.5 6.5 5 8.5 9.5S12 15.5 17.5 15.5',
    telephone: 'M5 3.5h2.5l1.3 3.4-1.7 1.3a9 9 0 0 0 4.7 4.7l1.3-1.7 3.4 1.3V15a1.5 1.5 0 0 1-1.6 1.5A12.5 12.5 0 0 1 3.5 5.1 1.5 1.5 0 0 1 5 3.5z',
    lofi: 'M2 10h2.5V6.5H7v-3h3V8h2.5v6h2.5v2.5h3',
    edit: 'M4 16l.8-3.4L13.5 4 16 6.5l-8.7 8.7zM11.8 5.7l2.5 2.5',
    repeat: 'M4 9V8a2.5 2.5 0 0 1 2.5-2.5H15M12.5 3L15 5.5 12.5 8M16 11v1a2.5 2.5 0 0 1-2.5 2.5H5M7.5 17L5 14.5 7.5 12',
    split: 'M10 3v14M7 6.5H3.5v7H7M13 6.5h3.5v7H13',
    copy: 'M7.5 7.5h9v9h-9zM4.5 12.5h-1v-9h9v1',
    remove: 'M4 5.5h12M8 5.5v-2h4v2M5.5 5.5l.7 11h7.6l.7-11M8.5 8.5v5M11.5 8.5v5',
    fadeIn: 'M3 15.5l14-11v11z', fadeOut: 'M3 4.5v11h14z',
  };
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS(svg.namespaceURI, 'path');
    for (const [key, value] of Object.entries({ width: 20, height: 20, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': true })) svg.setAttribute(key, value);
    path.setAttribute('d', ICONS[name]);
    svg.append(path);
    return svg;
  }

  // The timeline. `app` supplies what the views share: project access, commit, dialogs and controls.
  function createSongView(app) {
    const { element, report, commit, player, samples } = app;
    const song = () => app.project().song;
    let zoom = 24, brush = null, cursor = 0, clipboard = [], drag = null, selected = new Set(), taking = null, fadeCurve = 'linear';

    const px = (ticks) => (ticks / BEAT) * zoom;
    const length = (clip) => P.clipTicks(app.project(), clip);
    const snapSize = () => ({ bar: P.songBarTicks(app.project()), beat: BEAT, step: STEP })[$('snap').value];
    // Audio is measured in samples, so its end can lie a hair behind a line of the grid.
    const roundUp = (x) => Math.ceil(x - 0.01);
    const splits = (c, tick) => tick - c.start >= 1 && c.start + length(c) - tick >= 1;
    const snapTo = (tick, way = Math.round) => way(tick / snapSize()) * snapSize();
    // The next line of the grid before or behind a place.
    const nextLine = (tick, way) => snapTo(tick, way > 0 ? (x) => Math.floor(x + 0.01) : roundUp) + way * snapSize();
    const clipOf = (id) => song().clips.find((c) => c.id === id);
    const chosen = () => song().clips.filter((c) => selected.has(c.id));
    const trackName = (track) => track.name || t('Track {n}', { n: song().tracks.indexOf(track) + 1 });
    const patternName = (p) => t('Pattern {name}', { name: p.name });
    const audioName = (id) => library().find((a) => a.id === id)?.name ?? t('Missing audio');
    const clipName = (clip) => (clip.pattern ? patternName(P.patternOf(app.project(), clip)) : clip.loop ? P.loopOf(app.project(), clip).name : audioName(clip.audio));
    const effectNames = (clip) => (clip.effects ?? []).map((e) => t(BLOCK_EFFECTS[e].name)).join(', ');
    const sourcesOf = (kind) => ({ pattern: () => app.project().patterns, loop: () => app.project().loops, audio: library })[kind]();
    const placeText = (tick) => { const at = P.songPosition(app.project(), tick); return t('Bar {bar}', { bar: at.beat === 1 && at.step === 1 ? at.bar : `${at.bar}.${at.beat}.${at.step}` }); };
    const edit = (clip) => (clip.pattern ? app.editPattern(clip.pattern) : clip.loop ? app.editLoop(clip.loop) : editAudio(clip.audio));
    const isBrush = (kind, id) => brush?.kind === kind && brush.id === id;

    // Audio on drum rows can be placed on the timeline too.
    function library() {
      const all = new Map(song().audio.map((a) => [a.id, a]));
      for (const r of app.project().rows) if (P.isSample(r) && !all.has(r.sample)) all.set(r.sample, { id: r.sample, name: r.name, fromRow: true });
      return [...all.values()];
    }

    // ---- Drawing ----

    function render() {
      selected = new Set([...selected].filter(clipOf));
      if (brush && !sourcesOf(brush.kind).some((x) => x.id === brush.id)) brush = null;
      brush ??= { kind: 'pattern', id: app.project().current };
      renderPalette();
      renderTimeline();
    }

    function renderPalette() {
      const item = (kind, id, name, menu, icon) => {
        const b = element('button', { className: `source ${kind}`, textContent: name, title: name });
        if (icon) b.dataset.icon = icon;
        b.dataset.hint = t('Click it, then click on a track. Or drag it there. Double-click to edit it');
        b.dataset.source = id;
        b.setAttribute('aria-pressed', isBrush(kind, id));
        b.onpointerdown = (e) => startPaletteDrag(e, { kind, id });
        b.onclick = (e) => {
          if (e.detail === 2 && !app.phone.matches) return edit({ [kind]: id });
          brush = { kind, id };
          renderPalette();
          $('sources').querySelector('[aria-pressed=true]').focus();
        };
        if (kind !== 'audio') b.onkeydown = (e) => sortWithKeys(e, (by) => moveSource(kind, id, by));
        b.oncontextmenu = (e) => { e.preventDefault(); app.openMenu(menu, e.clientX, e.clientY); };
        if (!isBrush(kind, id)) return b;
        const more = element('button', { className: 'more', textContent: '⋯', title: t('Options'), onclick: () => app.openBelow(more, (x, y) => app.openMenu(menu, x, y)) });
        more.setAttribute('aria-label', t('Options'));
        more.setAttribute('aria-haspopup', 'menu');
        return element('div', { className: 'source-row' }, b, more);
      };
      app.keepFocus($('sources'), () => $('sources').replaceChildren(
        element('h3', { textContent: t('Patterns') }),
        ...app.project().patterns.map((p) => item('pattern', p.id, p.name, [
          [t('Edit pattern'), () => app.editPattern(p.id)],
          [t('Rename'), () => app.renamePattern(p)],
          ...sortEntries(app.project().patterns, p, (by) => moveSource('pattern', p.id, by), app.phone.matches),
        ])),
        ...(app.project().loops.length ? [element('h3', { textContent: t('Loops') })] : []),
        ...app.project().loops.map((l) => item('loop', l.id, l.name, [
          [t('Edit loop'), () => app.editLoop(l.id)],
          [t('Rename'), async () => { await app.loopView.rename(l); render(); }],
          ...sortEntries(app.project().loops, l, (by) => moveSource('loop', l.id, by), app.phone.matches),
        ], INSTRUMENTS[l.instrument].family)),
        element('h3', { textContent: t('Audio') }),
        ...library().map((a) => item('audio', a.id, a.name, a.fromRow ? [[t('Used by a beat row'), null]] : [
          [t('Edit audio'), () => edit({ audio: a.id })],
          [t('Rename'), async () => { const name = await app.askName(t('Rename audio'), a.name); if (name) { a.name = name; commit(); render(); } }],
          [t('Remove from song'), () => removeAudio(a)],
        ]))));
    }

    function renderTimeline() {
      const project = app.project(), bar = P.songBarTicks(project), end = P.songTicks(project);
      const bars = Math.max(MIN_BARS, Math.ceil(Math.max(end, cursor, song().loop.end, taking ? taking.start + taking.ticks : 0) / bar) + EXTRA_BARS), width = px(bars * bar);
      const sheet = $('song-sheet'), every = [1, 2, 4, 8, 16, 32].find((n) => px(bar) * n >= 34) ?? 32;
      sheet.style.setProperty('--time', `${width}px`);
      sheet.style.setProperty('--bar', `${px(bar)}px`);
      sheet.style.setProperty('--beat', `${px(project.song.meter.endsWith('/8') ? BEAT / 2 : BEAT)}px`);
      const ticks = [];
      for (let i = 0; i < bars; i += every) {
        const mark = element('span', { textContent: i + 1 });
        mark.style.left = `${px(i * bar)}px`;
        ticks.push(mark);
      }
      $('song-ruler').replaceChildren(element('div', { id: 'loop-region' }), ...ticks, element('div', { id: 'song-cursor' }));
      sheetEnd = bars * bar;
      drawMarkers();
      const named = document.activeElement.matches('.track-name') && document.activeElement.closest('.track').dataset.track;
      app.keepFocus($('tracks'), () => {
        $('tracks').replaceChildren(...project.song.tracks.map(trackRow));
        for (const clip of project.song.clips) laneOf(clip.track).append(clipElement(clip));
      });
      // Every track has its own number of blocks, so after sorting the same position can be a block, which the arrow keys would move.
      if (named) laneOf(named)?.parentElement.querySelector('.track-name').focus({ preventScroll: true });
      $('song-hint').hidden = project.song.clips.length > 0;
      $('song-loop').setAttribute('aria-pressed', project.song.loop.on);
      showSelection();
    }

    function drawMarkers() {
      const { loop } = song();
      Object.assign($('loop-region').style, { left: `${px(loop.start)}px`, width: `${px(loop.end - loop.start)}px` });
      $('loop-region').classList.toggle('on', loop.on);
      $('song-cursor').style.left = `${px(cursor)}px`;
      const ruler = $('song-ruler');
      ruler.setAttribute('aria-valuemax', sheetEnd);
      ruler.setAttribute('aria-valuenow', cursor);
      ruler.setAttribute('aria-valuetext', loop.on ? `${placeText(cursor)}. ${t('Loop section |ruler')}: ${placeText(loop.start)} – ${placeText(loop.end)}` : placeText(cursor));
    }

    let sheetEnd = 0;
    // The growing block of a microphone recording. Without a `track` it gets a new one, which is only drawn until the take is stored.
    function showTake(next) {
      const block = $('song-take'), fresh = !block || block.parentElement.parentElement.dataset.track !== (next?.track?.id ?? 'new');
      taking = next;
      if (!next) { if (block) renderTimeline(); return; }
      if (next.start + next.ticks > sheetEnd - P.songBarTicks(app.project())) { renderTimeline(); return showTake(next); }
      if (fresh) {
        block?.remove();
        $('tracks').querySelector('[data-track=new]')?.remove();
        if (!next.track) $('tracks').append(trackRow({ ...P.newTrack(song()), id: 'new', name: t('Track {n}', { n: song().tracks.length + 1 }) }));
        const lane = laneOf(next.track?.id ?? 'new'), el = element('div', { id: 'song-take', className: 'clip' }, element('span', { textContent: t('Recording') }));
        lane.append(el);
        el.style.left = `${px(next.start)}px`;
        revealRow(lane);
        revealTick(next.start);
      }
      $('song-take').style.width = `${Math.max(4, px(next.ticks))}px`;
    }

    // Scrolls only the timeline, so the Record button stays on the screen of a phone.
    function revealRow(lane) {
      const scroller = $('song-scroller'), box = scroller.getBoundingClientRect(), row = lane.getBoundingClientRect();
      if (row.bottom > box.bottom) scroller.scrollTop += row.bottom - box.bottom + 8;
      else if (row.top < box.top + 28) scroller.scrollTop -= box.top + 28 - row.top;
    }

    function revealTick(tick) {
      const scroller = $('song-scroller'), left = px(tick) - scroller.scrollLeft;
      if (left < 0 || left > scroller.clientWidth - $('song-ruler').offsetLeft - 80) scroller.scrollLeft = px(tick) - 40;
    }

    // A finished microphone recording: its audio, its block and the change to the project in one step.
    // recording: its id in the library, so both can be deleted together.
    function addTake({ id, name, recording, start, from, seconds, track }) {
      const clip = { id: P.newId('c'), track, start, audio: id, from, seconds };
      song().audio.push({ id, name, recording });
      song().clips.push(clip);
      selected = new Set([clip.id]);
      commit();
      if (app.tab() === 'song') render();
    }

    const clipButton = (clip) => $('tracks').querySelector(`[data-clip="${clip.id}"]`);
    const laneOf = (id) => $('tracks').querySelector(`[data-track="${id}"] .song-lane`);

    function trackRow(track) {
      const project = app.project(), plays = Boolean(song().solo ? song().solo === track.id : !track.muted), label = trackName(track);
      const led = element('button', { className: 'led', title: t('Click: mute. Right-click: solo') });
      led.setAttribute('aria-label', t(song().solo === track.id ? '{name}, solo' : '{name} on', { name: label }));
      led.classList.toggle('solo', song().solo === track.id);
      led.setAttribute('aria-pressed', plays);
      led.onclick = () => { app.toggleMute(song(), track); commit(); renderTimeline(); };
      led.oncontextmenu = (e) => { e.preventDefault(); app.toggleSolo(song(), track); commit(); renderTimeline(); };
      const name = element('button', { className: 'track-name', textContent: label, title: label });
      name.dataset.hint = t('Click for options, drag to move the track');
      name.setAttribute('aria-haspopup', 'menu');
      const menu = (x, y) => app.openMenu([
        [t('Rename'), async () => { const next = await app.askName(t('Rename track'), label); if (next) { track.name = next; commit(); renderTimeline(); } }],
        [t('Change color'), () => { track.color = P.TRACK_COLORS[(P.TRACK_COLORS.indexOf(track.color) + 1) % P.TRACK_COLORS.length]; commit(); renderTimeline(); }],
        ...app.listenEntries(song(), track, () => { commit(); renderTimeline(); }),
        ...sortEntries(song().tracks, track, (by) => moveTrack(track, by)),
        [t('Delete track'), () => deleteTrack(track)],
      ], x, y);
      name.onclick = () => { const b = name.getBoundingClientRect(); menu(b.left, b.bottom + 2); };
      name.oncontextmenu = (e) => { e.preventDefault(); menu(e.clientX, e.clientY); };
      name.onpointerdown = (e) => pressTrack(e, track, name);
      name.onkeydown = (e) => sortWithKeys(e, (by) => moveTrack(track, by));
      const volume = app.knob(track, 'volume', t('Volume'), { min: 0, max: 1.5, neutral: 1, show: app.percent, owner: label, hint: t('how loud everything on this track is') });
      const head = element('div', { className: 'track-head' }, led, name, volume, app.mixerBox(track, label, t('Mixer number: for audio only. Beats and loops keep their own numbers')));
      const row = element('div', { className: `track${plays ? '' : ' silent'}` }, head, element('div', { className: 'song-lane' }));
      row.dataset.track = track.id;
      row.style.setProperty('--color', track.color);
      return row;
    }

    function clipElement(clip) {
      const el = element('button', { className: `clip ${clip.pattern ? 'pattern' : clip.loop ? 'loop' : 'audio'}` }, element('span', { textContent: clip.effects ? `${clipName(clip)} · ${effectNames(clip)}` : clipName(clip) }), element('canvas'), ...Object.keys(FADES).map(fadeHandle), element('i', { className: 'edge left' }), element('i', { className: 'edge right' }));
      el.dataset.clip = clip.id;
      placeClip(el, clip);
      return el;
    }

    function fadeHandle(side) {
      const handle = element('i', { className: 'fade', title: t('Drag to fade in or out, click for more') });
      handle.dataset.fade = side;
      return handle;
    }

    function placeClip(el, clip) {
      const width = Math.max(4, px(length(clip)));
      el.style.left = `${px(clip.start)}px`;
      el.style.width = `${width}px`;
      const at = P.songPosition(app.project(), clip.start);
      el.setAttribute('aria-label', t('{name}, starts at bar {bar}', { name: clip.effects ? `${clipName(clip)} (${effectNames(clip)})` : clipName(clip), bar: at.bar }));
      const [first, last] = el.querySelectorAll('.fade'), fadeEnd = Math.max(14, px(fadeTicks(clip, 'fadeIn'))), fadeStart = Math.min(width - 14, width - px(fadeTicks(clip, 'fadeOut')));
      // Two fades that meet would put one handle on top of the other.
      const apart = Math.max(0, 18 - (fadeStart - fadeEnd)) / 2, middle = Math.min(width - 23, Math.max(23, (fadeEnd + fadeStart) / 2));
      first.style.left = `${apart ? middle - 9 : fadeEnd}px`;
      last.style.left = `${apart ? middle + 9 : fadeStart}px`;
      first.hidden = last.hidden = width < 48;
      const canvas = el.querySelector('canvas');
      drawClip(canvas, clip, width);
      drawFades(canvas, clip);
    }

    // Darkens what a fade takes away and draws its line.
    function drawFades(canvas, clip) {
      const envelope = P.envelopeOf(app.project(), clip);
      if (!envelope) return;
      const { width: w, height: h } = canvas, g = canvas.getContext('2d'), seconds = length(clip) * P.secondsPerTick(app.project());
      const line = [[0, envelope[0][1]], ...envelope, [seconds, envelope.at(-1)[1]]].map(([at, gain]) => [(at / seconds) * w, (1 - gain) * h]);
      g.resetTransform();
      const trace = (points) => { g.beginPath(); points.forEach(([x, y]) => g.lineTo(x, y)); };
      g.globalAlpha = 1;
      g.fillStyle = '#000000a0'; g.strokeStyle = '#fff'; g.lineWidth = 3;
      trace([[0, 0], ...line, [w, 0]]); g.fill();
      trace(line); g.stroke();
    }

    function drawClip(canvas, clip, width) {
      const w = (canvas.width = Math.min(4000, Math.round(width * 2))), h = (canvas.height = 64), g = canvas.getContext('2d');
      g.fillStyle = '#ffffffd0';
      if (isReversed(clip)) { g.translate(w, 0); g.scale(-1, 1); }
      g.scale(1 / speedOf(clip), 1);
      if (clip.pattern) {
        const project = app.project(), pattern = P.patternOf(project, clip), size = P.patternTicks(pattern);
        const rows = project.rows.filter((r) => Object.keys(pattern.notes[r.id] ?? {}).some((k) => k < size)), scale = w / clip.length;
        rows.forEach((row, i) => {
          for (const [tick, velocity] of Object.entries(pattern.notes[row.id])) {
            if (tick >= size) continue;
            g.globalAlpha = 0.35 + (0.65 * velocity) / 127;
            for (let at = tick - clip.offset; at < clip.length; at += size) if (at >= 0) g.fillRect(at * scale, (i / rows.length) * h, Math.max(2, STEP * 0.7 * scale), Math.max(2, h / rows.length - 3));
          }
        });
        g.globalAlpha = 0.5;
        for (let at = size - clip.offset; at < clip.length; at += size) g.fillRect(at * scale, 0, 2, h);
        return;
      }
      if (clip.loop) {
        const l = P.loopOf(app.project(), clip), size = P.loopTicks(l), notes = l.notes.filter((n) => n.t < size), scale = w / clip.length;
        const low = Math.min(...notes.map((n) => n.p)) - 1, high = Math.max(...notes.map((n) => n.p)) + 1, row = h / (high - low + 1);
        for (let at = -clip.offset; at < clip.length; at += size) {
          for (const n of notes) {
            const x = Math.max(0, at + n.t), end = Math.min(clip.length, at + n.t + n.l);
            if (at + n.t >= 0 && end > x) g.fillRect(x * scale, (high - n.p) * row, Math.max(2, (end - x) * scale - 1), Math.max(2, row - 1));
          }
          if (at > 0) { g.globalAlpha = 0.5; g.fillRect(at * scale, 0, 2, h); g.globalAlpha = 1; }
        }
        return;
      }
      const peaks = samples.peaks(clip.audio), level = P.audioLevel(clip);
      if (!peaks) return;
      const perPixel = (clip.seconds * root.DrumEngine.SR) / samples.PEAK_SIZE / w, first = (clip.from * root.DrumEngine.SR) / samples.PEAK_SIZE;
      for (let x = 0; x < w; x++) {
        let peak = 0;
        for (let k = Math.floor(first + x * perPixel); k <= first + (x + 1) * perPixel && k < peaks.length; k++) peak = Math.max(peak, peaks[k]);
        peak = Math.min(1, peak * level);
        g.fillRect(x, (h / 2) * (1 - peak), 1, Math.max(1, h * peak));
      }
    }

    function showSelection() {
      for (const el of $('tracks').querySelectorAll('.clip')) el.setAttribute('aria-pressed', selected.has(el.dataset.clip));
      showInspector();
      app.mixer.follow();
      document.querySelector('[data-song=paste]').hidden = !clipboard.length;
    }

    // ---- Changing the song ----

    const changed = (note = '') => { commit(); renderTimeline(); if (note) report(note); };
    const changedByKey = () => { renderTimeline(); app.commitOnRelease(); };

    function make(source, track, start) {
      const base = { id: P.newId('c'), track, start: Math.max(0, start) };
      if (source.kind === 'pattern') {
        const pattern = app.project().patterns.find((p) => p.id === source.id);
        return { ...base, pattern: pattern.id, length: P.patternTicks(pattern), offset: 0 };
      }
      if (source.kind === 'loop') return { ...base, loop: source.id, length: P.loopTicks(app.project().loops.find((l) => l.id === source.id)), offset: 0 };
      const buffer = samples.buffer(source.id);
      if (!buffer) throw new Error(t('an imported audio file is missing. Replace or delete it first'));
      return { ...base, audio: source.id, from: 0, seconds: buffer.duration };
    }

    function append(pattern) {
      const project = app.project(), bar = P.songBarTicks(project), start = roundUp(P.songTicks(project) / bar) * bar;
      song().clips.push(make({ kind: 'pattern', id: pattern.id }, song().tracks[0].id, start));
      commit();
      report(t('Pattern {name} added to the song at bar {bar}', { name: pattern.name, bar: start / bar + 1 }));
    }

    // A track that already holds this source, or an empty one, so parts that play together do not hide each other.
    function trackFor(kind, id, start) {
      const clips = (k) => song().clips.filter((c) => c.track === k.id), free = (k) => clips(k).every((c) => c.start + length(c) < start + 1);
      let track = song().tracks.find((k) => clips(k).some((c) => c[kind] === id) && free(k)) ?? song().tracks.find((k) => !clips(k).length);
      if (!track) track = P.addTrack(app.project());
      return track.id;
    }

    function appendLoop(l) {
      const project = app.project(), bar = P.songBarTicks(project);
      const start = song().clips.filter((c) => c.loop === l.id).reduce((end, c) => Math.max(end, roundUp((c.start + c.length) / bar) * bar), 0);
      song().clips.push(make({ kind: 'loop', id: l.id }, trackFor('loop', l.id, start), start));
      commit();
      report(t('{name} added to the song at bar {bar}', { name: l.name, bar: start / bar + 1 }));
    }

    function appendJam() {
      const project = app.project(), bar = P.songBarTicks(project), start = roundUp(P.songTicks(project) / bar) * bar, { loops, beat, ticks } = P.jamOf(project);
      if (beat) song().clips.push({ ...make({ kind: 'pattern', id: beat.id }, trackFor('pattern', beat.id, start), start), length: ticks });
      for (const { id } of loops) song().clips.push({ ...make({ kind: 'loop', id }, trackFor('loop', id, start), start), length: ticks });
      commit();
      report(t('Everything that plays was added to the song at bar {bar}', { bar: start / bar + 1 }));
    }

    const place = app.guarded(async (source, track, tick) => {
      const clip = make(source, track, snapTo(tick, Math.floor));
      keepAudio(source);
      song().clips.push(clip);
      selected = new Set([clip.id]);
      changed();
      if (source.kind === 'audio') renderPalette();
    });

    // A clip needs its audio in the song's own list, or it would vanish together with the drum row.
    function keepAudio({ kind, id }) {
      if (kind === 'audio' && !song().audio.some((a) => a.id === id)) song().audio.push({ id, name: audioName(id) });
    }

    // Changes the audio of this song. The library keeps its own copy.
    const editAudio = app.guarded(async (id) => {
      const audio = song().audio.find((a) => a.id === id);
      if (!audio) return report(t('This sound belongs to a beat row. Place it in the song first'), true);
      await app.recorder.finish();
      const buffer = samples.buffer(audio.edit?.source ?? id);
      if (!buffer) throw new Error(t('An audio file on the timeline is missing'));
      app.stopPlaying();
      const old = audio.edit ?? null, blocks = song().clips.filter((c) => c.audio === id), at = (s, ending) => (old ? toOriginal(old, s, ending) : s);
      app.editAudio({
        name: audio.name, buffer, edit: old, note: t('Changes only this song. The sample library keeps its recording as it is'),
        // Fades and the handles belong to what is heard, not to what the microphone caught before it.
        range: blocks.length ? [Math.min(...blocks.map((c) => at(c.from))), Math.min(buffer.duration, Math.max(...blocks.map((c) => at(c.from + c.seconds * speedOf(c), true))))] : null,
        async save({ name, edit: next, shown, sameSound, channels }) {
          const now = app.project(), title = P.uniqueName(name, now.song.audio.filter((a) => a !== audio));
          let gone = 0;
          if (sameSound) audio.name = title;
          else {
            const { edit: _, ...rest } = audio, source = audio.edit?.source ?? id, to = P.newId('s'), problems = [];
            if (next && !(await app.importFile(to, new File([app.wavOfChannels(channels)], title), true, problems))) throw new Error(problems.join('. '));
            if (app.project() !== now) throw new Error(t('the project changed while the recording was being stored'));
            const entry = next ? { ...rest, id: to, name: title, edit: { ...next, source } } : { ...rest, id: source, name: title };
            gone = P.replaceAudio(now, id, entry, shown, next ?? fresh(buffer.duration));
            if (brush?.id === id) brush = { kind: 'audio', id: entry.id };
          }
          commit(); render();
          return gone ? t('{name} changed. {n} blocks had nothing left to play and were removed. Undo brings them back', { name: title, n: gone }) : t('{name} changed. Undo brings the old version back', { name: title });
        },
      });
    });

    function removeAudio(a) {
      const before = song().clips.length;
      song().clips = song().clips.filter((c) => c.audio !== a.id);
      song().audio = song().audio.filter((x) => x.id !== a.id);
      commit(); render();
      report(t('Removed {name} and {n} blocks. Undo brings them back', { name: a.name, n: before - song().clips.length }));
    }

    function deleteTrack(track) {
      if (song().tracks.length === 1) return report(t('A song needs at least one track'));
      const name = trackName(track);
      song().tracks.splice(song().tracks.indexOf(track), 1);
      song().clips = song().clips.filter((c) => c.track !== track.id);
      if (song().solo === track.id) song().solo = null;
      changed(t('Deleted {name}. Undo brings it back', { name }));
      app.refocus($('tracks').querySelector('.track-name'));
    }

    function moveTrack(track, by) { if (moveBy(song().tracks, track, by)) tracksMoved(track); }

    function tracksMoved(track) {
      changed();
      laneOf(track.id).parentElement.querySelector('.track-name').focus();
    }

    function pressTrack(e, track, name) {
      // A finger scrolls here, and the click opens the menu.
      if (e.button !== 0 || e.pointerType === 'touch') return;
      dragToSort(e, {
        items: () => [...$('tracks').children], item: name.closest('.track'), handle: name, press() {}, cancel: renderTimeline,
        sorted(els) {
          const order = els.map((r) => r.dataset.track);
          song().tracks.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
          tracksMoved(track);
        },
      });
    }

    // Dragging an entry of the palette places a block, so its order is only changed by the menu and the keys.
    function moveSource(kind, id, by) {
      const list = sourcesOf(kind);
      if (!moveBy(list, list.find((x) => x.id === id), by)) return;
      commit(); renderPalette();
      $('sources').querySelector(`[data-source="${id}"]`).focus();
    }

    // For blocks that were added or took the focused one with them. The arrow keys then move the block and no longer the start marker.
    function focusBlock(clip) {
      if (clip) $('song-ruler').blur();
      app.refocus(clip && clipButton(clip));
    }

    function addCopies(clips, shift) {
      const copies = clips.map((c) => ({ ...c, id: P.newId('c'), start: c.start + shift }));
      song().clips.push(...copies);
      selected = new Set(copies.map((c) => c.id));
      changed();
      focusBlock(copies[0]);
    }

    // ---- Fades ----

    const fadeTicks = (clip, side) => P.fadeSize(clip, side) / (clip.audio ? P.secondsPerTick(app.project()) : 1);

    // The other fade of the block keeps its size, so this one ends where that begins.
    function setFade(clip, side, ticks, curve = clip[side]?.curve ?? fadeCurve) {
      const other = side === 'fadeIn' ? 'fadeOut' : 'fadeIn', size = Math.min(ticks, length(clip) - fadeTicks(clip, other));
      if (size < 1) delete clip[side]; else clip[side] = { size: clip.audio ? size * P.secondsPerTick(app.project()) : size, curve };
    }

    function openFadeMenu(side, x, y) {
      const clips = chosen(), bar = P.songBarTicks(app.project()), whole = Math.max(...clips.map(length)), used = clips.filter((c) => c[side]);
      const size = (label, ticks) => [label, () => { clips.forEach((c) => setFade(c, side, ticks)); changed(); }, clips.every((c) => Math.abs(fadeTicks(c, side) - ticks) < 0.5)];
      const curve = (label, name) => [label, () => { fadeCurve = name; used.forEach((c) => { c[side] = { ...c[side], curve: name }; }); changed(); }, used.every((c) => c[side].curve === name)];
      app.openMenu([
        size(t('No fade'), 0),
        ...[[t('1 beat'), BEAT], [t('1 bar'), bar], [t('{n} bars', { n: 2 }), 2 * bar], [t('{n} bars', { n: 4 }), 4 * bar]].filter(([, ticks]) => ticks < whole).map(([label, ticks]) => size(label, ticks)),
        size(t('Whole block'), whole),
        ...(used.length ? [null, curve(t('Linear'), 'linear'), curve(t('Curve'), 'curve')] : []),
      ], x, y);
    }

    // ---- Effects ----

    const hasEffect = (clip, name) => Boolean(clip.effects?.includes(name));

    // With several blocks, an effect that only some of them have is added to the others first.
    function switchEffect(name) {
      const clips = chosen(), all = clips.every((c) => hasEffect(c, name));
      for (const c of clips) {
        if (hasEffect(c, name) !== all) continue;
        const next = toggleEffect(c.effects, name);
        if (next.length) c.effects = next; else delete c.effects;
      }
      changed();
    }

    // ---- Panel of the selected blocks ----

    const effectButtons = Object.entries(BLOCK_EFFECTS).map(([name, effect]) => {
      const b = element('button', { onclick: () => switchEffect(name) }, icon(name), element('span', { textContent: t(effect.name) }));
      app.explain(b, t(effect.name), t(effect.hint));
      return [name, b];
    });
    $('block-effects').append(...effectButtons.map(([, b]) => b));
    for (const b of $('inspector').querySelectorAll('[data-song]')) b.prepend(icon(b.dataset.song));

    // Joins the sweeps of several blocks into one, or gives every block its own again.
    function sweepSwitch(name, box) {
      const having = () => chosen().filter((c) => hasEffect(c, name));
      const places = (clips) => sharedSweep(clips.map((c) => [c.start, c.start + length(c)]));
      const joined = (clips) => places(clips).every(({ from, to }, i) => Math.abs(settingOf(clips[i], name, 'from') - from) < 1e-3 && Math.abs(settingOf(clips[i], name, 'to') - to) < 1e-3);
      const b = element('button', { textContent: t('One sweep over all blocks'), onclick: () => {
        const clips = having(), next = joined(clips) ? clips.map(() => ({ from: 0, to: 1 })) : places(clips);
        clips.forEach((c, i) => { c.settings = { ...c.settings, [name]: { ...c.settings?.[name], ...next[i] } }; });
        changed();
      } });
      app.explain(b, t('One sweep over all blocks'), t('the filter moves once from the first to the last selected block, instead of starting again in each one'));
      box.append(b);
      return () => { const clips = having(); b.hidden = clips.length < 2; b.setAttribute('aria-pressed', joined(clips)); };
    }

    // Corrections of single recordings, for what the microphone settings did not get right.
    const loudness = app.adjuster({ name: 'Volume', hint: 'makes a quiet recording louder', min: -12, max: 24, step: 1, value: 0, owner: t('Recording'), show: (db) => app.percent(P.audioLevel({ boost: db })) }, (v) => {
      for (const c of chosen()) if (c.audio) { if (v) c.boost = v; else delete c.boost; }
    }, () => changed());
    const timing = app.adjuster({ name: 'Timing correction', hint: 'if the recording sounds late, move this to the left', min: -1000, max: 1000, step: 5, value: 0, snap: 0.005, owner: t('Recording'), show: (v) => app.mic.shiftText(-v) }, (v) => {
      for (const c of chosen()) if (c.audio) P.shiftAudio(app.project(), c, -v);
    }, () => changed());
    $('block-audio').append(loudness.label, timing.label, element('button', { textContent: t('Microphone settings'), onclick: () => app.mic.openSettings() }));
    const discard = element('button', { textContent: t('Delete recording'), onclick: app.guarded(async () => {
      const audio = song().audio.find((a) => a.id === chosen()[0].audio);
      if (!(await app.favorites.confirmRemoval(audio.name))) return;
      await app.recordings.remove({ id: audio.recording });
      removeAudio(audio);
      report(t('Deleted {name} from the song and the library', { name: audio.name }));
    }) });
    app.explain(discard, t('Delete recording'), t('removes it from the song and from the library'));
    const settings = $('block-audio').lastChild;
    $('block-audio').append(discard);
    app.explain(settings, t('Microphone settings'), t('choose the microphone, its volume and timing for the next recordings'));

    // The sliders of all effects. Only those of effects that are switched on are shown.
    const showValue = { percent: app.percent, count: (v) => String(v), beats: (v) => sizeInBeats(v) };
    const effectSettings = Object.entries(BLOCK_EFFECTS).filter(([, effect]) => Object.keys(effect.settings).length).map(([name, effect]) => {
      const box = element('section', {}, element('h4', {}, icon(name), element('span', { textContent: t(effect.name) })));
      const sliders = Object.entries(effect.settings).map(([key, { single, ...setting }]) => {
        const { label, draw } = app.adjuster({ ...setting, owner: t(effect.name), show: showValue[setting.show] }, (v) => {
          for (const c of chosen()) if (hasEffect(c, name)) c.settings = { ...c.settings, [name]: { ...c.settings?.[name], [key]: v } };
        }, () => changed());
        box.append(label);
        return (clip) => { draw(settingOf(clip, name, key)); label.hidden = Boolean(single) && chosen().length > 1; };
      });
      if (effect.settings.from) sliders.push(sweepSwitch(name, box));
      return { name, box, draw: (clip) => sliders.forEach((act) => act(clip)) };
    });
    $('block-settings').append(...effectSettings.map((e) => e.box));
    const fadeButtons = Object.entries(FADES).map(([side, name]) => {
      const value = element('b'), b = element('button', { onclick: () => app.openBelow(b, (x, y) => openFadeMenu(side, x, y)) }, icon(side), element('span', { textContent: t(name) }), value);
      b.setAttribute('aria-haspopup', 'menu');
      app.explain(b, t(name), side === 'fadeIn' ? t('how long the block takes to get loud') : t('how long the block takes to get quiet'));
      return [side, value, b];
    });
    $('block-fades').append(...fadeButtons.map(([, , b]) => b));

    function sizeInBeats(n) { return n === 1 ? t('1 beat') : t('{n} beats', { n: n.toLocaleString(document.documentElement.lang) }); }

    // A length in ticks in words: bars when it fits, else beats.
    function sizeText(ticks) {
      const bar = P.songBarTicks(app.project()), whole = Math.abs(ticks / bar - Math.round(ticks / bar)) < 1e-6 && ticks >= bar, n = whole ? Math.round(ticks / bar) : Number((ticks / BEAT).toFixed(2));
      return !whole ? sizeInBeats(n) : n === 1 ? t('1 bar') : t('{n} bars', { n });
    }

    function showInspector() {
      const clips = chosen(), [first] = clips;
      $('inspector').hidden = !first;
      if (!first) return;
      const one = clips.length === 1;
      $('block-name').textContent = one ? clipName(first) : t('{n} blocks', { n: clips.length });
      $('block-info').textContent = one ? `${trackName(song().tracks.find((k) => k.id === first.track))} · ${placeText(first.start)} · ${sizeText(length(first))}` : t('Changes apply to all of them');
      document.querySelector('[data-song=edit]').hidden = !one;
      for (const [name, b] of effectButtons) b.setAttribute('aria-pressed', clips.every((c) => hasEffect(c, name)));
      const recorded = clips.filter((c) => c.audio);
      $('block-audio').hidden = !recorded.length;
      if (recorded.length) {
        loudness.draw(recorded[0].boost ?? 0);
        timing.draw(-(recorded[0].timing?.ms ?? 0));
        timing.label.hidden = recorded.some(isReversed);
        discard.hidden = !one || !song().audio.find((a) => a.id === first.audio)?.recording;
      }
      for (const { name, box, draw } of effectSettings) {
        const clip = clips.find((c) => hasEffect(c, name));
        box.hidden = !clip;
        if (clip) draw(clip);
      }
      for (const [side, value] of fadeButtons) {
        const sizes = new Set(clips.map((c) => Math.round(fadeTicks(c, side))));
        value.textContent = sizes.size > 1 ? t('Mixed') : [...sizes][0] ? sizeText([...sizes][0]) : t('Off');
      }
    }

    function deselect() { selected.clear(); showSelection(); }

    // Gives a block a new place and size, so that what stays of it sounds as before. A reversed block plays the end of its source first.
    function reshape(clip, from, start, size) {
      const spt = P.secondsPerTick(app.project()), gone = isReversed(from) ? from.start + length(from) - start - size : start - from.start, skip = gone * speedOf(from);
      clip.start = start;
      if (from.audio) Object.assign(clip, { from: Math.max(0, from.from + skip * spt), seconds: size * spt });
      else { const whole = P.sourceTicks(app.project(), from); Object.assign(clip, { length: size, offset: (((from.offset + skip) % whole) + whole) % whole }); }
    }

    const span = (clips) => [Math.min(...clips.map((c) => c.start)), Math.max(...clips.map((c) => c.start + length(c)))];

    const TOOLS = {
      copy() { clipboard = chosen().map((c) => ({ ...c })); showSelection(); report(t('Copied {n} blocks', { n: clipboard.length })); },
      paste() {
        const project = app.project(), usable = clipboard.filter((c) => song().tracks.some((k) => k.id === c.track) && (c.pattern ? P.patternOf(project, c) : c.loop ? P.loopOf(project, c) : library().some((a) => a.id === c.audio)));
        if (!usable.length) return report(t('Copy a block first'));
        usable.forEach((c) => { if (c.audio) keepAudio({ kind: 'audio', id: c.audio }); });
        addCopies(usable, cursor - Math.min(...usable.map((c) => c.start)));
      },
      repeat() {
        const clips = chosen();
        if (!clips.length) return;
        const [from, to] = span(clips);
        addCopies(clips, Math.max(STEP, snapTo(to - from, roundUp)));
      },
      split() {
        const inside = chosen().filter((c) => splits(c, cursor));
        if (!inside.length) return report(t('Click in the ruler to put the start marker inside the selected block, then split'));
        inside.forEach((c) => split(c, cursor));
        changed();
      },
      edit() { edit(chosen()[0]); },
      remove() {
        const gone = chosen(), n = gone.length;
        if (!n) return;
        song().clips = song().clips.filter((c) => !selected.has(c.id));
        selected.clear();
        changed(t('Deleted {n} blocks. Undo brings them back', { n }));
        const far = (c) => Math.abs(c.start - gone[0].start) + (c.track === gone[0].track ? 0 : 1e9);
        focusBlock([...song().clips].sort((a, b) => far(a) - far(b))[0]);
      },
    };

    function split(clip, tick) {
      const before = { ...clip }, end = clip.start + length(clip), rest = { ...clip, id: P.newId('c') };
      delete rest.fadeIn; delete clip.fadeOut;
      reshape(clip, before, clip.start, tick - clip.start);
      reshape(rest, before, tick, end - tick);
      song().clips.push(rest);
    }

    // ---- Mouse and touch ----

    const tickAt = (clientX, lane) => ((clientX - lane.getBoundingClientRect().left) / zoom) * BEAT;
    const laneAt = (x, y) => document.elementFromPoint(x, y)?.closest('.song-lane');

    function startPaletteDrag(e, source) {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      const from = [e.clientX, e.clientY];
      let ghost = null;
      const move = (m) => {
        if (!ghost && Math.hypot(m.clientX - from[0], m.clientY - from[1]) < 6) return;
        ghost ??= document.body.appendChild(element('div', { className: 'ghost', textContent: e.target.textContent }));
        ghost.style.transform = `translate(${m.clientX + 8}px, ${m.clientY + 8}px)`;
      };
      const up = (u) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (!ghost) return;
        ghost.remove();
        const lane = u.type === 'pointerup' && laneAt(u.clientX, u.clientY);
        brush = source;
        renderPalette();
        if (lane) place(source, lane.parentElement.dataset.track, tickAt(u.clientX, lane));
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    }

    $('tracks').addEventListener('click', (e) => {
      const lane = e.target.closest('.song-lane'), side = e.target.dataset.fade;
      if (side && chosen().length) { const box = e.target.getBoundingClientRect(); return openFadeMenu(side, box.left, box.bottom + 4); }
      if (!lane || e.target.closest('.clip')) return;
      if (brush) place(brush, lane.parentElement.dataset.track, tickAt(e.clientX, lane));
    });

    $('tracks').addEventListener('pointerdown', (e) => {
      const el = e.target.closest('.clip');
      if (!el || e.button !== 0) return;
      const id = el.dataset.clip;
      if (e.shiftKey || e.metaKey || e.ctrlKey) { if (!selected.delete(id)) selected.add(id); } else if (!selected.has(id)) selected = new Set([id]);
      showSelection();
      if (!selected.has(id)) return;
      const mode = e.target.dataset.fade ?? (e.target.classList.contains('left') ? 'left' : e.target.classList.contains('right') ? 'right' : 'move');
      drag = { mode, id, x: e.clientX, y: e.clientY, copy: e.altKey, moved: false, originals: new Map(chosen().map((c) => [c.id, { ...c }])) };
    });

    window.addEventListener('pointermove', (e) => {
      if (!drag || (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4)) return;
      if (!drag.moved && drag.copy && drag.mode === 'move') {
        // The copies stay behind and the originals move, which looks the same and keeps the drag simple.
        const copies = [...drag.originals.values()].map((c) => ({ ...c, id: P.newId('c') }));
        song().clips.push(...copies);
        for (const c of copies) laneOf(c.track).append(clipElement(c));
      }
      drag.moved = true;
      const raw = ((e.clientX - drag.x) / zoom) * BEAT, main = drag.originals.get(drag.id);
      if (drag.mode === 'move') moveClips(raw, main, laneAt(e.clientX, e.clientY)); else if (FADES[drag.mode]) fadeClips(raw, main); else resizeClips(raw, main, drag.originals, drag.mode === 'left');
      for (const c of chosen()) {
        const el = $('tracks').querySelector(`[data-clip="${c.id}"]`), lane = laneOf(c.track);
        if (el.parentElement !== lane) lane.append(el);
        placeClip(el, c);
      }
    });

    function moveClips(raw, main, lane) {
      const all = [...drag.originals.values()], { tracks } = song(), index = (id) => tracks.findIndex((k) => k.id === id);
      const shift = Math.max(snapTo(main.start + raw) - main.start, -Math.min(...all.map((c) => c.start)));
      if (lane) drag.row = index(lane.parentElement.dataset.track) - index(main.track);
      const rows = all.map((c) => index(c.track)), down = Math.min(tracks.length - 1 - Math.max(...rows), Math.max(-Math.min(...rows), drag.row ?? 0));
      for (const c of chosen()) {
        const from = drag.originals.get(c.id);
        c.start = from.start + shift;
        c.track = tracks[index(from.track) + down].id;
      }
    }

    function fadeClips(raw, main) {
      const side = drag.mode, before = fadeTicks(main, side), by = Math.round((before + (side === 'fadeIn' ? raw : -raw)) / STEP) * STEP - before;
      for (const c of chosen()) setFade(c, side, fadeTicks(drag.originals.get(c.id), side) + by);
      const beats = Number((fadeTicks(clipOf(drag.id), side) / BEAT).toFixed(2)).toLocaleString(document.documentElement.lang);
      report(side === 'fadeIn' ? t('Fade in: {n} beats', { n: beats }) : t('Fade out: {n} beats', { n: beats }));
    }

    function resizeClips(raw, main, originals, left) {
      const spt = P.secondsPerTick(app.project());
      const edge = left ? main.start : main.start + length(main), by = snapTo(edge + raw) - edge;
      for (const c of chosen()) {
        const o = originals.get(c.id), size = length(o), least = Math.min(STEP, size), end = o.start + size;
        let room = Infinity;
        if (o.audio) {
          const used = o.seconds * speedOf(o), whole = samples.buffer(o.audio)?.duration ?? o.from + used;
          room = Math.max(0, left !== isReversed(o) ? o.from : whole - o.from - used) / spt / speedOf(o);
        }
        if (left) { const start = Math.max(0, end - size - room, Math.min(end - least, o.start + by)); reshape(c, o, start, end - start); }
        else reshape(c, o, o.start, Math.min(size + room, Math.max(least, size + by)));
      }
    }

    window.addEventListener('pointerup', () => {
      if (!drag) return;
      const { moved, copy, mode } = drag;
      drag = null;
      if (moved) changed(copy && mode === 'move' ? t('Copied') : '');
    });
    window.addEventListener('pointercancel', () => {
      if (!drag) return;
      app.revert();
      drag = null;
    });

    $('tracks').addEventListener('contextmenu', (e) => {
      const el = e.target.closest('.clip'), lane = e.target.closest('.song-lane');
      if (!lane) return;
      e.preventDefault();
      if (!el) return;
      if (!selected.has(el.dataset.clip)) { selected = new Set([el.dataset.clip]); showSelection(); }
      openClipMenu(clipOf(el.dataset.clip), e.clientX, e.clientY, snapTo(tickAt(e.clientX, lane)));
    });

    function openClipMenu(clip, x, y, tick) {
      app.openMenu([
        [clip.audio ? t('Edit audio') : clip.pattern ? t('Edit pattern') : t('Edit loop'), () => edit(clip)],
        [t('Repeat'), TOOLS.repeat],
        ...(splits(clip, tick) ? [[t('Split here'), () => { split(clip, tick); changed(); }]] : []),
        [t('Copy'), TOOLS.copy],
        [t('Delete'), TOOLS.remove],
      ], x, y);
    }

    $('tracks').addEventListener('dblclick', (e) => {
      const el = e.target.closest('.clip'), clip = el && clipOf(el.dataset.clip);
      if (clip && !e.target.dataset.fade) edit(clip);
    });

    $('song-ruler').addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const ruler = $('song-ruler'), x = e.clientX, from = Math.max(0, snapTo(tickAt(x, ruler))), before = { ...song().loop };
      let ranged = false;
      ruler.setPointerCapture(e.pointerId);
      ruler.onpointermove = (m) => {
        if (!ranged && Math.abs(m.clientX - x) < 6) return;
        ranged = true;
        const to = Math.max(0, snapTo(tickAt(m.clientX, ruler)));
        song().loop = to === from ? { ...before } : { on: true, start: Math.min(from, to), end: Math.max(from, to) };
        drawMarkers();
      };
      const end = () => { ruler.onpointermove = ruler.onpointerup = ruler.onpointercancel = null; };
      ruler.onpointercancel = () => { end(); if (ranged) app.revert(); };
      ruler.onpointerup = () => {
        end();
        if (ranged) return changed();
        setCursor(from);
      };
    });

    function setCursor(tick) {
      cursor = Math.max(0, tick);
      drawMarkers();
      player.seek(cursor);
    }

    function moveCursor(tick) {
      setCursor(tick);
      if (cursor > sheetEnd - P.songBarTicks(app.project())) renderTimeline();
      revealTick(cursor);
    }

    // One end of the section stays at the start marker, the other one moves. Where both meet, the section is switched off.
    function extendLoop(way) {
      const { loop } = song(), far = !loop.on ? cursor : loop.start === cursor ? loop.end : loop.end === cursor ? loop.start : cursor, to = Math.max(0, nextLine(far, way));
      if (to === far) return;
      song().loop = to === cursor ? { ...loop, on: false } : { on: true, start: Math.min(cursor, to), end: Math.max(cursor, to) };
      changedByKey();
      revealTick(to);
    }

    // ---- Keyboard ----

    function keydown(e) {
      const key = e.key.toLowerCase(), on = e.target.closest?.('.clip');
      if (e.metaKey || e.ctrlKey) {
        const action = { c: TOOLS.copy, v: TOOLS.paste, d: TOOLS.repeat, a: () => { selected = new Set(song().clips.map((c) => c.id)); showSelection(); } }[key];
        if (action) { e.preventDefault(); action(); }
        return Boolean(action);
      }
      if (key === 'home' && e.target.type !== 'range') { e.preventDefault(); moveCursor(0); return true; }
      if (e.target === $('song-ruler') && !e.altKey && (key === 'arrowleft' || key === 'arrowright')) {
        e.preventDefault();
        const way = key === 'arrowleft' ? -1 : 1;
        if (e.shiftKey) extendLoop(way); else moveCursor(nextLine(cursor, way));
        return true;
      }
      if ((key === 'delete' || key === 'backspace') && selected.size) { TOOLS.remove(); return true; }
      if (!on) return false;
      if (key === 'enter') {
        e.preventDefault();
        const box = on.getBoundingClientRect(), clip = clipOf(on.dataset.clip);
        selected = new Set([clip.id]); showSelection();
        openClipMenu(clip, box.left, box.bottom, cursor);
        return true;
      }
      const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
      if (!step) return false;
      e.preventDefault();
      const clip = clipOf(on.dataset.clip), { tracks } = song(), rowOf = (c) => tracks.findIndex((k) => k.id === c.track);
      if (!selected.has(clip.id)) selected = new Set([clip.id]);
      if (e.shiftKey && step[0]) {
        const end = clip.start + length(clip), originals = new Map(chosen().map((c) => [c.id, { ...c }]));
        resizeClips(nextLine(end, step[0]) - end, clip, originals, false);
        // At the end of an audio file only rounding would change, which is no step to undo.
        if (chosen().every((c) => Math.abs(length(c) - length(originals.get(c.id))) < 0.01)) for (const c of chosen()) Object.assign(c, originals.get(c.id));
        changedByKey();
        clipButton(clip).focus();
        return true;
      }
      const clips = chosen(), by = Math.max(step[0] * snapSize(), -Math.min(...clips.map((c) => c.start)));
      const fits = clips.every((c) => tracks[rowOf(c) + step[1]]);
      for (const c of clips) { c.start += by; if (fits) c.track = tracks[rowOf(c) + step[1]].id; }
      changedByKey();
      clipButton(clip).focus();
      return true;
    }

    // ---- Wiring ----

    document.querySelectorAll('[data-song]').forEach((b) => { b.onclick = TOOLS[b.dataset.song]; });
    $('block-close').onclick = deselect;
    $('song-loop').onclick = () => { song().loop.on = !song().loop.on; changed(); };
    $('add-track').onclick = () => { P.addTrack(app.project()); changed(); };
    app.homing($('zoom'));
    app.setHome($('zoom'), zoom);
    $('zoom').oninput = (e) => {
      const scroller = $('song-scroller'), ratio = Number(e.target.value) / zoom;
      zoom = Number(e.target.value);
      renderTimeline();
      scroller.scrollLeft *= ratio;
    };
    $('zoom').value = zoom;
    async function addAudio(files) {
      const added = [], problems = [];
      for (const file of files) {
        const id = P.newId('s'), name = app.titleOf(file);
        report(t('Importing {name}', { name }));
        if (!(await app.importFile(id, file, true, problems))) continue;
        await app.recorder.finish();
        song().audio.push({ id, name });
        brush = { kind: 'audio', id };
        added.push(name);
      }
      if (added.length) { commit(); render(); }
      app.reportImport(added, problems);
    }
    $('song-sample').onclick = () => app.openLibrary(addSound, () => $('song-file').click());

    const addSound = (file, sound) => (sound.recording ? addRecording(file, sound) : addAudio([file]));

    // A recording begins where its music began, so it is placed at the start marker, from where the song was sung along to.
    async function addRecording(file, { recording }) {
      const id = P.newId('s'), problems = [], name = P.uniqueName(app.titleOf(file), song().audio), start = cursor;
      if (!(await app.importFile(id, file, true, problems))) return report(problems.join('. '), true);
      await app.recorder.finish();
      const project = app.project(), { duration } = samples.buffer(id), ticks = duration / P.secondsPerTick(project);
      let track = root.DrumTake.trackFor(project, start, ticks, null);
      if (!track) track = P.addTrack(project);
      addTake({ id, name, recording: recording.id, start, from: 0, seconds: duration, track: track.id });
      await app.openTab('song');
      report([...problems, t('{name} added at bar {bar}. Undo removes it', { name, bar: P.songPosition(project, start).bar })].join('. '), problems.length > 0);
    }
    $('import-song').onclick = () => $('song-file').click();
    $('song-file').onchange = app.guarded(async (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      await addAudio(files);
    });

    return {
      render, keydown, deselect, append, appendLoop, appendJam, showTake, addTake, addSound,
      get cursor() { return cursor; },
      get chosen() { const clips = chosen(); return { clips, title: clips.length === 1 ? clipName(clips[0]) : t('{n} blocks', { n: clips.length }) }; },
      editSource(clip) { edit(clip); },
      showPlayhead(tick) {
        const head = $('song-playhead');
        head.hidden = tick === null;
        if (tick !== null) head.style.transform = `translateX(${px(tick)}px)`;
      },
    };
  }

  root.createSongView = createSongView;
})(self);
