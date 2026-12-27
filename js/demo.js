(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const P = node ? require('./project.js') : root.DrumProject;
  const { t } = node ? require('./i18n.js') : root.DrumText;

  const BAR = 4 * P.PPQ, STEP = P.PPQ / 4, A = 9;
  const VERSE = ['i', 'bVI', 'iv', 'bVII'], CHORUS = ['bVI', 'bVII', 'i', 'bIII'], HOOK = [...CHORUS, 'bVI', 'bVII', 'i', 'i'];

  const DRUMS = ['kick', 'snare', 'hatClosed', 'hatOpen', 'tomHigh', 'tomMid', 'tomFloor', 'crash', 'handClap', 'tambourine'];
  const BEATS = {
    verse: { name: 'Verse beat', bars: 2, rows: {
      kick: 'X.......X.x.....X.....x.X.......', snare: '....X.......X.......X.......X...', hatClosed: 'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.oo' } },
    chorus: { name: 'Chorus beat', bars: 4, rows: {
      kick: 'X.....x.X.......X.....x.X.x.....'.repeat(2), snare: '....X.......X...'.repeat(4), handClap: '....x.......x...'.repeat(4),
      hatOpen: '..x...x...x...x.'.repeat(4), tambourine: 'o.gox.goo.gox.go'.repeat(4), crash: `X${'.'.repeat(63)}` } },
    fill: { name: 'Drum fill', bars: 1, rows: {
      kick: 'X.......X.......', snare: '....X...x.......', tomHigh: '........X.x.....', tomMid: '...........xX...', tomFloor: '..............XX' } },
    pause: { name: 'Break beat', bars: 1, rows: { kick: 'X...X...X...X...', handClap: '....x.......x...' } },
    end: { name: 'Last hit', bars: 1, rows: { kick: 'X...............', tomFloor: 'x...............', crash: 'X...............' } },
  };

  // Notes per bar as [step, length in steps, pitch, velocity].
  const LEAD = [
    [[0, 3, 81], [3, 3, 79], [6, 6, 77], [12, 2, 76], [14, 2, 77]],
    [[0, 6, 79], [6, 2, 74], [8, 6, 71], [14, 2, 74]],
    [[0, 3, 76], [3, 3, 74], [6, 6, 72], [12, 2, 71], [14, 2, 72]],
    [[0, 8, 76], [10, 2, 79], [12, 2, 81], [14, 2, 79]],
    [[0, 3, 81], [3, 3, 79], [6, 6, 77], [12, 2, 76], [14, 2, 77]],
    [[0, 3, 79], [3, 3, 81], [6, 6, 83], [12, 4, 79]],
    [[0, 12, 81], [12, 2, 76], [14, 2, 79]],
    [[0, 3, 84], [3, 3, 83], [6, 10, 81]],
  ];
  const ANSWER = [
    [[4, 2, 76], [6, 2, 79], [8, 6, 76]],
    [[4, 2, 72], [6, 2, 74], [8, 6, 72]],
    [[4, 2, 74], [6, 2, 77], [8, 6, 74]],
    [[4, 2, 71], [6, 2, 74], [8, 4, 79], [12, 4, 74]],
  ];
  const FINAL = [[[0, 16, 45], [0, 16, 57], [0, 16, 64], [0, 16, 69], [0, 16, 72], [0, 16, 76]]];

  // The song a new visitor starts with. It only uses generated sounds, so nothing has to be loaded.
  function createDemo(kits = []) {
    const project = { ...P.newProject(kits), bpm: 118, humanize: 10, rows: [], patterns: [] }, { song, mixer } = project;
    for (const id of DRUMS) project.rows.push(P.newRow(id, project));
    const beats = {};
    for (const [key, beat] of Object.entries(BEATS)) {
      beats[key] = P.addStarter(project, { meter: '4/4', steps: '16', ...beat });
      beats[key].name = t(beat.name);
    }
    project.current = beats.verse.id;

    const strip = (number, values) => { mixer.strips[number] = { ...P.stripOf(project, number), ...values }; };
    const row = (id) => project.rows.find((r) => r.instrument === id).mixer;
    strip(row('snare'), { reverb: 0.3 });
    for (const id of ['handClap', 'tomHigh', 'tomMid', 'tomFloor']) strip(row(id), { reverb: 0.25 });

    function loop(name, instrument, style, chords, { notes, energy = 0.5, seed = 1, octave = 0, volume = 1, pan = 0, sends = {} } = {}) {
      const l = Object.assign(P.newLoop(project, { name, instrument, style: 'own', progression: 'minorPop', key: A, bars: chords.length }), { style, chords: [...chords], progression: null, energy, seed, octave, volume, pan });
      P.writeLoop(l);
      if (notes) l.notes = notes.flatMap((bar, i) => bar.map(([step, size, p, v = 104]) => ({ t: i * BAR + step * STEP, l: size * STEP - 4, p, v })));
      strip(l.mixer, sends);
      project.loops.push(l);
      return l;
    }
    const bass = loop('Verse bass', 'synth', 'pulse', VERSE, { energy: 0.4 });
    const bassHook = loop('Chorus bass', 'synth', 'pulse', CHORUS, { energy: 0.7 });
    const arp = loop('Arpeggio', 'synthPluck', 'tranceArp', VERSE, { energy: 0.6, volume: 0.6, pan: -0.25, sends: { delay: 0.25, reverb: 0.15 } });
    const pad = loop('Verse pad', 'warmPad', 'wide', VERSE, { energy: 0.3, volume: 0.6, sends: { reverb: 0.3 } });
    const padHook = loop('Chorus pad', 'warmPad', 'wide', CHORUS, { energy: 0.3, volume: 0.6, sends: { reverb: 0.3 } });
    const answer = loop('Answer', 'synthBell', 'own', VERSE, { notes: ANSWER, volume: 0.7, pan: 0.3, sends: { delay: 0.3, reverb: 0.25 } });
    const muted = loop('Muted guitar', 'rock', 'chug', VERSE, { energy: 0.3, volume: 0.45, pan: 0.35 });
    const guitar = loop('Power guitar', 'rock', 'power', CHORUS, { energy: 0.5, volume: 1, pan: 0.35, sends: { reverb: 0.1 } });
    const keys = loop('Stadium chords', 'polySynth', 'stadium', CHORUS, { volume: 0.85, pan: -0.3, sends: { reverb: 0.2 } });
    const lead = loop('Chorus melody', 'sawLead', 'own', HOOK, { notes: LEAD, volume: 1.4, sends: { delay: 0.25, reverb: 0.25 } });
    const final = loop('Last chord', 'polySynth', 'own', ['i'], { notes: FINAL, volume: 0.9, sends: { reverb: 0.4 } });
    project.loop = lead.id;

    const track = Object.fromEntries(['Drums', 'Bass', 'Synth', 'Pad', 'Guitar', 'Melody'].map((name, i) => { song.tracks[i].name = t(name); return [name, song.tracks[i].id]; }));
    song.tracks[0].volume = 0.7;
    function put(name, source, start, bars, more = {}) {
      song.clips.push({ id: P.newId('c'), track: track[name], [source.notes && source.chords ? 'loop' : 'pattern']: source.id, start: start * BAR, length: bars * BAR, offset: 0, ...more });
    }
    // Bars: intro 0, verse 4, chorus 12, break 20, chorus 24, last chord 32.
    put('Synth', arp, 0, 4, { effects: ['opening'] });
    put('Pad', pad, 0, 4, { fadeIn: { size: 2 * BAR, curve: 'curve' } });
    put('Drums', beats.fill, 3, 1);

    put('Drums', beats.verse, 4, 7);
    put('Drums', beats.fill, 11, 1);
    put('Bass', bass, 4, 8);
    put('Synth', arp, 4, 8);
    put('Pad', pad, 4, 8);
    put('Melody', answer, 4, 8);
    put('Guitar', muted, 8, 4);

    for (const start of [12, 24]) {
      put('Drums', beats.chorus, start, 7);
      put('Drums', beats.fill, start + 7, 1);
      put('Bass', bassHook, start, 8);
      put('Synth', keys, start, 8);
      put('Guitar', guitar, start, 8);
      put('Melody', lead, start, 8);
    }

    put('Pad', padHook, 20, 4);
    put('Melody', lead, 20, 4, { effects: ['telephone'], settings: { telephone: { grit: 0 } } });
    put('Drums', beats.pause, 22, 1);
    put('Drums', beats.pause, 23, 1, { effects: ['stutter'] });

    put('Drums', beats.end, 32, 1);
    put('Synth', final, 32, 1, { fadeOut: { size: BAR / 2, curve: 'linear' } });
    return project;
  }

  const DEMO_NAME = 'Neon skyline';
  const isDemo = (project) => P.sameContent(project, createDemo(project.kits));

  const api = { DEMO_NAME, createDemo, isDemo };
  if (node) module.exports = api;
  else root.DrumDemo = api;
})(typeof self !== 'undefined' ? self : globalThis);
