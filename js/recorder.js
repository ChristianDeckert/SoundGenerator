(function (root) {
  'use strict';

  const { SR } = root.DrumEngine;
  const P = root.DrumProject, T = root.DrumTake;
  const { t } = root.DrumText;
  const $ = (id) => document.getElementById(id);
  // A take must fit into one imported file, which may be 600 seconds long.
  const LONGEST = 599, FILE_LIMIT = 599.9, SHORTEST = 0.3, FAINT = 0.003, LEAD = 0.5;
  // Everything that could change the project in the middle of a take. The playing surfaces, Record, Play and the tabs stay in use.
  const LOCKED = '.toolbar, .palette, .editor:not(.loop-editor), .loop-editor > :not(#loop-sound), #loop-sound > :not(#synth-keys), .mixer-view, .rack .ruler, .rack #below-rows, .rack .velocity, .rack .lane, .rack .head > :not(.name), #loop-empty, #roll-chords, .roll-bottom, #roll, .song-ruler, #tracks, #add-track, #inspector, .resizer';
  const DISABLED = ['bpm', 'meter', 'tap', 'metronome', 'undo', 'redo', 'project', 'save', 'export', 'mixer-toggle', 'help', 'record-options'];

  // Records drums into the current pattern, notes into the open loop, or the microphone onto the timeline, depending on the workspace.
  function createRecorder(app) {
    const { report, player, mic, preferences } = app;
    // state: 'idle', 'wait' (loading or asking for the microphone), 'count' (count-in), 'on', or 'save' (storing a microphone take).
    // Every microphone take is kept in the library. singing: it was recorded outside the song, so it is not put on the timeline.
    let state = 'idle', singing = false, take = null, voice = null, run = null, ending = null, lastTrack = null, warned = new Set();

    const project = () => app.project();
    const LABELS = {
      beat: () => [t('Record beat'), t('Record beat: play with the keys A to L, B for the selected row, or click the sound names (R)')],
      melody: () => [t('Record notes'), t('Record notes: play with the letter keys or the keys on the left (R)')],
      song: () => [t('Record vocals'), t('Record vocals: sing along from the start marker. Takes are also kept in the library (R)')],
    };

    function unavailable(vocals) {
      if (vocals) return mic.supported() ? '' : t('This browser cannot record a microphone here');
      if (app.tab() === 'beat') return project().rows.length ? '' : t('Add a sound first');
      if (app.tab() === 'melody') return app.loop() ? '' : t('Add a loop first, then record into it');
      return mic.supported() ? '' : t('This browser cannot record a microphone here');
    }

    function show() {
      const button = $('record'), [label, title] = LABELS[app.tab()]();
      button.setAttribute('aria-label', label);
      button.title = title;
      button.setAttribute('aria-disabled', state === 'idle' && Boolean(unavailable()));
      button.setAttribute('aria-pressed', state !== 'idle');
      button.dataset.state = state === 'idle' ? 'idle' : state === 'on' ? 'on' : 'ready';
      document.body.classList.toggle('recording', state === 'on');
    }

    function enter(next) {
      const was = state;
      state = next;
      if ((was === 'idle') !== (next === 'idle')) lock(next !== 'idle');
      show();
      app.showPlaying();
    }

    function lock(on) {
      const focused = document.activeElement, areas = document.querySelectorAll(LOCKED);
      document.body.classList.toggle('locked', on);
      if (on && (DISABLED.includes(focused.id) || [...areas].some((el) => el.contains(focused)))) $('record').focus();
      for (const el of areas) el.inert = on;
      for (const id of DISABLED) $(id).disabled = on;
      $('metronome').setAttribute('aria-pressed', on || project().metronome);
      if (!on) app.showHistory();
    }

    const message = (keys, touch) => (app.phone.matches ? touch : keys);

    // ---- Start ----

    async function start(vocals = false) {
      const kind = app.tab(), why = unavailable(vocals);
      if (why) return report(why);
      singing = vocals && kind !== 'song';
      if (document.activeElement.matches('input, select, textarea')) document.activeElement.blur();
      app.closeMenu();
      const mine = (run = {}), wanted = () => run === mine;
      const joins = !vocals && kind !== 'song' && player.playing && player.mode === app.scope();
      if (player.playing && !joins) player.stop();
      warned = new Set();
      try {
        if (vocals || kind === 'song') { enter('wait'); return await startVoice(wanted); }
        const loop = kind === 'melody' ? app.loop() : null;
        take = loop ? T.noteTake(project(), loop, preferences.snap, preferences.overwrite) : T.stepTake(project(), app.pattern(), preferences.overwrite);
        if (loop) app.loopView.prepareKeys(); else player.prepareRows(app.velocity());
        if (joins && !loop) { player.record(take); return begun(); }
        enter('wait');
        if (loop && app.phone.matches) $('roll-scroller').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        report(t('Preparing the sound'));
        if (joins) {
          // While the loop was switched off, changes to it were not rendered.
          await player.warm('loop');
          if (!wanted()) return;
          player.record(take);
          return begun();
        }
        if ((await player.play(app.scope(), 0, { countIn: preferences.countIn ? (loop ?? app.pattern()).meter : null, wanted })) === null) return;
        app.hideLoading();
        player.record(take);
        counting();
      } catch (error) {
        if (!wanted()) { console.warn(error); return; }
        reset();
        throw error;
      }
    }

    function counting() {
      if (!preferences.countIn) return begun();
      enter('count');
      app.hold(t('Get ready, recording starts after the count-in'));
    }

    // Playback that a take is still waiting to join can reach its first beat too, and that must not start the take.
    function firstBeat() { if (state === 'count' || (state === 'wait' && voice)) begun(); }

    function begun() {
      if (state === 'on') return;
      enter('on');
      app.hold(singing ? message(t('Recording vocals. R stops, Backspace starts over'), t('Recording. Tap the red button to stop')) : voice ? message(t('Recording the microphone. R stops, Backspace starts over. Headphones keep the beat out of it'), t('Recording. Tap the red button to stop'))
        : take.kind === 'steps' ? message(t('Recording the beat. Play A to L, B for the selected row. R stops, Backspace starts over'), t('Recording the beat. Tap the sound names, the red button stops'))
          : message(t('Recording notes. Play the letter keys, R stops, Backspace starts over'), t('Recording notes. Tap the keys, the red button stops')));
      if (take?.full) finish(t('The loop is full, so recording stopped'));
    }

    async function startVoice(wanted) {
      app.hold(t('Allow the microphone in the browser window'));
      const tape = T.createTape();
      const session = await mic.open({
        wanted,
        onSound(frame, data) {
          tape.push(frame, data);
          if (state !== 'save' && tape.end - tape.first >= LONGEST * SR) finish(t('Recording stopped after 10 minutes'));
        },
        onEnd: (error) => { console.error(error); finish(state === 'on' ? `${error.message}. ${t('The recording up to that moment was kept')}` : error.message, true); },
      });
      if (!session) return;
      app.hold(t('Preparing the sound'));
      const spt = P.secondsPerTick(project()), scope = singing ? app.scope() : 'song', start = scope === 'song' ? app.songView.cursor : 0;
      if (!preferences.music || (scope === 'jam' && !P.jamOf(project()).ticks)) {
        const marker = player.now();
        tape.trim(Math.floor((marker - LEAD) * SR));
        voice = { tape, session, start, marker, spt, shift: 0 };
        return begun();
      }
      const { meter } = scope === 'song' ? project().song : (scope === 'jam' && P.jamOf(project()).meter ? P.jamOf(project()) : app.pattern()), bar = P.meterTicks(meter) * spt;
      // A correction to later uses sound from before the marker.
      const early = LEAD + Math.max(0, -preferences.shift / 1000);
      const marker = await player.play(scope, start, { countIn: preferences.countIn ? meter : null, lead: preferences.countIn ? undefined : early, wanted, straight: true });
      if (marker === null) return;
      app.hideLoading();
      tape.trim(Math.floor((marker - (preferences.countIn ? bar : 0) - early) * SR));
      voice = { tape, session, start, marker, spt };
      // Without a count-in there is still a short lead, and stopping before the marker means there is no take yet.
      if (preferences.countIn) counting(); else app.hold(t('Get ready'));
    }

    // ---- Playing along ----

    const active = () => state === 'count' || state === 'on';

    // Drums sound through the usual preview; this only writes them down.
    function hit(row, event) {
      if (!active() || take?.kind !== 'steps') return;
      if (!app.hasAudio(row)) return app.missing(row);
      const before = take.notes, note = take.hit(player.tickAtEvent(event.timeStamp), row.id, { v: app.velocity() });
      if (!note) return;
      if (take.notes !== before) for (const old of before) app.paint(project().rows.find((r) => r.id === old.id), old.tick);
      app.paint(row, note.tick);
      if (!P.audible(project(), row) && !warned.has(row.id)) {
        warned.add(row.id);
        report(t('{name} is switched off. It is recorded, but stays silent when the beat repeats', { name: app.nameOf(row) }));
      }
    }

    // Returns a function to call when the key is released.
    function press(pitches, v, event) {
      if (!active() || take?.kind !== 'notes') return () => {};
      const mine = take, loop = app.loop(), data = pitches.map((p) => ({ v, sound: player.noteOf(loop, p, v) }));
      const hold = mine.press(player.tickAtEvent(event.timeStamp), pitches, data);
      if (!hold) return () => {};
      return (stamp) => {
        // Ending the take has already ended the note.
        if (take !== mine) return;
        const notes = mine.lift(hold, player.tickAtEvent(stamp));
        if (mine.full) finish(t('The loop is full, so recording stopped')); else player.catchUp(notes, stamp);
      };
    }

    // ---- End ----

    function reset() {
      if (voice) app.songView.showTake(null);
      run = null; take = null; voice = null; singing = false;
      app.hideLoading();
      mic.release();
      app.hold('');
      enter('idle');
    }

    // Everything that ends a recording comes through here: the buttons, another workspace, an opened project or a failure.
    // `reason` is shown after the take is stored. Takes of notes are stored before this returns; the microphone needs a moment.
    function finish(reason = '', problem = false) {
      if (state === 'idle') return Promise.resolve();
      if (state === 'save') return ending;
      const early = state !== 'on';
      if (early) {
        player.stop(); reset();
        app.repaint();
        report(problem ? reason : t('Recording cancelled'), problem);
        return Promise.resolve();
      }
      if (voice) return (ending = saveVoice(reason, problem).catch(app.fail).finally(() => { ending = null; if (state !== 'idle') reset(); }));
      const done = take;
      done.end(player.tickAtEvent(performance.now()));
      player.stop();
      reset();
      try {
        const n = T.merge(project(), done), changed = n > 0 && app.commit();
        app.repaint();
        const result = n && !changed ? t('These notes were already there') : n === 1 ? t('Recorded 1 note. Undo removes it') : n ? t('Recorded {n} notes. Undo removes the whole take', { n }) : t('Nothing was recorded');
        report([reason, result].filter(Boolean).join('. '), problem);
      } catch (error) { app.repaint(); app.fail(error); }
      return Promise.resolve();
    }

    // Throws the take away and begins again.
    async function startOver() {
      if (state === 'idle' || state === 'save') return;
      const again = singing;
      player.stop(); reset();
      app.repaint();
      await start(again);
    }

    const remarks = (peak) => [
      ...(peak > 1 ? [t('The microphone was too loud, so the recording was turned down')] : []),
      ...(peak < FAINT ? [t('The recording is silent. Check the microphone settings')] : []),
    ];

    async function saveInLibrary(name, sound) {
      const item = { id: P.newId('v'), name, saved: Date.now(), seconds: sound.length / SR };
      return { item, stored: await app.recordings.put(item, root.encodeWav24({ mono: sound, sampleRate: SR })) };
    }

    function showVocals({ item, stored }, peak, reason, problem) {
      reset();
      app.openRecording(item);
      const result = stored ? t('{name} is saved. Click it to listen', { name: item.name }) : t('{name} works until you close this page, because the browser could not store it. Save it as WAV with the button ⋯', { name: item.name });
      report([reason, result, ...remarks(peak)].filter(Boolean).join('. '), problem || !stored || peak < FAINT);
    }

    async function saveVoice(reason, problem) {
      const { tape, session, start, marker, spt } = voice, stop = player.now(), target = project();
      const shift = voice.shift ?? player.outputDelay() + session.delay + player.masterDelay() + preferences.shift / 1000;
      enter('save');
      player.stop();
      app.hold(t('Saving the recording'));
      // What was sung last is still on its way through the microphone.
      for (let waited = 0; tape.end < (stop + shift) * SR && waited < shift + 0.5; waited += 0.02) await new Promise((next) => setTimeout(next, 20));
      mic.release();
      if (tape.missing) console.warn(`The microphone skipped ${tape.missing} samples; they are silent in the recording`);
      const sound = tape.join().subarray(0, FILE_LIMIT * SR), { from, seconds } = T.cut({ marker, stop, shift, first: tape.first, frames: sound.length, rate: SR });
      if (seconds < SHORTEST) { reset(); return report([reason, t('Nothing was recorded')].filter(Boolean).join('. '), problem); }
      const peak = T.level(sound);
      if (!peak) { reset(); return report([reason, t('The recording is silent, so nothing was added. Check the microphone settings')].filter(Boolean).join('. '), true); }
      const names = new Set([...target.song.audio, ...app.recordings.list()].map((a) => a.name)), id = P.newId('s'), problems = [];
      let n = 1;
      while (names.has(t('Vocals {n}', { n }))) n++;
      const name = t('Vocals {n}', { n }), kept = await saveInLibrary(name, sound.subarray(Math.round(from * SR), Math.round((from + seconds) * SR)));
      if (singing) return showVocals(kept, peak, reason, problem);
      const stored = await app.importFile(id, new File([root.encodeWav24({ mono: sound, sampleRate: SR })], name), true, problems);
      if (project() !== target) throw new Error(t('the project changed while the recording was being stored'));
      reset();
      if (!stored) return report(problems.join('. '), true);
      const ticks = seconds / spt, found = T.trackFor(target, start, ticks, lastTrack), track = found ?? P.addTrack(target);
      lastTrack = track.id;
      app.songView.addTake({ id, name, recording: kept.item.id, start, from, seconds, track: track.id });
      const notes = [
        ...remarks(peak),
        ...(kept.stored ? [] : [t('The library could not keep it')]),
        ...(target.song.solo && target.song.solo !== track.id ? [t('Its track is silent while another track plays solo')] : []),
      ];
      report([reason, ...problems, t('{name} added at bar {bar}. Undo removes it', { name, bar: P.songPosition(target, start).bar }), ...notes].filter(Boolean).join('. '), problem || problems.length > 0 || !kept.stored || peak < FAINT);
    }

    // The block that grows on the timeline while the microphone records.
    function animate(tick) {
      if (state !== 'on' || !voice || singing) return;
      // Without music there is no playback position.
      const now = voice.shift === undefined ? tick ?? voice.start : voice.start + (player.now() - voice.marker) / voice.spt;
      const end = Math.max(voice.start, now), ticks = end - voice.start;
      app.songView.showTake({ start: voice.start, ticks, track: T.trackFor(project(), voice.start, Math.max(1, ticks), lastTrack) });
    }

    $('record').onclick = () => app.toggleRecord();
    $('start-over').onclick = app.guarded(startOver);
    // Holding Enter would press the button again and again.
    $('record').onkeydown = (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault(); };
    window.addEventListener('contextmenu', (e) => { if (state !== 'idle') { e.preventDefault(); e.stopPropagation(); } }, true);
    window.addEventListener('beforeunload', (e) => { if (state !== 'idle') e.preventDefault(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && take) finish(); });

    return {
      start, finish, startOver: app.guarded(startOver), firstBeat, hit, press, show, animate,
      get active() { return state !== 'idle'; },
      get counting() { return state === 'count'; },
      includes: (loop) => take?.kind === 'notes' && take.id === loop.id,
      stepOf: (row, tick) => (take?.kind === 'steps' ? take.notes.findLast((n) => n.id === row && n.tick === Number(tick))?.v : undefined),
      notesOf: (loop) => (take?.kind === 'notes' && take.id === loop.id ? [...take.notes, ...take.held(player.tickAtEvent(performance.now()) ?? 0)].map((n) => ({ t: n.tick, l: n.l, p: n.id, v: n.v ?? 110 })) : []),
    };
  }

  root.createRecorder = createRecorder;
})(self);
