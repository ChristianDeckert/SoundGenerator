(function (root) {
  'use strict';

  const E = root.DrumAudioEdit;
  const { SR } = root.DrumEngine;
  const { t, locale } = root.DrumText;
  const $ = (id) => document.getElementById(id);
  const PEAK = 128, CLOSEST = 1, GRIP = 11, STEP = 0.1;

  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  const seconds = (s) => `${Math.floor(Math.round(s * 100) / 6000)}:${((Math.round(s * 100) % 6000) / 100).toLocaleString(locale, { minimumIntegerDigits: 2, minimumFractionDigits: 2 })}`;

  // The window for changing a recording. It works on settings and never on the original sound.
  function createAudioEditor(app) {
    const { element, report, guarded } = app;
    const dialog = $('editor-dialog'), wave = $('editor-wave'), overview = $('editor-overview');
    // source: the original as { channels, seconds, peaks }. view: the part that is shown. shown: the edit when the window opened. done: the last stored state.
    let source = null, task = null, edit = null, shown = null, name = '', past = [], future = [], done = '', part = null, position = 0, view = [0, 1], drag = null, audio = null, playing = null, rendered = null, waiting = null, saving = false;

    const state = () => JSON.stringify([edit, $('editor-name').value.trim()]);
    const changed = () => state() !== JSON.stringify([shown, name]);

    function peaksOf(channels) {
      const peaks = new Float32Array(Math.ceil(channels[0].length / PEAK));
      for (const x of channels) for (let i = 0; i < x.length; i++) { const k = (i / PEAK) | 0, y = Math.abs(x[i]); if (y > peaks[k]) peaks[k] = y; }
      return peaks;
    }

    // ---- Changes ----

    function commit() {
      const next = JSON.stringify(edit);
      if (next === done) return;
      past.push(done);
      future = [];
      done = next;
      show();
    }
    function travel(from, to, message) {
      if (!from.length) return;
      to.push(done);
      done = from.pop();
      edit = JSON.parse(done);
      refresh();
      show();
      report(message);
    }
    const undo = () => travel(past, future, t('Undone')), redo = () => travel(future, past, t('Done again'));

    // next: the changed settings, or null when nothing would be left of the recording.
    function apply(next, message) {
      if (!next) return report(t('Something of the recording has to stay'), true);
      edit = next;
      refresh();
      commit();
      report(message);
    }
    const PARTS = {
      keep: () => apply(E.keepOnly(edit, ...part), t('Only the selected part is left')),
      cut: () => apply(E.cutOut(edit, ...part), t('Selected part cut out')),
      silence: () => apply(E.setVolume(edit, ...part, E.SILENT), t('Selected part silenced')),
      restore: () => apply(E.restore(edit, ...part), t('Selected part is as recorded again')),
    };

    // ---- Sound ----

    function sound() {
      const key = JSON.stringify(edit);
      if (rendered?.key !== key) rendered = { key, ...E.render(source.channels, edit, SR) };
      return rendered;
    }
    const now = () => (playing ? Math.min(playing.end, playing.at + Math.max(0, audio.currentTime - playing.since)) : 0);

    function stop() {
      clearTimeout(waiting);
      if (!playing) return;
      const { node } = playing;
      position = E.toOriginal(edit, now());
      playing = null;
      node.onended = null;
      node.stop();
      showPlaying();
    }

    // Starts at a time of the original.
    const start = guarded(async (at, range = part) => {
      audio ??= new AudioContext();
      const ready = audio.resume(), mine = source;
      stop();
      const { channels, peak } = sound(), whole = channels[0].length / SR;
      const end = range ? E.toEdited(edit, range[1]) : whole;
      let from = E.toEdited(edit, at);
      if (range && (at < range[0] || from >= end - 0.02)) from = E.toEdited(edit, range[0]);
      if (!range && from >= end - 0.02) from = 0;
      if (end - from < 0.02) return report(t('Nothing is left of this part'), true);
      await ready;
      if (source !== mine || !dialog.open || playing) return;
      const buffer = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: SR });
      channels.forEach((x, i) => buffer.copyToChannel(x, i));
      const node = new AudioBufferSourceNode(audio, { buffer });
      node.connect(audio.destination);
      node.start(0, from, end - from);
      playing = { node, at: from, end, since: audio.currentTime, range };
      node.onended = () => { if (playing?.node !== node) return; playing = null; position = range ? range[0] : edit.from; showPlaying(); draw(); };
      if (peak > 1) report(t('This is louder than possible, so it was turned down'));
      showPlaying();
      requestAnimationFrame(follow);
    });

    function follow() {
      if (!playing) return;
      position = E.toOriginal(edit, now());
      if (!drag && (position < view[0] || position > view[1])) look(position - (view[1] - view[0]) * 0.05);
      draw();
      requestAnimationFrame(follow);
    }

    // After a change, playback goes on with the new sound.
    function refresh() {
      draw();
      if (!playing) return;
      clearTimeout(waiting);
      waiting = setTimeout(() => { if (playing) { const { range } = playing; stop(); start(position, range); } }, 200);
    }

    function showPlaying() {
      $('editor-play').textContent = playing ? t('Stop') : part ? t('Play the selected part') : t('Play');
      $('editor-play').setAttribute('aria-pressed', Boolean(playing));
    }

    // ---- Drawing ----

    const width = () => wave.clientWidth || 1;
    const px = (at) => ((at - view[0]) / (view[1] - view[0])) * width();
    const timeAt = (e, el = wave, [from, to] = view) => { const b = el.getBoundingClientRect(); return clamp(from + ((e.clientX - b.left) / b.width) * (to - from), 0, source.seconds); };
    function look(from, size = view[1] - view[0]) {
      const length = clamp(size, Math.min(CLOSEST, source.seconds), source.seconds), first = clamp(from, 0, source.seconds - length);
      view = [first, first + length];
      $('editor-zoom').value = zoomOf(length);
      draw();
    }
    const closest = () => source.seconds / Math.min(CLOSEST, source.seconds);
    const zoomOf = (length) => (closest() > 1 ? Math.log(source.seconds / length) / Math.log(closest()) : 0);

    function columns(canvas, [from, to], height, paint) {
      const ratio = devicePixelRatio || 1, w = canvas.clientWidth;
      canvas.width = w * ratio; canvas.height = height * ratio;
      const c = canvas.getContext('2d'), size = E.lengthOf(edit);
      c.scale(ratio, ratio);
      for (let x = 0; x < w; x++) {
        const a = from + (x / w) * (to - from), b = from + ((x + 1) / w) * (to - from), first = Math.floor((a * SR) / PEAK), last = Math.max(first + 1, Math.ceil((b * SR) / PEAK));
        let peak = 0;
        for (let k = first; k < last && k < source.peaks.length; k++) if (source.peaks[k] > peak) peak = source.peaks[k];
        paint(c, x, peak, E.levelAt(edit, (a + b) / 2, size));
      }
      return c;
    }

    let colors = null;
    function draw() {
      if (!source || !dialog.open) return;
      colors ??= Object.fromEntries(['accent', 'hairline', 'text'].map((k) => [k, getComputedStyle(dialog).getPropertyValue(`--${k}`)]));
      const h = wave.clientHeight, bar = (height) => (c, x, peak, level) => {
        const tall = (v) => Math.max(1, Math.min(1, v) * (height - 6)), heard = level > 0;
        c.fillStyle = heard ? colors.accent : colors.hairline;
        const size = tall(peak * (heard ? level : 1));
        c.fillRect(x, (height - size) / 2, 1, size);
      };
      const c = columns(wave, view, h, bar(h)), line = (at, color, thick) => { c.fillStyle = color; c.fillRect(px(at) - thick / 2, 0, thick, h); };
      if (part) { c.fillStyle = '#ffffff2e'; c.fillRect(px(part[0]), 0, Math.max(1, px(part[1]) - px(part[0])), h); }
      for (const at of [edit.from, edit.to]) {
        if (at < view[0] || at > view[1]) continue;
        line(at, colors.text, 2);
        c.beginPath(); c.roundRect(clamp(px(at), 5, width() - 5) - 5, h / 2 - 18, 10, 36, 4); c.fill();
      }
      line(position, colors.text, 1);
      const small = overview.clientHeight, o = columns(overview, [0, source.seconds], small, bar(small)), at = (v) => (v / source.seconds) * overview.clientWidth;
      o.fillStyle = '#ffffff24'; o.fillRect(at(view[0]), 0, at(view[1]) - at(view[0]), small);
      $('editor-time').textContent = `${seconds(E.toEdited(edit, position))} / ${seconds(E.lengthOf(edit))}`;
      wave.setAttribute('aria-valuemax', source.seconds.toFixed(2));
      wave.setAttribute('aria-valuenow', position.toFixed(2));
      wave.setAttribute('aria-valuetext', [seconds(position), part && t('{from} to {to} selected', { from: seconds(part[0]), to: seconds(part[1]) })].filter(Boolean).join('. '));
    }

    function show() {
      for (const { key, draw: set } of sliders) set(edit[key]);
      $('editor-undo').disabled = !past.length;
      $('editor-redo').disabled = !future.length;
      $('editor-reset').disabled = E.isNeutral(edit, source.seconds);
      showPart();
      showChanged();
      draw();
    }
    function showPart() {
      $('editor-part').textContent = part ? t('{from} to {to} selected', { from: seconds(part[0]), to: seconds(part[1]) }) : t('Drag over the sound to select a part');
      for (const b of document.querySelectorAll('[data-part]')) b.disabled = !part;
      const input = level.label.querySelector('input');
      input.disabled = !part;
      const db = part ? E.volumeAt(edit, part[0]) : 0;
      level.draw(Math.max(-24, db));
      if (part && db <= E.SILENT) level.label.querySelector('b').textContent = t('Silent');
      showPlaying();
    }
    function showChanged() { for (const id of ['editor-save', 'editor-copy']) $(id).disabled = saving || !$('editor-name').value.trim() || (id === 'editor-save' && !changed()); }

    const select = (range) => { part = range && range[1] - range[0] > 0.005 ? range : null; showPart(); draw(); };

    // ---- Settings ----

    const texts = { level: (db) => app.percent(E.gainOf(db)), seconds: (s) => (s ? `${s.toLocaleString(locale)} s` : t('Off')), percent: (v) => (v ? app.percent(v) : t('Off')), decibels: (db) => `${db > 0 ? '+' : ''}${db.toLocaleString(locale)} dB` };
    const sliders = Object.entries(E.SETTINGS).map(([key, setting]) => ({ key, ...app.adjuster({ ...setting, owner: t('Recording'), show: texts[setting.show] }, (v) => { edit = { ...edit, [key]: v }; refresh(); }, commit) }));
    $('editor-settings').prepend(...sliders.map((s) => s.label));
    const level = app.adjuster({ name: 'Volume of the part', hint: 'makes only the selected part louder or quieter', min: -24, max: 24, step: 0.5, value: 0, owner: t('Selected part'), show: texts.level }, (v) => { edit = E.setVolume(edit, ...part, v); refresh(); }, commit);
    $('editor-level').append(level.label);
    $('editor-loudest').onclick = guarded(() => {
      const { peak } = E.render(source.channels, { ...edit, boost: 0 }, SR);
      if (!peak) return report(t('Nothing can be heard here'), true);
      const boost = E.fullVolume(peak);
      if (boost === edit.boost) return report(t('It is already as loud as possible'));
      apply({ ...edit, boost }, t('Volume set to {n}', { n: texts.level(boost) }));
    });
    for (const b of document.querySelectorAll('[data-part]')) b.onclick = () => { PARTS[b.dataset.part](); wave.focus(); };
    $('editor-reset').onclick = () => { part = null; apply(E.fresh(source.seconds), t('The recording is as it was at first. Undo brings your changes back')); wave.focus(); };
    $('editor-undo').onclick = undo;
    $('editor-redo').onclick = redo;
    $('editor-play').onclick = () => (playing ? (stop(), draw()) : start(position));
    $('editor-zoom').oninput = (e) => { const size = source.seconds / closest() ** Number(e.target.value), centre = part ? (part[0] + part[1]) / 2 : clamp(position, ...view); look(centre - size / 2, size); };
    $('editor-name').oninput = showChanged;

    // ---- Mouse, touch and keys ----

    function gripAt(e) {
      const x = e.clientX - wave.getBoundingClientRect().left, reach = e.pointerType === 'touch' ? 2 * GRIP : GRIP, far = (side) => Math.abs(px(edit[side]) - x);
      const near = far('from') <= far('to') ? 'from' : 'to';
      return far(near) <= reach ? near : null;
    }
    wave.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || drag) return;
      wave.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, grip: gripAt(e), from: timeAt(e), x: e.clientX, moved: false, edit, part };
    });
    wave.addEventListener('pointermove', (e) => {
      if (!drag) { wave.style.cursor = gripAt(e) ? 'ew-resize' : 'text'; return; }
      if (e.pointerId !== drag.id || (!drag.moved && Math.abs(e.clientX - drag.x) < 4)) return;
      drag.moved = true;
      const at = timeAt(e);
      if (drag.grip) {
        const next = { ...edit, [drag.grip]: drag.grip === 'from' ? Math.min(at, edit.to - E.SHORTEST) : Math.max(at, edit.from + E.SHORTEST) };
        if (E.lengthOf(next) >= E.SHORTEST) { edit = next; draw(); }
      } else select([Math.min(drag.from, at), Math.max(drag.from, at)]);
    });
    wave.addEventListener('pointerup', (e) => {
      if (e.pointerId !== drag?.id) return;
      const { grip, moved, from } = drag;
      drag = null;
      if (grip && moved) { edit = E.cutOut(edit, edit.from, edit.from) ?? edit; refresh(); commit(); }
      else if (!moved) { select(null); jump(from); }
    });
    wave.addEventListener('pointercancel', (e) => { if (e.pointerId === drag?.id) { const before = drag; drag = null; edit = before.edit; select(before.part); } });
    wave.addEventListener('dblclick', () => { const inside = E.pieces(edit).find(([a, b]) => position >= a && position <= b) ?? edit.cuts.find(([a, b]) => position >= a && position <= b); if (inside) select([...inside]); });
    wave.addEventListener('wheel', (e) => {
      const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!by) return;
      e.preventDefault();
      look(view[0] + (by / width()) * (view[1] - view[0]));
    }, { passive: false });
    overview.onpointerdown = (e) => {
      if (e.button !== 0) return;
      overview.setPointerCapture(e.pointerId);
      const move = (m) => look(timeAt(m, overview, [0, source.seconds]) - (view[1] - view[0]) / 2);
      overview.onpointermove = move;
      overview.onpointerup = overview.onpointercancel = () => { overview.onpointermove = null; };
      move(e);
    };

    function jump(at) {
      const again = Boolean(playing);
      stop();
      position = clamp(at, 0, source.seconds);
      if (position < view[0] || position > view[1]) look(position - (view[1] - view[0]) / 2);
      draw();
      if (again) start(position, null);
    }

    // The end of the selection that Shift and the arrow keys leave in place.
    let anchor = 0;
    dialog.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase(), command = e.metaKey || e.ctrlKey, writing = e.target === $('editor-name');
      if (command && key === 's') { e.preventDefault(); if (!e.repeat && !$('editor-save').disabled) save(); return; }
      if (writing) return;
      if (command && (key === 'z' || key === 'y')) { e.preventDefault(); if (key === 'y' || e.shiftKey) redo(); else undo(); return; }
      if (command && key === 'a') { e.preventDefault(); select([edit.from, edit.to]); return; }
      if (command || e.altKey) return;
      if (key === ' ') { e.preventDefault(); if (!e.repeat) $('editor-play').click(); return; }
      if ((key === 'delete' || key === 'backspace') && part) { e.preventDefault(); PARTS.cut(); return; }
      if (e.target !== wave) return;
      const to = { arrowleft: position - STEP, arrowright: position + STEP, home: edit.from, end: edit.to }[key];
      if (to === undefined) return;
      e.preventDefault();
      if (!e.shiftKey) { select(null); jump(to); return; }
      if (!part) anchor = position;
      jump(to);
      select([Math.min(anchor, position), Math.max(anchor, position)]);
    });
    // The focused button would be pressed as well.
    dialog.addEventListener('keyup', (e) => { if (e.key === ' ' && e.target !== $('editor-name')) e.preventDefault(); });
    new ResizeObserver(draw).observe(wave);

    // ---- Opening, saving, closing ----

    async function finish(action) {
      if (saving) return;
      saving = true;
      stop();
      showChanged();
      report(t('Saving the recording'));
      // Lets the message appear before the sound is calculated.
      await new Promise((next) => setTimeout(next, 30));
      try {
        const { channels } = sound(), message = await action({ name: $('editor-name').value.trim(), edit: E.isNeutral(edit, source.seconds) ? null : edit, shown, sameSound: JSON.stringify(edit) === JSON.stringify(shown), channels });
        shut();
        report(...[message].flat());
      } finally { saving = false; if (source) showChanged(); }
    }
    const save = guarded(() => finish(task.save));
    $('editor-save').onclick = save;
    $('editor-copy').onclick = guarded(() => finish(task.copy));

    function shut() {
      stop();
      source = task = rendered = null;
      dialog.close();
    }
    dialog.addEventListener('leave', (e) => {
      if (!source) return;
      e.preventDefault();
      if (saving) return;
      if (!changed()) return shut();
      stop();
      guarded(async () => {
        const choice = await app.favorites.confirmLeaving(name);
        if (choice === 'drop') shut();
        else if (choice === 'save') { if ($('editor-save').disabled) report(t('Give the recording a name first'), true); else await save(); }
      })();
    });

    // next: { name, buffer, edit, range, note, save, copy }. buffer: the original. edit: earlier changes, or null. range: the part that is heard so far.
    // save and copy get the result and return the message to show, as text or [text, isError]. Without `copy` there is no such button.
    return function open({ buffer, range = null, note, ...next }) {
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
      source = { channels, seconds: buffer.duration, peaks: peaksOf(channels) };
      task = next;
      name = next.name;
      edit = { ...E.fresh(source.seconds), ...next.edit, ...(range && { from: range[0], to: range[1] }) };
      shown = edit;
      done = JSON.stringify(edit);
      past = []; future = []; part = null; rendered = null; position = edit.from; view = [0, source.seconds];
      $('editor-name').value = name;
      $('editor-note').textContent = note;
      $('editor-copy').hidden = !next.copy;
      $('editor-zoom').disabled = closest() <= 1;
      report('');
      dialog.showModal();
      look(0, source.seconds);
      show();
      wave.focus();
    };
  }

  root.createAudioEditor = createAudioEditor;
})(self);
