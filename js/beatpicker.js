(function (root) {
  'use strict';

  const P = root.DrumProject;
  const { BEATS, TAGS } = root.DrumBeats;
  const { t } = root.DrumText;
  const $ = (id) => document.getElementById(id);

  const ERAS = ['basics', 1970, 1980, 1990];
  const eraOf = (b) => (b.year ? Math.floor(b.year / 10) * 10 : 'basics');
  const eraName = (era) => (era === 'basics' ? t('Basics') : t('{n}s', { n: era % 100 }));
  const titleOf = (b) => b.track ?? t(b.name);
  const aboutOf = (b) => (b.artist ? `${b.artist}, ${b.year}` : b.bars === 1 ? t('1 bar') : t('{n} bars', { n: b.bars }));
  // Everything a beat can be found by.
  const wordsOf = (b) => [titleOf(b), b.artist, b.name, b.year, eraName(eraOf(b)), ...b.tags.map((x) => t(x)), b.meter].join(' ').toLowerCase();

  // The list of ready-made beats. A click plays one with the drums of the project, "Add beat" adds it.
  function createBeatPicker({ element, guarded, player, showPlaying, getProject, add }) {
    const dialog = $('beat-dialog'), all = [...P.STARTERS, ...BEATS];
    let era = null, tag = null, chosen = null, run = null;

    const say = (text) => { $('beat-hint').textContent = text; };
    const fits = (b, inEra, withTag) => (!inEra || eraOf(b) === inEra) && (!withTag || b.tags.includes(withTag));

    // Every style has its own color, given in the stylesheet.
    const styled = (el, style) => { el.dataset.style = style; return el; };

    function crumb(label, active, act, disabled = false) {
      const b = element('button', { textContent: label, onclick: act, disabled });
      b.setAttribute('aria-pressed', active);
      return b;
    }

    // Pressing a filter again removes it.
    function renderCrumbs() {
      const focus = document.activeElement?.parentElement, at = focus?.classList.contains('crumbs') ? [...focus.children].indexOf(document.activeElement) : -1;
      $('beat-eras').replaceChildren(crumb(t('All'), !era && !tag, () => { era = tag = null; render(); }),
        ...ERAS.map((e) => crumb(eraName(e), e === era, () => { era = e === era ? null : e; render(); }, !all.some((b) => fits(b, e, tag)))));
      $('beat-tags').replaceChildren(...TAGS.map((x) => styled(crumb(t(x), x === tag, () => { tag = x === tag ? null : x; render(); }, !all.some((b) => fits(b, era, x))), x)));
      if (at >= 0) focus.children[at].focus();
    }

    function card(b) {
      const plain = (textContent) => element('i', { textContent });
      const tags = [plain(eraName(eraOf(b))), ...b.tags.map((x) => styled(plain(t(x)), x)), ...(b.meter === '4/4' ? [] : [plain(b.meter)])];
      const el = element('button', { onclick: (e) => { if (e.detail < 2) choose(b); }, ondblclick: () => { if (chosen !== b) choose(b); take(); } },
        element('strong', { textContent: titleOf(b) }), element('span', { className: 'bpm', textContent: b.bpm ? `${b.bpm} BPM` : '' }),
        element('span', { className: 'by', textContent: aboutOf(b) }),
        element('span', { className: 'tags' }, ...tags));
      el.dataset.beat = all.indexOf(b);
      return el;
    }

    function render() {
      const words = $('beat-search').value.trim().toLowerCase().split(/\s+/), found = all.filter((b) => fits(b, era, tag) && words.every((w) => wordsOf(b).includes(w)));
      renderCrumbs();
      $('beat-list').replaceChildren(...found.map(card));
      $('beat-empty').hidden = found.length > 0;
      if (chosen && !found.includes(chosen)) { hush(); chosen = null; }
      show();
      if (!chosen) say(t('{n} beats', { n: found.length }));
    }

    function show() {
      for (const el of $('beat-list').children) {
        const mine = all[el.dataset.beat] === chosen;
        el.setAttribute('aria-pressed', mine);
        el.classList.toggle('playing', mine && Boolean(run));
      }
      $('beat-name').textContent = chosen ? titleOf(chosen) : t('Click a beat to hear it');
      $('beat-add').disabled = !chosen;
    }

    function hush() {
      if (!run) return;
      run = null;
      player.tryOut(null);
      showPlaying();
    }

    // The beat is added to a copy of the project, so it sounds as it will afterwards.
    function draft(starter) {
      const project = getProject();
      const copy = { ...project, rows: project.rows.map((r) => ({ ...r, muted: false })), patterns: [...project.patterns], solo: null, metronome: false, bpm: starter.bpm ?? project.bpm };
      return { project: copy, pattern: P.addStarter(copy, starter) };
    }

    const listen = guarded(async () => {
      hush();
      const mine = (run = {}), beat = chosen;
      show();
      say(t('Preparing the sound'));
      try {
        player.tryOut(draft(beat));
        showPlaying();
        await player.play('pattern', 0, { wanted: () => run === mine });
        if (run === mine) say(aboutOf(beat));
      } catch (error) {
        if (run !== mine) { console.warn(error); return; }
        hush(); show(); say(error.message);
        throw error;
      }
    });

    function choose(b) {
      if (chosen === b && run) { hush(); show(); return; }
      chosen = b;
      listen();
    }

    function take() {
      const starter = chosen;
      dialog.close();
      hush();
      add(starter);
    }

    $('beat-search').oninput = render;
    $('beat-add').onclick = take;
    $('beat-close').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { hush(); chosen = null; });

    return function open() {
      player.stop(); showPlaying();
      render();
      dialog.showModal();
    };
  }

  root.createBeatPicker = createBeatPicker;
})(self);
