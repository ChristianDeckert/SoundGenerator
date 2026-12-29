(function (root) {
  'use strict';

  const P = root.DrumProject;
  const { DEMOS, createDemo, demoOf, secondsOf } = root.DrumDemo;
  const { t, locale } = root.DrumText;
  const $ = (id) => document.getElementById(id);

  // Asks with one button per choice of [value, label]. The last one is the suggested one. Resolves to null when it is closed.
  function confirm(element, title, text, choices) {
    const dialog = $('confirm-dialog');
    $('confirm-title').textContent = title;
    $('confirm-text').textContent = text;
    $('confirm-choices').replaceChildren(...choices.map(([value, textContent], i) => element('button', { textContent, className: i === choices.length - 1 ? 'primary' : '', onclick: () => dialog.close(value) })));
    dialog.returnValue = '';
    dialog.showModal();
    $('confirm-choices').lastChild.focus();
    return new Promise((done) => { dialog.onclose = () => done(dialog.returnValue || null); });
  }

  // Favorites: beats, loops and sounds saved by the user, and ready-made ones marked with a star.
  function createFavorites({ element, shelf, preferences, savePreferences, askName }) {
    const keyOf = (kind, starter) => `${kind}:${starter.name}`;
    const titleOf = (kind) => ({ beat: t('Save beat to favorites'), loop: t('Save loop to favorites'), sound: t('Save sound to favorites') })[kind];
    const agreed = async (title, text, action) => (await confirm(element, title, text, [['cancel', t('Cancel')], ['go', action]])) === 'go';
    const confirmRemoval = (name, text = t('This cannot be undone.')) => agreed(t('Delete {name}?', { name }), text, t('Delete'));
    return {
      confirmRemoval,
      // For patterns and loops. blocks: how many places in the song go with it.
      confirmDeletion: (name, blocks) => confirmRemoval(name, blocks ? t('Its blocks in the song are deleted too ({n}). Undo brings everything back.', { n: blocks }) : t('Undo brings it back.')),
      confirmLeaving: (name) => confirm(element, t('Save changes to {name}?', { name }), t('Otherwise you lose what you have not saved.'), [['cancel', t('Cancel')], ['drop', t("Don't save")], ['save', t('Save')]]),
      confirmClearing: (name, text) => agreed(t('Clear {name}?', { name }), text, t('Clear')),
      own: (kind) => shelf.list(kind),
      get: (id) => shelf.get(id),
      has: (kind, x) => Boolean(x.item) || preferences.stars.includes(keyOf(kind, x)),
      toggle(kind, starter) {
        const key = keyOf(kind, starter), at = preferences.stars.indexOf(key);
        if (at < 0) preferences.stars.push(key); else preferences.stars.splice(at, 1);
        savePreferences();
      },
      async save(kind, name, project) {
        const wanted = await askName(titleOf(kind), name);
        return wanted && shelf.put({ id: P.newId('f'), kind, name: P.uniqueName(wanted, shelf.list(kind)), project });
      },
      update: (item, project) => shelf.put({ ...item, project }),
      async rename(item) {
        const name = await askName(t('Rename'), item.name);
        if (name && name !== item.name) await shelf.rename(item, P.uniqueName(name, shelf.list(item.kind)));
      },
      // Returns whether it was deleted. Undo does not reach what is stored, so this asks first.
      async remove(item) {
        if (!(await confirmRemoval(item.name, item.kind === 'sound' ? t('Loops that use it keep their sound. This cannot be undone.') : undefined))) return false;
        await shelf.remove(item);
        return true;
      },
    };
  }

  function createProjects({ element, guarded, report, shelf, favorites, samples, recorder, askName, openMenu, openBelow, getProject, adopt, become, openTab, saveAsFile, chooseFile }) {
    const dialog = $('projects-dialog'), contents = new WeakMap();

    const current = () => shelf.get(getProject().id);

    function contentOf(item) {
      if (!contents.has(item)) contents.set(item, P.contentOf(item.project));
      return contents.get(item);
    }
    function changed() {
      const saved = current();
      return saved ? P.contentOf(getProject()) !== contentOf(saved) : !P.isUntouched(getProject()) && !demoOf(getProject());
    }

    const named = () => Boolean(current() ?? demoOf(getProject()));
    const nameOfOpen = () => current()?.name ?? t(demoOf(getProject())?.name ?? 'Untitled');

    // The name in the header, and whether there is something to save.
    function show() {
      const unsaved = changed();
      $('project-name').textContent = nameOfOpen();
      $('project-changed').hidden = !unsaved;
      $('save').classList.toggle('idle', !unsaved);
    }

    // Returns the saved item, or null when no name was given.
    async function store() {
      await recorder().finish();
      const project = getProject(), name = current()?.name ?? await askName(t('Save project'), t('My project'));
      if (!name) return null;
      return shelf.put({ id: project.id, kind: 'project', name: current()?.name ?? P.uniqueName(name, shelf.list('project')), project });
    }
    const save = guarded(async () => {
      const item = await store();
      if (item) report(t('Saved {name} in this browser', { name: item.name }));
    });

    const saveCopy = async () => {
      await recorder().finish();
      const wanted = await askName(t('Save a copy'), t('{name} copy', { name: current().name }).slice(0, 40));
      if (!wanted) return;
      const id = P.newId('j'), { name } = await shelf.put({ id, kind: 'project', name: P.uniqueName(wanted, shelf.list('project')), project: { ...getProject(), id } });
      become(id);
      report(t('Saved {name}. You are working on the copy now', { name }));
    };
    const duplicate = (item) => {
      const id = P.newId('j');
      return shelf.put({ id, kind: 'project', name: P.uniqueName(t('{name} copy', { name: item.name }).slice(0, 40), shelf.list('project')), project: { ...item.project, id } });
    };

    // Asks what to do with unsaved changes. Returns false when the user wants to stay.
    async function leave() {
      await recorder().finish();
      if (!changed()) return true;
      const choice = await confirm(element, current() ? t('Save changes to {name}?', { name: current().name }) : t('Save this project first?'), t('Otherwise you lose what you have not saved.'),
        [['cancel', t('Cancel')], ['drop', t("Don't save")], ['save', t('Save')]]);
      return choice === 'drop' || (choice === 'save' && Boolean(await store()));
    }

    const start = async (next, tab, message) => {
      if (!(await leave())) return;
      dialog.close();
      adopt(next(getProject().kits));
      await openTab(tab);
      report(message);
    };

    const open = async (item) => {
      if (!(await leave())) return;
      const next = structuredClone(shelf.get(item.id).project), names = P.namesOfAudio(next, await samples.load(P.samplesIn(next)));
      dialog.close();
      adopt(next);
      if (names.length) report(t('Opened {name}, but the browser no longer has the audio of {names}', { name: item.name, names: names.join(', ') }), true);
      else report(t('Opened {name}. Undo returns to your previous project', { name: item.name }));
    };

    // ---- The drawer ----

    const when = (time) => new Date(time).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
    function facts(project) {
      const { patterns, loops } = project, bars = Math.ceil(P.songTicks(project) / P.songBarTicks(project));
      const all = [patterns.length === 1 ? t('1 pattern') : t('{n} patterns', { n: patterns.length }),
        loops.length && (loops.length === 1 ? t('1 loop') : t('{n} loops', { n: loops.length })), project.song.clips.length && (bars === 1 ? t('Song: 1 bar') : t('Song: {n} bars', { n: bars }))];
      return element('span', { className: 'tags' }, ...all.filter(Boolean).map((textContent) => element('i', { textContent })));
    }

    const act = (action) => guarded(async () => {
      await action();
      if (dialog.open) render();
    });

    function more(item) {
      const mine = item === current(), b = element('button', { className: 'quiet icon', textContent: '⋯', title: t('Options') });
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-label', t('Options for {name}', { name: item.name }));
      b.onclick = () => openBelow(b, (x, y) => openMenu([[t('Rename'), act(() => favorites.rename(item))],
        mine ? [t('Save a copy'), act(saveCopy)] : [t('Duplicate'), act(() => duplicate(item))], null, [t('Delete'), act(() => favorites.remove(item))]], x, y));
      return b;
    }

    function row(item) {
      const { project } = item;
      return element('div', { className: 'project' }, element('button', { onclick: act(() => open(item)) },
        element('strong', { textContent: item.name }), element('span', { className: 'bpm', textContent: `${project.bpm} BPM` }), element('span', { className: 'by', textContent: when(item.saved) }), facts(project)), more(item));
    }

    function render() {
      const item = current(), unsaved = changed(), others = shelf.list('project').filter((x) => x !== item);
      const box = element('div', { className: 'open-project' }, element('strong', { textContent: nameOfOpen() }),
        element('span', { className: 'by', textContent: !item ? t(demoOf(getProject()) ? 'Example song' : 'Not saved yet') : unsaved ? t('Unsaved changes') : when(item.saved) }), facts(getProject()));
      if (!item || unsaved) box.append(element('button', { className: 'primary', textContent: t('Save'), onclick: act(store) }));
      $('projects-current').replaceChildren(box, ...(item ? [more(item)] : []));
      $('projects-list').replaceChildren(...others.map(row));
      $('projects-empty').hidden = others.length > 0;
    }

    $('projects-new').onclick = act(() => start(P.newProject, 'beat', t('Started a new project. Undo returns to the previous one')));
    $('projects-demos').replaceChildren(...DEMOS.map((demo) => {
      const name = t(demo.name), seconds = Math.round(secondsOf(demo));
      return element('button', { onclick: act(() => start((kits) => createDemo(demo, kits), 'song', t('Opened {name}. Undo returns to your previous project', { name }))) },
        element('strong', { textContent: name }), element('span', { className: 'bpm', textContent: `${demo.bpm} BPM` }),
        element('span', { className: 'by', textContent: t(demo.genre) }), element('span', { className: 'bpm', textContent: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` }));
    }));
    $('projects-open-file').onclick = chooseFile;
    $('projects-save-file').onclick = saveAsFile;
    $('save').onclick = save;

    const browse = guarded(async () => {
      await recorder().finish();
      await shelf.refresh();
      report('');
      render();
      $('projects-examples').open = $('projects-list').childElementCount === 0;
      dialog.showModal();
    });
    $('project').onclick = browse;

    return { save, leave, show, browse, named, nameOfOpen, close: () => dialog.close() };
  }

  root.createFavorites = createFavorites;
  root.createProjects = createProjects;
})(self);
