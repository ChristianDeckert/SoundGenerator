(function (root) {
  'use strict';

  const P = root.DrumProject;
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

  // Favorites: beats and loops saved by the user, and ready-made ones marked with a star.
  function createFavorites({ element, shelf, preferences, savePreferences, askName }) {
    const keyOf = (kind, starter) => `${kind}:${starter.name}`;
    return {
      own: (kind) => shelf.list(kind),
      has: (kind, x) => Boolean(x.item) || preferences.stars.includes(keyOf(kind, x)),
      toggle(kind, starter) {
        const key = keyOf(kind, starter), at = preferences.stars.indexOf(key);
        if (at < 0) preferences.stars.push(key); else preferences.stars.splice(at, 1);
        savePreferences();
      },
      async save(kind, name, project) {
        const wanted = await askName(t(kind === 'beat' ? 'Save beat to favorites' : 'Save loop to favorites'), name);
        return wanted && shelf.put({ id: P.newId('f'), kind, name: P.uniqueName(wanted, shelf.list(kind)), project });
      },
      async rename(item) {
        const name = await askName(t('Rename'), item.name);
        if (name && name !== item.name) await shelf.rename(item, P.uniqueName(name, shelf.list(item.kind)));
      },
      // Returns whether it was deleted. Undo does not reach what is stored, so this asks first.
      async remove(item) {
        if (await confirm(element, t('Delete {name}?', { name: item.name }), t('This cannot be undone.'), [['cancel', t('Cancel')], ['delete', t('Delete')]]) !== 'delete') return false;
        await shelf.remove(item);
        return true;
      },
    };
  }

  function createProjects({ element, guarded, report, shelf, favorites, samples, recorder, askName, getProject, adopt, become, saveAsFile, chooseFile }) {
    const dialog = $('projects-dialog');
    let chosen = null;

    const current = () => shelf.get(getProject().id);
    const say = (text) => { $('projects-hint').textContent = text; };

    function changed() {
      const saved = current();
      return saved ? P.contentOf(getProject()) !== P.contentOf(saved.project) : !P.isUntouched(getProject());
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

    const saveCopy = guarded(async () => {
      await recorder().finish();
      const wanted = await askName(t('Save a copy'), t('{name} copy', { name: current().name }).slice(0, 40));
      if (!wanted) return;
      const id = P.newId('j'), { name } = await shelf.put({ id, kind: 'project', name: P.uniqueName(wanted, shelf.list('project')), project: { ...getProject(), id } });
      become(id);
      report(t('Saved {name}. You are working on the copy now', { name }));
    });

    // Asks what to do with unsaved changes. Returns false when the user wants to stay.
    async function leave() {
      await recorder().finish();
      if (!changed()) return true;
      const choice = await confirm(element, current() ? t('Save changes to {name}?', { name: current().name }) : t('Save this project first?'), t('Otherwise you lose what you have not saved.'),
        [['cancel', t('Cancel')], ['drop', t("Don't save")], ['save', t('Save')]]);
      return choice === 'drop' || (choice === 'save' && Boolean(await store()));
    }

    const start = guarded(async () => {
      if (!(await leave())) return;
      adopt(P.newProject(getProject().kits));
      report(t('Started a new project. Undo returns to the previous one'));
    });

    const open = async (item) => {
      if (!(await leave())) return;
      const next = structuredClone(shelf.get(item.id).project), names = P.namesOfAudio(next, await samples.load(P.samplesIn(next)));
      dialog.close();
      adopt(next);
      if (names.length) report(t('Opened {name}, but the browser no longer has the audio of {names}', { name: item.name, names: names.join(', ') }), true);
      else report(t('Opened {name}. Undo returns to your previous project', { name: item.name }));
    };

    // ---- The list of projects ----

    const when = (time) => new Date(time).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
    function card(item) {
      const { project } = item, { patterns, loops } = project, bars = Math.ceil(P.songTicks(project) / P.songBarTicks(project));
      const facts = [item.id === getProject().id && t('Open now'), patterns.length === 1 ? t('1 pattern') : t('{n} patterns', { n: patterns.length }),
        loops.length && (loops.length === 1 ? t('1 loop') : t('{n} loops', { n: loops.length })), project.song.clips.length && (bars === 1 ? t('Song: 1 bar') : t('Song: {n} bars', { n: bars }))].filter(Boolean);
      const el = element('button', { onclick: () => { chosen = item.id; render(); $('projects-list').querySelector('[aria-pressed="true"]').focus(); } },
        element('strong', { textContent: item.name }), element('span', { className: 'bpm', textContent: `${project.bpm} BPM` }),
        element('span', { className: 'by', textContent: when(item.saved) }), element('span', { className: 'tags' }, ...facts.map((textContent) => element('i', { textContent }))));
      el.setAttribute('aria-pressed', item.id === chosen);
      return el;
    }

    function render() {
      const all = shelf.list('project');
      if (!all.some((item) => item.id === chosen)) chosen = null;
      $('projects-list').replaceChildren(...all.map(card));
      $('projects-empty').hidden = all.length > 0;
      $('projects-name').textContent = chosen ? shelf.get(chosen).name : '';
      say(t('Saved in this browser only. Use Save as file for a backup'));
      for (const id of ['projects-open', 'projects-rename', 'projects-delete']) $(id).disabled = !chosen;
    }

    // The page behind the dialog is covered, so problems are shown in it as well.
    const act = (action) => guarded(async () => {
      try { await action(shelf.get(chosen)); } catch (error) { say(error.message); throw error; }
    });
    $('projects-open').onclick = act(open);
    // The first click redraws the cards, so a dblclick is only seen by the list.
    $('projects-list').ondblclick = (e) => { if (chosen && e.target.closest('button')) $('projects-open').click(); };
    $('projects-rename').onclick = act(async (item) => { await favorites.rename(item); render(); });
    $('projects-delete').onclick = act(async (item) => { if (await favorites.remove(item)) render(); });
    $('projects-close').onclick = () => dialog.close();

    const browse = guarded(async () => {
      await recorder().finish();
      await shelf.refresh();
      chosen = current()?.id ?? null;
      render();
      dialog.showModal();
    });

    return {
      save, leave,
      menu: () => [[t('New project'), start], [t('My projects'), browse], null,
        [current() ? t('Save {name}', { name: current().name }) : t('Save project'), save], ...(current() ? [[t('Save a copy'), saveCopy]] : []), null,
        [t('Open file'), chooseFile], [t('Save as file'), saveAsFile]],
    };
  }

  root.createFavorites = createFavorites;
  root.createProjects = createProjects;
})(self);
