(function (root) {
  'use strict';

  // Keys for a list of tiles that can be heard: Tab reaches one of them, the arrow keys play the others, Enter takes the chosen one.
  // areas: also listens there, so that the down arrow leads from a search or a filter into the list. above: where the up arrow leads from the first row.
  function createListKeys({ areas, list, above, choose, use }) {
    const shown = () => [...list.children].filter((b) => !b.hidden);
    const isChosen = (b) => b.getAttribute('aria-pressed') === 'true';

    function reach() {
      const all = shown(), one = all.find(isChosen) ?? all[0];
      for (const b of all) b.tabIndex = b === one ? 0 : -1;
    }

    const keydown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing) return;
      const all = shown(), at = all.indexOf(e.target);
      if (at < 0) {
        if (e.key !== 'ArrowDown' || e.target.closest('.dialog-end, .audition') || !all.length) return;
        e.preventDefault();
        const one = all.find((b) => b.tabIndex === 0);
        one.focus();
        if (!isChosen(one)) choose(one);
        return;
      }
      if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) { if (!isChosen(e.target)) choose(e.target); use(); } return; }
      const below = all.findIndex((b) => b.offsetTop > all[0].offsetTop), columns = below < 0 ? all.length : below;
      const last = all.length - 1, lastRow = Math.floor(last / columns), row = Math.floor(at / columns);
      const to = { ArrowLeft: at - 1, ArrowRight: at + 1, ArrowUp: at - columns, ArrowDown: row < lastRow ? Math.min(at + columns, last) : at, Home: 0, End: last }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      if (e.key === 'ArrowUp' && to < 0) { above().focus(); return; }
      if (to < 0 || to > last || to === at) return;
      all[to].focus();
      choose(all[to]);
    };
    for (const area of areas) area.addEventListener('keydown', keydown);
    return { reach };
  }

  root.createListKeys = createListKeys;
})(self);
