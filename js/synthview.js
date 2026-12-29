(function (root) {
  'use strict';

  const { MAKERS, INSTRUMENTS } = root.DrumMelody;
  const { t } = root.DrumText;
  const $ = (id) => document.getElementById(id);

  // The knobs of the instruments with an adjustable sound: all of them, or only the main ones for the closed panel and the mixer.
  // turned(): a value has changed, so notes that were made ahead of time are outdated. toneKnobs(loop): the knobs every instrument has.
  function createSynthView(app, turned, toneKnobs) {
    const { element, explain, commit, report } = app;

    const signed = (v) => (v > 0 ? `+${v}` : `${v}`);
    const SHOW = {
      '%': app.percent, ms: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v < 10 ? v : Math.round(v)} ms`),
      Hz: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${v < 20 ? v : Math.round(v)} Hz`), semitones: (v) => t('{n} semitones', { n: signed(v) }), cents: (v) => t('{n} cents', { n: signed(v) }), dB: (v) => `${signed(v)} dB`,
    };

    // ---- Pictures ----

    const WIDE = 200, HIGH = 44;
    function envelopePath(s, [attack, decay, sustain, release]) {
      const width = (ms) => 4 + 52 * (Math.log10(1 + ms / 20) / Math.log10(251)), y = (v) => 2 + (1 - v) * (HIGH - 4);
      const a = width(s[attack]), d = a + width(s[decay]), h = WIDE - width(s[release]);
      return `M0 ${y(0)} L${a} ${y(1)} Q${a + (d - a) * 0.25} ${y(s[sustain])} ${d} ${y(s[sustain])} L${h} ${y(s[sustain])} Q${h + (WIDE - h) * 0.25} ${y(0)} ${WIDE} ${y(0)}`;
    }

    function filterPath(s) {
      const steep = s.filter === 'low24', damping = steep ? 0.765 * 0.06 ** s.resonance : 1.414 * 0.035 ** s.resonance;
      return Array.from({ length: 101 }, (_, i) => {
        const w = (20 * 900 ** (i / 100)) / s.cutoff, part = (k) => 1 / Math.hypot(1 - w * w, k * w);
        const gain = part(damping) * { low24: part(1.848), low12: 1, band: damping * w, high: w * w }[s.filter];
        return `${i ? 'L' : 'M'}${(i / 100) * WIDE} ${Math.min(HIGH, Math.max(1, HIGH * 0.42 - (20 * Math.log10(Math.max(gain, 1e-4)) * HIGH) / 60)).toFixed(1)}`;
      }).join('');
    }

    function picture(section) {
      const pathOf = section.graph ? filterPath : section.envelope && ((s) => envelopePath(s, section.envelope));
      if (!pathOf) return null;
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      for (const [k, v] of Object.entries({ viewBox: `0 0 ${WIDE} ${HIGH}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
      if (section.graph) path.setAttribute('class', 'open');
      svg.append(path);
      return { svg, draw: (s) => path.setAttribute('d', pathOf(s)) };
    }

    // ---- Controls ----

    // `after` runs whenever a value changes, also while a knob is still being turned.
    const watched = (s, after) => new Proxy(s, { set(target, key, value) { target[key] = value; after(); turned(); return true; } });

    function knobs(s, owner, settings, home) {
      return app.mixer.knobs(s, owner, settings.map(([id, x]) => [id, t(x.name), { min: x.min, max: x.max, log: x.log, step: x.step, neutral: home[id], show: SHOW[x.unit] ?? String, hint: t(x.hint) }]));
    }

    function choice(s, owner, id, x, changed) {
      const select = element('select', {}, ...Object.entries(x.choices).map(([value, name]) => element('option', { value, textContent: t(name) })));
      select.value = s[id];
      select.dataset.setting = id;
      select.setAttribute('aria-label', `${owner}, ${t(x.name)}`);
      select.onchange = () => { s[id] = select.value; commit(); changed(id); report(`${owner}, ${t(x.name)}: ${select.selectedOptions[0].textContent}`); };
      const box = element('label', { className: 'field' }, element('span', { textContent: t(x.name) }), select);
      explain(box, t(x.name), t(x.hint));
      return box;
    }

    function toggle(s, owner, id, x) {
      const b = element('button', { textContent: t(x.name) }), show = () => b.setAttribute('aria-pressed', s[id]);
      b.onclick = () => { s[id] = !s[id]; show(); commit(); report(`${owner}, ${t(x.name)}: ${t(s[id] ? 'On' : 'Off')}`); };
      b.setAttribute('aria-label', `${owner}, ${t(x.name)}`);
      explain(b, t(x.name), t(x.hint));
      show();
      return b;
    }

    // A pedal that is off shows only its name, because turning its knobs would change nothing.
    function powerSwitch({ power, settings }, owner, s) {
      const b = toggle(s, owner, power, settings[power]), press = b.onclick, show = () => { b.textContent = t(s[power] ? 'On' : 'Off'); };
      b.onclick = () => { press(); show(); b.closest('.module').classList.toggle('off', !s[power]); };
      show();
      return b;
    }

    const homeOf = (loop) => app.soundBox.baseOf(loop).tone.synth;

    // Some settings belong to certain instruments only, such as the mute of a trumpet.
    const fitting = (loop) => { const { fits = () => true } = MAKERS[loop.instrument]; return (x) => fits(x, loop.tone.synth); };

    function render(loop) {
      const home = homeOf(loop), pictures = [], s = watched(loop.tone.synth, () => { for (const p of pictures) p.draw(loop.tone.synth); }), fits = fitting(loop);
      // Another type of instrument can have other sections.
      const chosen = (id) => {
        if (!MAKERS[loop.instrument].fits) return;
        // Chosen with the mouse, the menu has already given the focus away, so that the letter keys play.
        const focused = document.activeElement.dataset.setting === id;
        render(loop);
        if (focused) $('synth-modules').querySelector(`[data-setting="${id}"]`).focus({ preventScroll: true });
      };
      const boxes = MAKERS[loop.instrument].SECTIONS.filter(fits).map((section) => {
        const owner = t(section.name), of = (kind) => Object.entries(section.settings).filter(([, x]) => kind(x) && fits(x)), shown = picture(section);
        const choices = of((x) => x.choices), dials = knobs(s, owner, of((x) => x.max !== undefined), home), toggles = of((x) => x.toggle).filter(([id]) => id !== section.power);
        if (shown) { pictures.push(shown); shown.draw(loop.tone.synth); }
        if (section.tone) dials.append(...toneKnobs(loop).children);
        const box = element('section', { className: `module${section.wide ? ' wide' : ''}` }, section.power ? element('div', { className: 'power' }, element('h3', { textContent: owner }), powerSwitch(section, owner, s)) : element('h3', { textContent: owner }), ...(shown ? [shown.svg] : []),
          ...(choices.length ? [element('div', { className: 'menus' }, ...choices.map(([id, x]) => choice(s, owner, id, x, chosen)))] : []),
          dials,
          ...(toggles.length ? [element('div', { className: 'toggles' }, ...toggles.map(([id, x]) => toggle(s, owner, id, x)))] : []));
        box.setAttribute('aria-label', owner);
        if (section.power) box.classList.toggle('off', !s[section.power]);
        return box;
      });
      app.mixer.replace($('synth-modules'), ...boxes);
    }

    // Only the main knobs, for places that show other things as well.
    function controls(loop) {
      const { MAIN, SETTINGS } = MAKERS[loop.instrument];
      // Some names only make sense under the heading of their section.
      return knobs(watched(loop.tone.synth, () => {}), t(INSTRUMENTS[loop.instrument].name), MAIN.filter((id) => fitting(loop)(SETTINGS[id])).map((id) => [id, { ...SETTINGS[id], name: SETTINGS[id].alone ?? SETTINGS[id].name }]), homeOf(loop));
    }

    return { render, controls };
  }

  root.createSynthView = createSynthView;
})(self);
