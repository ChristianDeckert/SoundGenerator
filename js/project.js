(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const { INSTRUMENTS, STYLES, NEUTRAL, SR } = node ? require('./engine.js') : root.DrumEngine;
  const { NEUTRAL_STRIP, NEUTRAL_CHANNEL, SHARED, DELAY_TICKS } = (node ? require('./effects.js').createEffects : root.createEffects)(SR);
  const M = node ? require('./melody.js') : root.DrumMelody;
  const { t } = node ? require('./i18n.js') : root.DrumText;
  const { BLOCK_EFFECTS, validSettings, speedOf, isReversed } = node ? require('./blockfx.js') : root.DrumBlockEffects;

  const { valid: validEdit, moveBlock } = node ? require('./audioedit.js') : root.DrumAudioEdit;

  const PPQ = 96;
  const Q = PPQ, E = PPQ / 2;
  const METERS = {
    '4/4': [Q, Q, Q, Q], '3/4': [Q, Q, Q], '5/4': [Q, Q, Q, Q, Q],
    '6/8': [3 * E, 3 * E], '7/8': [2 * E, 2 * E, 3 * E], '12/8': [3 * E, 3 * E, 3 * E, 3 * E],
  };
  const STEPS = { 8: { name: '8th notes', ticks: 48 }, 16: { name: '16th notes', ticks: 24 }, triplet: { name: 'Triplets', ticks: 32 } };
  const DEFAULT_VELOCITY = 100;
  const VERSION = 6;
  const TRACK_COLORS = ['#7d4a6b', '#4f6f86', '#4d7a58', '#86683f', '#5d5a92', '#3f7a78', '#8a5548', '#6b7440'];
  const FIRST_AUDIO_MIXER = 21;
  const FIRST_LOOP_MIXER = 41;
  // The effects of a mixer channel that belong to a sound. The volume of the channel does not.
  const { volume, ...NEUTRAL_EFFECTS } = NEUTRAL_CHANNEL, EFFECTS = Object.keys(NEUTRAL_EFFECTS);

  const STARTERS = [
    { name: 'Straight rock', tags: ['Rock'], meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x...', hatOpen: '..............................x.',
      kick: 'X.......X.x.....X.....x.X.x.....', snare: '....X.......X.......X.......X..g', crash: 'x...............................' } },
    { name: 'Driving eighths', tags: ['Rock'], meter: '4/4', steps: '16', bars: 1, rows: {
      ride: 'X.x.X.x.X.x.X.x.', kick: 'X..x..x.X..x..x.', snare: '....X..g....X...' } },
    { name: 'Half-time heavy', tags: ['Metal'], meter: '4/4', steps: '16', bars: 2, rows: {
      crash: 'X.......................x.......', china: '........x...x...x...x...........', kick: 'X..x..x....x..x.X.x...x....x....', snare: '........X...............X.......' } },
    { name: 'Punk (try 180 BPM)', tags: ['Punk'], meter: '4/4', steps: '16', bars: 1, rows: {
      hatHalf: 'X.x.X.x.X.x.X.x.', kick: 'X.....x.X.x.....', snare: '....X.......X...' } },
    { name: 'Shuffle', tags: ['Shuffle'], meter: '4/4', steps: 'triplet', bars: 1, rows: {
      hatClosed: 'X.xX.xX.xX.x', kick: 'X....xX.....', snare: '...X....gX..' } },
    { name: '6/8 ballad (try 70 BPM)', tags: ['Ballad'], meter: '6/8', steps: '16', bars: 2, rows: {
      hatClosed: 'X.o.o.x.o.o.X.o.o.x.o.o.', kick: 'X.........x.X...x.......', snare: '......X...........X.....' } },
    { name: 'Tom groove', tags: ['Rock'], meter: '4/4', steps: '16', bars: 1, rows: {
      tomFloor: 'X..x..x.x..x....', tomMid: '............X.x.', tomHigh: '..........x.....', kick: 'X.......X.......', snare: '....X..........x' } },
  ];
  const LETTERS = { X: 122, x: 100, o: 68, g: 34 };

  let counter = 0;
  const newId = (prefix) => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

  const stepTicks = (pattern) => STEPS[pattern.steps].ticks;
  const barTicks = (pattern) => meterTicks(pattern.meter);
  const meterTicks = (meter) => METERS[meter].reduce((a, b) => a + b, 0);
  const loopTicks = (loop) => meterTicks(loop.meter) * loop.bars;
  const patternTicks = (pattern) => barTicks(pattern) * pattern.bars;
  const allowsTriplets = (meter) => meter.endsWith('/4');

  // One entry per step: which beat group it is in, and whether it starts a beat or a bar.
  function gridOf(pattern) {
    const step = stepTicks(pattern), grid = [];
    let start = 0, group = 0;
    for (let bar = 0; bar < pattern.bars; bar++) {
      METERS[pattern.meter].forEach((length, i) => {
        for (let t = 0; t < length; t += step) grid.push({ tick: start + t, group, beat: t === 0, bar: t === 0 && i === 0 });
        start += length;
        group++;
      });
    }
    return grid;
  }

  function newRow(instrument, project) {
    if (!INSTRUMENTS[instrument]) throw new Error('Unknown instrument: ' + instrument);
    const used = new Set(project.rows.map((r) => r.mixer));
    let mixer = 1;
    while (used.has(mixer)) mixer++;
    mixer = Math.min(99, mixer);
    clearLeftover(project, mixer);
    return { id: newId('r'), instrument, name: INSTRUMENTS[instrument].name, pan: 0, volume: 1, mixer, muted: false, tweaks: {} };
  }

  function newSampleRow(sample, name, project) {
    return { ...newRow('kick', project), instrument: 'sample', sample, name };
  }

  const isSample = (row) => row.instrument === 'sample';
  const infoOf = (row) => (isSample(row) ? { name: row.name } : INSTRUMENTS[row.instrument]);
  const rowSamples = (project) => new Set(project.rows.filter(isSample).map((r) => r.sample));
  // Edited audio has the result as `id`, and in `edit` the changes and the `source` they were made to.
  const samplesIn = (project) => new Set([...rowSamples(project), ...project.song.audio.flatMap((a) => (a.edit ? [a.id, a.edit.source] : [a.id]))]);

  // Imported audio does not belong to a reference sound, so its settings stay when that changes.
  const tweakKey = (project, row) => (isSample(row) ? 'sample' : project.sound);

  function newPattern(project, from = {}) {
    const used = new Set(project.patterns.map((p) => p.name));
    let n = 0, name;
    do { name = String.fromCharCode(65 + (n % 26)) + (n >= 26 ? Math.floor(n / 26) + 1 : ''); n++; } while (used.has(name));
    return { meter: '4/4', steps: '16', bars: 1, notes: {}, ...structuredClone(from), id: newId('p'), name };
  }

  function addStarter(project, starter) {
    const pattern = newPattern(project, { meter: starter.meter, steps: starter.steps, bars: starter.bars });
    for (const [instrument, line] of Object.entries(starter.rows)) {
      let row = project.rows.find((r) => r.instrument === instrument);
      if (!row) project.rows.push((row = newRow(instrument, project)));
      const notes = (pattern.notes[row.id] = {});
      [...line].forEach((c, i) => { if (LETTERS[c]) notes[i * stepTicks(pattern)] = LETTERS[c]; });
    }
    project.patterns.push(pattern);
    project.current = pattern.id;
    return pattern;
  }

  function uniqueName(name, others) {
    const used = new Set(others.map((x) => x.name));
    let out = name;
    for (let n = 2; used.has(out); n++) out = `${name} ${n}`;
    return out;
  }

  // A single beat or loop to keep for later, as a small project of its own.
  function excerpt(project, parts) {
    return structuredClone({ ...project, id: newId('j'), kits: project.kits.filter((k) => k.id === project.sound), solo: null, metronome: false, mixer: newMixer(), song: newSong(), rows: [], loops: [], loop: null, backing: null, ...parts });
  }
  const rowsWithSteps = (project, pattern) => project.rows.filter((r) => Object.keys(pattern.notes[r.id] ?? {}).length);
  function beatAlone(project, pattern) {
    const rows = rowsWithSteps(project, pattern);
    return excerpt(project, { rows: rows.map((r) => ({ ...r, muted: false })), patterns: [{ ...pattern, notes: Object.fromEntries(rows.map((r) => [r.id, pattern.notes[r.id]])) }], current: pattern.id });
  }
  function loopAlone(project, loop) {
    const pattern = newPattern({ patterns: [] });
    return excerpt(project, { patterns: [pattern], current: pattern.id, loops: [{ ...loop, along: false }], loop: loop.id, mixer: mixerWith(loop.mixer, project.mixer.strips[loop.mixer]) });
  }
  // The sound of a loop to keep for others: its instrument, its knobs and the effects of its channel.
  function soundAlone(project, loop) {
    const { sound, ...plain } = loop;
    return loopAlone({ ...project, mixer: mixerWith(loop.mixer, { ...effectsOf(project, loop.mixer), volume: 1 }) },
      { ...plain, style: 'own', notes: [], edited: true, pan: 0, volume: 1, octave: 0 });
  }
  function soundFrom(kept) {
    const [{ instrument, tone, mixer }] = kept.loops;
    return { instrument, tone: structuredClone(tone), effects: effectsOf(kept, mixer) };
  }
  // The channel of a kept loop or sound, or null when it is neutral.
  function stripOfKept(kept) {
    const strip = stripOf(kept, kept.loops[0].mixer);
    return Object.keys(NEUTRAL_CHANNEL).some((k) => strip[k] !== NEUTRAL_CHANNEL[k]) ? { ...strip } : null;
  }

  // Like a starter beat, a kept beat is played by the drums of the project. Only drums it does not have are added.
  function addKeptBeat(project, kept, name) {
    const [{ notes, meter, steps, bars }] = kept.patterns, pattern = newPattern(project, { meter, steps, bars }), taken = new Set();
    for (const row of kept.rows) {
      let own = project.rows.find((r) => !taken.has(r) && r.instrument === row.instrument && r.sample === row.sample);
      if (!own) project.rows.push((own = { ...structuredClone(row), id: newId('r'), mixer: newRow('kick', project).mixer }));
      taken.add(own);
      pattern.notes[own.id] = { ...notes[row.id] };
    }
    pattern.name = uniqueName(name, project.patterns);
    project.patterns.push(pattern);
    project.current = pattern.id;
    return pattern;
  }

  // Null when all numbers from `first` on are taken.
  function freeMixer(project, first) {
    const used = new Set([...project.rows, ...project.loops, ...project.song.tracks].map((x) => x.mixer));
    for (let mixer = first; mixer <= 99; mixer++) if (!used.has(mixer)) return mixer;
    return null;
  }
  const freeLoopMixer = (project) => freeMixer(project, FIRST_LOOP_MIXER);
  // Without a free number, a loop shares the last one.
  const mixerForLoop = (project) => freeLoopMixer(project) ?? 99;
  const keptLoop = (project, kept, name) => ({ ...structuredClone(kept.loops[0]), id: newId('l'), name, mixer: mixerForLoop(project) });

  // Everything that is heard through a mixer number: rows, loops, and tracks with audio on them.
  const usersOf = ({ rows, loops, song }, number) => [...rows, ...loops, ...song.tracks.filter((k) => song.clips.some((c) => c.audio && c.track === k.id))].filter((x) => x.mixer === number);

  // What was deleted leaves its effects behind, which whatever gets the number next must not inherit.
  function clearLeftover(project, number) { if (!usersOf(project, number).length) delete project.mixer.strips[number]; }

  // Gives a row or loop a mixer number of its own that sounds the same, and returns it. `item` can be a copy that is not in the project yet.
  function ownChannel(project, item) {
    const number = freeMixer(project, item.tweaks ? 1 : FIRST_LOOP_MIXER), { strips } = project.mixer;
    if (number === null) throw new Error(t('there is no free mixer number left. Delete a loop first'));
    clearLeftover(project, number);
    if (strips[item.mixer]) strips[number] = { ...strips[item.mixer] };
    item.mixer = number;
    return number;
  }

  // Gives a loop another sound. `effects`: null keeps those it has. `id`: the kept sound it comes from. Returns the new mixer number if the loop
  // had to leave a shared one, otherwise null. The style is not touched, so the caller has to choose one that fits the instrument.
  function putSound(project, loop, { instrument, tone, effects = null, id = null }) {
    const now = effectsOf(project, loop.mixer), differs = effects !== null && EFFECTS.some((k) => effects[k] !== now[k]);
    const moved = differs && usersOf(project, loop.mixer).some((x) => x.id !== loop.id) ? ownChannel(project, loop) : null;
    if (differs) project.mixer.strips[loop.mixer] = { ...stripOf(project, loop.mixer), ...effects };
    Object.assign(loop, { instrument, tone: structuredClone(tone) });
    if (id === null) delete loop.sound; else loop.sound = id;
    return moved;
  }

  // For comparing: what was made, without what is only selected or switched on for listening.
  const contentOf = ({ id, current, loop, backing, solo, metronome, loops, ...content }) => JSON.stringify({ ...content, loops: loops.map(({ along, ...l }) => l) });
  function sameContent(a, b) {
    const plain = (p) => { const ids = new Map(); return contentOf(p).replace(/"[a-z][0-9a-z]{9,}"/g, (id) => ids.get(id) ?? (ids.set(id, `"#${ids.size}"`), ids.get(id))); };
    return plain(a) === plain(b);
  }
  const isUntouched = (project) => sameContent(project, newProject(project.kits));

  const namesOfAudio = (project, ids) => [...new Set([...project.rows.filter((r) => ids.includes(r.sample)), ...project.song.audio.filter((a) => ids.includes(a.id) || ids.includes(a.edit?.source))].map((x) => x.name))];

  // Loops for piano, guitar, strings, bass and synths. They take over the key and chords of `like`, so they fit together.
  function newLoop(project, starter, like = null) {
    const { mode, chords } = M.PROGRESSIONS[starter.progression];
    const { key, bars, progression } = like ?? starter;
    const loop = {
      id: newId('l'), name: t(starter.name), instrument: starter.instrument, style: starter.style, key, mode: like?.mode ?? mode, progression, bars,
      chords: like ? [...like.chords] : M.fitChords(chords, bars), meter: like?.meter ?? '4/4', energy: 0.5, octave: 0, seed: 1, edited: false,
      tone: M.toneOf(starter.instrument, starter.preset), pan: 0, volume: 1, mixer: mixerForLoop(project), along: false, notes: [],
    };
    writeLoop(loop);
    return loop;
  }

  const heardNotes = (loop) => { const end = loopTicks(loop); return M.heardNotes(loop.instrument, loop.tone, loop.notes.filter((n) => n.t < end), end); };

  function writeLoop(loop) {
    if (loop.style === 'own') { loop.edited = true; return; }
    loop.notes = M.generate(loop, meterTicks(loop.meter));
    loop.edited = false;
  }

  const newMixer = () => ({ master: { ...NEUTRAL_STRIP, limiter: true }, strips: {}, ...structuredClone(SHARED) });
  const mixerWith = (number, strip) => ({ ...newMixer(), strips: strip ? { [number]: strip } : {} });
  const stripOf = (project, number) => project.mixer.strips[number] ?? NEUTRAL_CHANNEL;
  const effectsOf = (project, number) => { const strip = stripOf(project, number); return Object.fromEntries(EFFECTS.map((k) => [k, strip[k]])); };

  function newTrack(song) {
    const used = new Set(song.tracks.map((k) => k.mixer));
    let mixer = FIRST_AUDIO_MIXER;
    while (used.has(mixer)) mixer++;
    return { id: newId('t'), name: '', color: TRACK_COLORS[song.tracks.length % TRACK_COLORS.length], volume: 1, muted: false, mixer: Math.min(99, mixer) };
  }

  function addTrack(project) {
    const track = newTrack(project.song);
    clearLeftover(project, track.mixer);
    project.song.tracks.push(track);
    return track;
  }

  // Pattern clips are measured in ticks and follow the tempo; audio clips are measured in seconds and do not.
  function newSong() {
    const song = { meter: '4/4', loop: { on: false, start: 0, end: 4 * 4 * PPQ }, solo: null, tracks: [], audio: [], clips: [] };
    for (let i = 0; i < 8; i++) song.tracks.push(newTrack(song));
    return song;
  }

  function newProject(kits = []) {
    const project = { version: VERSION, id: newId('j'), mixer: newMixer(), song: newSong(), bpm: 120, swing: 0, humanize: 15, metronome: false, sound: '80s', kits, solo: null, rows: [], patterns: [], current: null, loops: [], loop: null, backing: null };
    for (const id of ['kick', 'snare', 'hatClosed', 'hatOpen', 'tomHigh', 'tomMid', 'tomFloor', 'crash', 'ride', 'sideStick']) project.rows.push(newRow(id, project));
    addStarter(project, STARTERS[0]);
    return project;
  }

  // Hits inside the pattern, which is `end` ticks long, stay inside. Those behind its end were kept from a longer version.
  function snap(notes, step, end) {
    const out = {};
    let moved = 0;
    for (const [tick, velocity] of Object.entries(notes)) {
      const near = Math.round(tick / step) * step, to = tick < end ? Math.min(near, end - step) : near;
      if (to !== Number(tick)) moved++;
      out[to] = Math.max(out[to] ?? 0, velocity);
    }
    return { notes: out, moved };
  }

  function snapPattern(pattern) {
    let moved = 0;
    for (const id of Object.keys(pattern.notes)) {
      const result = snap(pattern.notes[id], stepTicks(pattern), patternTicks(pattern));
      pattern.notes[id] = result.notes;
      moved += result.moved;
    }
    return moved;
  }

  const audible = (project, row) => (project.solo ? project.solo === row.id : !row.muted);

  function swingTicks(project, pattern, tick) {
    const step = stepTicks(pattern);
    if (pattern.steps === 'triplet' || (tick % barTicks(pattern)) % (2 * step) !== step) return 0;
    return ((project.swing / 100) * step) / 3;
  }

  function events(project, pattern) {
    const end = patternTicks(pattern), out = [];
    for (const row of project.rows) {
      if (!audible(project, row)) continue;
      for (const [t, velocity] of Object.entries(pattern.notes[row.id] ?? {})) {
        const tick = Number(t);
        if (tick < end) out.push({ row, tick, at: tick + swingTicks(project, pattern, tick), velocity });
      }
    }
    return out.sort((a, b) => a.at - b.at);
  }

  const patternOf = (project, clip) => project.patterns.find((p) => p.id === clip.pattern);
  const loopOf = (project, clip) => project.loops.find((l) => l.id === clip.loop);
  const sourceTicks = (project, clip) => (clip.loop ? loopTicks(loopOf(project, clip)) : patternTicks(patternOf(project, clip)));
  const clipTicks = (project, clip) => (clip.audio ? clip.seconds / secondsPerTick(project) : clip.length);
  const songTicks = (project) => project.song.clips.reduce((end, c) => Math.max(end, c.start + clipTicks(project, c)), 0);
  const songBarTicks = (project) => meterTicks(project.song.meter);

  function trackPlays({ song }, id) {
    const track = song.tracks.find((k) => k.id === id);
    return (song.solo ? song.solo === id : !track.muted) ? track : null;
  }

  // Fades belong to a block: { size, curve }, with the size in the same unit as the length of the block. In a block that became too short, they shrink.
  const FADE_CURVES = { linear: (x) => x, curve: (x) => x * x };
  const FADE_POINTS = 16;
  function fadeSize(clip, side) {
    const whole = clip.audio ? clip.seconds : clip.length, first = Math.min(clip.fadeIn?.size ?? 0, whole);
    return side === 'fadeIn' ? first : Math.min(clip.fadeOut?.size ?? 0, whole - first);
  }

  // The volume of a block over time as [seconds, gain] points joined by straight lines, or null without fades. Playback, exports and the drawing all use these.
  function envelopeOf(project, clip) {
    const unit = clip.audio ? 1 : secondsPerTick(project), whole = clip.audio ? clip.seconds : clip.length, first = fadeSize(clip, 'fadeIn'), last = fadeSize(clip, 'fadeOut');
    const rise = ({ curve }) => { const count = curve === 'linear' ? 1 : FADE_POINTS; return Array.from({ length: count + 1 }, (_, i) => [i / count, FADE_CURVES[curve](i / count)]); };
    const points = [
      ...(first ? rise(clip.fadeIn).map(([x, gain]) => [x * first * unit, gain]) : []),
      ...(last ? rise(clip.fadeOut).reverse().map(([x, gain]) => [(whole - x * last) * unit, gain]) : []),
    ];
    return points.length ? points : null;
  }

  function gainAt(envelope, seconds) {
    if (!envelope) return 1;
    const next = envelope.findIndex(([at]) => at > seconds);
    if (next <= 0) return envelope.at(next)[1];
    const [from, low] = envelope[next - 1], [to, high] = envelope[next];
    return low + ((high - low) * (seconds - from)) / (to - from);
  }

  // `into`: ticks since the start of the block, whose `envelope` applies. `wanted` picks blocks, here and in the next two functions.
  function songEvents(project, wanted = () => true) {
    const out = [], parts = new Map();
    for (const clip of project.song.clips) {
      const track = clip.pattern && wanted(clip) && trackPlays(project, clip.track);
      if (!track) continue;
      const pattern = patternOf(project, clip), size = patternTicks(pattern), envelope = envelopeOf(project, clip);
      if (!parts.has(pattern)) parts.set(pattern, events(project, pattern));
      for (const e of parts.get(pattern)) {
        for (let tick = e.tick - clip.offset; tick < clip.length; tick += size) {
          if (tick >= 0) out.push({ ...e, tick: clip.start + tick, at: clip.start + tick + e.at - e.tick, level: track.volume, envelope, into: tick });
        }
      }
    }
    return out.sort((a, b) => a.tick - b.tick || a.at - b.at);
  }

  // boost: extra volume of an audio block in decibels.
  const audioLevel = (clip) => 10 ** ((clip.boost ?? 0) / 20);

  // Moves the sound inside an audio block by `ms` milliseconds compared to how it was recorded; positive is earlier. The block stays in place,
  // unless there is no sound left before its beginning: then it begins later by `late` seconds.
  function shiftAudio(project, clip, ms) {
    const spt = secondsPerTick(project), old = clip.timing ?? { ms: 0, late: 0 }, exact = (x) => Math.max(0, Math.round(x * 1e6) / 1e6);
    const from = clip.from - old.late + (ms - old.ms) / 1000, late = exact(-from);
    clip.from = exact(from);
    if (late || old.late) clip.start = exact(clip.start + (late - old.late) / spt);
    if (ms) clip.timing = { ms, late }; else delete clip.timing;
  }

  // The block after a change to its audio, or null when nothing of it is left. Its words stay at their place in the song. old, shown, next: see moveBlock.
  function editedBlock(project, clip, old, shown, next) {
    const speed = speedOf(clip), place = moveBlock({ from: clip.from, to: clip.from + clip.seconds * speed }, old, shown, next);
    if (!place) return null;
    const spt = secondsPerTick(project), start = clip.start + (isReversed(clip) ? -place.last : place.first) / speed / spt, early = Math.max(0, -start) * spt * speed;
    const seconds = (place.to - place.from - early) / speed;
    return seconds < 0.001 ? null : { ...clip, start: Math.max(0, start), from: place.from + (isReversed(clip) ? 0 : early), seconds };
  }

  // Puts changed audio into the song, in place of the one with `id`. audio: its new entry. Returns how many blocks disappeared.
  function replaceAudio(project, id, audio, shown, next) {
    const { song } = project, old = song.audio.find((a) => a.id === id), before = song.clips.length;
    song.clips = song.clips.flatMap((c) => { const block = c.audio === id ? editedBlock(project, c, old.edit ?? null, shown, next) : c; return block ? [block === c ? c : { ...block, audio: audio.id }] : []; });
    song.audio = song.audio.map((a) => (a === old ? audio : a));
    return before - song.clips.length;
  }

  const songAudio = (project, wanted = () => true) => project.song.clips.filter((c) => c.audio && wanted(c)).map((clip) => ({ clip, track: trackPlays(project, clip.track) })).filter((c) => c.track);

  // One entry for each time a loop is played. `from` is where it starts inside the loop. `length` is set when the block ends before the loop does.
  function songLoops(project, wanted = () => true) {
    const out = [];
    for (const clip of project.song.clips) {
      const track = clip.loop && wanted(clip) && trackPlays(project, clip.track);
      if (!track) continue;
      const loop = loopOf(project, clip), size = loopTicks(loop), end = clip.start + clip.length, envelope = envelopeOf(project, clip);
      for (let at = clip.start - clip.offset; at < end; at += size) {
        const start = Math.max(at, clip.start);
        if (at + size > start) out.push({ loop, start, from: start - at, length: at + size > end ? end - start : null, level: track.volume, envelope, into: start - clip.start });
      }
    }
    return out.sort((a, b) => a.start - b.start);
  }

  // The notes of loop passes at their place in time, for MIDI.
  function loopNotes(project, passes) {
    const spt = secondsPerTick(project);
    return passes.flatMap(({ loop, start, from, length, envelope, into }) => {
      const end = from + (length ?? loopTicks(loop) - from);
      return heardNotes(loop).filter((n) => n.t >= from && n.t < end).map((n) => ({ loop, at: start + n.t - from + loopSwing(project, n.t), length: Math.min(n.l, end - n.t), pitch: n.p, velocity: Math.max(1, n.v * gainAt(envelope, (into + n.t - from) * spt)) }));
    });
  }
  // What the given song blocks play, and the mixer channels it goes through: drums in the order of their rows, then loops, then audio.
  function heardIn(project, clips) {
    const patterns = project.patterns.filter((p) => clips.some((c) => c.pattern === p.id)), loops = project.loops.filter((l) => clips.some((c) => c.loop === l.id));
    const rows = project.rows.filter((r) => patterns.some((p) => Object.keys(p.notes[r.id] ?? {}).length)), tracks = project.song.tracks.filter((k) => clips.some((c) => c.audio && c.track === k.id));
    return { patterns, loops, tracks, channels: [...new Set([...rows, ...loops, ...tracks].map((x) => x.mixer))] };
  }

  // What plays in the Melody tab: the open loop, and the loops and the beat that are switched on to play along with it.
  function jamOf(project) {
    const loops = project.loops.filter((l) => l.along || l.id === project.loop), beat = (loops.length && project.patterns.find((p) => p.id === project.backing)) || null;
    return { loops, beat, ticks: Math.max(0, ...loops.map(loopTicks), beat ? patternTicks(beat) : 0), meter: (loops.find((l) => l.id === project.loop) ?? loops[0])?.meter };
  }
  // The hits of a beat that repeats, between two ticks.
  function repeated(project, pattern, from, to) {
    const size = patternTicks(pattern), hits = events(project, pattern), out = [];
    for (let round = Math.floor(from / size) * size; round < to; round += size) for (const e of hits) if (round + e.tick >= from && round + e.tick < to) out.push({ ...e, tick: round + e.tick, at: round + e.at });
    return out;
  }
  const jamEvents = (project) => { const { beat, ticks } = jamOf(project); return beat ? repeated(project, beat, 0, ticks) : []; };
  function passesUntil(loop, ticks) {
    const out = [], size = loopTicks(loop);
    for (let start = 0; start < ticks; start += size) out.push({ loop, start, from: 0, length: start + size > ticks ? ticks - start : null, level: 1 });
    return out;
  }
  const jamPasses = (project) => { const { loops, ticks } = jamOf(project); return loops.flatMap((l) => passesUntil(l, ticks)); };
  const loopPasses = (project) => project.loops.filter((l) => l.id === project.loop).flatMap((l) => passesUntil(l, loopTicks(l)));
  const loopSwing = (project, tick) => (tick % (PPQ / 2) === PPQ / 4 ? ((project.swing / 100) * PPQ) / 12 : 0);

  // Bar, beat and step (16ths) at a tick, all counted from 1.
  function positionIn(name, tick) {
    const size = meterTicks(name), bar = Math.floor(tick / size), meter = METERS[name];
    let rest = tick - bar * size, beat = 0;
    while (beat < meter.length - 1 && rest >= meter[beat]) rest -= meter[beat++];
    return { bar: bar + 1, beat: beat + 1, step: Math.floor(rest / (PPQ / 4)) + 1 };
  }

  const songPosition = (project, tick) => positionIn(project.song.meter, tick);

  function beatsIn(meter, from, to) {
    const out = [], size = meterTicks(meter);
    for (let bar = Math.floor(from / size); bar * size < to; bar++) {
      let tick = bar * size;
      METERS[meter].forEach((length, i) => { if (tick >= from && tick < to) out.push({ tick, bar: i === 0 }); tick += length; });
    }
    return out;
  }

  const secondsPerTick = (project) => 60 / project.bpm / PPQ;

  // A reference sound is a built-in style, or a saved version: a style plus settings per instrument.
  function soundOf(project, row) {
    const kit = project.kits.find((k) => k.id === project.sound);
    const style = kit ? kit.base : project.sound;
    return { style, tweak: { ...NEUTRAL, ...(isSample(row) ? { room: 0 } : kit?.tweaks[row.instrument]), ...row.tweaks[tweakKey(project, row)] } };
  }

  function upgrade(p) {
    if (p?.version === 1) Object.assign(p, { version: 2, mixer: newMixer(), song: newSong() });
    if (p?.version === 2) Object.assign(p, { version: 3, loops: [], loop: null });
    if (p?.version === 3) {
      p.version = 4;
      Object.assign(p.mixer ?? {}, structuredClone(SHARED));
      for (const s of Object.values(p.mixer?.strips ?? {})) if (s) Object.assign(s, { reverb: 0, delay: 0 });
    }
    // Guitars from before they had an amplifier get the one that suits them. Its settings come last, as in a new loop, because sameContent compares the order too.
    if (Array.isArray(p?.loops)) for (const l of p.loops) if (l?.tone && M.hasAmp(l.instrument)) {
      const { amp, bass, middle, treble, presence, ...rest } = { ...M.ampOf(l.instrument), ...l.tone };
      l.tone = { ...rest, amp, bass, middle, treble, presence };
    }
    // Knobs an instrument did not have yet when the loop was saved stand where the preset has them.
    if (Array.isArray(p?.loops)) for (const l of p.loops) {
      const maker = M.hasSynth(l?.instrument) && M.MAKERS[l.instrument], synth = l?.tone?.synth;
      if (maker && synth && typeof synth === 'object' && Object.hasOwn(maker.PRESETS, synth.preset)) l.tone.synth = { ...maker.settingsOf(synth.preset), ...synth };
    }
    if (p?.version === 4) {
      p.version = 5;
      if (Array.isArray(p.loops)) for (const l of p.loops) if (l) { delete l.muted; l.along = false; }
    }
    if (p?.version === 5) { p.version = 6; delete p.withBeat; }
    // Projects from before a beat could play along with the melody.
    if (p && typeof p === 'object' && p.backing === undefined) p.backing = null;
    return p;
  }

  function validate(p) {
    const check = (ok, what) => { if (!ok) throw new Error(t('This is not a valid project ({what})', { what })); };
    upgrade(p);
    // Projects from before they could be saved in the browser have no id.
    if (p && typeof p === 'object') p.id ??= newId('j');
    const within = (v, low, high) => Number.isFinite(v) && v >= low && v <= high;
    const tweakOk = (t) => t && Object.entries(t).every(([k, v]) => k in NEUTRAL && within(v, -12, 12));
    check(p && typeof p === 'object', 'no project data');
    check(p.version === VERSION, `unsupported version ${p.version}`);
    check(typeof p.id === 'string', 'project id');
    check(within(p.bpm, 40, 240) && within(p.swing, 0, 100) && within(p.humanize, 0, 100) && typeof p.metronome === 'boolean', 'tempo settings');
    check(Array.isArray(p.kits) && p.kits.every((k) => typeof k.id === 'string' && typeof k.name === 'string' && Object.hasOwn(STYLES, k.base) && k.tweaks && Object.values(k.tweaks).every(tweakOk)), 'saved sounds');
    check(Object.hasOwn(STYLES, p.sound) || p.kits.some((k) => k.id === p.sound), 'reference sound');
    check(Array.isArray(p.rows) && p.rows.every((r) => typeof r.id === 'string' && typeof r.name === 'string' && (Object.hasOwn(INSTRUMENTS, r.instrument) || (isSample(r) && typeof r.sample === 'string'))
      && within(r.pan, -1, 1) && within(r.volume, 0, 1.5) && Number.isInteger(r.mixer) && within(r.mixer, 1, 99) && typeof r.muted === 'boolean' && r.tweaks && Object.values(r.tweaks).every(tweakOk)), 'instrument rows');
    const ids = new Set(p.rows.map((r) => r.id));
    check(ids.size === p.rows.length, 'duplicate rows');
    check(p.solo === null || ids.has(p.solo), 'solo row');
    check(Array.isArray(p.patterns) && p.patterns.length > 0, 'patterns');
    for (const t of p.patterns) {
      check(typeof t.id === 'string' && typeof t.name === 'string' && Object.hasOwn(METERS, t.meter) && Object.hasOwn(STEPS, t.steps) && [1, 2, 3, 4].includes(t.bars) && t.notes, 'pattern settings');
      check(t.steps !== 'triplet' || allowsTriplets(t.meter), 'triplets in this time signature');
      for (const [row, notes] of Object.entries(t.notes)) {
        check(ids.has(row), 'steps of an unknown row');
        for (const [tick, v] of Object.entries(notes)) check(tick % stepTicks(t) === 0 && tick >= 0 && Number.isInteger(v) && within(v, 1, 127), 'steps');
      }
    }
    check(p.patterns.some((t) => t.id === p.current), 'current pattern');
    check(p.backing === null || p.patterns.some((t) => t.id === p.backing), 'beat of the melody');
    const stripOk = (s) => s && within(s.low, -18, 18) && within(s.mid, -18, 18) && within(s.high, -18, 18) && within(s.midFreq, 100, 8000) && within(s.drive, 0, 1) && within(s.comp, 0, 1) && within(s.volume, 0, 2);
    const channelOk = (s) => stripOk(s) && within(s.reverb, 0, 1) && within(s.delay, 0, 1);
    check(stripOk(p.mixer?.master) && typeof p.mixer.master.limiter === 'boolean' && p.mixer.strips && Object.entries(p.mixer.strips).every(([n, s]) => within(Number(n), 1, 99) && channelOk(s)), 'mixer');
    const { reverb, delay } = p.mixer;
    check(reverb && within(reverb.size, 0, 1) && within(reverb.tone, 0, 1), 'reverb');
    check(delay && Object.hasOwn(DELAY_TICKS, delay.time) && within(delay.repeats, 0, 1) && within(delay.tone, 0, 1), 'delay');
    check(Array.isArray(p.loops) && p.loops.every((l) => typeof l.id === 'string' && Object.hasOwn(METERS, l.meter) && M.validLoop(l, within)) && new Set(p.loops.map((l) => l.id)).size === p.loops.length, 'loops');
    check(p.loops.length ? p.loops.some((l) => l.id === p.loop) : p.loop === null, 'current loop');
    const { song } = p, texts = (list, ...keys) => Array.isArray(list) && list.every((x) => keys.every((k) => typeof x[k] === 'string'));
    check(song && Object.hasOwn(METERS, song.meter) && song.loop && typeof song.loop.on === 'boolean' && within(song.loop.start, 0, 1e7) && within(song.loop.end, song.loop.start + 1, 1e7), 'song settings');
    check(texts(song.tracks, 'id', 'name', 'color') && song.tracks.length > 0 && song.tracks.every((k) => /^#[0-9a-f]{6}$/i.test(k.color) && within(k.volume, 0, 1.5) && typeof k.muted === 'boolean' && Number.isInteger(k.mixer) && within(k.mixer, 1, 99)), 'song tracks');
    const tracks = new Set(song.tracks.map((k) => k.id)), patterns = new Set(p.patterns.map((k) => k.id)), loops = new Set(p.loops.map((k) => k.id));
    check(texts(song.audio, 'id', 'name') && song.audio.every((a) => a.edit === undefined || (validEdit(a.edit) && typeof a.edit.source === 'string')) && (song.solo === null || tracks.has(song.solo)), 'song audio');
    const audio = samplesIn(p), fadeOk = (f) => f === undefined || (f !== null && within(f.size, 0, 1e7) && Object.hasOwn(FADE_CURVES, f.curve));
    const effectsOk = (list) => list === undefined || (Array.isArray(list) && list.length > 0 && new Set(list).size === list.length && list.every((e) => typeof e === 'string' && Object.hasOwn(BLOCK_EFFECTS, e)));
    check(texts(song.clips, 'id', 'track') && song.clips.every((c) => tracks.has(c.track) && within(c.start, 0, 1e7) && fadeOk(c.fadeIn) && fadeOk(c.fadeOut) && effectsOk(c.effects) && (c.settings === undefined || validSettings(c.settings)) && (c.pattern || c.loop
      ? (c.loop ? loops.has(c.loop) : patterns.has(c.pattern)) && within(c.length, 1, 1e7) && within(c.offset, 0, 1e7)
      : audio.has(c.audio) && within(c.seconds, 0.001, 3600) && within(c.from, 0, 3600) && (c.boost === undefined || within(c.boost, -12, 24)) && (c.timing === undefined || (c.timing && within(c.timing.ms, -1000, 1000) && within(c.timing.late, 0, 2))))), 'song blocks');
    return p;
  }

  const ROW_KEYS = 'asdfghjkl', SELECTED_KEY = 'b';
  const rowOfKey = (project, key, selected) => project.rows.find((row, i) => (key === SELECTED_KEY ? row.id === selected : key === ROW_KEYS[i]));

  const api = { repeated, jamEvents, editedBlock, replaceAudio, heardNotes, heardIn, ROW_KEYS, SELECTED_KEY, rowOfKey, uniqueName, rowsWithSteps, beatAlone, loopAlone, soundAlone, soundFrom, stripOfKept, addKeptBeat, keptLoop, EFFECTS, NEUTRAL_EFFECTS, effectsOf, usersOf, freeLoopMixer, clearLeftover, ownChannel, putSound, contentOf, audioLevel, shiftAudio, sameContent, isUntouched, namesOfAudio, PPQ, METERS, STEPS, STARTERS, DEFAULT_VELOCITY, newId, stepTicks, barTicks, patternTicks, allowsTriplets, gridOf, newRow, newSampleRow, isSample, infoOf, rowSamples, samplesIn, stripOf, newTrack, addTrack, trackPlays, TRACK_COLORS, patternOf, clipTicks, songTicks, songBarTicks, fadeSize, envelopeOf, gainAt, songEvents, songAudio, songLoops, loopNotes, jamOf, jamPasses, loopPasses, loopTicks, loopSwing, meterTicks, loopOf, sourceTicks, newLoop, writeLoop, songPosition, positionIn, beatsIn, tweakKey, newPattern, addStarter, newProject, snap, snapPattern, audible, events, swingTicks, secondsPerTick, soundOf, validate };
  if (node) module.exports = api;
  else root.DrumProject = api;
})(typeof self !== 'undefined' ? self : globalThis);
