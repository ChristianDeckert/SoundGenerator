(function (root) {
  'use strict';

  const P = root.DrumProject;
  const { NEUTRAL_STRIP } = root.createEffects(root.DrumEngine.SR);
  const { t } = root.DrumText;
  const $ = (id) => document.getElementById(id);
  const decibels = (v) => `${v > 0 ? '+' : ''}${Math.round(v * 10) / 10} dB`;
  const hertz = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`);

  function createMixerView(app) {
    const { element, commit, player } = app;
    const meters = { panel: [], row: [] };

    const KNOBS = () => [
      ['low', t('Low'), { min: -15, max: 15, neutral: 0, show: decibels }],
      ['mid', t('Mid'), { min: -15, max: 15, neutral: 0, show: decibels }],
      ['midFreq', t('Mid freq.'), { min: 150, max: 6000, neutral: NEUTRAL_STRIP.midFreq, show: hertz, log: true }],
      ['high', t('High'), { min: -15, max: 15, neutral: 0, show: decibels }],
      ['drive', t('Drive'), { min: 0, max: 1, neutral: 0, show: app.percent }],
      ['comp', t('Compress'), { min: 0, max: 1, neutral: 0, show: app.percent }],
    ];

    function strip(key, title, names, target, redraw) {
      const box = element('section', { className: `strip${key === 'master' ? ' master' : ''}` });
      box.setAttribute('aria-label', title);
      const fader = element('input', { type: 'range', className: 'fader', min: 0, max: 1.5, step: 0.01 });
      fader.setAttribute('aria-label', `${title}, ${t('Volume')}`);
      const show = (v) => { fader.value = v; fader.title = `${t('Volume')}: ${app.percent(v)}. ${t('Double-click to reset')}`; };
      const set = (v) => { target.volume = v; show(v); player.sync(); };
      show(target.volume);
      fader.oninput = () => { set(Number(fader.value)); app.report(`${title}, ${t('Volume')}: ${app.percent(target.volume)}`); };
      fader.onchange = commit;
      fader.ondblclick = () => { set(1); commit(); };
      const level = element('i');
      const reset = element('button', { className: 'quiet icon', textContent: '↺', title: t('Remove all effects from this channel') });
      reset.setAttribute('aria-label', t('Reset'));
      reset.onclick = () => { Object.assign(target, NEUTRAL_STRIP); commit(); redraw(); };
      const header = element('header', { className: 'title' }, element('strong', { textContent: title }), element('small', { textContent: names, title: names }), reset);
      if (key === 'master') {
        const limiter = element('button', { textContent: t('Limiter'), title: t('Keeps loud moments from distorting') });
        limiter.setAttribute('aria-pressed', target.limiter);
        limiter.onclick = () => { target.limiter = !target.limiter; commit(); redraw(); };
        reset.before(limiter);
      }
      box.append(header,
        element('div', { className: 'knobs' }, ...KNOBS().map(([field, label, options]) => element('label', {}, app.knob(target, field, label, { ...options, owner: title }), element('span', { textContent: label })))),
        element('div', { className: 'level-area' }, element('span', { textContent: t('Volume') }), fader, element('div', { className: 'meter' }, level)));
      return { box, meter: [key, level, 0] };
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
        get: (_, key) => (strips[n] ?? NEUTRAL_STRIP)[key],
        set(_, key, v) { (strips[n] ??= { ...NEUTRAL_STRIP })[key] = v; return true; },
      });
    }

    function renderPanel() {
      meters.panel = [];
      if ($('mixer-view').hidden) return;
      const names = channels(), numbers = [...names.keys()].sort((a, b) => a - b);
      const all = [strip('master', t('Master'), '', app.project().mixer.master, renderPanel),
        ...numbers.map((n) => strip(n, String(n), names.get(n).join(', '), targetOf(n), renderPanel))];
      $('strips').replaceChildren(...all.map((s) => s.box));
      meters.panel = all.map((s) => s.meter);
    }

    function renderRow() {
      const row = app.activeRow(), place = app.stripPlace();
      meters.row = [];
      place.replaceChildren();
      if (!row) return;
      const names = t('Mixer {n}: {names}', { n: row.mixer, names: channels().get(row.mixer).join(', ') });
      const { box, meter } = strip(row.mixer, t('Effects'), names, targetOf(row.mixer), renderRow);
      place.append(box);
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
        meter[1].style.setProperty('--level', `${Math.max(0, Math.min(100, ((db + 48) / 48) * 100))}%`);
        meter[1].classList.toggle('hot', meter[2] > 0.98);
      }
    }

    return { render, renderRow, sync, animate };
  }

  root.createMixerView = createMixerView;
})(self);
