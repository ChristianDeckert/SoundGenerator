(function (root) {
  'use strict';

  const { t } = root.DrumText;
  const percent = (v) => `${Math.round(v * 100)}%`;
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

  // How close, as a share of the whole range, a dragged control has to come to its default to land on it. Arrow keys still reach every value.
  const SNAP = 0.03;
  // How much slower a control moves while Shift is held.
  const FINE = 0.2;

  // What the views turn, press and choose with: knobs, sliders, mixer numbers, and the lights of rows and tracks.
  function createControls(app) {
    const { element, report, commit, player, nameOf } = app;

    // What a control does, for the line at the bottom. Its tooltip only shows the value and how to change it.
    function explain(el, label, hint) { el.dataset.hint = `${label}: ${hint}`; }

    // Marks the default of a slider, which can change with the selected sound.
    function setHome(input, value) {
      input.dataset.home = value;
      input.parentElement.style.setProperty('--home', (value - input.min) / (input.max - input.min));
    }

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

    // A labelled slider. apply: while it moves. done: when it is let go.
    function adjuster({ name, hint, min, max, step, value, show, owner, snap }, apply, done) {
      const input = element('input', { type: 'range', min, max, step }), marked = homing(input, snap), text = element('b');
      setHome(input, value);
      input.setAttribute('aria-label', `${owner}, ${t(name)}`);
      const draw = (v) => { input.value = v; text.textContent = show(v); input.setAttribute('aria-valuetext', text.textContent); };
      input.oninput = () => { const v = Number(input.value); apply(v); draw(v); };
      input.onchange = () => done();
      const label = element('label', { title: t('Double-click to reset') }, element('span', { textContent: t(name) }, text), marked);
      explain(label, t(name), t(hint));
      return { label, draw };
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
        const names = app.mixer.othersOn(target);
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

    return { percent, explain, setHome, homing, adjuster, knob, panKnob, volumeKnob, mixerBox, toggleMute, toggleSolo, listenEntries, pressedTwice, levelAt };
  }

  root.createControls = createControls;
})(self);
