(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const P = node ? require('./project.js') : root.DrumProject;
  const { t } = node ? require('./i18n.js') : root.DrumText;
  const DEMOS = node ? require('./demosongs.js') : root.DrumDemoSongs;

  const BAR = 4 * P.PPQ, STEP = P.PPQ / 4;
  const KEY_OF_MODE = { major: 'pop', minor: 'minorPop' };

  function addLoop(project, { key, mode }, { name, instrument, preset, chords, notes, mix, tone, ...settings }) {
    const loop = Object.assign(P.newLoop(project, { name, instrument, preset, style: 'own', progression: KEY_OF_MODE[mode], key, bars: chords.length }), { chords: [...chords], progression: null, ...settings });
    Object.assign(loop.tone, tone);
    P.writeLoop(loop);
    if (notes) loop.notes = notes.flatMap((bar, i) => bar.map(([step, size, p, v = 104]) => ({ t: i * BAR + step * STEP, l: size * STEP - 4, p, v })));
    project.mixer.strips[loop.mixer] = { ...P.stripOf(project, loop.mixer), ...mix };
    project.loops.push(loop);
    return loop;
  }

  // Demo songs only use generated sounds, so nothing has to be loaded.
  function createDemo(demo, kits = []) {
    const project = { ...P.newProject(kits), bpm: demo.bpm, humanize: demo.humanize ?? 10, sound: demo.sound, rows: [], patterns: [] }, { song, mixer } = project;
    for (const [part, values] of Object.entries(demo.mixer ?? {})) Object.assign(mixer[part], values);
    for (const [id, settings] of Object.entries(demo.drums)) {
      const { tune, ...mix } = settings ?? {}, row = P.newRow(id, project);
      if (tune) row.tweaks[demo.sound] = { tune };
      project.rows.push(row);
      if (Object.keys(mix).length) mixer.strips[row.mixer] = { ...P.stripOf(project, row.mixer), ...mix };
    }

    const sources = {};
    for (const [key, beat] of Object.entries(demo.beats)) {
      const pattern = P.addStarter(project, { meter: '4/4', steps: '16', ...beat });
      pattern.name = t(beat.name);
      sources[key] = { pattern: pattern.id };
    }
    project.current = project.patterns[0].id;
    for (const [key, loop] of Object.entries(demo.loops)) {
      if (sources[key]) throw new Error(`${demo.name}: ${key} is a beat and a loop`);
      sources[key] = { loop: addLoop(project, demo, loop).id };
    }
    project.loop = sources[demo.open].loop;

    const tracks = {};
    Object.entries(demo.tracks).forEach(([name, volume], i) => { Object.assign(song.tracks[i], { name: t(name), volume }); tracks[name] = song.tracks[i].id; });
    for (const { at, parts } of demo.form) for (const start of at) {
      for (const [track, source, from, bars, { fadeIn, fadeOut, ...more } = {}] of parts) {
        song.clips.push({
          id: P.newId('c'), track: tracks[track], ...sources[source], start: (start + from) * BAR, length: bars * BAR, offset: 0, ...more,
          ...(fadeIn && { fadeIn: { size: fadeIn * BAR, curve: 'curve' } }), ...(fadeOut && { fadeOut: { size: fadeOut * BAR, curve: 'linear' } }),
        });
      }
    }
    return project;
  }

  const barsOf = ({ form }) => Math.max(...form.flatMap(({ at, parts }) => parts.map(([, , from, bars]) => Math.max(...at) + from + bars)));
  const secondsOf = (demo) => (barsOf(demo) * 4 * 60) / demo.bpm;

  // This runs on every change, so each song is built only once, and only those with the tempo of the project are compared.
  const built = new Map();
  function demoOf(project) {
    return DEMOS.find((demo) => {
      if (demo.bpm !== project.bpm) return false;
      if (!built.has(demo)) built.set(demo, createDemo(demo));
      return P.sameContent(project, { ...built.get(demo), kits: project.kits });
    }) ?? null;
  }

  const api = { DEMOS, createDemo, demoOf, secondsOf };
  if (node) module.exports = api;
  else root.DrumDemo = api;
})(typeof self !== 'undefined' ? self : globalThis);
