(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  // The instruments whose sound can be set in detail, with their settings and ready-made sounds.
  const MAKERS = { romanesco: node ? require('./synthsettings.js') : root.DrumSynth, kohlrabi: node ? require('./keysettings.js') : root.DrumKeys, jalapeno: node ? require('./guitarsettings.js') : root.DrumGuitar, zucchini: node ? require('./windsettings.js') : root.DrumWind };

  const STEP = 24, BEAT = 96;
  const KEYS = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const QUALITIES = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus4: [0, 5, 7], dim: [0, 3, 6] };
  const DEGREES = { I: 0, II: 2, III: 4, IV: 5, V: 7, VI: 9, VII: 11 };

  const INSTRUMENTS = {
    piano: { name: 'Piano', family: 'keys', gm: 0 }, epiano: { name: 'Electric piano', family: 'keys', gm: 5 }, organ: { name: 'Organ', family: 'keys', gm: 16 },
    strings: { name: 'Synth strings', family: 'keys', gm: 50 }, brass: { name: 'Synth brass', family: 'keys', gm: 62 },
    steel: { name: 'Acoustic guitar', family: 'guitar', gm: 25 }, nylon: { name: 'Nylon guitar', family: 'guitar', gm: 24 }, bachata: { name: 'Bachata guitar', family: 'guitar', gm: 25 },
    clean: { name: 'Clean electric guitar', family: 'guitar', gm: 27 }, crunch: { name: 'Rock guitar', family: 'guitar', gm: 29 }, metal: { name: 'Metal guitar', family: 'guitar', gm: 30 },
    rock: { name: 'Punk guitar', family: 'guitar', gm: 30 }, retroClean: { name: 'Retro clean guitar', family: 'guitar', gm: 27 },
    violin: { name: 'Solo violin', family: 'strings', gm: 40 }, violins: { name: 'Violins', family: 'strings', gm: 48 }, orchestra: { name: 'String orchestra', family: 'strings', gm: 48 }, spiccato: { name: 'Short strings', family: 'strings', gm: 48 },
    pizzicato: { name: 'Plucked strings', family: 'strings', gm: 45 }, tremolo: { name: 'Tremolo strings', family: 'strings', gm: 44 }, cello: { name: 'Cello', family: 'strings', gm: 42 },
    finger: { name: 'Finger bass', family: 'bass', gm: 33 }, pick: { name: 'Pick bass', family: 'bass', gm: 34 }, slap: { name: 'Slap bass', family: 'bass', gm: 36 }, upright: { name: 'Double bass', family: 'bass', gm: 32 }, synth: { name: 'Synth bass', family: 'bass', gm: 38 },
    bass808: { name: '808 bass', family: 'bass', gm: 39 }, reese: { name: 'Reese bass', family: 'bass', gm: 38 },
    sawBass: { name: 'Heavy saw bass', family: 'bass', gm: 38 }, growl: { name: 'Growl bass', family: 'bass', gm: 87 }, subBass: { name: 'Sub bass', family: 'bass', gm: 39 },
    retroFinger: { name: 'Retro finger bass', family: 'bass', gm: 33 }, retroPick: { name: 'Retro pick bass', family: 'bass', gm: 34 }, retroSlap: { name: 'Retro slap bass', family: 'bass', gm: 36 },
    sawLead: { name: 'Saw lead', family: 'synth', gm: 81 }, squareLead: { name: 'Square lead', family: 'synth', gm: 80 }, supersaw: { name: 'Supersaw', family: 'synth', gm: 90 },
    megaSaw: { name: 'Mega saw', family: 'synth', gm: 81 }, hoover: { name: 'Hoover', family: 'synth', gm: 87 }, hardLead: { name: 'Hardstyle lead', family: 'synth', gm: 84 },
    acid: { name: 'Acid synth', family: 'synth', gm: 87 }, syncLead: { name: 'Sync lead', family: 'synth', gm: 84 }, chip: { name: '8-bit', family: 'synth', gm: 80 },
    polySynth: { name: 'Eighties synth', family: 'synth', gm: 90 }, choir: { name: 'Choir', family: 'synth', gm: 91 }, darkPad: { name: 'Dark pad', family: 'synth', gm: 95 },
    warmPad: { name: 'Warm pad', family: 'synth', gm: 89 }, synthPluck: { name: 'Pluck', family: 'synth', gm: 84 }, synthBell: { name: 'Bell', family: 'synth', gm: 98 },
    romanesco: { name: 'Romanesco', family: 'synth', gm: 81 }, kohlrabi: { name: 'Kohlrabi', family: 'keys', gm: 0 }, jalapeno: { name: 'Jalapeño', family: 'guitar', gm: 27 }, zucchini: { name: 'Zucchini', family: 'wind', gm: 56 },
  };
  const FAMILIES = { keys: 'Keys', guitar: 'Guitar', strings: 'Strings', bass: 'Bass', synth: 'Synth', wind: 'Wind' };
  // `middle`: the center of an empty piano roll. `typed`: the note of the A key.
  const RANGES = { keys: { middle: 60, typed: 60 }, guitar: { middle: 55, typed: 48 }, strings: { middle: 67, typed: 60 }, bass: { middle: 36, typed: 36 }, synth: { middle: 60, typed: 60 }, wind: { middle: 70, typed: 60 } };

  const PROGRESSIONS = {
    pop: { name: 'Pop anthem', mode: 'major', chords: ['I', 'V', 'vi', 'IV'] },
    emotional: { name: 'Emotional pop', mode: 'major', chords: ['vi', 'IV', 'I', 'V'] },
    fifties: { name: 'Fifties ballad', mode: 'major', chords: ['I', 'vi', 'IV', 'V'] },
    three: { name: 'Three-chord rock', mode: 'major', chords: ['I', 'IV', 'V', 'IV'] },
    classicRock: { name: 'Classic rock', mode: 'major', chords: ['I', 'bVII', 'IV', 'I'] },
    canon: { name: 'Canon', mode: 'major', chords: ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V'] },
    jazz: { name: 'Jazz turnaround', mode: 'major', chords: ['ii7', 'V7', 'Imaj7', 'vi7'] },
    blues: { name: 'Twelve-bar blues', mode: 'major', chords: ['I7', 'I7', 'I7', 'I7', 'IV7', 'IV7', 'I7', 'I7', 'V7', 'IV7', 'I7', 'V7'] },
    minorPop: { name: 'Minor pop', mode: 'minor', chords: ['i', 'bVI', 'bIII', 'bVII'] },
    darkRock: { name: 'Dark rock', mode: 'minor', chords: ['i', 'bVI', 'bVII', 'i'] },
    minorBallad: { name: 'Minor ballad', mode: 'minor', chords: ['i', 'iv', 'bVII', 'bIII'] },
    bachataClassic: { name: 'Bachata classic', mode: 'minor', chords: ['i', 'iv', 'V7', 'i'] },
    bachataRomantic: { name: 'Bachata romantic', mode: 'minor', chords: ['i', 'bVII', 'bVI', 'V7'] },
    groove: { name: 'Two-chord groove', mode: 'minor', chords: ['i7', 'IV7'] },
  };
  const CHOICES = {
    major: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'viidim', 'bVII', 'iv', 'II', 'III', 'I7', 'IV7', 'V7', 'Imaj7', 'IVmaj7', 'ii7', 'iii7', 'vi7', 'Isus4', 'Vsus4'],
    minor: ['i', 'iidim', 'bIII', 'iv', 'v', 'bVI', 'bVII', 'V', 'V7', 'IV', 'bII', 'i7', 'iv7', 'v7', 'IV7', 'bIIImaj7', 'bVImaj7', 'bVII7', 'Vsus4'],
  };

  function parse(text) {
    const m = /^(b?)([IV]+|[iv]+)(7|maj7|sus4|dim)?$/.exec(text), degree = m && DEGREES[m[2].toUpperCase()];
    if (degree === undefined || degree === null) throw new Error(`Unknown chord ${text}`);
    const minor = m[2] === m[2].toLowerCase(), suffix = m[3] ?? '';
    const quality = suffix === 'dim' || suffix === 'sus4' || suffix === 'maj7' ? suffix : (minor ? 'm' : '') + suffix;
    return { offset: (degree - (m[1] ? 1 : 0) + 12) % 12, quality, tones: QUALITIES[quality] };
  }
  const chordName = (text, key) => { const { offset, quality } = parse(text); return KEYS[(key + offset) % 12] + quality; };

  function random(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let x = Math.imul(a ^ (a >>> 15), 1 | a);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  const above = (pc, low) => low + ((((pc - low) % 12) + 12) % 12);

  // The inversion that moves least from the previous chord, as a pianist would play it.
  function voiceKeys({ root: pc, tones }, previous) {
    let best = null;
    for (let low = 55; low <= 66; low++) {
      if (!tones.some((x) => (pc + x) % 12 === low % 12)) continue;
      const notes = tones.map((x) => above((pc + x) % 12, low)).sort((a, b) => a - b);
      const middle = notes.reduce((a, b) => a + b) / notes.length, from = previous ? previous.reduce((a, b) => a + b) / previous.length : 64;
      const cost = Math.abs(middle - from) + Math.abs(middle - 64) * 0.3;
      if (!best || cost < best.cost) best = { notes, cost };
    }
    return best.notes;
  }

  // Finds a playable shape: at most four frets apart, the root lowest, and every chord tone present.
  const TUNING = [40, 45, 50, 55, 59, 64];
  function voiceGuitar({ root: pc, tones }) {
    const inChord = (p) => tones.some((x) => (pc + x) % 12 === p % 12);
    let best = null;
    for (let position = 0; position <= 9; position++) {
      for (let first = 0; first <= 2; first++) {
        const notes = [];
        for (let s = first; s < 6; s++) {
          const frets = position ? [0, 1, 2, 3].map((f) => position + f) : [0, 1, 2, 3, 4];
          const fret = frets.find((f) => (s === first ? (TUNING[s] + f) % 12 === pc : inChord(TUNING[s] + f)));
          if (fret === undefined) { notes.length = 0; break; }
          notes.push(TUNING[s] + fret);
        }
        if (!notes.length || !tones.every((x) => notes.some((p) => p % 12 === (pc + x) % 12))) continue;
        const cost = position * 1.2 + first * 0.8;
        if (!best || cost < best.cost) best = { notes, cost };
      }
    }
    return best?.notes ?? voiceKeys({ root: pc, tones }, [52]).map((p) => p - 12).concat(above(pc, 60));
  }

  // Each style writes one bar. `c` holds the chord, helpers to add notes, the energy (0..1) and a random source.
  const hits = (line) => [...line].flatMap((ch, i) => (ch === '.' ? [] : [[i, ch]]));
  const LOUD = { X: 112, x: 88, o: 62 };
  // Hits that last until the next one.
  const held = (line) => hits(line).map(([s, ch], i, all) => [s, (all[i + 1]?.[0] ?? 16) - s, ch]);
  const choose = (c, ...list) => list[Math.floor(c.idea * list.length) % list.length];

  // `shape`: the intervals a style stacks on every note. Keys played by hand use it too, or they would sound thin next to the loop.
  const POWER = [0, 7, 12];
  const STYLES = {
    // Nothing is generated, so the notes always stay as the user wrote them. Fits every instrument.
    own: { family: null, name: 'Own notes', write() {} },

    // Keys
    pads: { family: 'keys', name: 'Long chords', write(c) { c.chord(0, 16, 74); c.low(0, 16, 78); if (c.energy > 0.6) c.add(8, 8, c.keys.at(-1) + 12, 60); } },
    ballad: { family: 'keys', name: 'Pop ballad', write(c) {
      c.low(0, 8, 88); c.low(8, c.energy > 0.4 ? 6 : 8, 78, c.energy > 0.7 ? 7 : 0);
      if (c.energy > 0.55) c.low(14, 2, 70);
      for (const s of c.energy < 0.25 ? [0, 8] : [0, 4, 8, 12]) c.chord(s, c.energy < 0.25 ? 8 : 4, s % 8 ? 68 : 80);
      if (c.energy > 0.65) c.add(choose(c, 6, 10, 14), 2, c.keys.at(-1) + choose(c, 0, 12, 0), 66);
    } },
    arpeggio: { family: 'keys', name: 'Flowing arpeggio', write(c) {
      const tones = [...c.keys, c.keys[0] + 12, c.keys[1] + 12], order = choose(c, [0, 1, 2, 3, 4, 3, 2, 1], [0, 2, 1, 2, 3, 2, 1, 2], [0, 1, 2, 4, 3, 2, 1, 2], [2, 1, 0, 1, 2, 3, 4, 3]);
      const size = c.energy > 0.7 ? 1 : 2;
      c.low(0, 16, 84);
      if (c.energy > 0.35) c.low(8, 8, 70, 7);
      for (let i = 0; i * size < c.steps; i++) c.add(i * size, size * 3, tones[order[i % 8] % tones.length], i % 4 ? 66 : 82);
    } },
    alberti: { family: 'keys', name: 'Classical broken chords', write(c) {
      const k = c.keys, size = c.energy > 0.6 ? 1 : 2, line = [0, 2, 1, 2];
      for (let i = 0; i * size < c.steps; i++) c.add(i * size, size, k[line[i % 4]] - 12, i % 4 ? 60 : 76);
      for (const [s, l] of choose(c, [[0, 8], [8, 8]], [[0, 6], [6, 2], [8, 8]], [[0, 4], [4, 4], [8, 8]])) c.add(s, l, c.scaleTone(k.at(-1) + (s ? choose(c, 2, -1, 4) : 0)) + 12, 88);
    } },
    keysRock: { family: 'keys', name: 'Rock eighths', write(c) {
      for (let s = 0; s < c.steps; s += c.energy < 0.3 ? 4 : 2) c.chord(s, 2, s % 4 ? 78 : 100);
      for (let s = 0; s < c.steps; s += 4) c.octave(s, c.energy > 0.6 ? 2 : 4, 96);
      if (c.energy > 0.6) c.octave(14, 2, 84);
    } },
    boogie: { family: 'keys', name: 'Boogie-woogie', write(c) {
      const line = choose(c, [0, 4, 7, 9, 10, 9, 7, 4], [0, 0, 4, 4, 7, 7, 9, 7], [0, 7, 9, 7, 10, 7, 9, 7]);
      for (let i = 0; i < c.steps / 2; i++) c.swung(i, c.lowRoot + line[i % 8] - (c.minor && line[i % 8] === 4 ? 1 : 0), i % 2 ? 78 : 96);
      for (const i of c.energy < 0.4 ? [3] : choose(c, [1, 3, 6], [3, 4, 7], [0, 3, 6])) for (const p of c.keys) c.swung(i, p, 88);
    } },
    soul: { family: 'keys', name: 'Soul comping', write(c) {
      for (const [s, ch] of hits(choose(c, 'X..x......x.x...', 'X.....x..x....x.', 'x..X..x...x..x..'))) if (c.energy > 0.35 || ch === 'X' || s > 8) c.chord(s, c.energy > 0.6 ? 2 : 3, LOUD[ch] - 6);
      c.low(0, 5, 92); if (c.energy > 0.3) c.low(choose(c, 10, 7, 11), 3, 78, choose(c, 0, 7, 12));
    } },
    house: { family: 'keys', name: 'House stabs', write(c) {
      for (const [s, ch] of hits(choose(c, 'x..x..x...x..x..', '..x..x..x..x..x.', 'X..x..X..x..X.x.'))) if (c.energy > 0.3 || s > 7 || s < 3) c.chord(s, 1.5, LOUD[ch] + 8);
      if (c.energy > 0.5) for (const s of [2, 6, 10, 14]) c.low(s, 1.5, 84);
    } },
    skank: { family: 'keys', name: 'Reggae offbeats', write(c) {
      for (const s of [4, 12]) c.chord(s, 1.2, 96);
      if (c.energy > 0.4) for (const s of [2, 6, 10, 14]) c.add(s, 1, c.keys[0] - 12, 66);
    } },
    montuno: { family: 'keys', name: 'Latin montuno', write(c) {
      const line = c.bar % 2 ? choose(c, 'X.xx.x.xx.x.x.x.', 'x.xx.xx.x.xx.x.x') : choose(c, 'X.x.xx.x.xx.x.x.', 'X.xx.xx.x.x.xx.x');
      hits(line).forEach(([s, ch], i) => { const p = c.keys[[2, 0, 1, 0][i % 4]]; c.add(s, 1.5, p, LOUD[ch]); c.add(s, 1.5, p + 12, LOUD[ch]); });
      if (c.energy > 0.5) { c.low(6, 6, 86, 7); c.low(12, 4, 86, 12); }
    } },
    synthpop: { family: 'keys', name: 'Synth-pop pulse', write(c) {
      const tones = [...c.keys, c.keys[0] + 12], size = c.energy > 0.45 ? 1 : 2;
      for (let i = 0; i * size < c.steps; i++) c.add(i * size, size * 0.8, tones[choose(c, [0, 2, 1, 3], [0, 1, 2, 3], [3, 1, 2, 1])[i % 4]] + (c.energy > 0.8 && i % 8 > 3 ? 12 : 0), i % 4 ? 72 : 94);
      c.low(0, 16, 74);
    } },

    // Guitar
    strum: { family: 'guitar', name: 'Campfire strum', write(c) {
      const line = c.energy < 0.3 ? 'D...D...D...D...' : choose(c, 'D...D.U...U.D.U.', 'D...D.U.D...D.U.', 'D.....D.U.U.D.U.');
      c.strums(line);
    } },
    popStrum: { family: 'guitar', name: 'Pop strum', write(c) { c.strums(c.energy < 0.4 ? 'D..D..D.D..D..D.' : choose(c, 'D..DU.D.U.DU.UDU', 'D.D.DU.UD.D.DUDU', 'D..D.UDU.UD.DUDU')); } },
    picking: { family: 'guitar', name: 'Fingerpicking', write(c) {
      const g = c.guitar, high = g.slice(-3), bass = [g[0], g[2] ?? g[1], g[1], g[2] ?? g[1]];
      for (let i = 0; i * 4 < c.steps; i++) c.add(i * 4, 4, bass[i % 4], 86);
      const line = choose(c, [[2, 1], [6, 2], [10, 1], [14, 0]], [[0, 2], [6, 1], [10, 2], [14, 0]], [[2, 2], [6, 0], [10, 1], [12, 2], [14, 1]]);
      for (const [s, n] of line) if (c.energy > 0.25 || s % 8 === 2 || !s) c.add(s, 4, high[n], 74);
      if (c.energy > 0.75) c.add(8, 4, high[2], 70);
    } },
    guitarArp: { family: 'guitar', name: 'Ballad arpeggio', write(c) {
      const g = c.guitar, high = g.slice(-3), line = choose(c, [0, 1, 2, 3, 4, 3, 2, 1], [0, 2, 3, 4, 3, 2, 3, 2], [0, 1, 3, 2, 4, 2, 3, 1]), tones = [g[0], g[1], ...high];
      const size = c.energy > 0.75 ? 1 : 2;
      for (let i = 0; i * size < c.steps; i++) c.add(i * size, i % 8 ? 5 : 16, tones[line[i % 8]], i % 8 ? 70 : 90);
    } },
    derecho: { family: 'guitar', name: 'Bachata derecho', write(c) {
      const g = c.guitar.map((p) => p + 12), tones = [g[0], ...g.slice(-3)];
      const line = choose(c, [0, 1, 2, 3, 2, 1, 3, 2], [0, 2, 3, 2, 1, 2, 3, 2], [0, 1, 2, 3, 1, 2, 3, 1]);
      for (let i = 0; i * 2 < c.steps; i++) c.add(i * 2, i % 8 === 6 ? 2 : 3, tones[line[i % 8]], i % 8 === 6 ? 116 : i % 2 ? 76 : 90);
      if (c.energy > 0.5) { const p = tones[line[7]]; c.add(15, 1, c.scaleTone(p + 2), 78); }
      if (c.energy > 0.75) { c.add(7, 1, c.scaleTone(tones[line[3]] + 2), 74); }
    } },
    majao: { family: 'guitar', name: 'Bachata majao', write(c) {
      c.add(0, 4, c.guitar[0], 98); c.add(8, 4, c.guitar[1], 90);
      c.strums(choose(c, '...mD.mUm..mD.D.', '..m.D.mU..m.D.DU', '..mUD.m...mUD.D.'), 4);
      if (c.energy > 0.6) c.add(14, 2, c.guitar.at(-1) + 12, 92);
    } },
    mambo: { family: 'guitar', name: 'Bachata mambo lead', write(c) {
      const top = c.guitar.slice(-3).map((p) => p + 12), line = c.energy < 0.4 ? 'X..x..x.X...x.x.' : choose(c, 'X.xx.xx.X.xx.x.x', 'X.x.xx.xX.xx.xx.', 'x.xXx.x.xXx.x.xX');
      hits(line).forEach(([s, ch], i) => {
        const p = c.scaleTone(top[choose(c, [2, 1, 2, 0], [2, 2, 1, 0], [0, 1, 2, 1])[i % 4]] + (i % 8 === 5 ? 2 : 0));
        c.add(s, 1.6, p, LOUD[ch]);
        if (c.energy > 0.55 && ch === 'X') c.add(s, 1.6, c.scaleTone(p - 4), LOUD[ch] - 14);
      });
    } },
    power: { family: 'guitar', name: 'Power chords', shape: POWER, write(c) {
      const line = c.energy < 0.25 ? 'X.......X.......' : c.energy < 0.6 ? choose(c, 'X.....X.X...X...', 'X...X.X...X.X...', 'X..X..X.X.......') : 'X.X.X.X.X.X.X.X.';
      const all = hits(line);
      all.forEach(([s], i) => c.power(s, (all[i + 1]?.[0] ?? 16) - s - 0.2, s % 8 ? 98 : 116));
    } },
    chug: { family: 'guitar', name: 'Palm-muted chugs', shape: POWER, write(c) {
      const line = choose(c, 'Xmm.mm.mX.mm.mm.', 'X.mmX.mmX.mmX.X.', 'Xmmmm.X.mmmm.X..', 'X..mm.mmX..mm.X.');
      const all = hits(line).filter(([s, ch]) => ch === 'X' || c.energy > 0.4 || s % 2 === 0);
      all.forEach(([s, ch], i) => c.power(s, ch === 'm' ? 0.9 : (all[i + 1]?.[0] ?? 16) - s - 0.2, ch === 'm' ? 92 : 118, ch === 'm'));
    } },
    punk: { family: 'guitar', name: 'Punk downstrokes', shape: POWER, write(c) {
      const size = c.energy > 0.75 ? 1 : 2;
      for (let s = 0; s < c.steps; s += size) c.power(s, size * 0.9, s % 4 ? 100 : 116);
    } },
    heavy: { family: 'guitar', name: 'Heavy power chords', shape: POWER, write(c) {
      const line = c.energy < 0.35 ? 'X.......X.......' : c.energy < 0.7 ? choose(c, 'X.....mmX...m.mm', 'X..mm.X...mm.mm.', 'X...mmX.....mmX.') : choose(c, 'X.mmX.mmX.mmX.X.', 'XmmmX.mmmmX.mmmm');
      const all = hits(line);
      all.forEach(([s, ch], i) => c.power(s, ch === 'm' ? 0.9 : (all[i + 1]?.[0] ?? 16) - s - 0.15, ch === 'm' ? 100 : 120, ch === 'm', c.lowRoot));
    } },
    riff: { family: 'guitar', name: 'Rock riff', shape: [0, 7], write(c) {
      const rng = random(c.seed), line = [...choose(c, 'X..x.x..X.x..x..', 'X.x..xx.X.x.x.x.', 'X...x.x.xx..x.x.', 'Xx.x..x.X..xx...')], scale = [0, 3, 5, 7, 10, 12];
      let at = 0;
      const last = c.bar % 4 === 3;
      hits(line.join('')).forEach(([s, ch], i, all) => {
        if (i) at = Math.max(0, Math.min(5, at + Math.floor(rng() * 4) - 1 - (at > 3 ? 1 : 0)));
        if (c.energy < 0.35 && ch === 'x' && s % 2) return;
        const p = c.riffRoot + scale[last && s > 7 ? Math.max(0, 5 - i) : at], length = (all[i + 1]?.[0] ?? 16) - s - 0.2;
        c.add(s, length, p, ch === 'X' ? 114 : 100);
        if (ch === 'X' || c.energy > 0.7) c.add(s, length, p + 7, 96);
      });
    } },
    shuffle: { family: 'guitar', name: 'Blues shuffle', write(c) {
      const line = choose(c, [7, 7, 9, 9, 7, 7, 9, 9], [7, 7, 9, 9, 10, 10, 9, 9], [7, 7, 9, 7, 7, 7, 9, 7]);
      for (let i = 0; i < c.steps / 2; i++) { c.swung(i, c.riffRoot, i % 2 ? 86 : 104); c.swung(i, c.riffRoot + line[i % 8], i % 2 ? 80 : 98); }
    } },
    funk: { family: 'guitar', name: 'Funk scratches', write(c) {
      const line = choose(c, 'D.mUm.mUm.D.mUmU', 'mUm.D.mUmUD.m.mU', 'D.D.mUmUm.mUD.mU');
      c.strums(c.energy < 0.4 ? line.replace(/m/g, '.') : line, 3, 0.8);
    } },
    solo: { family: 'guitar', name: 'Guitar solo', write(c) {
      const rng = random(c.seed + c.bar * 101), scale = c.minor ? [0, 3, 5, 7, 10, 12, 15] : [0, 2, 4, 7, 9, 12, 14], root = c.riffRoot + 12, last = c.bar % 4 === 3;
      const line = last ? choose(c, 'X..x..X.........', 'X.x.x...X.......') : c.energy < 0.4 ? choose(c, 'X.....x.X.......', 'X...x...X.....x.') : c.energy < 0.7 ? choose(c, 'X..x..x.X...x.x.', '..x.x.X...x.X...', 'X...x.x.X..x..x.') : choose(c, 'X.xxx.x.X.xxx.x.', 'xxX.xxX.xxX.x.x.', 'X..xxxX...x.xxxx');
      let at = 2 + Math.floor(rng() * 4);
      held(line).forEach(([s, l, ch], i, all) => {
        // Every phrase ends on a tone of the chord.
        if (i) at += (rng() < 0.55 ? -1 : 1) * (rng() < 0.75 ? 1 : 2);
        if (last && i === all.length - 1) at = choose(c, 0, 3, 5);
        at = at < 0 ? 1 : at > 6 ? 5 : at;
        c.add(s, l * 0.96, root + scale[at], LOUD[ch] - 2);
      });
    } },
    guitarSkank: { family: 'guitar', name: 'Reggae upstrokes', write(c) { for (const s of c.energy > 0.6 ? [2, 6, 10, 14] : [4, 12]) c.strum(s, 1, 100, true, 3); } },

    // Strings
    longBows: { family: 'strings', name: 'Long bows', write(c) {
      c.chord(0, 16, 78); c.low(0, 16, 82);
      if (c.energy > 0.35) c.low(0, 16, 70, 7);
      if (c.energy > 0.4) {
        const top = c.keys.at(-1) + 12, turn = choose(c, 8, 10, 12);
        c.add(0, turn, top, 84); c.add(turn, 16 - turn, c.scaleTone(top + (c.bar % 2 ? -2 : 2)), 76);
      }
    } },
    // Four bars make one phrase: it rises, and rests on a long note at the end.
    singing: { family: 'strings', name: 'Singing melody', write(c) {
      const [a, b, d] = c.keys, tones = [a, b, d, a + 12, b + 12], part = c.bar % 4;
      const [line, steps] = choose(c, ['X.....x.X...x...', [1, 2, 3, 2]], ['X...x...X.....x.', [2, 1, 3, 2]], ['X.......X...x...', [2, 3, 1]], ['X...x.x.X.......', [0, 1, 2, 3]]);
      const played = held(part === 3 ? 'X...x...X.......' : line);
      played.forEach(([s, l, ch], i) => {
        const p = part === 3 ? tones[[2, 1, 0][i]] : tones[Math.min(4, steps[i] + (part === 2 ? 1 : 0))];
        if (c.energy < 0.3 && ch === 'x') return;
        c.add(s, l, p, (ch === 'X' ? 92 : 78) + part * 3);
        if (c.energy > 0.8) c.add(s, l, p + 12, 70);
        if (c.energy > 0.65 && l >= 4 && i < played.length - 1) c.replace(s + l - 1, 1, c.scaleTone(p + 2), 74);
      });
    } },
    bounce: { family: 'strings', name: 'Bouncing chords', write(c) {
      const line = c.energy < 0.3 ? 'X...X...X...X...' : choose(c, 'X.X.xX.X.X.xX.x.', 'X..X..X.X..X..X.', 'X.x.x.X.x.x.X.x.');
      for (const [s, l] of held(line)) { const long = Math.min(l, 2) * 0.8; c.chord(s, long, s % 4 ? 84 : 102); c.low(s, long, s % 4 ? 80 : 98); if (c.energy > 0.65) c.add(s, long, c.keys[0] + 12, 82); }
    } },
    ostinato: { family: 'strings', name: 'Driving ostinato', write(c) {
      const [a, b, d] = c.keys, size = c.energy < 0.3 ? 2 : 1, order = choose(c, [d, a, b, a, d, a, b, a], [a, a, d, a, a, b, a, d], [a, b, d, b, a, b, d, b], [d, d, a, d, d, b, d, a]);
      for (let i = 0; i * size < c.steps; i++) { const s = i * size; c.add(s, size * 0.8, order[i % 8], s % 4 ? 74 : 104); if (c.energy > 0.7 && s % 4 === 0) c.add(s, 0.8, order[i % 8] + 12, 86); }
      if (c.energy > 0.4) for (let s = 0; s < c.steps; s += 2) c.low(s, 1.4, s % 8 ? 78 : 104);
    } },
    // High octaves on the offbeats and a scale that runs up into the next chord.
    discoRuns: { family: 'strings', name: 'Disco runs', write(c) {
      const top = c.keys[2] + 12, run = c.bar % 2 && c.energy > 0.3;
      const line = choose(c, 'X.....X...X.....', 'X..X......X..X..', '..X...X...X.....');
      for (const [s, l] of held(line)) if (!run || s < 8) { const long = Math.min(l, run ? 8 - s : 5) * 0.9; c.add(s, long, top, 96); c.add(s, long, top - 12, 86); }
      if (!run) return;
      let p = c.scaleTone(top - 12);
      for (let s = 8; s < c.steps; s++) { c.add(s, 1, p, 76 + (s - 8) * 4); if (c.energy > 0.6) c.add(s, 1, p + 12, 68 + (s - 8) * 4); let up = p + 1; while (c.scaleTone(up) === p) up++; p = up; }
    } },
    fiddle: { family: 'strings', name: 'Fiddle tune', write(c) {
      const [a, b, d] = c.keys.map((p) => (c.keys[0] < 62 ? p + 12 : p)), rng = random(c.seed * 13 + (c.bar % 4 === 2 ? 0 : c.bar)), tones = [a, b, d, a + 12], up = choose(c, [0, 1, 2, 1], [2, 1, 0, 1], [0, 2, 1, 2]);
      const size = c.energy < 0.35 ? 2 : 1;
      for (let s = 0; s < c.steps; s += size) {
        const beat = Math.floor(s / 4), on = s % 4 === 0, tone = tones[up[beat % 4]], p = on ? tone : s % 2 ? c.scaleTone(tone + (rng() > 0.5 ? 2 : -1)) : tones[Math.floor(rng() * 4)];
        if (s % 4 === 1 && rng() > c.energy + 0.25) continue;
        c.add(s, size * 0.95, p, on ? 104 : s % 2 ? 72 : 84);
        if (on && c.energy > 0.55) c.add(s, 1.6, tone === a ? d - 12 : a, 80);
      }
    } },
    tiptoe: { family: 'strings', name: 'Tiptoe plucks', write(c) {
      const [a, b, d] = c.keys.map((p) => p + 12), [line, tones] = choose(c, ['x.x...x.x.x.....', [d, b, a, b, d]], ['x...x.x...x.x...', [a, b, d, b, a + 12]], ['x.x.x...x.x.x...', [a, b, d, d, b, a]]);
      for (const s of [0, 8]) c.low(s, 2, 96, s ? 7 : 0);
      if (c.energy > 0.35) for (const s of [4, 12]) c.chord(s, 1.5, 74);
      hits(line).forEach(([s], i) => { if (c.energy > 0.25 || i % 2 === 0) c.add(s, 1.5, tones[i], s % 8 ? 84 : 98); });
      if (c.energy > 0.7) c.add(14, 1.5, c.scaleTone(d + 2), 78);
    } },
    // The top voice climbs one step with every bar.
    tension: { family: 'strings', name: 'Rising tension', write(c) {
      const force = 66 + (c.bar % 4) * 12;
      let top = c.scaleTone(c.keys[0] + 12);
      for (let i = 0; i < c.bar % 4; i++) { let up = top + 1; while (c.scaleTone(up) === top) up++; top = up; }
      c.low(0, 16, force); c.add(0, 16, c.lowRoot + 12, force - 6); c.add(0, 16, top, force);
      if (c.energy > 0.4) c.add(8, 8, top + 12, force);
      if (c.energy > 0.65) c.low(0, 16, force - 8, c.tones[2]);
    } },
    celloWaves: { family: 'strings', name: 'Cello waves', write(c) {
      const [, third, fifth] = c.tones, root = c.lowRoot, size = c.energy < 0.35 ? 2 : 1, order = choose(c, [0, fifth, 12 + third, 12, 12 + third, fifth, 12 + third, fifth], [0, fifth, 12, 12 + third, 12 + fifth, 12 + third, 12, fifth], [0, 12, fifth, 12, 12 + third, 12, fifth, 12]);
      for (let i = 0; i * size < c.steps; i++) c.add(i * size, i % 8 ? size : size * 2, root + order[i % 8], i % 8 ? 74 : 98);
    } },

    // Bass
    roots: { family: 'bass', name: 'Long root notes', write(c) { c.add(0, c.energy > 0.5 ? 10 : 15.5, c.bass, 98); if (c.energy > 0.5) c.add(choose(c, 10, 12, 14), choose(c, 6, 4, 2) - 0.3, c.bass + choose(c, 0, 7, 0), 86); } },
    eighths: { family: 'bass', name: 'Driving eighths', write(c) {
      for (let s = 0; s < c.steps; s += c.energy < 0.3 ? 4 : 2) c.add(s, c.energy < 0.3 ? 3.7 : 1.8, c.bass, s % 4 ? 92 : 106);
      if (c.energy > 0.6) c.replace(14, 1.8, c.approach(), 98);
    } },
    pocket: { family: 'bass', name: 'Rock pocket', write(c) {
      const all = hits(choose(c, 'X..x..x.X.......', 'X.....x.X..x....', 'X..x....X.x...x.', 'X.x...x.X...x...'));
      all.forEach(([s, ch], i) => c.add(s, Math.min(6, (all[i + 1]?.[0] ?? 16) - s - 0.3), c.bass + (s > 11 ? choose(c, 7, 0, 10) : 0), LOUD[ch]));
      if (c.energy > 0.55) c.add(15, 0.9, c.approach(), 90);
    } },
    walking: { family: 'bass', name: 'Walking bass', write(c) {
      const [, third, fifth] = c.tones, line = choose(c, [0, third, fifth], [0, fifth, third], [0, 2, third], [12, fifth, third]);
      for (let i = 0; i * 4 < c.steps; i++) c.add(i * 4, 3.7, (i + 1) * 4 >= c.steps ? c.approach() : c.bass + (line[i] ?? fifth), i % 2 ? 100 : 92);
      if (c.energy > 0.65) c.swung(3, c.bass, 72);
    } },
    disco: { family: 'bass', name: 'Disco octaves', write(c) {
      for (let s = 0; s < c.steps; s += 4) { c.add(s, 1.6, c.bass, 104); c.add(s + 2, 1.6, c.bass + 12, 96); if (c.energy > 0.6) c.add(s + 3, 0.8, c.bass + 12, 74); }
    } },
    funkBass: { family: 'bass', name: 'Funk syncopation', write(c) {
      const seventh = c.minor || c.tones.includes(10) ? 10 : 9;
      for (const [s, ch] of hits(choose(c, 'X..xo.x..oX..x.x', 'X.o..xo.x..X.ox.', 'Xo.x..Xo..x.xo.x'))) {
        if (ch === 'o') { if (c.energy > 0.4) c.add(s, 0.5, c.bass, 70, true); continue; }
        c.add(s, 1.3, c.bass + (s === 0 ? 0 : choose(c, [0, 12, seventh, 7], [12, 0, 7, seventh], [0, 7, 12, 12])[s % 4]), LOUD[ch] + 6);
      }
    } },
    bachataBass: { family: 'bass', name: 'Bachata bass', write(c) {
      c.add(0, 6, c.bass, 106); c.add(8, 3.6, c.bass + choose(c, 7, c.tones[1], 7), 94); c.add(12, c.energy > 0.6 ? 1.8 : 3.6, c.bass + choose(c, 12, 7, 7), 100);
      if (c.energy > 0.6) c.add(14, 1.8, c.approach(), 90);
      if (c.energy > 0.8) c.add(6, 1.8, c.bass, 82);
    } },
    reggaeBass: { family: 'bass', name: 'Reggae bass', write(c) {
      for (const [s, l, d] of choose(c, [[0, 3, 0], [6, 2, 0], [8, 3, 7], [12, 3, c.tones[1]]], [[2, 2, 0], [4, 3, 0], [8, 2, 7], [10, 2, c.tones[1]], [12, 3, 0]], [[0, 5, 0], [6, 1.8, 7], [8, 5, 0]])) c.add(s, l, c.bass + d, 102);
      if (c.energy > 0.6) c.add(15, 0.9, c.bass, 84);
    } },
    pulse: { family: 'bass', name: 'Synth pulse', write(c) {
      const size = c.energy > 0.5 ? 1 : 2;
      for (let i = 0; i * size < c.steps; i++) c.add(i * size, size * 0.7, c.bass + (choose(c, [0, 0, 12, 0], [0, 0, 0, 0], [0, 12, 0, 12])[i % 4]), i * size % 4 ? 84 : 106);
    } },
    bluesBass: { family: 'bass', name: 'Blues shuffle bass', write(c) {
      const third = c.minor ? 3 : 4, line = choose(c, [0, 0, third, third, 7, 7, 9, 9], [0, 0, third, third, 7, 9, 10, 9], [0, 0, 7, 7, 9, 9, 7, 7]);
      for (let i = 0; i < c.steps / 2; i++) c.swung(i, c.bass + line[i % 8], i % 2 ? 84 : 104);
    } },
    trapBass: { family: 'bass', name: 'Trap bass', write(c) {
      const line = c.energy < 0.35 ? 'X.........x.....' : choose(c, 'X.....x...X.....', 'X..x......X..x..', 'X......xX...x...', 'X.....X..x..x.x.');
      held(line).forEach(([s, l, ch], i, all) => c.add(s, l - 0.4, c.bass + (c.energy > 0.6 && c.bar % 2 && i === all.length - 1 ? 12 : 0), LOUD[ch]));
    } },
    rolling: { family: 'bass', name: 'Rolling bass', write(c) {
      const [, third, fifth] = c.tones, all = held(c.energy < 0.35 ? 'X.........x.....' : choose(c, 'X.....x.x.X.....', 'X..x..X.....x.x.', 'X.........X.xx..'));
      all.forEach(([s, l, ch], i) => c.add(s, l - (c.energy > 0.7 && s + l > 15 ? 1.2 : 0.2), c.bass + (i && i === all.length - 1 ? choose(c, fifth, third, 12) : 0), LOUD[ch]));
      if (c.energy > 0.7) c.add(15, 0.9, c.approach(), 88);
    } },
    offbeatBass: { family: 'bass', name: 'Offbeat bass', write(c) {
      const busy = c.energy > 0.45, line = choose(c, [0, 0, 0], [0, 0, 12], [0, 12, 0]);
      for (let s = 0; s < c.steps; s += 4) for (const [i, by] of (busy ? [1, 2, 3] : [2]).entries()) c.add(s + by, busy ? 0.8 : 1.6, c.bass + (busy ? line[i] : 0), by === 2 ? 110 : 90);
    } },

    growls: { family: 'bass', name: 'Growling half-time', write(c) {
      const [line, up] = choose(c, ['X.....x.X...x...', [0, 0, 0, 12]], ['X...x...X..x..x.', [0, 0, 0, 3, 0]], ['X.x...X...X.x...', [0, 12, 0, 0, 12]]);
      held(line).forEach(([s, l, ch], i) => { if (ch === 'X' || c.energy > 0.35) c.add(s, l * 0.92, c.bass + (up[i] === 3 && !c.minor ? 4 : up[i]), LOUD[ch] + 4); });
      if (c.energy > 0.7) c.replace(15, 0.9, c.approach(), 96);
    } },

    // Synth
    // Root notes in a driving rhythm, with a turn at the end of every second bar.
    bigRoom: { family: 'synth', name: 'Big room riff', write(c) {
      const line = c.energy < 0.35 ? 'X..x..x.X..x..x.' : choose(c, 'X.xX.xX.xX.xX.x.', 'X..X..X.X..X.xx.', 'X.x.X.xxX.x.X.xx'), root = c.riffRoot + 12, turn = c.bar % 2 ? [c.tones[1], c.tones[2]] : [0, c.tones[1]];
      hits(line).forEach(([s, ch]) => { const p = root + (s >= 14 ? turn[1] : s >= 12 ? turn[0] : 0); c.add(s, 0.85, p, LOUD[ch]); if (c.energy > 0.55) c.add(s, 0.85, p - 12, LOUD[ch] - 8); });
    } },
    rave: { family: 'synth', name: 'Rave stabs', write(c) {
      const line = choose(c, 'X..X..X...X.X...', 'X.X..X..X.X..X..', 'X...X.X..X..X...');
      for (const [s, l] of held(line)) if (c.energy > 0.3 || s % 4 === 0) { const long = Math.min(l, 3) * 0.75; c.chord(s, long, s % 8 ? 94 : 106); if (c.energy > 0.6) c.low(s, long, 90, 12); }
    } },
    acidLine: { family: 'synth', name: 'Acid line', write(c) {
      const rng = random(c.seed * 17 + (c.bar % 2)), root = c.riffRoot, steps = [0, 0, 12, 0, c.tones[1], 0, 12, c.tones[2], 0, 10];
      for (let s = 0; s < c.steps; s++) {
        const rest = s && rng() > 0.45 + c.energy * 0.5, pick = steps[Math.floor(rng() * steps.length)], loud = s % 4 === 0 || rng() > 0.7, slide = rng() > 0.75;
        if (!rest) c.add(s, slide ? 1.3 : 0.6, s ? c.scaleTone(root + pick) : root, loud ? 118 : 74);
      }
    } },
    stadium: { family: 'synth', name: 'Stadium chords', write(c) {
      const line = choose(c, 'X.....X...X..X..', 'X..X....X..X..X.', 'X...X..X..X.....');
      for (const [s, l] of held(line)) if (c.energy > 0.3 || s % 8 === 0) c.chord(s, Math.min(l * 0.8, 3), s % 8 ? 92 : 106);
      c.low(0, 15.5, 88); if (c.energy > 0.6) c.low(8, 7.5, 80, 12);
    } },
    anthem: { family: 'synth', name: 'Anthem chords', write(c) {
      const line = c.energy < 0.3 ? 'X.......X.......' : choose(c, 'X..X..X...X..X..', 'X..X..X.X..X..X.', 'X.....X..X..X...', 'X...X..X..X...X.');
      for (const [s, l] of held(line)) { c.chord(s, l * 0.9, s % 8 ? 90 : 102); c.low(s, l * 0.9, 84, 12); if (c.energy > 0.65) c.add(s, l * 0.9, c.keys[0] + 12, 84); }
    } },
    gate: { family: 'synth', name: 'Chopped chords', write(c) {
      const line = choose(c, 'X.xxX.xxX.xxX.xx', 'X.xX.xX.X.xX.xX.', 'XxX.xxX.XxX.xxXx');
      for (const [s, ch] of hits(line)) if (ch === 'X' || c.energy > 0.35) { c.chord(s, 0.7, LOUD[ch] - 8); if (c.energy > 0.55) c.low(s, 0.7, LOUD[ch] - 14, 12); }
    } },
    stabs: { family: 'synth', name: 'Offbeat stabs', write(c) {
      for (const s of c.energy < 0.35 ? [2, 10] : [2, 6, 10, 14]) c.chord(s, 0.95, 104);
      if (c.energy > 0.4) for (const s of choose(c, [5, 13], [9, 15], [0, 7])) c.chord(s, 0.8, 80);
    } },
    wide: { family: 'synth', name: 'Wide chords', write(c) {
      c.chord(0, 16, 82); c.low(0, 16, 84);
      if (c.energy > 0.35) c.low(0, 16, 68, 7);
      if (c.energy > 0.4) c.add(choose(c, 8, 4, 6), 16, c.keys[choose(c, 1, 2, 0)] + 12, 70);
    } },
    tranceArp: { family: 'synth', name: 'Trance arpeggio', write(c) {
      const [a, b, d] = c.keys, tones = [a, b, d, a + 12, b + 12, d + 12], size = c.energy < 0.35 ? 2 : 1;
      const order = choose(c, [0, 3, 2, 3, 1, 3, 2, 4], [5, 3, 2, 4, 3, 1, 3, 2], [0, 2, 3, 2, 4, 2, 3, 5], [3, 0, 4, 0, 5, 0, 4, 2]);
      for (let i = 0; i * size < c.steps; i++) c.add(i * size, size * 0.8, tones[order[i % 8]], i * size % 4 ? 80 : 104);
    } },
    retroArp: { family: 'synth', name: 'Retro arpeggio', write(c) {
      const [, third, fifth] = c.tones, root = c.riffRoot + 12, size = c.energy < 0.4 ? 2 : 1;
      const order = choose(c, [0, fifth, 12, fifth, 12 + third, 12, fifth, 12], [0, 12, fifth, 12, 0, 12, 12 + third, 12], [0, third, fifth, 12, 12 + third, 12, fifth, third]);
      for (let i = 0; i * size < c.steps; i++) c.add(i * size, size * 0.85, root + order[i % 8], i * size % 4 ? 82 : 102);
      if (c.energy > 0.75) for (let s = 0; s < c.steps; s += 8) c.add(s, 2, root + 24, 76);
    } },
    // One short figure repeated over every chord, with a calmer end in each fourth bar, so it stays in the ear.
    lead: { family: 'synth', name: 'Catchy lead', write(c) {
      const [a, b, d] = c.keys.map((p) => p + 12), tones = [a, b, d, a + 12, b + 12], last = c.bar % 4 === 3;
      const [line, steps] = choose(c, ['X..x..x.X...x.x.', [2, 1, 2, 3, 2, 1]], ['X...x.x.X..x..x.', [2, 2, 3, 1, 2, 0]], ['X.x.X..x..x.X...', [0, 1, 2, 3, 2, 1]], ['X.....x.x.x.X...', [3, 2, 1, 2, 0]]);
      held(last ? `${line.slice(0, 8)}X.......` : line).forEach(([s, l, ch], i, all) => {
        if (c.energy < 0.35 && ch === 'x' && s % 4) return;
        c.add(s, l * 0.92, last && i === all.length - 1 ? tones[choose(c, 0, 2, 1)] : tones[steps[i]], LOUD[ch] - 6);
        if (c.energy > 0.6 && l > 2) c.replace(s + l - 1, 0.9, c.scaleTone(tones[steps[i]] + 2), 78);
      });
    } },
    hook: { family: 'synth', name: 'Bouncy hook', write(c) {
      const [a, b, d] = c.keys.map((p) => p + 12), [line, tones] = choose(c, ['X..x..x.X..x..x.', [d, b, a, d, b, a + 12]], ['x.xX..x.x.xX..x.', [a, b, d, b, a, b, d, a + 12]], ['X..X..X..X..X.x.', [a, d, b, d, a + 12, d]]);
      hits(line).forEach(([s, ch], i) => { if (c.energy > 0.3 || i % 2 === 0) c.add(s, 1, tones[i], LOUD[ch] - 4); });
      if (c.energy > 0.55) for (const s of [0, 8]) c.chord(s, 2.5, 78);
      if (c.energy > 0.8) c.add(15, 0.9, d, 76);
    } },
    trap: { family: 'synth', name: 'Dark trap melody', write(c) {
      const [a, b, d] = c.keys.map((p) => p + 12), [line, tones] = choose(c, ['X..x..x...x.x...', [d, a, b, a, d - 12]], ['X.x...x..x....x.', [a, b, d, b, a]], ['X.....X.x.x.....', [b, d, b, a]]);
      const roll = c.energy > 0.6 && c.bar % 2;
      held(line).forEach(([s, l, ch], i) => { if (ch === 'X' || c.energy > 0.3) c.add(s, Math.min(3, l, roll && s < 13 ? 13 - s : 3), tones[i], LOUD[ch] - 4); });
      if (roll) for (const s of [13, 14, 15]) c.replace(s, 1, c.scaleTone(a + (s === 14 ? 2 : 0)), 72);
    } },
    drops: { family: 'synth', name: 'Slow drops', write(c) {
      const rng = random(c.seed * 31 + c.bar), tones = [...c.keys, ...c.keys.map((p) => p + 12)];
      let recent = [];
      for (let s = 0; s < c.steps; s += c.energy > 0.6 ? 2 : 4) {
        if (s && rng() > 0.35 + c.energy * 0.4) continue;
        const free = tones.filter((p) => !recent.includes(p)), p = free[Math.floor(rng() * free.length)];
        recent = [p, ...recent.slice(0, 2)];
        c.add(s, Math.min(8, 16 - s), p, 66 + rng() * 26);
      }
    } },

    // Wind
    // Notes without a gap are played in one breath, so phrases end with a rest.
    longMelody: { family: 'wind', name: 'Long melody', write(c) {
      const high = c.keys.map((p) => (c.keys[0] < 60 ? p + 12 : p)), tones = [...high, high[0] + 12], part = c.bar % 4, turn = choose(c, 0, 1, 2);
      const [line, steps] = part === 3 ? [['X...x...X.......', [2, 1, 0]], ['X.......X.......', [1, 0]], ['X..x..x.X.......', [1, 2, 1, 0]]][turn]
        : part === 1 ? [['X.....x.X.......', [2, 1, 2]], ['..x.x.x.X.......', [0, 1, 2, 3]], ['X...x...X.......', [3, 2, 1]]][turn] : [['X.....x.X...x...', [0, 1, 2, 1]], ['X.......x...x...', [2, 3, 2]], ['X..x..x.X.....x.', [0, 1, 2, 3, 2]]][turn];
      const played = held(line);
      played.forEach(([s, l, ch], i) => {
        if (c.energy < 0.3 && ch === 'x' && s % 4) return;
        const last = i === played.length - 1, long = last ? Math.min(l, part % 2 ? 7 : l) : l, p = tones[steps[i]];
        c.add(s, long, p, (ch === 'X' ? 94 : 82) + (part === 2 ? 6 : 0));
        if (c.energy > 0.6 && long >= 4 && !last) c.replace(s + long - 1, 1, c.scaleTone(p + 2), 80);
        if (c.energy > 0.85) c.add(s, long, i % 2 ? tones[Math.max(0, steps[i] - 1)] : c.keys[0], 66);
      });
    } },
    fanfare: { family: 'wind', name: 'Fanfare', write(c) {
      const [a, b, d] = c.keys, calm = c.energy < 0.35, line = c.bar % 4 === 3 ? 'X.......X.......' : calm ? choose(c, 'X.....x.X.......', 'X...x...X.......') : choose(c, 'X.xxX...X.xxX...', 'X..xX.x.X.......', 'X.x.xxx.X...x...');
      const rise = choose(c, [0, 0, 0, 1, 1, 1, 1, 2], [0, 1, 2, 2, 1, 2], [0, 1, 2, 2, 2, 3, 2]), tones = [a, b, d, a + 12, b + 12];
      held(line).forEach(([s, l, ch], i) => {
        const at = rise[i % rise.length], long = l > 2 ? l * 0.85 : l * 0.7;
        c.add(s, long, tones[at + 1], LOUD[ch]);
        if (c.energy > 0.3) c.add(s, long, tones[at], LOUD[ch] - 8);
        if (c.energy > 0.7) c.add(s, long, c.lowRoot + 12, LOUD[ch] - 10);
      });
    } },
    brassHits: { family: 'wind', name: 'Brass stabs', write(c) {
      const line = c.bar % 4 === 3 && c.energy > 0.35 ? choose(c, 'x.x.x.X.....X...', '..xxX...x.x.X...', 'X..X..X...xxX...') : c.energy < 0.35 ? choose(c, '......X.........', 'X.......X.......', '..........X.X...') : choose(c, 'X..X......X.....', '..x.X.....x.X...', 'X.....x.X.......');
      for (const [s, l, ch] of held(line)) { const long = ch === 'X' ? Math.min(l, 3) * 0.8 : 0.8; c.chord(s, long, LOUD[ch]); if (c.energy > 0.6) c.add(s, long, c.keys[0] + 12, LOUD[ch]); }
    } },
    jazzLine: { family: 'wind', name: 'Swinging line', write(c) {
      const [, third, fifth, seventh = 9] = c.tones, rng = random(c.seed * 7 + c.bar * 53), base = c.keys.find((p) => (p - c.lowRoot) % 12 === 0) ?? c.keys[0], tones = [0, third, fifth, seventh, 12, 12 + third];
      const line = c.bar % 4 === 3 ? choose(c, 'X.xx....', 'xxX.....', 'X..xX...') : c.energy < 0.4 ? choose(c, 'X..x.x..', '.x.xX...', 'X.x..x..') : choose(c, 'X.xxxx.x', '.xxxX.xx', 'xxxx.xX.');
      let at = Math.floor(rng() * 4);
      hits(line).forEach(([i, ch], k, all) => {
        // The note before a strong one leans on it from half a step below.
        if (k) at = Math.max(0, Math.min(5, at + (rng() < 0.55 ? 1 : -1) * (rng() < 0.8 ? 1 : 2)));
        const near = i % 2 === 1 && c.energy > 0.55 && all[k + 1]?.[0] === i + 1, p = base + tones[at];
        c.swung(i, near ? p - 1 : p, ch === 'X' ? 106 : i % 2 ? 78 : 90);
      });
    } },
    flowing: { family: 'wind', name: 'Flowing runs', write(c) {
      const [a, b, d] = c.keys.map((p) => p + 12), rest = c.bar % 4 === 3, order = choose(c, [a, b, d, b, a + 12, d, b, d], [d, b, a, b, d, a + 12, d, b], [a, d, b, d, a + 12, d, b, a]);
      for (let i = 0; i * 2 < c.steps; i++) {
        if (rest && i >= 4) break;
        if (c.energy < 0.35 && i % 2) continue;
        const p = order[i % 8], size = c.energy < 0.35 ? 4 : 2;
        if (c.energy > 0.6 && i % 4 === 3) { c.add(i * 2, 1, p, 80); c.add(i * 2 + 1, 1, c.scaleTone(p + 2), 76); } else c.add(i * 2, size, p, i % 4 ? 80 : 94);
      }
      if (rest) c.add(8, 7, a, 90);
    } },
    reel: { family: 'wind', name: 'Folk dance', write(c) {
      const [a, b, d] = c.keys.map((p) => p + 12), tones = [a, b, d, a + 12, b + 12], part = c.bar % 4, up = choose(c, [2, 1, 0, 1, 2, 3, 2, 1], [0, 2, 1, 2, 3, 2, 1, 0], [3, 2, 1, 2, 0, 1, 2, 1]);
      if (part === 3) { [[0, 2, 1], [2, 2, 2], [4, 2, 1], [6, 2, 2], [8, 6, 0]].forEach(([s, l, at]) => c.add(s, l, tones[at], s % 4 ? 84 : 104)); return; }
      for (let i = 0; i < c.steps / 2; i++) {
        const p = tones[(up[i % 8] + (part === 2 && i > 3 ? 1 : 0)) % 5];
        if (c.energy < 0.35 && i % 2) continue;
        if (c.energy > 0.55 && i % 4 === 1) { c.add(i * 2, 1, p, 82); c.add(i * 2 + 1, 1, c.scaleTone(p + 2), 80); } else c.add(i * 2, c.energy < 0.35 ? 4 : 2, p, i % 4 ? 84 : 106);
      }
    } },
    pipeMarch: { family: 'wind', name: 'Pipe march', write(c) {
      const [a, b, d] = c.keys, tones = [a, b, d, a + 12], part = c.bar % 4;
      const line = part === 3 ? 'X..xX...X.......' : c.energy < 0.35 ? 'X...X...X...X...' : choose(c, 'X..xX..xX...X...', 'X..xX...X..xX...', 'X...X..xX..xX...'), steps = part === 3 ? [2, 1, 0, 0] : choose(c, [0, 1, 2, 1, 3, 2], [2, 1, 2, 3, 2, 1], [3, 2, 1, 2, 1, 0]);
      const all = held(line);
      all.forEach(([s, l, ch], i) => c.add(s, l, tones[steps[i % steps.length]], ch === 'X' ? (s % 8 ? 100 : 112) : 76));
      if (c.energy > 0.65 && part !== 3) c.replace(14, 2, c.scaleTone(b + 2), 86);
    } },
    oompah: { family: 'wind', name: 'Bass, chords and melody', write(c) {
      const [a, b, d] = c.keys, top = [a + 12, b + 12, d + 12], part = c.bar % 4;
      for (const s of [0, 8]) c.low(s, 3, 96, s ? 7 : 0);
      for (const s of c.energy > 0.7 ? [4, 6, 12, 14] : [4, 12]) c.chord(s, 1.6, 70);
      if (c.energy < 0.25) return;
      const line = part === 3 ? 'X...x...X.......' : choose(c, 'X..x..x.X...x...', 'X.x.x.x.X.......', 'X.....x.x.x.X...'), steps = choose(c, [2, 1, 0, 1, 2], [0, 1, 2, 1, 2], [2, 2, 1, 0, 1]);
      held(line).forEach(([s, l, ch], i) => c.add(s, Math.min(l, 6) * 0.92, top[steps[i % 5]], LOUD[ch] - 2));
    } },
    // Two voices in thirds that answer the beat.
    cumbia: { family: 'wind', name: 'Cumbia riff', write(c) {
      const [a, b, d] = c.keys, tones = [a, b, d, a + 12, b + 12], line = c.bar % 2 ? choose(c, 'X.x.X...x.x.....', 'x.xxX.....x.....', 'X..x..X.........') : choose(c, '..x.X.x...x.X.x.', '..xxX...x.xxX...', 'X..x..X...x.X...'), steps = choose(c, [1, 2, 3, 2, 1, 2], [2, 2, 3, 1, 1, 2], [3, 2, 1, 2, 3, 2]);
      held(line).forEach(([s, l, ch], i) => {
        const at = steps[i % 6], long = Math.min(l, 2) * 0.8;
        if (c.energy < 0.3 && ch === 'x') return;
        c.add(s, long, tones[at], LOUD[ch]);
        c.add(s, long, tones[at - 1], LOUD[ch] - 10);
      });
      if (c.energy > 0.6) for (const s of [0, 6, 8, 14]) c.low(s, 1.6, 84, s % 8 ? 7 : 0);
    } },
    harmony: { family: 'wind', name: 'Long chords |wind', write(c) {
      c.chord(0, c.energy > 0.5 ? 11.5 : 15.5, 88);
      if (c.energy > 0.3) c.low(0, 15.5, 90, 12);
      if (c.energy > 0.5) c.chord(12, 3.5, 98);
      if (c.energy > 0.75) c.add(8, 7.5, c.keys[0] + 12, 96);
    } },
  };

  // Ready-made loops. `bpm` is the tempo they feel right at.
  const STARTERS = [
    ['Pop piano', 'piano', 'ballad', 'pop', 0, 4, 92], ['Piano arpeggio', 'piano', 'arpeggio', 'emotional', 7, 4, 84], ['Rock piano', 'piano', 'keysRock', 'classicRock', 9, 4, 124], ['Boogie piano', 'piano', 'boogie', 'blues', 0, 12, 138],
    ['Classical piano', 'piano', 'alberti', 'canon', 2, 8, 96], ['Latin piano', 'piano', 'montuno', 'groove', 9, 4, 100], ['House piano', 'piano', 'house', 'minorPop', 5, 4, 122],
    ['Soul keys', 'epiano', 'soul', 'jazz', 5, 4, 88], ['Eighties ballad keys', 'epiano', 'ballad', 'fifties', 0, 4, 76], ['Reggae organ', 'organ', 'skank', 'three', 7, 4, 76], ['Synth-pop keys', 'brass', 'synthpop', 'minorPop', 9, 4, 118], ['String pad', 'strings', 'pads', 'emotional', 0, 4, 90],
    ['Arena rock guitar', 'crunch', 'power', 'classicRock', 4, 4, 120], ['Heavy metal guitar', 'metal', 'heavy', 'darkRock', 2, 4, 132], ['Metal chugs', 'metal', 'chug', 'darkRock', 4, 4, 140], ['Punk guitar', 'rock', 'punk', 'three', 9, 4, 176], ['Rock riff', 'crunch', 'riff', 'darkRock', 4, 4, 112], ['Blues guitar', 'clean', 'shuffle', 'blues', 9, 12, 112],
    ['Bachata guitar', 'bachata', 'derecho', 'bachataRomantic', 9, 4, 126], ['Bachata rhythm guitar', 'bachata', 'majao', 'bachataClassic', 9, 4, 126], ['Bachata mambo', 'bachata', 'mambo', 'bachataClassic', 9, 4, 130],
    ['Campfire guitar', 'steel', 'strum', 'pop', 7, 4, 104], ['Acoustic pop', 'steel', 'popStrum', 'emotional', 7, 4, 98], ['Folk fingerpicking', 'steel', 'picking', 'fifties', 0, 4, 100], ['Nylon ballad', 'nylon', 'guitarArp', 'minorBallad', 9, 4, 78], ['Retro rock guitar', 'rock', 'power', 'classicRock', 4, 4, 120], ['Funk guitar', 'clean', 'funk', 'groove', 4, 4, 106], ['Reggae guitar', 'clean', 'guitarSkank', 'three', 7, 4, 76],
    ['Film strings', 'orchestra', 'longBows', 'emotional', 0, 4, 84], ['Sad violin', 'violin', 'singing', 'minorBallad', 2, 8, 72], ['Romantic violins', 'violins', 'singing', 'canon', 2, 8, 80], ['Pop strings', 'spiccato', 'bounce', 'pop', 8, 4, 138],
    ['Action strings', 'spiccato', 'ostinato', 'minorPop', 2, 4, 130], ['Hip-hop strings', 'violins', 'bounce', 'darkRock', 0, 4, 90], ['Disco violins', 'violins', 'discoRuns', 'minorPop', 9, 4, 118], ['Folk fiddle', 'violin', 'fiddle', 'three', 2, 4, 112],
    ['Plucked violins', 'pizzicato', 'tiptoe', 'fifties', 7, 4, 112], ['Suspense strings', 'tremolo', 'tension', 'darkRock', 2, 4, 100], ['Cello arpeggio', 'cello', 'celloWaves', 'canon', 7, 8, 72],
    ['Rock bass', 'pick', 'eighths', 'classicRock', 4, 4, 120], ['Pocket bass', 'finger', 'pocket', 'pop', 0, 4, 100], ['Bachata bass', 'finger', 'bachataBass', 'bachataRomantic', 9, 4, 126], ['Walking bass', 'upright', 'walking', 'jazz', 5, 4, 120], ['Disco bass', 'finger', 'disco', 'minorPop', 9, 4, 118],
    ['Slap funk bass', 'slap', 'funkBass', 'groove', 4, 4, 104], ['Reggae bass', 'finger', 'reggaeBass', 'three', 7, 4, 76], ['Retro bass', 'retroPick', 'eighths', 'classicRock', 4, 4, 120], ['Synth bass', 'synth', 'pulse', 'minorPop', 9, 4, 118], ['Blues bass', 'finger', 'bluesBass', 'blues', 9, 12, 112],
    ['Trap 808', 'bass808', 'trapBass', 'darkRock', 0, 4, 140], ['Drum and bass', 'reese', 'rolling', 'minorPop', 5, 4, 174], ['Trance bass', 'synth', 'offbeatBass', 'minorPop', 9, 4, 138],
    ['Heavy saw bass', 'sawBass', 'pulse', 'darkRock', 5, 4, 128], ['Dubstep growl', 'growl', 'growls', 'darkRock', 4, 4, 140], ['House sub', 'subBass', 'disco', 'groove', 5, 4, 124],
    ['Heavy saw chords', 'megaSaw', 'anthem', 'minorPop', 5, 4, 140], ['Big room saw', 'megaSaw', 'bigRoom', 'darkRock', 5, 4, 128], ['Chopped mega saw', 'megaSaw', 'gate', 'minorPop', 7, 4, 132], ['Hardstyle melody', 'hardLead', 'lead', 'minorPop', 5, 4, 150],
    ['Rave hoover', 'hoover', 'rave', 'darkRock', 4, 4, 140], ['Acid line', 'acid', 'acidLine', 'groove', 9, 4, 130], ['Stadium synth', 'polySynth', 'stadium', 'three', 0, 4, 128], ['Sync hook', 'syncLead', 'hook', 'darkRock', 9, 4, 120],
    ['Trance chords', 'supersaw', 'anthem', 'minorPop', 9, 4, 138], ['Chopped trance', 'supersaw', 'gate', 'emotional', 0, 4, 138], ['Trance arpeggio', 'synthPluck', 'tranceArp', 'minorPop', 9, 4, 138], ['Festival lead', 'sawLead', 'lead', 'emotional', 7, 4, 128],
    ['House stabs', 'synthPluck', 'stabs', 'groove', 5, 4, 124], ['Beach house', 'synthPluck', 'hook', 'pop', 7, 4, 106], ['Synthwave arpeggio', 'sawLead', 'retroArp', 'minorPop', 9, 4, 100], ['Video game lead', 'squareLead', 'lead', 'pop', 0, 4, 132],
    ['8-bit arpeggio', 'chip', 'tranceArp', 'pop', 0, 4, 140],
    ['Angel choir', 'choir', 'wide', 'emotional', 9, 4, 80], ['Dark drone', 'darkPad', 'wide', 'darkRock', 2, 4, 90],
    ['Trap bells', 'synthBell', 'trap', 'darkRock', 0, 4, 140], ['Ambient pad', 'warmPad', 'wide', 'emotional', 2, 4, 72], ['Ambient bells', 'synthBell', 'drops', 'emotional', 2, 4, 72],
    ['Wall of saws', 'romanesco', 'anthem', 'minorPop', 9, 4, 128, 'wall'], ['Running lights', 'romanesco', 'wide', 'emotional', 7, 4, 122, 'running'], ['Screaming sync', 'romanesco', 'lead', 'minorPop', 5, 4, 132, 'screamer'],
    ['Wobble bass', 'romanesco', 'growls', 'darkRock', 5, 4, 140, 'wobble'], ['Squelchy bass', 'romanesco', 'acidLine', 'groove', 9, 4, 126, 'squelch'], ['Slow sunrise', 'romanesco', 'wide', 'emotional', 2, 4, 76, 'sunrise'],
    ['Grand ballad', 'kohlrabi', 'ballad', 'emotional', 0, 4, 80, 'grand'], ['Rainy window', 'kohlrabi', 'arpeggio', 'minorBallad', 9, 4, 72, 'felt'], ['Late-night keys', 'kohlrabi', 'soul', 'jazz', 5, 4, 84, 'lofi'],
    ['Sunday organ', 'kohlrabi', 'soul', 'pop', 7, 4, 92, 'gospel'], ['Glass sky', 'kohlrabi', 'pads', 'emotional', 2, 4, 76, 'glass'], ['Piano in the clouds', 'kohlrabi', 'pads', 'canon', 7, 8, 70, 'dream'],
    ['Stadium riff', 'jalapeno', 'power', 'classicRock', 4, 4, 124, 'arena'], ['Thrash attack', 'jalapeno', 'chug', 'darkRock', 4, 4, 168, 'thrash'], ['Low and heavy', 'jalapeno', 'heavy', 'darkRock', 2, 4, 110, 'tight'],
    ['Skate punk', 'jalapeno', 'punk', 'pop', 9, 4, 184, 'punk'], ['Fuzzy riff', 'jalapeno', 'riff', 'darkRock', 4, 4, 100, 'sixties'], ['Midnight solo', 'jalapeno', 'solo', 'minorPop', 9, 8, 96, 'singing'],
    ['Slow blues solo', 'jalapeno', 'solo', 'blues', 9, 12, 76, 'bluesSolo'], ['Disco scratch', 'jalapeno', 'funk', 'groove', 4, 4, 112, 'funk'], ['Echo garden', 'jalapeno', 'guitarArp', 'emotional', 2, 4, 92, 'floating'],
    ['Beach surf', 'jalapeno', 'guitarArp', 'minorPop', 4, 4, 150, 'surf'], ['Twelve-string road', 'jalapeno', 'popStrum', 'pop', 7, 4, 104, 'twelve'], ['Latin night', 'jalapeno', 'mambo', 'bachataClassic', 9, 4, 126, 'latin'],
    ['Lonely trumpet', 'zucchini', 'longMelody', 'minorBallad', 9, 8, 76, 'ballad'], ['Smoky club', 'zucchini', 'jazzLine', 'jazz', 5, 4, 116, 'coolJazz'], ['Victory parade', 'zucchini', 'fanfare', 'classicRock', 10, 4, 112, 'section'],
    ['Soul horns', 'zucchini', 'brassHits', 'groove', 9, 4, 108, 'section'], ['Fiesta trumpets', 'zucchini', 'fanfare', 'three', 7, 4, 132, 'twoTrumpets'], ['Morning flute', 'zucchini', 'flowing', 'canon', 2, 8, 84, 'flute'],
    ['Mountain wind', 'zucchini', 'longMelody', 'minorPop', 4, 8, 88, 'pan'], ['Harbour dance', 'zucchini', 'reel', 'three', 2, 4, 108, 'whistle'], ['Highland march', 'zucchini', 'pipeMarch', 'classicRock', 9, 4, 92, 'highland'],
    ['Street café', 'zucchini', 'oompah', 'minorBallad', 9, 8, 104, 'musette'], ['Cumbia night', 'zucchini', 'cumbia', 'bachataRomantic', 9, 4, 96, 'fullAccordion'], ['Midnight saxophone', 'zucchini', 'longMelody', 'emotional', 0, 8, 80, 'sax'],
    ['Dusty road', 'zucchini', 'jazzLine', 'blues', 4, 12, 92, 'bluesHarp'], ['Hero theme', 'zucchini', 'harmony', 'darkRock', 2, 4, 84, 'film'],
  ].map(([name, instrument, style, progression, key, bars, bpm, preset]) => ({ name, instrument, style, progression, key, bars, bpm, ...(preset && { preset }) }));
  const EMPTY = ['piano', 'steel', 'violin', 'finger', 'sawLead', ...Object.keys(MAKERS)].map((instrument) => ({ name: INSTRUMENTS[instrument].name, instrument, style: 'own', progression: 'pop', key: 0, bars: 4 }));
  // Romanesco can be a bass as well.
  const styleFits = (style, instrument) => [null, INSTRUMENTS[instrument].family, ...(instrument === 'romanesco' ? ['bass'] : [])].includes(STYLES[style].family);
  const FIRST_STYLE = { keys: ['piano', 'ballad'], guitar: ['steel', 'strum'], strings: ['violins', 'longBows'], bass: ['finger', 'pocket'], synth: ['sawLead', 'anthem'], wind: ['zucchini', 'longMelody'] };

  const BASE_TONE = { brightness: 0.5, ring: 0.5, drive: 0, chorus: 0, space: 0.2 };
  const TONES = {
    piano: { space: 0.25 }, epiano: { chorus: 0.5, space: 0.3 }, organ: { chorus: 0.6, drive: 0.25 }, strings: { chorus: 0.3, space: 0.45 }, brass: { chorus: 0.3, space: 0.3 },
    steel: { space: 0.2 }, nylon: { space: 0.3 }, bachata: { chorus: 0.35, space: 0.3 }, clean: { chorus: 0.3, drive: 0.2 }, rock: { drive: 0.5, space: 0.15 }, crunch: { drive: 0.5, space: 0.15 }, metal: { drive: 0.5, space: 0.08 }, retroClean: { chorus: 0.3, drive: 0.2 },
    violin: { space: 0.4 }, violins: { space: 0.45 }, orchestra: { space: 0.5 }, spiccato: { space: 0.4 }, pizzicato: { space: 0.4 }, tremolo: { space: 0.5 }, cello: { space: 0.4 },
    finger: { drive: 0.2, space: 0 }, pick: { drive: 0.35, space: 0 }, slap: { drive: 0.2, space: 0.05 }, upright: { space: 0.12 }, retroFinger: { drive: 0.2, space: 0 }, retroPick: { drive: 0.35, space: 0 }, retroSlap: { drive: 0.2, space: 0.05 }, synth: { drive: 0.3, space: 0 },
    bass808: { drive: 0.3, space: 0 }, reese: { drive: 0.35, space: 0.05 }, sawBass: { drive: 0.4, space: 0.05 }, growl: { drive: 0.4, space: 0.05 }, subBass: { space: 0 },
    megaSaw: { drive: 0.25, chorus: 0.2, space: 0.35 }, hoover: { drive: 0.2, chorus: 0.5, space: 0.3 }, hardLead: { drive: 0.35, chorus: 0.2, space: 0.3 }, acid: { drive: 0.4, space: 0.2 }, syncLead: { drive: 0.2, chorus: 0.25, space: 0.3 },
    chip: { space: 0.05 }, polySynth: { chorus: 0.4, space: 0.3 }, choir: { chorus: 0.35, space: 0.6 }, darkPad: { chorus: 0.4, space: 0.5 },
    sawLead: { chorus: 0.25, space: 0.3 }, squareLead: { chorus: 0.2, space: 0.25 }, supersaw: { chorus: 0.2, space: 0.35 }, warmPad: { chorus: 0.45, space: 0.5 }, synthPluck: { chorus: 0.15, space: 0.35 }, synthBell: { chorus: 0.2, space: 0.45 }, romanesco: { space: 0.25 }, jalapeno: { space: 0.12 },
  };
  // Every guitar has an amplifier, whose knobs stand in the middle at first. Its Gain is `drive`.
  const AMPS = { none: 'No amp', clean: 'Clean amp', crunch: 'Crunch amp', lead: 'High-gain amp', mega: 'Mega crunch amp', punk: 'Punk amp' };
  const AMP_OF = { clean: 'clean', crunch: 'crunch', metal: 'lead', rock: 'punk' }, AMP_KNOBS = { bass: 0.5, middle: 0.5, treble: 0.5, presence: 0.5 };
  // Jalapeño has its amplifier among its own settings.
  const hasAmp = (instrument) => INSTRUMENTS[instrument]?.family === 'guitar' && !hasSynth(instrument);
  const ampOf = (instrument) => (hasAmp(instrument) ? { amp: AMP_OF[instrument] ?? 'none', ...AMP_KNOBS } : {});
  const hasSynth = (instrument) => Object.hasOwn(MAKERS, instrument);
  const toneOf = (instrument, preset = Object.keys(MAKERS[instrument]?.PRESETS ?? {})[0]) => ({ ...BASE_TONE, ...TONES[instrument], ...ampOf(instrument), ...(hasSynth(instrument) && { synth: MAKERS[instrument].settingsOf(preset) }) });
  // Compares by key, because upgraded and copied tones can have another order.
  const isObject = (x) => typeof x === 'object' && x !== null;
  const sameTone = (a, b) => a === b || (isObject(a) && isObject(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => Object.hasOwn(b, k) && sameTone(a[k], b[k])));
  // The note of the A key.
  const typedFrom = ({ instrument, octave }) => RANGES[INSTRUMENTS[instrument].family].typed + octave * 12;
  // Where an instrument stands in the list of loops: those with an adjustable sound have a place of their own.
  const chipOf = (instrument) => (hasSynth(instrument) ? instrument : INSTRUMENTS[instrument].family);
  // The kinds of instruments that also come ready-made. Wind instruments only exist as a generator.
  const READY_FAMILIES = Object.keys(FAMILIES).filter((id) => Object.keys(INSTRUMENTS).some((x) => chipOf(x) === id));
  // The notes that are heard: of Romanesco, those its arpeggiator makes of the written ones.
  const heardNotes = (instrument, tone, notes, ticks) => (MAKERS[instrument]?.arpeggiate ? MAKERS[instrument].arpeggiate(notes, tone.synth, ticks) : notes);

  function writer(loop, barTicks, bar, from, previousKeys, notes) {
    const chord = parse(loop.chords[bar]), next = parse(loop.chords[(bar + 1) % loop.bars]), steps = Math.min(16, barTicks / STEP - from), start = bar * barTicks + from * STEP, room = barTicks - from * STEP, shift = loop.octave * 12;
    const root = (loop.key + chord.offset) % 12, tones = chord.tones, voicing = { root, tones };
    const scale = (loop.mode === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((x) => (x + loop.key) % 12);
    const put = (tick, length, pitch, velocity, more) => {
      const t = Math.round(tick), end = Math.min(room, Math.round(tick + length)), p = pitch + shift;
      if (t < 0 || t >= room || p < 21 || p > 108) return;
      notes.push({ t: start + t, l: Math.max(6, end - t), p, v: Math.max(1, Math.min(127, Math.round(velocity))), ...more });
    };
    const c = {
      bar, steps, tones, energy: loop.energy, seed: loop.seed, idea: random(loop.seed)(), minor: tones[1] === 3,
      keys: voiceKeys(voicing, previousKeys), lowRoot: above(root, 36), bass: above(root, 28), riffRoot: above(root, 40),
      get guitar() { return voiceGuitar(voicing); },
      scaleTone(p) { while (!scale.includes(p % 12)) p--; return p; },
      add: (s, l, p, v, mute) => put(s * STEP, l * STEP, p, v, mute ? { m: 1 } : undefined),
      replace(s, l, p, v) { for (let i = notes.length - 1; i >= 0; i--) if (notes[i].t === start + s * STEP) notes.splice(i, 1); c.add(s, l, p, v); },
      // Eighth notes with a triplet feel.
      swung: (i, p, v) => put(Math.floor(i / 2) * BEAT + (i % 2) * 64, i % 2 ? 30 : 60, p, v),
      chord: (s, l, v) => c.keys.forEach((p, i) => c.add(s, l, p, v - (i < c.keys.length - 1 ? 6 : 0))),
      low: (s, l, v, up = 0) => c.add(s, l, c.lowRoot + up, v),
      octave(s, l, v) { c.add(s, l, c.lowRoot - 12, v); c.add(s, l, c.lowRoot, v - 8); },
      power: (s, l, v, mute, from = c.riffRoot) => POWER.forEach((x, i) => put(s * STEP, l * STEP, from + x, v - i * 5, { ...(mute && { m: 1 }), ...(i && { d: i * 3 }) })),
      strum(s, l, v, up, strings = 6, mute) {
        const g = c.guitar.slice(-strings);
        (up ? g.slice(-4).reverse() : g).forEach((p, i) => put(s * STEP, l * STEP, p, v - i * 2, { d: i * (up ? 6 : 9), ...(mute && { m: 1 }) }));
      },
      strums(line, strings = 6, tight = 1) {
        const all = hits(line);
        all.forEach(([s, ch], i) => c.strum(s, Math.min(8, ((all[i + 1]?.[0] ?? 16) - s) * tight), ch === 'm' ? 60 : ch === 'U' ? 78 : s % 8 ? 90 : 102, ch === 'U', strings, ch === 'm'));
      },
      // A note next to the coming root, so the line leads into the next chord.
      approach() { const target = above((loop.key + next.offset) % 12, 28), from = c.bass; return target === from ? from + 7 : target + (target > from ? -1 : 1) < 28 ? target + 11 : target + (target > from ? -1 : 1); },
    };
    return c;
  }

  // Writes all notes of a loop from its settings. The same settings always give the same notes.
  function generate(loop, barTicks) {
    const notes = [];
    let keys = null;
    for (let bar = 0; bar < loop.bars; bar++) {
      // Styles are written for bars of 16 steps. Longer bars start the figure again.
      for (let from = 0; from < barTicks / STEP; from += 16) {
        const c = writer(loop, barTicks, bar, from, keys, notes);
        STYLES[loop.style].write(c);
        keys = c.keys;
      }
    }
    return notes.sort((a, b) => a.t - b.t || a.p - b.p);
  }

  const fitChords = (chords, bars) => Array.from({ length: bars }, (_, i) => chords[i % chords.length]);

  function validLoop(l, within) {
    return typeof l.name === 'string' && Object.hasOwn(INSTRUMENTS, l.instrument) && Object.hasOwn(STYLES, l.style) && styleFits(l.style, l.instrument)
      && Number.isInteger(l.key) && within(l.key, 0, 11) && Object.hasOwn(CHOICES, l.mode) && (l.progression === null || Object.hasOwn(PROGRESSIONS, l.progression))
      && [1, 2, 4, 8, 12].includes(l.bars) && Array.isArray(l.chords) && l.chords.length === l.bars && l.chords.every((x) => [...CHOICES.major, ...CHOICES.minor].includes(x) || Object.values(PROGRESSIONS).some((p) => p.chords.includes(x)))
      && within(l.energy, 0, 1) && Number.isInteger(l.octave) && within(l.octave, -2, 2) && Number.isInteger(l.seed) && typeof l.edited === 'boolean'
      && within(l.pan, -1, 1) && within(l.volume, 0, 1.5) && Number.isInteger(l.mixer) && within(l.mixer, 1, 99)
      && (l.sound === undefined || typeof l.sound === 'string') && typeof l.along === 'boolean' && l.tone && Object.keys(BASE_TONE).every((k) => within(l.tone[k], 0, 1))
      && (!hasAmp(l.instrument) || (Object.hasOwn(AMPS, l.tone.amp) && Object.keys(AMP_KNOBS).every((k) => within(l.tone[k], 0, 1))))
      && (!hasSynth(l.instrument) || MAKERS[l.instrument].valid(l.tone.synth))
      && Array.isArray(l.notes) && l.notes.length <= 5000 && l.notes.every((n) => within(n.t, 0, 1e5) && within(n.l, 1, 1e5) && Number.isInteger(n.p) && within(n.p, 12, 120) && within(n.v, 1, 127) && (n.d === undefined || within(n.d, 0, 200)));
  }

  const api = { KEYS, INSTRUMENTS, FAMILIES, READY_FAMILIES, RANGES, PROGRESSIONS, CHOICES, STYLES, STARTERS, EMPTY, styleFits, FIRST_STYLE, toneOf, sameTone, chipOf, typedFrom, AMPS, ampOf, hasAmp, hasSynth, MAKERS, heardNotes, parse, chordName, generate, fitChords, validLoop, random };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DrumMelody = api;
})(typeof self !== 'undefined' ? self : globalThis);
