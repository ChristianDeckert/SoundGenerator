(function (root) {
  'use strict';

  // Panels whose width the user can change. variable: the CSS width. room: what has to stay free next to all panels of the same tab.
  const PANES = {
    patterns: { tab: 'beat', variable: '--patterns-width', home: 184, min: 130, max: 460 },
    rows: { tab: 'beat', variable: '--rows-width', home: 336, min: 296, max: 560 },
    loops: { tab: 'melody', variable: '--loops-width', home: 248, min: 150, max: 460 },
    sources: { tab: 'song', variable: '--sources-width', home: 224, min: 130, max: 460 },
    tracks: { tab: 'song', variable: '--tracks-width', home: 252, min: 220, max: 460 },
    inspector: { tab: 'song', variable: '--inspector-width', home: 248, min: 224, max: 440 },
  };
  const ROOM = { beat: 420, melody: 420, song: 300 }, STEP = 16, SNAP = 6;

  const valid = (saved) => saved !== null && typeof saved === 'object' && Object.entries(saved).every(([id, v]) => Object.hasOwn(PANES, id) && v >= PANES[id].min && v <= PANES[id].max);
  const inTab = (tab) => Object.keys(PANES).filter((id) => PANES[id].tab === tab);

  // The widths that fit into a window. When they are too wide together, each gives up the same share of what it has above its minimum.
  function fit(wanted, width) {
    const out = {};
    for (const [tab, room] of Object.entries(ROOM)) {
      const ids = inTab(tab), want = (id) => wanted[id] ?? PANES[id].home, spare = ids.reduce((sum, id) => sum + want(id) - PANES[id].min, 0);
      const free = width - room - ids.reduce((sum, id) => sum + PANES[id].min, 0), share = spare > 0 ? Math.max(0, Math.min(1, free / spare)) : 1;
      for (const id of ids) out[id] = Math.round(PANES[id].min + (want(id) - PANES[id].min) * share);
    }
    return out;
  }

  function createPanes({ preferences, savePreferences, redraw }) {
    const handles = [...document.querySelectorAll('.resizer')];
    let shown = {}, waiting = false;

    // How wide a panel may get without squeezing the others.
    const most = (id) => {
      const { tab, min, max } = PANES[id], others = inTab(tab).filter((x) => x !== id).reduce((sum, x) => sum + shown[x], 0);
      return Math.max(min, Math.min(max, innerWidth - ROOM[tab] - others));
    };

    function layout() {
      shown = fit(preferences.panes, innerWidth);
      for (const [id, { variable }] of Object.entries(PANES)) document.documentElement.style.setProperty(variable, `${shown[id]}px`);
      for (const el of handles) {
        const id = el.dataset.pane;
        for (const [k, v] of Object.entries({ valuemin: PANES[id].min, valuemax: most(id), valuenow: shown[id], valuetext: `${shown[id]} px` })) el.setAttribute(`aria-${k}`, v);
      }
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(() => { waiting = false; redraw(); });
    }

    function set(id, width) {
      const { min, home } = PANES[id], next = Math.round(Math.max(min, Math.min(most(id), width)));
      // The others keep the width they have now, even if the window had squeezed them.
      const panes = { ...preferences.panes };
      for (const x of inTab(PANES[id].tab)) if (shown[x] !== (panes[x] ?? PANES[x].home)) panes[x] = shown[x];
      if (next === home) delete panes[id]; else panes[id] = next;
      preferences.panes = panes;
      layout();
    }

    for (const el of handles) {
      const id = el.dataset.pane, { home, min } = PANES[id], way = id === 'inspector' ? -1 : 1;
      let moved = false;
      el.onpointerdown = (e) => {
        if (e.button !== 0) return;
        const x = e.clientX, from = shown[id];
        moved = false;
        el.setPointerCapture(e.pointerId);
        el.classList.add('held');
        el.onpointermove = (m) => {
          const width = from + (m.clientX - x) * way;
          if (!moved && Math.abs(m.clientX - x) < 3) return;
          moved = true;
          set(id, Math.abs(width - home) <= SNAP ? home : width);
        };
      };
      el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; el.classList.remove('held'); if (moved) savePreferences(); };
      el.ondblclick = () => { set(id, home); savePreferences(); };
      el.onkeydown = (e) => {
        const next = { ArrowLeft: shown[id] - STEP * way, ArrowRight: shown[id] + STEP * way, Home: min, End: most(id), Enter: home }[e.key];
        if (next === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
        e.preventDefault();
        e.stopPropagation();
        set(id, next);
        savePreferences();
      };
    }
    window.addEventListener('resize', layout);
    layout();
  }

  const api = { PANES, valid, fit, createPanes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DrumPanes = api;
})(typeof self !== 'undefined' ? self : globalThis);
