(function (root) {
  'use strict';

  const plain = (text) => text.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();

  // Every typed word has to occur, in any order. An empty search finds everything.
  function finder(query) {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return (text) => { const all = plain(text); return words.every((w) => all.includes(w)); };
  }

  const api = { finder };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DrumSearch = api;
})(typeof self !== 'undefined' ? self : globalThis);
