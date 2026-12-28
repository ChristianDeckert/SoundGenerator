(function (root) {
  'use strict';

  // The first song is the one a new visitor starts with. js/demo.js builds the projects.
  // drums: rows with their mixer settings. beats: like the starter beats in js/project.js.
  // notes: per bar as [step, length in steps, pitch, velocity]. tracks: name and volume.
  // form: `parts` as [track, beat or loop, bar, bars, block settings], played at each bar in `at`. Fades are in bars.
  const FILL = { name: 'Drum fill', bars: 1 };
  const LAST = { name: 'Last hit', bars: 1 };
  const twice = (line) => line.repeat(2), four = (line) => line.repeat(4);

  const neon = {
    name: 'Neon skyline', genre: 'Synth-pop rock', bpm: 118, key: 9, mode: 'minor', sound: '80s',
    drums: { kick: null, snare: { reverb: 0.3 }, hatClosed: null, hatOpen: null, tomHigh: { reverb: 0.25 }, tomMid: { reverb: 0.25 }, tomFloor: { reverb: 0.25 }, crash: null, handClap: { reverb: 0.25 }, tambourine: null },
    beats: {
      verse: { name: 'Verse beat', bars: 2, rows: {
        kick: 'X.......X.x.....X.....x.X.......', snare: four('....X...'), hatClosed: 'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.oo' } },
      chorus: { name: 'Chorus beat', bars: 4, rows: {
        kick: twice('X.....x.X.......X.....x.X.x.....'), snare: four('....X.......X...'), handClap: four('....x.......x...'),
        hatOpen: four('..x...x...x...x.'), tambourine: four('o.gox.goo.gox.go'), crash: 'X' } },
      fill: { ...FILL, rows: {
        kick: 'X.......X.......', snare: '....X...x.......', tomHigh: '........X.x.....', tomMid: '...........xX...', tomFloor: '..............XX' } },
      pause: { name: 'Break beat', bars: 1, rows: { kick: 'X...X...X...X...', handClap: '....x.......x...' } },
      end: { ...LAST, rows: { kick: 'X', tomFloor: 'x', crash: 'X' } },
    },
    loops: {
      bass: { name: 'Verse bass', instrument: 'synth', style: 'pulse', chords: ['i', 'bVI', 'iv', 'bVII'], energy: 0.4 },
      bassHook: { name: 'Chorus bass', instrument: 'synth', style: 'pulse', chords: ['bVI', 'bVII', 'i', 'bIII'], energy: 0.7 },
      arp: { name: 'Arpeggio', instrument: 'synthPluck', style: 'tranceArp', chords: ['i', 'bVI', 'iv', 'bVII'], energy: 0.6, volume: 0.6, pan: -0.25, mix: { delay: 0.25, reverb: 0.15 } },
      pad: { name: 'Verse pad', instrument: 'warmPad', style: 'wide', chords: ['i', 'bVI', 'iv', 'bVII'], energy: 0.3, volume: 0.6, mix: { reverb: 0.3 } },
      padHook: { name: 'Chorus pad', instrument: 'warmPad', style: 'wide', chords: ['bVI', 'bVII', 'i', 'bIII'], energy: 0.3, volume: 0.6, mix: { reverb: 0.3 } },
      answer: { name: 'Answer', instrument: 'synthBell', chords: ['i', 'bVI', 'iv', 'bVII'], volume: 0.7, pan: 0.3, mix: { delay: 0.3, reverb: 0.25 }, notes: [
        [[4, 2, 76], [6, 2, 79], [8, 6, 76]],
        [[4, 2, 72], [6, 2, 74], [8, 6, 72]],
        [[4, 2, 74], [6, 2, 77], [8, 6, 74]],
        [[4, 2, 71], [6, 2, 74], [8, 4, 79], [12, 4, 74]],
      ] },
      muted: { name: 'Muted guitar', instrument: 'metal', tone: { amp: 'lead' }, style: 'chug', chords: ['i', 'bVI', 'iv', 'bVII'], energy: 0.3, volume: 0.8, pan: 0.35 },
      guitar: { name: 'Power guitar', instrument: 'crunch', tone: { amp: 'crunch' }, style: 'power', chords: ['bVI', 'bVII', 'i', 'bIII'], pan: 0.35, mix: { reverb: 0.1 } },
      keys: { name: 'Stadium chords', instrument: 'polySynth', style: 'stadium', chords: ['bVI', 'bVII', 'i', 'bIII'], volume: 0.85, pan: -0.3, mix: { reverb: 0.2 } },
      lead: { name: 'Chorus melody', instrument: 'sawLead', chords: ['bVI', 'bVII', 'i', 'bIII', 'bVI', 'bVII', 'i', 'i'], volume: 1.4, mix: { delay: 0.25, reverb: 0.25 }, notes: [
        [[0, 3, 81], [3, 3, 79], [6, 6, 77], [12, 2, 76], [14, 2, 77]],
        [[0, 6, 79], [6, 2, 74], [8, 6, 71], [14, 2, 74]],
        [[0, 3, 76], [3, 3, 74], [6, 6, 72], [12, 2, 71], [14, 2, 72]],
        [[0, 8, 76], [10, 2, 79], [12, 2, 81], [14, 2, 79]],
        [[0, 3, 81], [3, 3, 79], [6, 6, 77], [12, 2, 76], [14, 2, 77]],
        [[0, 3, 79], [3, 3, 81], [6, 6, 83], [12, 4, 79]],
        [[0, 12, 81], [12, 2, 76], [14, 2, 79]],
        [[0, 3, 84], [3, 3, 83], [6, 10, 81]],
      ] },
      final: { name: 'Last chord', instrument: 'polySynth', chords: ['i'], volume: 0.9, mix: { reverb: 0.4 }, notes: [
        [[0, 16, 45], [0, 16, 57], [0, 16, 64], [0, 16, 69], [0, 16, 72], [0, 16, 76]],
      ] },
    },
    open: 'lead',
    tracks: { Drums: 0.7, Bass: 1, Synth: 1, Pad: 1, Guitar: 1, Melody: 1 },
    form: [
      { at: [0], parts: [['Synth', 'arp', 0, 4, { effects: ['opening'] }], ['Pad', 'pad', 0, 4, { fadeIn: 2 }], ['Drums', 'fill', 3, 1]] },
      { at: [4], parts: [['Drums', 'verse', 0, 7], ['Drums', 'fill', 7, 1], ['Bass', 'bass', 0, 8], ['Synth', 'arp', 0, 8], ['Pad', 'pad', 0, 8], ['Melody', 'answer', 0, 8], ['Guitar', 'muted', 4, 4]] },
      { at: [12, 24], parts: [['Drums', 'chorus', 0, 7], ['Drums', 'fill', 7, 1], ['Bass', 'bassHook', 0, 8], ['Synth', 'keys', 0, 8], ['Guitar', 'guitar', 0, 8], ['Melody', 'lead', 0, 8]] },
      { at: [20], parts: [['Pad', 'padHook', 0, 4], ['Melody', 'lead', 0, 4, { effects: ['telephone'], settings: { telephone: { grit: 0 } } }], ['Drums', 'pause', 2, 1], ['Drums', 'pause', 3, 1, { effects: ['stutter'] }]] },
      { at: [32], parts: [['Drums', 'end', 0, 1], ['Synth', 'final', 0, 1, { fadeOut: 0.5 }]] },
    ],
  };

  // A finger that slides into a note from `by` frets below.
  const slide = (step, size, p, by, velocity) => [[step, 0.6, p - by, velocity - 22], [step + 0.5, size - 0.5, p, velocity]];

  const bachata = {
    name: 'Midnight terrace', genre: 'Bachata', bpm: 128, key: 2, mode: 'minor', sound: 'punchy', humanize: 25,
    drums: { kick: null, shaker: { volume: 1.4 }, handSlap: { volume: 0.85, reverb: 0.1 }, handOpen: { volume: 0.7, reverb: 0.15 }, cowbell: { volume: 0.6 }, tomHigh: { reverb: 0.2 }, crash: { volume: 0.7 } },
    beats: {
      derecho: { name: 'Verse beat', bars: 2, rows: {
        kick: twice('x...........x...'), shaker: four('X.oxX.ox'), handSlap: 'x.o.x.o.x.o.....x.o.x.o.x.oo....', handOpen: '............X...............X.x.' } },
      majao: { name: 'Chorus beat', bars: 2, rows: {
        kick: twice('X.......x...X...'), shaker: four('X.xxX.xx'), handSlap: 'x.x.xox.x.x.....x.x.xox.x.xx....', handOpen: '............X.x.............X.xx', cowbell: twice('X...x...X...x...') } },
      mambo: { name: 'Mambo beat', bars: 2, rows: {
        kick: twice('X.....x.X...X...'), shaker: four('XoxxXoxx'), handSlap: twice('x.xxx.xxx.x.....'), handOpen: '............X.xx..........x.X.xx', cowbell: four('X.x.x.x.') } },
      fill: { ...FILL, rows: {
        kick: 'X.......X...X...', shaker: 'X.xxX.xx', handSlap: 'x.xxx.xx........', handOpen: '........X.xxX.X.', tomHigh: '............x.xx' } },
      end: { ...LAST, rows: { kick: 'X', handOpen: 'X', crash: 'x' } },
    },
    loops: {
      strum: { name: 'Verse guitar', instrument: 'jalapeno', preset: 'requinto', style: 'derecho', chords: ['i', 'iv', 'V7', 'i'], energy: 0.6, volume: 0.75, pan: -0.35 },
      strumHook: { name: 'Chorus guitar', instrument: 'jalapeno', preset: 'segunda', style: 'majao', chords: ['bVI', 'bVII', 'i', 'i', 'iv', 'i', 'V7', 'V7'], volume: 1.15, pan: -0.3 },
      strumMambo: { name: 'Mambo guitar', instrument: 'jalapeno', preset: 'segunda', style: 'majao', chords: ['i', 'bVII', 'bVI', 'V7'], volume: 1.05, pan: -0.3 },
      bass: { name: 'Verse bass', instrument: 'finger', style: 'bachataBass', chords: ['i', 'iv', 'V7', 'i'], volume: 0.85 },
      bassHook: { name: 'Chorus bass', instrument: 'finger', style: 'bachataBass', chords: ['bVI', 'bVII', 'i', 'i', 'iv', 'i', 'V7', 'V7'] },
      bassMambo: { name: 'Mambo bass', instrument: 'finger', style: 'bachataBass', chords: ['i', 'bVII', 'bVI', 'V7'] },
      requinto: { name: 'Intro guitar', instrument: 'jalapeno', preset: 'requinto', chords: ['i', 'iv', 'V7', 'i'], pan: 0.15, mix: { reverb: 0.18 }, notes: [
        [[0, 4, 69], [2, 4, 74, 88], [4, 4, 77, 96], [6, 3, 76, 86], [8, 3, 74, 98], [10, 2, 77, 88], ...slide(12, 3, 81, 2, 120), [15, 1, 79, 84]],
        [[0, 4, 79], [2, 4, 82, 90], [4, 3, 79, 94], [6, 3, 77, 86], [8, 3, 79, 98], [10, 2, 74, 86], ...slide(12, 4, 74, 2, 118), [12.5, 3.5, 70, 100]],
        [[0, 4, 73], [2, 4, 76, 88], [4, 4, 79, 96], [6, 3, 76, 86], [8, 3, 73, 98], [10, 2, 76, 88], ...slide(12, 2, 81, 2, 120), [14, 1, 79, 92], [15, 1, 76, 84]],
        [[0, 3, 74, 110], [0, 3, 77, 100], [3, 1, 76, 82], [4, 1, 77, 98], [5, 1, 76, 80], [6, 2, 74, 94], [8, 2, 69, 96], [10, 2, 72, 86], ...slide(12, 4, 74, 2, 118), [12.5, 3.5, 65, 92]],
      ] },
      song: { name: 'Verse melody', instrument: 'jalapeno', preset: 'nylon', tone: { space: 0.25 }, chords: ['i', 'iv', 'V7', 'i'], volume: 1.4, pan: 0.12, mix: { reverb: 0.22 }, notes: [
        [[0, 3, 69, 96], [3, 3, 69, 88], ...slide(6, 4, 74, 2, 110), [10, 2, 72, 92], [12, 4, 69, 100]],
        [[0, 3, 70, 96], [3, 3, 70, 88], ...slide(6, 4, 74, 2, 110), [10, 2, 72, 92], [12, 4, 70, 100]],
        [[0, 3, 69, 98], [3, 3, 67, 90], [6, 4, 64, 100], [10, 2, 67, 90], ...slide(12, 4, 73, 1, 112)],
        [[0, 8, 74, 108], [0, 8, 65, 78], [10, 1, 69, 78], [11, 1, 72, 82], [12, 2, 74, 94], [14, 2, 72, 84]],
      ] },
      // Sung by the lead guitar in thirds, which answers itself in the gaps.
      lead: { name: 'Chorus melody', instrument: 'jalapeno', preset: 'requinto', volume: 1.4, pan: 0.12, chords: ['bVI', 'bVII', 'i', 'i', 'iv', 'i', 'V7', 'V7'], mix: { reverb: 0.2 }, notes: [
        [[2, 2, 77, 100], [4, 2, 77, 92], ...slide(6, 4, 79, 2, 116), [6.5, 3.5, 74, 90], [10, 2, 77, 96], [12, 4, 74, 112], [12, 4, 70, 92]],
        [[2, 2, 76, 100], [4, 2, 76, 92], ...slide(6, 4, 77, 1, 116), [6.5, 3.5, 72, 90], [10, 2, 76, 96], [12, 4, 72, 112], [12, 4, 67, 92]],
        [[0, 6, 74, 108], [6, 2, 76, 94], ...slide(8, 6, 77, 1, 116), [8.5, 5.5, 74, 92], [14, 1, 76, 84], [15, 1, 77, 88]],
        [[0, 1, 81, 104], [1, 1, 77, 84], [2, 1, 74, 92], [3, 1, 77, 82], [4, 2, 81, 102], [6, 2, 79, 90], [8, 2, 74, 100], [10, 2, 76, 94], ...slide(12, 4, 77, 1, 114), [12.5, 3.5, 74, 90]],
        [[0, 4, 79, 110], [0, 4, 74, 90], [4, 2, 77, 94], ...slide(6, 4, 79, 2, 112), [10, 2, 81, 100], [12, 4, 82, 118], [12, 4, 79, 94]],
        [...slide(0, 6, 81, 2, 116), [0.5, 5.5, 77, 92], [6, 2, 79, 94], [8, 5, 77, 110], [8, 5, 74, 90], [13, 1, 74, 80], [14, 1, 76, 84], [15, 1, 77, 88]],
        [[0, 4, 76, 108], [0, 4, 73, 90], [4, 2, 77, 94], ...slide(6, 4, 79, 2, 114), [6.5, 3.5, 76, 90], [10, 2, 77, 96], [12, 4, 76, 110], [12, 4, 73, 90]],
        [[0, 2, 73, 104], [2, 2, 76, 92], [4, 2, 79, 100], [6, 2, 76, 90], [8, 1, 73, 100], [9, 1, 76, 84], [10, 2, 79, 96], ...slide(12, 4, 81, 2, 120), [12.5, 3.5, 76, 94]],
      ] },
      mamboLead: { name: 'Bachata mambo', instrument: 'jalapeno', preset: 'requinto', chords: ['i', 'bVII', 'bVI', 'V7'], volume: 1.25, pan: 0.15, mix: { reverb: 0.15 }, notes: [
        [[0, 1, 74, 108], [1, 1, 77, 88], [2, 2, 81, 108], [2, 2, 77, 88], [4, 1, 81, 98], [5, 1, 79, 84], [6, 2, 77, 100], [8, 1, 74, 104], [9, 1, 77, 86], [10, 2, 81, 104], ...slide(12, 2, 86, 2, 122), [14, 1, 84, 90], [15, 1, 81, 86]],
        [[0, 1, 72, 108], [1, 1, 76, 88], [2, 2, 79, 108], [2, 2, 76, 88], [4, 1, 79, 98], [5, 1, 77, 84], [6, 2, 76, 100], [8, 1, 72, 104], [9, 1, 76, 86], [10, 2, 79, 104], ...slide(12, 2, 84, 2, 122), [14, 1, 82, 90], [15, 1, 79, 86]],
        [[0, 1, 70, 108], [1, 1, 74, 88], [2, 2, 77, 108], [2, 2, 74, 88], [4, 1, 77, 98], [5, 1, 76, 84], [6, 2, 74, 100], [8, 1, 70, 104], [9, 1, 74, 86], [10, 2, 77, 104], ...slide(12, 2, 82, 1, 122), [14, 1, 81, 90], [15, 1, 77, 86]],
        [[0, 1, 81, 112], [1, 1, 79, 88], [2, 1, 76, 98], [3, 1, 79, 86], [4, 1, 76, 100], [5, 1, 73, 86], [6, 2, 76, 98], [8, 1, 73, 102], [9, 1, 76, 86], [10, 2, 79, 100], ...slide(12, 4, 81, 2, 122), [12.5, 3.5, 85, 96]],
      ] },
      final: { name: 'Last chord', instrument: 'jalapeno', preset: 'nylon', chords: ['i'], volume: 1.3, mix: { reverb: 0.3 }, notes: [
        [[0, 16, 50, 100], [0.25, 15.75, 57, 88], [0.5, 15.5, 62, 88], [0.75, 15.25, 65, 90], [1, 15, 69, 92], [1.25, 14.75, 74, 102]],
      ] },
    },
    open: 'lead',
    tracks: { Drums: 0.8, Bass: 1, Guitar: 1, Melody: 1 },
    form: [
      { at: [0], parts: [['Melody', 'requinto', 0, 4], ['Guitar', 'strum', 2, 2, { fadeIn: 1 }], ['Drums', 'fill', 3, 1]] },
      { at: [4], parts: [['Drums', 'derecho', 0, 7], ['Drums', 'fill', 7, 1], ['Bass', 'bass', 0, 8], ['Guitar', 'strum', 0, 8], ['Melody', 'song', 0, 8]] },
      { at: [12, 28], parts: [['Drums', 'majao', 0, 7], ['Drums', 'fill', 7, 1], ['Bass', 'bassHook', 0, 8], ['Guitar', 'strumHook', 0, 8], ['Melody', 'lead', 0, 8]] },
      { at: [20], parts: [['Drums', 'mambo', 0, 7], ['Drums', 'fill', 7, 1], ['Bass', 'bassMambo', 0, 8], ['Guitar', 'strumMambo', 0, 8], ['Melody', 'mamboLead', 0, 8]] },
      { at: [36], parts: [['Drums', 'end', 0, 1], ['Guitar', 'final', 0, 1, { fadeOut: 0.5 }]] },
    ],
  };

  const stack = (step, size, pitches, velocity = 84) => pitches.map((p) => [step, size, p, velocity]);
  // The drum pattern of the Amen break, four bars of 1969 that jungle and drum and bass grew from: late snares in bars 3 and 4, a crash near the end.
  const AMEN = {
    ride: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x...x.x.',
    kick: 'X.X.......XX....X.X.......XX....X.X.......X.......XX......X.....',
    snare: '....X..o.o..X..o....X..o.o..X..o....X..o.o....X..o..X..o.o....X.',
  };

  const drumAndBass = {
    name: 'Rooftop rain', genre: 'Drum and bass', bpm: 174, key: 4, mode: 'minor', sound: '90s', humanize: 8,
    mixer: { reverb: { size: 0.6 }, delay: { time: '1/8.', repeats: 0.4 } },
    drums: { kick: { comp: 0.3 }, snare: { reverb: 0.12, comp: 0.3, high: 2 }, ride: { reverb: 0.05 }, hatClosed: null, hatOpen: null, crash: { reverb: 0.2 }, shaker: null },
    beats: {
      twoStep: { name: 'Two-step beat', bars: 2, rows: {
        kick: 'X.........X.....X.....x...X.....', snare: '....X.......X.......X..o....X..o', hatClosed: twice('x.xox.x.x.x.x.xo'), shaker: twice('ogogogogogogogog') } },
      amen: { name: 'Amen break', bars: 4, rows: { ...AMEN, crash: '..........................................................x.....' } },
      amenDrop: { name: 'Amen drop', bars: 4, rows: { ...AMEN, crash: 'X.........................................................x.....' } },
      chop: { name: 'Chopped break', bars: 1, rows: { kick: 'X..X......X.....', snare: '....X.X..X.XX.XX', ride: 'x.x.x.x.x.x.x...' } },
      build: { name: 'Snare roll', bars: 2, rows: { snare: 'o...o...o...o...o.o.o.o.xxxxxxXX', kick: 'x.......x.......x...x...' } },
      end: { ...LAST, rows: { kick: 'X', snare: 'x', crash: 'X' } },
    },
    loops: {
      pad: { name: 'Pad', instrument: 'warmPad', style: 'wide', chords: ['i', 'i', 'bVI', 'bVI', 'iv', 'iv', 'bVII', 'bVII'], energy: 0.3, volume: 0.6, mix: { reverb: 0.3, low: -4 } },
      keys: { name: 'Soul keys', instrument: 'epiano', chords: ['i', 'i', 'bVI', 'bVI', 'iv', 'iv', 'bVII', 'bVII'], volume: 0.9, pan: -0.2, mix: { reverb: 0.25, delay: 0.2 }, notes: [
        [...stack(0, 6, [64, 67, 71, 74]), [10, 6, 71]],
        [...stack(3, 6, [64, 67, 71]), [10, 3, 74], [13, 3, 76]],
        [...stack(0, 6, [60, 64, 67, 71]), [10, 6, 67]],
        [...stack(3, 6, [60, 64, 67]), [10, 3, 71], [13, 3, 74]],
        [...stack(0, 6, [57, 60, 64, 67]), [10, 6, 72]],
        [...stack(3, 6, [57, 60, 64]), [10, 3, 71], [13, 3, 69]],
        [...stack(0, 6, [62, 66, 69]), [10, 6, 74]],
        [...stack(3, 6, [62, 66, 69]), [10, 3, 72], [13, 3, 71]],
      ] },
      bass: { name: 'Rolling bass', instrument: 'reese', style: 'rolling', chords: ['i', 'i', 'bVI', 'bVI', 'iv', 'iv', 'bVII', 'bVII'], energy: 0.4, volume: 0.8 },
      bassHook: { name: 'Drop bass', instrument: 'reese', style: 'rolling', chords: ['i', 'i', 'bVI', 'bVI', 'iv', 'iv', 'bVII', 'bVII'], energy: 0.7, volume: 1 },
      lead: { name: 'Drop melody', instrument: 'kohlrabi', preset: 'stage', chords: ['i', 'i', 'bVI', 'bVI', 'iv', 'iv', 'bVII', 'bVII'], volume: 1.4, pan: 0.1, mix: { reverb: 0.3, delay: 0.25, volume: 1.06 }, notes: [
        [[0, 10, 83], [10, 3, 79], [13, 3, 81]],
        [[0, 12, 83], [12, 4, 86]],
        [[0, 10, 84], [10, 3, 83], [13, 3, 79]],
        [[0, 12, 79], [12, 4, 76]],
        [[0, 10, 81], [10, 3, 79], [13, 3, 76]],
        [[0, 8, 76], [8, 4, 81], [12, 4, 84]],
        [[0, 10, 86], [10, 3, 84], [13, 3, 81]],
        [[0, 6, 81], [6, 6, 78], [12, 4, 81]],
      ] },
      calm: { name: 'Break melody', instrument: 'kohlrabi', preset: 'dream', chords: ['i', 'i', 'bVI', 'bVI', 'iv', 'iv', 'bVII', 'bVII'], volume: 1.4, pan: 0.15, mix: { reverb: 0.4, delay: 0.3, volume: 1.35 }, notes: [
        [[0, 8, 76], [8, 8, 79]], [[0, 16, 83]], [[0, 8, 79], [8, 8, 76]], [[0, 16, 72]],
        [[0, 8, 76], [8, 8, 81]], [[0, 16, 84]], [[0, 8, 81], [8, 8, 78]], [[0, 16, 74]],
      ] },
      final: { name: 'Last chord', instrument: 'epiano', chords: ['i'], mix: { reverb: 0.4, delay: 0.2 }, notes: [
        stack(0, 16, [52, 59, 64, 67, 71, 74], 100),
      ] },
    },
    open: 'lead',
    tracks: { Drums: 0.54, Bass: 0.95, Pad: 0.9, Keys: 1, Melody: 1 },
    form: [
      { at: [0], parts: [['Pad', 'pad', 0, 8, { fadeIn: 2 }], ['Keys', 'keys', 0, 8, { effects: ['opening'] }], ['Drums', 'amen', 4, 3, { effects: ['opening'] }], ['Drums', 'chop', 7, 1]] },
      { at: [8], parts: [['Drums', 'twoStep', 0, 7], ['Drums', 'chop', 7, 1], ['Drums', 'twoStep', 8, 7], ['Drums', 'chop', 15, 1, { effects: ['stutter'] }], ['Bass', 'bass', 0, 16], ['Keys', 'keys', 0, 16], ['Pad', 'pad', 8, 8]] },
      { at: [24], parts: [['Drums', 'amenDrop', 0, 4], ['Drums', 'amen', 4, 3], ['Drums', 'chop', 7, 1], ['Drums', 'amenDrop', 8, 4], ['Drums', 'amen', 12, 3], ['Drums', 'chop', 15, 1], ['Bass', 'bassHook', 0, 16], ['Pad', 'pad', 0, 16], ['Melody', 'lead', 0, 16], ['Keys', 'keys', 8, 8]] },
      { at: [40], parts: [['Pad', 'pad', 0, 8], ['Melody', 'calm', 0, 8], ['Drums', 'amen', 2, 4, { effects: ['lofi', 'opening'] }], ['Drums', 'build', 6, 2], ['Bass', 'bass', 4, 4, { offset: 4 * 384, effects: ['opening'] }]] },
      { at: [48], parts: [['Drums', 'amenDrop', 0, 4], ['Drums', 'twoStep', 4, 3], ['Drums', 'chop', 7, 1], ['Drums', 'amenDrop', 8, 4], ['Drums', 'twoStep', 12, 3], ['Drums', 'chop', 15, 1], ['Bass', 'bassHook', 0, 16], ['Pad', 'pad', 0, 16], ['Melody', 'lead', 0, 16], ['Keys', 'keys', 0, 16]] },
      { at: [64], parts: [['Drums', 'end', 0, 1], ['Keys', 'final', 0, 1, { fadeOut: 0.5 }]] },
    ],
  };

  const dirty = {
    name: 'Rusty robots', genre: 'Dirty drum and bass', bpm: 172, key: 5, mode: 'minor', sound: 'punchy', humanize: 4,
    mixer: { master: { drive: 0.08, volume: 0.76 }, reverb: { size: 0.45 }, delay: { time: '1/8.', repeats: 0.35 } },
    drums: { kick: { low: 5, high: 3, drive: 0.25, comp: 0.3, volume: 1.6 }, rumble808: { tune: 5, low: 5, drive: 0.3, volume: 1.9 }, snare: { drive: 0.3, comp: 0.4, reverb: 0.1 }, handClap: { reverb: 0.15 }, hatClosed: { drive: 0.2 }, hatOpen: null, ride: { drive: 0.2 }, crash: { reverb: 0.2 }, tomFloor: { drive: 0.3 } },
    beats: {
      drop: { name: 'Drop beat', bars: 2, rows: {
        kick: 'X.....x...X.....X..x......X.....', rumble808: twice('X...............'), snare: '....X..o....X..o....X..o.o..X.oo', hatClosed: twice('xoxoxoxoxoxoxoxo'), hatOpen: twice('..............x.') } },
      hard: { name: 'Hard beat', bars: 2, rows: {
        kick: 'X.....x...X.....X..x......X..x..', rumble808: twice('X...............'), snare: '....X..o....X..o....X..o.o..X.oo', handClap: twice('....x.......x...'), hatClosed: twice('xoxoxoxoxoxoxoxo'), ride: twice('x...x...x...x...'), crash: 'X' } },
      half: { name: 'Half-time beat', bars: 2, rows: {
        kick: 'X.....x.......x.X..x..x.........', rumble808: twice('X...............'), snare: twice('........X.......'), handClap: twice('........X.......'), hatClosed: 'x.x.x.x.x.xxx.x.x.x.x.x.x.x.xoxo', crash: 'X' } },
      fill: { ...FILL, rows: { kick: 'X.....X.........', rumble808: 'X', snare: '....X..X..X.XXXX', tomFloor: '..x.....xx.x....' } },
      build: { name: 'Snare roll', bars: 2, rows: { snare: 'x...x...x...x...x.x.x.x.xxxxXXXX', kick: 'X...X...X...X...X...X...' } },
      end: { ...LAST, rows: { kick: 'X', rumble808: 'X', snare: 'X', crash: 'X' } },
    },
    loops: {
      pad: { name: 'Dark pad', instrument: 'darkPad', style: 'wide', chords: ['i', 'i', 'bVI', 'bVII'], energy: 0.3, volume: 0.8, mix: { reverb: 0.3 } },
      choir: { name: 'Dark choir', instrument: 'choir', style: 'wide', chords: ['i', 'i', 'bVI', 'bVII'], energy: 0.3, volume: 0.6, mix: { reverb: 0.4, low: -4 } },
      // The rumble in the beats has the first half of each bar, the sub bass the second. Together they would blur.
      sub: { name: 'Sub bass', instrument: 'subBass', chords: ['i', 'i', 'bVI', 'bVII'], volume: 0.75, notes: [[[9, 7, 29]], [[9, 7, 29]], [[9, 7, 37]], [[9, 7, 39]]] },
      // The saw asks, the growl answers in the gaps, so the two never fight for the same space.
      saw: { name: 'Saw riff', instrument: 'sawBass', chords: ['i', 'i', 'bVI', 'bVII'], volume: 0.9, mix: { low: -3, drive: 0.3, comp: 0.3 }, notes: [
        [[0, 2, 41, 118], [3, 1, 41], [6, 2, 53, 114], [8, 1.5, 41], [11, 1, 44], [13, 3, 46, 114]],
        [[0, 2, 41, 118], [3, 1, 41], [6, 1.5, 51, 114]],
        [[0, 2, 37, 118], [3, 1, 37], [6, 2, 49, 114], [8, 1.5, 37], [11, 1, 36], [13, 3, 44, 114]],
        [[0, 2, 39, 118], [3, 0.8, 39]],
      ] },
      growl: { name: 'Growl answer', instrument: 'growl', chords: ['i', 'i', 'bVI', 'bVII'], volume: 0.95, tone: { brightness: 0.15 }, mix: { low: 9, high: -15, drive: 0.25, comp: 0.3 }, notes: [
        [],
        [[8, 3.5, 41, 120], [12, 4, 36, 118]],
        [],
        [[4, 3.5, 39, 120], [8, 2, 46, 112], [10, 6, 34, 122]],
      ] },
      dub: { name: 'Dubstep growl', instrument: 'growl', chords: ['i', 'i', 'bVI', 'bVII'], volume: 0.8, tone: { brightness: 0.15 }, mix: { low: 9, high: -15, drive: 0.3, comp: 0.4 }, notes: [
        [[0, 6, 29, 124], [6, 2, 41, 112], [10, 2, 44, 116], [12, 4, 41, 120]],
        [[0, 3, 29, 124], [3, 3, 32, 116], [6, 2, 29, 112], [10, 6, 36, 122]],
        [[0, 6, 37, 124], [6, 2, 49, 112], [10, 2, 44, 116], [12, 4, 37, 120]],
        [[0, 3, 39, 124], [3, 3, 34, 116], [6, 2, 39, 112], [10, 2, 46, 118], [12, 4, 31, 122]],
      ] },
      hoover: { name: 'Hoover siren', instrument: 'hoover', chords: ['i', 'i', 'bVI', 'bVII'], volume: 1.2, pan: -0.15, mix: { drive: 0.2, delay: 0.2, reverb: 0.15 }, notes: [
        [[0, 3, 65], [3, 3, 68], [6, 6, 72, 116]],
        [[0, 3, 65], [3, 3, 63], [6, 8, 60, 112]],
        [[0, 3, 65], [3, 3, 68], [6, 6, 73, 116]],
        [[0, 3, 70], [3, 3, 67], [6, 4, 63], [12, 4, 67, 116]],
      ] },
      lead: { name: 'Sync hook', instrument: 'syncLead', chords: ['i', 'i', 'bVI', 'bVII'], volume: 1.3, pan: 0.15, mix: { drive: 0.2, delay: 0.25, reverb: 0.15 }, notes: [
        [[0, 3, 77, 116], [3, 3, 80], [6, 2, 77], [10, 2, 84, 116], [12, 4, 82]],
        [[0, 6, 80, 114], [8, 2, 79], [10, 6, 77]],
        [[0, 3, 80, 116], [3, 3, 85], [6, 2, 80], [10, 2, 84, 116], [12, 4, 80]],
        [[0, 6, 79, 114], [8, 2, 82], [10, 3, 79], [13, 3, 75]],
      ] },
      final: { name: 'Last chord', instrument: 'growl', chords: ['i'], volume: 1, tone: { brightness: 0.15 }, mix: { low: 9, high: -15, drive: 0.3, reverb: 0.1 }, notes: [[[0, 16, 29, 124], [0, 16, 41, 110]]] },
    },
    open: 'saw',
    tracks: { Drums: 0.46, Sub: 1, Saw: 0.52, Growl: 0.42, Pad: 0.75, Melody: 1.2 },
    form: [
      { at: [0], parts: [['Pad', 'pad', 0, 8, { fadeIn: 2 }], ['Saw', 'saw', 2, 4, { effects: ['telephone', 'opening'] }], ['Growl', 'growl', 0, 8, { effects: ['lofi', 'opening'] }], ['Melody', 'hoover', 4, 4, { effects: ['opening'] }], ['Drums', 'build', 6, 2]] },
      { at: [8], parts: [['Drums', 'drop', 0, 7], ['Drums', 'fill', 7, 1], ['Drums', 'drop', 8, 7], ['Drums', 'fill', 15, 1, { effects: ['stutter'] }], ['Sub', 'sub', 0, 16], ['Saw', 'saw', 0, 15], ['Growl', 'growl', 0, 15], ['Growl', 'growl', 15, 1, { offset: 3 * 384, effects: ['tapeStop'] }], ['Melody', 'hoover', 8, 7]] },
      { at: [24], parts: [['Pad', 'choir', 0, 8], ['Melody', 'lead', 0, 8, { effects: ['telephone', 'opening'] }], ['Growl', 'dub', 4, 4, { effects: ['half', 'opening'] }], ['Drums', 'build', 6, 2]] },
      { at: [32], parts: [['Drums', 'half', 0, 7], ['Drums', 'fill', 7, 1], ['Growl', 'dub', 0, 4], ['Growl', 'dub', 4, 3, { effects: ['chop'] }], ['Growl', 'dub', 7, 1, { offset: 3 * 384, effects: ['stutter'] }], ['Sub', 'sub', 0, 8], ['Pad', 'choir', 0, 8]] },
      { at: [40], parts: [['Drums', 'hard', 0, 7], ['Drums', 'fill', 7, 1], ['Drums', 'hard', 8, 7], ['Drums', 'fill', 15, 1, { effects: ['stutter'] }], ['Sub', 'sub', 0, 16], ['Saw', 'saw', 0, 16], ['Growl', 'growl', 0, 16], ['Melody', 'lead', 0, 8], ['Pad', 'choir', 8, 8], ['Melody', 'lead', 8, 8]] },
      { at: [56], parts: [['Drums', 'end', 0, 1], ['Growl', 'final', 0, 1, { effects: ['tapeStop'], fadeOut: 0.3 }]] },
    ],
  };

  const songs = [drumAndBass, neon, dirty, bachata];
  if (typeof module !== 'undefined' && module.exports) module.exports = songs;
  else root.DrumDemoSongs = songs;
})(typeof self !== 'undefined' ? self : globalThis);
