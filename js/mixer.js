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
    let meters = [];

    const KNOBS = () => [
      ['low', t('Low'), { min: -15, max: 15, neutral: 0, show: decibels }],
      ['mid', t('Mid'), { min: -15, max: 15, neutral: 0, show: decibels }],
      ['midFreq', t('Mid freq.'), { min: 150, max: 6000, neutral: NEUTRAL_STRIP.midFreq, show: hertz, log: true }],
      ['high', t('High'), { min: -15, max: 15, neutral: 0, show: decibels }],
      ['drive', t('Drive'), { min: 0, max: 1, neutral: 0, show: app.percent }],
      ['comp', t('Compress'), { min: 0, max: 1, neutral: 0, show: app.percent }],
    ];

    function strip(key, title, names, target) {
      const box = element('section', { className: `strip${key === 'master' ? ' master' : ''}` });
      box.setAttribute('aria-label', title);
      const value = element('output', { textContent: app.percent(target.volume) });
      const fader = element('input', { type: 'range', className: 'fader', min: 0, max: 1.5, step: 0.01, value: target.volume, title: t('Double-click to reset') });
      fader.setAttribute('aria-label', `${title}, ${t('Volume')}`);
      const set = (v) => { target.volume = v; fader.value = v; value.textContent = app.percent(v); player.sync(); };
      fader.oninput = () => set(Number(fader.value));
      fader.onchange = commit;
      fader.ondblclick = () => { set(1); commit(); };
      const level = element('i');
      meters.push([key, level, 0]);
      box.append(
        element('header', {}, element('strong', { textContent: title }), element('small', { textContent: names, title: names })),
        element('div', { className: 'knobs' }, ...KNOBS().map(([field, label, options]) => element('label', {}, app.knob(target, field, label, { ...options, owner: title }), element('span', { textContent: label })))));
      if (key === 'master') {
        const limiter = element('button', { textContent: t('Limiter'), title: t('Keeps loud moments from distorting') });
        limiter.setAttribute('aria-pressed', target.limiter);
        limiter.onclick = () => { target.limiter = !target.limiter; commit(); render(); };
        box.append(limiter);
      }
      const reset = element('button', { textContent: t('Reset') });
      reset.onclick = () => { Object.assign(target, NEUTRAL_STRIP); commit(); render(); };
      box.append(element('div', { className: 'level-area' }, fader, element('div', { className: 'meter' }, level)), value, reset);
      return box;
    }

    function render() {
      const project = app.project(), names = new Map();
      const add = (number, name) => names.set(number, [...(names.get(number) ?? []), name]);
      for (const row of project.rows) add(row.mixer, app.nameOf(row));
      project.song.tracks.forEach((track, i) => {
        if (project.song.clips.some((c) => c.audio && c.track === track.id)) add(track.mixer, track.name || t('Track {n}', { n: i + 1 }));
      });
      meters = [];
      const numbers = [...names.keys()].sort((a, b) => a - b);
      // A strip is stored only once it is changed; until then it shows a neutral stand-in.
      const target = (n) => project.mixer.strips[n] ?? new Proxy({ ...NEUTRAL_STRIP }, { set(own, key, v) { own[key] = v; project.mixer.strips[n] = own; return true; } });
      $('strips').replaceChildren(strip('master', t('Master'), t('Whole mix'), project.mixer.master), ...numbers.map((n) => strip(n, String(n), names.get(n).join(', '), target(n))));
    }

    function animate() {
      for (const meter of meters) {
        meter[2] = Math.max(player.level(meter[0]), meter[2] * 0.9);
        const db = 20 * Math.log10(Math.max(meter[2], 1e-4));
        meter[1].style.height = `${Math.max(0, Math.min(100, ((db + 48) / 48) * 100))}%`;
        meter[1].classList.toggle('hot', meter[2] > 0.98);
      }
    }

    return { render, animate };
  }

  root.createMixerView = createMixerView;
})(self);
