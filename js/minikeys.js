(function (root) {
  'use strict';

  // One octave to play with the mouse or a finger, labelled with the letters that play it. loop() returns the loop it plays, or null.
  function createMiniKeys({ element, place, typed, loop, press, release }) {
    const buttons = [...typed.LETTERS.slice(0, 13)].map((letter, i) => {
      const b = element('button', { textContent: letter.toUpperCase(), tabIndex: -1, className: [1, 3, 6, 8, 10].includes(i % 12) ? 'black' : '' });
      b.onpointerdown = (e) => { if (e.button !== 0 || !loop()) return; b.setPointerCapture(e.pointerId); press(e.pointerId, typed.first(loop()) + i, e); };
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, (e) => release(e.pointerId, e.timeStamp));
      return b;
    });
    place.append(...buttons);
    return { show(pitches) { const l = loop(); buttons.forEach((b, i) => b.classList.toggle('down', Boolean(l) && pitches.has(typed.first(l) + i))); } };
  }

  root.createMiniKeys = createMiniKeys;
})(self);
