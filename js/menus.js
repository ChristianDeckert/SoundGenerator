(function (root) {
  'use strict';

  const { t } = root.DrumText;
  const $ = (id) => document.getElementById(id);

  // The menu, the question for a name, and how menus, windows and dropdowns are left.
  function createMenus(app) {
    const { element } = app;

    let opener = null;
    function openMenu(items, x, y) {
      opener = document.activeElement;
      $('menu').replaceChildren(...items.map((item) => {
        if (!item) return element('hr');
        if (typeof item === 'string') return element('h3', { textContent: item });
        const [label, action, checked] = item;
        const b = element('button', { textContent: label, disabled: !action, onclick: () => { dismissMenu(); action(); } });
        b.setAttribute('role', checked === undefined ? 'menuitem' : 'menuitemcheckbox');
        if (checked !== undefined) b.setAttribute('aria-checked', checked);
        return b;
      }));
      // A window lies above the page, so its menus have to be inside it.
      (document.querySelector('dialog[open]') ?? document.body).append($('menu'));
      $('menu').classList.toggle('checks', items.some((item) => Array.isArray(item) && item[2] !== undefined));
      const close = element('button', { className: 'close', textContent: '×', title: t('Close'), onclick: dismissMenu }), first = $('menu').firstChild, firstEntry = $('menu').querySelector('button:enabled') ?? close;
      close.setAttribute('role', 'menuitem');
      close.setAttribute('aria-label', t('Close'));
      const top = element('div', { className: 'menu-top' });
      top.setAttribute('role', 'none');
      first.before(top);
      top.append(first, close);
      $('menu').hidden = false;
      const box = $('menu').getBoundingClientRect();
      $('menu').style.left = `${Math.max(4, Math.min(x, innerWidth - box.width - 4))}px`;
      $('menu').style.top = `${Math.max(4, Math.min(y, innerHeight - box.height - 4))}px`;
      firstEntry.focus();
    }
    $('menu').onkeydown = (e) => {
      if (e.key === 'Tab') { e.preventDefault(); dismissMenu(); return; }
      const entries = [...$('menu').querySelectorAll('button:not(.close):enabled')], at = entries.indexOf(document.activeElement), last = entries.length - 1;
      const to = { ArrowUp: at > 0 ? at - 1 : last, ArrowDown: at < last ? at + 1 : 0, Home: 0, End: last }[e.key];
      if (to === undefined || !entries.length || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      e.preventDefault(); e.stopPropagation();
      entries[to].focus();
    };
    function closeMenu() { $('menu').hidden = true; }
    function dismissMenu() { if ($('menu').hidden) return; closeMenu(); opener.focus(); }
    // A press outside only closes the menu. Passed on, it would also set a step, draw a note or place a block.
    let swallowing = false;
    window.addEventListener('pointerdown', (e) => {
      swallowing = !$('menu').hidden && !$('menu').contains(e.target);
      if (!swallowing) return;
      e.preventDefault(); e.stopPropagation();
      dismissMenu();
    }, true);
    window.addEventListener('click', (e) => {
      if (!swallowing || e.detail === 0) return;
      swallowing = false;
      e.preventDefault(); e.stopPropagation();
    }, true);

    const openBelow = (button, open) => { const b = button.getBoundingClientRect(); open(b.left, b.bottom + 4); opener = button; };

    function askName(title, initial) {
      const dialog = $('name-dialog');
      $('name-title').textContent = title;
      $('name-input').value = initial;
      dialog.returnValue = '';
      dialog.showModal();
      $('name-input').select();
      // Enter submits through the first button, which is Cancel, so it is handled here.
      $('name-input').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); if ($('name-input').value.trim()) dialog.close('ok'); } };
      return new Promise((done) => { dialog.onclose = () => done(dialog.returnValue === 'ok' ? $('name-input').value.trim() : null); });
    }

    // A dropdown gives the focus back once its list was used, so that the next key plays. Reached with Tab, it keeps the focus while keys step through the closed list.
    // Safari leaves out pointer events after its list was open, so nothing here may depend on seeing a click.
    let byTab = false, steppedAt = -Infinity;
    const inDropdown = () => document.activeElement.matches('select') && !document.activeElement.closest('dialog');
    for (const type of ['pointerdown', 'mousedown']) window.addEventListener(type, () => { byTab = false; }, true);
    window.addEventListener('keydown', (e) => {
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      if (e.key === 'Tab') { byTab = true; return; }
      if (!inDropdown() || (CSS.supports('selector(select:open)') && document.activeElement.matches(':open'))) return;
      if (byTab) { steppedAt = performance.now(); return; }
      // Closing the list without a new value fires no event, so the focus is only given back at the next key.
      document.activeElement.blur();
      if (!e.metaKey && !e.ctrlKey && !/^F\d+$/.test(e.key)) e.preventDefault();
    }, true);
    // Before the handler of the dropdown: a redraw or a dialog it opens would give the focus back to it.
    window.addEventListener('change', (e) => {
      const el = e.target;
      // A key changes a closed list at once. A choice from an open one takes longer.
      if (!el.matches('select') || el.closest('dialog') || (byTab && performance.now() - steppedAt < 100)) return;
      el.blur();
      // Some browsers focus the dropdown only after its list has closed.
      setTimeout(() => { if (document.activeElement === el) el.blur(); });
    }, true);
    // A window with unsaved changes can refuse and ask first.
    const leave = (dialog) => { if (dialog.dispatchEvent(new Event('leave', { cancelable: true }))) dialog.close(); };
    // Escape closes the topmost menu or window, one per press. The browser never gets it: it would also leave full screen or empty a search field.
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (!$('menu').hidden) dismissMenu();
      else if (document.querySelector('dialog[open]')) leave(document.querySelector('dialog[open]'));
      else if (app.tab() === 'song' && !app.recorder.active) app.deselectBlocks();
    }, true);
    // Windows with a × also close with a press outside. Questions and names wait for an answer.
    for (const shut of document.querySelectorAll('dialog .shut')) {
      const dialog = shut.closest('dialog');
      const outside = (e) => { const b = dialog.getBoundingClientRect(); return e.target === dialog && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom); };
      let pressed = false;
      shut.onclick = () => leave(dialog);
      // The back gesture of a phone.
      dialog.addEventListener('cancel', (e) => { if (e.target === dialog) { e.preventDefault(); leave(dialog); } });
      dialog.addEventListener('pointerdown', (e) => { pressed = outside(e); });
      dialog.addEventListener('click', (e) => { if (pressed && outside(e)) leave(dialog); pressed = false; });
    }

    return { openMenu, openBelow, closeMenu, askName };
  }

  root.createMenus = createMenus;
})(self);
