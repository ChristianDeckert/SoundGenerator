(function (root) {
  'use strict';

  const P = root.DrumProject, { INSTRUMENTS, hasAmp } = root.DrumMelody;
  const { NEUTRAL_STRIP, NEUTRAL_CHANNEL, SHARED, DELAY_TICKS } = root.createEffects(root.DrumEngine.SR);
  const { t } = root.DrumText;
  const $ = (id) => document.getElementById(id);
  // The level meters reach from -48 dB to +6 dB, with 100% at 0 dB.
  const QUIET = 48, OVER = 6, FULL = (QUIET / (QUIET + OVER)) * 100;
  const decibels = (v) => `${v > 0 ? '+' : ''}${Math.round(v * 10) / 10} dB`;
  const hertz = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`);

  function createMixerView(app) {
    const { element, commit, player } = app;
    const meters = { panel: [], row: [] };

    const KNOBS = () => [
      ['low', t('Low'), { min: -15, max: 15, neutral: 0, show: decibels, hint: t('more or less bass, like the thump of a kick') }],
      ['mid', t('Mid'), { min: -15, max: 15, neutral: 0, show: decibels, hint: t('how full it sounds. Less makes room for other instruments') }],
      ['midFreq', t('Mid freq.'), { min: 150, max: 6000, neutral: NEUTRAL_STRIP.midFreq, show: hertz, log: true, hint: t('chooses which tones the Mid knob changes') }],
      ['high', t('High'), { min: -15, max: 15, neutral: 0, show: decibels, hint: t('more or less treble, for a brighter or duller sound') }],
      ['drive', t('Drive'), { min: 0, max: 1, neutral: 0, show: app.percent, hint: t('makes the sound rough and dirty, like a loud amplifier') }],
      ['comp', t('Compress'), { min: 0, max: 1, neutral: 0, show: app.percent, hint: t('evens out loud and quiet parts, so it sounds tighter') }],
    ];

    const SENDS = () => [
      ['reverb', t('Reverb'), { min: 0, max: 1, neutral: 0, show: app.percent, hint: t('puts the sound into a room. A lot makes it seem far away') }],
      ['delay', t('Delay'), { min: 0, max: 1, neutral: 0, show: app.percent, hint: t('repeats the sound as an echo that fades away') }],
    ];
    const knobs = (target, owner, list) => element('div', { className: 'knobs' }, ...list.map(([field, label, options]) => {
      const box = element('label', {}, app.knob(target, field, label, { ...options, owner }), element('span', { textContent: label }));
      app.explain(box, label, options.hint);
      return box;
    }));

    function resetButton(title, act) {
      const reset = element('button', { className: 'quiet icon', textContent: '↺', title });
      reset.setAttribute('aria-label', t('Reset'));
      reset.onclick = act;
      return reset;
    }

    function strip(key, title, names, target, redraw) {
      const box = element('section', { className: `strip${key === 'master' ? ' master' : ''}` });
      box.setAttribute('aria-label', title);
      const fader = element('input', { type: 'range', className: 'fader', min: 0, max: 1.5, step: 0.01 }), marked = app.homing(fader);
      app.setHome(fader, 1);
      fader.setAttribute('aria-label', `${title}, ${t('Volume')}`);
      const show = (v) => { fader.value = v; fader.title = `${t('Volume')}: ${app.percent(v)}. ${t('Double-click to reset')}`; };
      const set = (v) => { target.volume = v; show(v); player.sync(); };
      show(target.volume);
      fader.oninput = () => { set(Number(fader.value)); app.report(`${title}, ${t('Volume')}: ${app.percent(target.volume)}`); };
      fader.onchange = commit;
      const level = element('i'), gauge = element('div', { className: 'meter marked' }, level);
      app.explain(gauge, t('Level'), t('how loud it is right now. Above the mark (100%) is too loud'));
      app.explain(fader, t('Volume'), key === 'master' ? t('how loud everything together is') : t('how loud this mixer channel is'));
      gauge.style.setProperty('--full', `${FULL}%`);
      const reset = resetButton(t('Remove all effects from this channel'), () => { Object.assign(target, key === 'master' ? NEUTRAL_STRIP : NEUTRAL_CHANNEL); commit(); redraw(); });
      const header = element('header', { className: 'title' }, element('strong', { textContent: title }), element('small', { textContent: names, title: names }), reset);
      if (key === 'master') {
        const limiter = element('button', { textContent: t('Limiter'), title: t('Keeps loud moments from distorting') });
        limiter.setAttribute('aria-pressed', target.limiter);
        limiter.onclick = () => { target.limiter = !target.limiter; commit(); redraw(); };
        reset.before(limiter);
      }
      box.append(header,
        knobs(target, title, key === 'master' ? KNOBS() : [...KNOBS(), ...SENDS()]),
        element('div', { className: 'level-area' }, element('span', { textContent: t('Volume') }), marked, gauge));
      return { box, meter: [key, level, 0] };
    }

    // Reverb and delay exist once; every channel sends into them.
    function sharedBox() {
      const { mixer } = app.project(), { reverb, delay } = mixer, title = t('Reverb and delay');
      const box = element('section', { className: 'strip shared' });
      box.dataset.hint = t('Turn up Reverb or Delay on a channel to hear these effects');
      box.setAttribute('aria-label', title);
      const share = (label, field, of, hint) => [field, label, { min: 0, max: 1, neutral: SHARED[of][field], show: app.percent, hint }];
      const names = { '1/4': '1/4', '1/8.': t('1/8 dotted'), '1/8': '1/8', '1/16': '1/16' }, rare = { '1/2': '1/2', '1/4.': t('1/4 dotted'), '1/8T': t('1/8 triplet') };
      const time = element('select');
      const timeBox = element('label', { className: 'field' }, element('span', { textContent: t('Time |delay') }), time);
      app.explain(timeBox, t('Time |delay'), t('the pause between two echoes. It follows the tempo'));
      for (const id of Object.keys(DELAY_TICKS).reverse()) if (names[id] || id === delay.time) time.append(element('option', { value: id, textContent: names[id] ?? rare[id] }));
      time.value = delay.time;
      time.setAttribute('aria-label', `${t('Delay')}, ${t('Time |delay')}`);
      time.onchange = () => { delay.time = time.value; commit(); app.report(`${t('Delay')}, ${t('Time |delay')}: ${time.selectedOptions[0].textContent}`); };
      const reset = resetButton(t('Set reverb and delay back to the standard settings'), () => { Object.assign(mixer, structuredClone(SHARED)); commit(); renderPanel(); });
      box.append(element('header', { className: 'title' }, element('strong', { textContent: title }), reset),
        element('h3', { textContent: t('Reverb') }), knobs(reverb, t('Reverb'), [share(t('Size'), 'size', 'reverb', t('how big the room sounds, from a small room to a hall')), share(t('Tone'), 'tone', 'reverb', t('makes the reverb darker or brighter'))]),
        element('h3', { textContent: t('Delay') }), timeBox,
        knobs(delay, t('Delay'), [share(t('Repeats'), 'repeats', 'delay', t('how many echoes you hear before they fade')), share(t('Tone'), 'tone', 'delay', t('makes the echoes darker or brighter'))]));
      return box;
    }

    // Keeps the keyboard focus on the control that caused the redraw.
    function replace(place, ...boxes) {
      const controls = () => [...place.querySelectorAll('button, input, select, .knob')], before = controls(), at = before.indexOf(document.activeElement);
      place.replaceChildren(...boxes);
      if (at >= 0 && controls().length === before.length) controls()[at].focus();
    }

    function channels() {
      const project = app.project(), names = new Map();
      const add = (number, name) => names.set(number, [...(names.get(number) ?? []), name]);
      for (const row of [...project.rows, ...project.loops]) add(row.mixer, app.nameOf(row));
      project.song.tracks.forEach((track, i) => {
        if (project.song.clips.some((c) => c.audio && c.track === track.id)) add(track.mixer, track.name || t('Track {n}', { n: i + 1 }));
      });
      return names;
    }

    // A strip is stored only once it is changed; until then the neutral values stand in for it.
    function targetOf(n) {
      const { strips } = app.project().mixer;
      return new Proxy({}, {
        get: (_, key) => (strips[n] ?? NEUTRAL_CHANNEL)[key],
        set(_, key, v) { (strips[n] ??= { ...NEUTRAL_CHANNEL })[key] = v; return true; },
      });
    }

    const pane = (title, info, ...content) => {
      const box = element('section', { className: 'strip shared' }, element('header', { className: 'title' }, element('strong', { textContent: title }), ...(info ? [element('small', { textContent: info, title: info })] : [])), ...content);
      box.setAttribute('aria-label', title);
      return box;
    };

    function selectionPane({ clips, title }, { patterns, loops, tracks }) {
      const single = patterns.length + loops.length + tracks.length === 1, [clip] = clips;
      const note = !single ? t('The channels of everything that is selected')
        : loops.length ? t('Changes are heard wherever this melody plays') : patterns.length ? t('The drums of this beat. Changes are heard wherever they play') : t('Changes are heard in all audio on this track');
      const box = pane(title, '', element('p', { textContent: note }));
      box.classList.add('chosen');
      box.firstChild.firstChild.title = title;
      if (single && !clip.audio) box.append(element('button', { textContent: patterns.length ? t('Edit pattern') : t('Edit melody'), onclick: () => app.editSource(clip) }));
      box.append(element('button', { textContent: t('Show all channels'), title: t('Select nothing and show the whole mixer (Esc)'), onclick: app.deselectBlocks }));
      return box;
    }

    function instrumentPanes(loop) {
      const { ampControls, toneKnobs } = app.instrumentControls, name = t(INSTRUMENTS[loop.instrument].name);
      const amp = hasAmp(loop.instrument) ? [pane(t('Amp'), '', ...ampControls(loop, () => { commit(); renderPanel(); }))] : [];
      return [pane(t('Sound'), name, toneKnobs(loop)), ...amp];
    }

    const keyOf = (selection) => (selection ? selection.clips.map((c) => c.pattern ?? c.loop ?? `${c.audio}/${c.track}`).join() : '');
    let shown = '';

    // Shows the channels of the selected song blocks. The same content stays as it is, so that a control in use is not replaced.
    function follow() {
      if (keyOf(app.songSelection) === shown) return;
      renderPanel();
      $('mixer-view').scrollLeft = 0;
    }

    function renderSelection(selection) {
      const project = app.project(), names = channels(), heard = P.heardIn(project, selection.clips), alone = heard.channels.length === 1;
      const strips = heard.channels.map((n) => (alone && !heard.patterns.length
        ? strip(n, t('Effects'), t('Mixer {n}: {names}', { n, names: names.get(n).join(', ') }), targetOf(n), renderPanel)
        : strip(n, String(n), names.get(n).join(', '), targetOf(n), renderPanel)));
      const master = strip('master', t('Master'), '', project.mixer.master, renderPanel);
      const instrument = heard.loops.length === 1 && alone ? instrumentPanes(heard.loops[0]) : [];
      replace($('strips'), selectionPane(selection, heard), ...instrument, ...strips.map((s) => s.box), sharedBox(), master.box);
      meters.panel = [...strips, master].map((s) => s.meter);
    }

    function renderPanel() {
      meters.panel = [];
      if ($('mixer-view').hidden) return;
      const selection = app.songSelection;
      shown = keyOf(selection);
      if (selection) return renderSelection(selection);
      const names = channels(), numbers = [...names.keys()].sort((a, b) => a - b);
      const all = [strip('master', t('Master'), '', app.project().mixer.master, renderPanel),
        ...numbers.map((n) => strip(n, String(n), names.get(n).join(', '), targetOf(n), renderPanel))];
      const [master, ...rest] = all.map((s) => s.box);
      replace($('strips'), master, sharedBox(), ...rest);
      meters.panel = all.map((s) => s.meter);
    }

    function renderRow() {
      const row = app.activeRow(), place = app.stripPlace();
      meters.row = [];
      if (!row) { place.replaceChildren(); return; }
      const names = t('Mixer {n}: {names}', { n: row.mixer, names: channels().get(row.mixer).join(', ') });
      const { box, meter } = strip(row.mixer, t('Effects'), names, targetOf(row.mixer), renderRow);
      replace(place, box);
      meters.row = [meter];
    }

    function render() { renderPanel(); renderRow(); }

    // Redraws what changed elsewhere, but not the part in use: that would drop the keyboard focus.
    function sync() {
      if (!$('strips').contains(document.activeElement)) renderPanel();
      if (!app.stripPlace().contains(document.activeElement)) renderRow();
    }

    function animate() {
      for (const meter of [...meters.panel, ...meters.row]) {
        meter[2] = Math.max(player.level(meter[0]), meter[2] * 0.9);
        const db = 20 * Math.log10(Math.max(meter[2], 1e-4));
        meter[1].style.setProperty('--level', `${Math.max(0, Math.min(100, ((db + QUIET) / (QUIET + OVER)) * 100))}%`);
        meter[1].classList.toggle('hot', meter[2] > 0.98);
      }
    }

    return { render, renderRow, follow, sync, animate, knobs, resetButton, replace };
  }

  root.createMixerView = createMixerView;
})(self);
