(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const { t } = node ? require('./i18n.js') : root.DrumText;

  // Drags an item of a list to another place. To be called when its handle is pressed.
  // The list may run downwards or sideways. items: returns the elements in their current order. press: released in its old place. sorted: gets the elements in their new order. cancel: the browser ended the drag, so the list has to be drawn again.
  function dragToSort(e, { items, item, handle, press, sorted, cancel }) {
    const before = items(), boxes = before.slice(0, 2).map((x) => x.getBoundingClientRect()), sideways = boxes.length > 1 && boxes[1].left >= boxes[0].right;
    const along = (p) => (sideways ? p.clientX : p.clientY), start = along(e);
    const edges = (x) => { const b = x.getBoundingClientRect(); return sideways ? [b.left, b.right] : [b.top, b.bottom]; };
    let moved = false;
    handle.setPointerCapture(e.pointerId);
    handle.onpointermove = (m) => {
      if (!moved && Math.abs(along(m) - start) < 8) return;
      moved = true;
      item.classList.add('dragging');
      const at = along(m), target = items().find((x) => { const [from, to] = edges(x); return at >= from && at < to; });
      if (!target || target === item) return;
      const [from, to] = edges(target), [left, right] = edges(item), size = right - left;
      const after = item.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING;
      // Next to a bigger item the pointer has to reach the new place, or the next move would swap them back.
      if (after ? at < to - size : at >= from + size) return;
      // Moving the element drops its pointer capture, so it is taken again.
      target[after ? 'after' : 'before'](item);
      handle.setPointerCapture(m.pointerId);
    };
    const end = () => { handle.onpointermove = handle.onpointerup = handle.onpointercancel = null; };
    handle.onpointerup = () => {
      end();
      item.classList.remove('dragging');
      const now = items();
      if (!now.every((x, i) => x === before[i])) { sorted(now); return; }
      // On its way through other places it lost the focus.
      if (moved) handle.focus({ preventScroll: true });
      press();
    };
    handle.onpointercancel = () => { end(); cancel(); };
  }

  // Alt with the up or down arrow moves the focused item. move gets -1 or 1.
  function sortWithKeys(e, move) {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    move(e.key === 'ArrowUp' ? -1 : 1);
  }

  // sideways: the list runs from left to right.
  const sortEntries = (list, item, move, sideways = false) => [[t(sideways ? 'Move left' : 'Move up'), list[0] === item ? null : () => move(-1)], [t(sideways ? 'Move right' : 'Move down'), list.at(-1) === item ? null : () => move(1)]];

  // Returns whether there was room to move.
  function moveBy(list, item, by) {
    const at = list.indexOf(item), to = at + by;
    if (to < 0 || to >= list.length) return false;
    list.splice(at, 1);
    list.splice(to, 0, item);
    return true;
  }

  const api = { dragToSort, sortWithKeys, sortEntries, moveBy };
  if (node) module.exports = api;
  else root.DrumSorting = api;
})(typeof self !== 'undefined' ? self : globalThis);
