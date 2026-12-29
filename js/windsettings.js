(function (root) {
  'use strict';

  const percent = { min: 0, max: 1, unit: '%' };
  const time = (min, max) => ({ min, max, log: true, unit: 'ms' });

  const BRASS = ['trumpet', 'trombone', 'horn'], WOOD = ['flute', 'pan', 'whistle', 'clarinet', 'sax'], BLOWN = [...BRASS, ...WOOD];

  // Everything the panel shows, in its order. `only`: the instruments that have this section or setting; for the others it is not shown and changes nothing.
  // With `tone`, a section also shows the knobs every instrument has.
  const SECTIONS = [
    { id: 'voice', name: 'Instrument', settings: {
      voice: { name: 'Type', hint: 'what is played. Each one has its own knobs below', choices: { trumpet: 'Trumpet', trombone: 'Trombone', horn: 'French horn', flute: 'Flute', pan: 'Pan flute', whistle: 'Tin whistle', clarinet: 'Clarinet', sax: 'Saxophone', bagpipes: 'Bagpipes', accordion: 'Accordion', harmonica: 'Harmonica' } },
      players: { name: 'Players', hint: 'how many play the same notes together. More sound wider', choices: { one: 'One', two: 'Two', five: 'Five' } },
      power: { name: 'Air', hint: 'how much air it gets: little sounds soft and round, much sounds bright and brassy', ...percent },
      touch: { name: 'Touch', hint: 'how much it matters how hard a note is played', ...percent },
    } },
    { id: 'breath', name: 'Mouth', only: [...BLOWN, 'harmonica'], settings: {
      breath: { name: 'Breath', hint: 'how much air you hear hissing along', ...percent },
      tongue: { name: 'Tongue', hint: 'how clearly the tongue starts each note, from soft to a sharp "ta"', ...percent },
      growl: { name: 'Growl |mouth', hint: 'makes the sound rough, like singing or rolling an R while blowing', ...percent },
      scoop: { name: 'Scoop', hint: 'lets notes start too low and slide up', ...percent },
      fall: { name: 'Fall', hint: 'lets notes drop at their end, as brass players do in funk and swing', only: [...BRASS, 'sax', 'clarinet', 'harmonica'], ...percent },
    } },
    { id: 'mute', name: 'Mute and hand', only: [...BRASS, 'harmonica'], settings: {
      mute: { name: 'Type', hint: 'what is put into the bell: nothing, a thin and sharp mute, a soft one, or the buzzing one of cool jazz', only: BRASS, choices: { open: 'None', straight: 'Straight', cup: 'Cup', buzz: 'Jazz mute' } },
      hand: { name: 'Hand wah', hint: 'a hand covers the sound and opens with each note: "wah"', ...percent },
    } },
    { id: 'reeds', name: 'Registers', only: ['accordion'], settings: {
      reed8: { name: '8′', hint: 'the reeds that play the note itself', ...percent },
      reed16: { name: '16′', hint: 'adds reeds one octave below, for a dark, full sound', ...percent },
      reed4: { name: '4′', hint: 'adds reeds one octave above, for brilliance', ...percent },
      musette: { name: 'Musette', hint: 'adds reeds that are slightly out of tune, for the trembling sound of a French café', ...percent },
      beating: { name: 'Trembling', hint: 'how fast these reeds tremble against the others', ...percent },
      keys: { name: 'Key noise', hint: 'the soft clatter of the keys', ...percent },
    } },
    { id: 'pipes', name: 'Bag and drones', only: ['bagpipes'], settings: {
      drones: { name: 'Drones', hint: 'the long pipes that hum the key note of the loop all the time', ...percent },
      droneBass: { name: 'Bass drone', hint: 'how loud the lowest of these pipes is', ...percent },
    } },
    { id: 'expression', name: 'Expression', settings: {
      swell: { name: 'Swell', hint: 'lets long notes start softly and grow', ...percent },
      glide: { name: 'Glide', hint: 'how slowly the pitch slides between notes without a gap', ...time(1, 400) },
      grace: { name: 'Grace notes', hint: 'adds a very short, higher note before others, as pipers do. More also adds it to weaker notes', only: ['bagpipes', 'whistle', 'flute', 'clarinet', 'accordion'], ...percent },
      vibrato: { name: 'Vibrato', hint: 'lets held notes tremble', ...percent },
      vibratoSpeed: { name: 'Speed', hint: 'how fast the vibrato is', min: 2, max: 9, unit: 'Hz' },
    } },
    { id: 'colour', name: 'Colour', tone: true, settings: {
      brightness: { name: 'Brightness', hint: 'more or less treble', ...percent },
      attack: { name: 'Attack', hint: 'how slowly a note fades in. Short is punchy, long is soft', ...time(1, 1500) },
      release: { name: 'Release', hint: 'how long a note rings after it ends', ...time(15, 2000) },
    } },
  ];
  const SETTINGS = Object.assign({}, ...SECTIONS.map(({ only, settings }) => Object.fromEntries(Object.entries(settings).map(([id, x]) => [id, { only, ...x }]))));
  // The knobs that matter most, for places without room for all.
  const MAIN = ['power', 'brightness', 'breath', 'musette', 'drones', 'vibrato', 'attack', 'release'];
  // The knobs every instrument has that this one replaces by its own.
  const REPLACED = ['brightness', 'ring'];
  const fits = ({ only }, settings) => !only || only.includes(settings.voice);

  const GROUPS = { brass: 'Brass', wood: 'Flutes and reeds', folk: 'Accordion and bagpipes' };
  // The first preset has every setting; the others only name what they change.
  const PRESETS = {
    trumpet: { name: 'Solo trumpet', group: 'brass', settings: {
      voice: 'trumpet', players: 'one', power: 0.55, touch: 0.5,
      breath: 0.2, tongue: 0.5, growl: 0, scoop: 0, fall: 0,
      mute: 'open', hand: 0,
      reed8: 0.8, reed16: 0, reed4: 0, musette: 0.6, beating: 0.4, keys: 0.3,
      drones: 0.5, droneBass: 0.6,
      swell: 0.15, glide: 12, grace: 0, vibrato: 0.3, vibratoSpeed: 5.4,
      brightness: 0.5, attack: 2, release: 60,
    } },
    ballad: { name: 'Soft trumpet', group: 'brass', settings: { power: 0.22, breath: 0.45, tongue: 0.2, scoop: 0.2, swell: 0.4, glide: 30, vibrato: 0.4, vibratoSpeed: 5, brightness: 0.45, attack: 15, release: 110 } },
    coolJazz: { name: 'Muted jazz trumpet', group: 'brass', settings: { mute: 'buzz', power: 0.4, breath: 0.35, tongue: 0.35, scoop: 0.35, glide: 25, vibrato: 0.2, vibratoSpeed: 4.8, release: 80 } },
    wahTrumpet: { name: 'Talking trumpet', group: 'brass', settings: { hand: 0.9, power: 0.6, growl: 0.45, scoop: 0.4, fall: 0.3, vibrato: 0.35 } },
    twoTrumpets: { name: 'Mariachi trumpets', group: 'brass', settings: { players: 'two', power: 0.68, tongue: 0.75, vibrato: 0.55, vibratoSpeed: 6, brightness: 0.56 } },
    trombone: { name: 'Smooth trombone', group: 'brass', settings: { voice: 'trombone', power: 0.45, glide: 90, scoop: 0.25, vibrato: 0.35, vibratoSpeed: 5, swell: 0.2, release: 90 } },
    horns: { name: 'Hunting horns', group: 'brass', settings: { voice: 'horn', players: 'five', power: 0.5, tongue: 0.35, breath: 0.15, vibrato: 0.05, swell: 0.3, attack: 18, release: 200 } },
    section: { name: 'Funk brass', group: 'brass', settings: { players: 'five', power: 0.8, tongue: 0.85, fall: 0.45, vibrato: 0.12, swell: 0, brightness: 0.56, release: 50 } },
    film: { name: 'Film brass', group: 'brass', settings: { voice: 'trombone', players: 'five', power: 0.7, tongue: 0.5, vibrato: 0.08, swell: 0.6, attack: 25, release: 260 } },
    flute: { name: 'Concert flute', group: 'wood', settings: { voice: 'flute', power: 0.5, breath: 0.4, tongue: 0.4, vibrato: 0.5, vibratoSpeed: 5.2, swell: 0.2, attack: 10, release: 90 } },
    breathy: { name: 'Breathy flute', group: 'wood', settings: { voice: 'flute', power: 0.7, breath: 0.9, tongue: 0.9, growl: 0.35, scoop: 0.15, vibrato: 0.35, vibratoSpeed: 4.6, release: 120 } },
    pan: { name: 'Pan flute', group: 'wood', settings: { voice: 'pan', power: 0.45, breath: 0.65, tongue: 0.7, scoop: 0.35, vibrato: 0.45, vibratoSpeed: 4.8, swell: 0.2, attack: 8, release: 160 } },
    whistle: { name: 'Irish whistle', group: 'wood', settings: { voice: 'whistle', power: 0.55, breath: 0.4, tongue: 0.45, grace: 0.45, vibrato: 0.2, release: 45 } },
    clarinet: { name: 'Clarinet', group: 'wood', settings: { voice: 'clarinet', power: 0.45, breath: 0.25, tongue: 0.3, vibrato: 0.08, swell: 0.25, glide: 18, attack: 12, release: 70 } },
    sax: { name: 'Night saxophone', group: 'wood', settings: { voice: 'sax', power: 0.4, breath: 0.6, tongue: 0.35, scoop: 0.45, glide: 35, vibrato: 0.5, vibratoSpeed: 4.8, swell: 0.3, attack: 8, release: 110 } },
    rockSax: { name: 'Rock saxophone', group: 'wood', settings: { voice: 'sax', power: 0.85, breath: 0.35, tongue: 0.7, growl: 0.65, scoop: 0.35, fall: 0.25, vibrato: 0.4, brightness: 0.55, release: 60 } },
    highland: { name: 'Highland bagpipes', group: 'folk', settings: { voice: 'bagpipes', power: 0.65, touch: 0.1, drones: 0.6, droneBass: 0.7, grace: 0.7, vibrato: 0, swell: 0, glide: 3, release: 40 } },
    smallPipes: { name: 'Quiet bagpipes', group: 'folk', settings: { voice: 'bagpipes', power: 0.2, touch: 0.1, drones: 0.4, droneBass: 0.3, grace: 0.4, vibrato: 0.2, swell: 0, glide: 5, brightness: 0.44, release: 60 } },
    musette: { name: 'Paris accordion', group: 'folk', settings: { voice: 'accordion', power: 0.5, musette: 0.8, beating: 0.45, vibrato: 0.05, swell: 0.1, release: 50 } },
    tango: { name: 'Tango accordion', group: 'folk', settings: { voice: 'accordion', power: 0.55, reed8: 0.85, reed4: 0.4, musette: 0, keys: 0.45, vibrato: 0.1, swell: 0.35, release: 45 } },
    fullAccordion: { name: 'Big accordion', group: 'folk', settings: { voice: 'accordion', power: 0.75, reed16: 0.7, reed4: 0.5, musette: 0.6, beating: 0.3, vibrato: 0, swell: 0.05, release: 55 } },
    harmonica: { name: 'Lonely harmonica', group: 'folk', settings: { voice: 'harmonica', power: 0.45, breath: 0.4, tongue: 0.3, scoop: 0.4, hand: 0.35, vibrato: 0.6, vibratoSpeed: 5, swell: 0.3, glide: 30, release: 80 } },
    bluesHarp: { name: 'Blues harmonica', group: 'folk', settings: { voice: 'harmonica', power: 0.8, breath: 0.3, tongue: 0.6, scoop: 0.7, growl: 0.35, hand: 0.6, fall: 0.2, vibrato: 0.55, vibratoSpeed: 5.6, glide: 40, release: 50 } },
  };
  const settingsOf = (preset) => ({ preset, ...PRESETS.trumpet.settings, ...PRESETS[preset].settings });

  const validValue = ({ choices, min, max }, v) => (choices ? Object.hasOwn(choices, v) : Number.isFinite(v) && v >= min && v <= max);
  const valid = (settings) => Boolean(settings) && Object.hasOwn(PRESETS, settings.preset) && Object.entries(SETTINGS).every(([k, s]) => Object.hasOwn(settings, k) && validValue(s, settings[k]));

  // How long one swing of the vibrato takes.
  const swingSeconds = ({ vibratoSpeed }) => 1 / vibratoSpeed;

  // The General MIDI instrument that comes closest.
  const GM = { trumpet: 56, trombone: 57, horn: 60, flute: 73, pan: 75, whistle: 78, clarinet: 71, sax: 65, bagpipes: 109, accordion: 21, harmonica: 22 };
  const gmOf = ({ voice, players, mute }) => (BRASS.includes(voice) && players === 'five' && voice !== 'horn' ? 61 : voice === 'trumpet' && mute !== 'open' ? 59 : GM[voice]);

  const api = { gmOf, SECTIONS, SETTINGS, PRESETS, GROUPS, MAIN, REPLACED, fits, swingSeconds, settingsOf, valid };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DrumWind = api;
})(typeof self !== 'undefined' ? self : globalThis);
