(function (root) {
  'use strict';

  const percent = { min: 0, max: 1, unit: '%' };
  const time = (min, max) => ({ min, max, log: true, unit: 'ms' });

  // Everything the panel of the keys shows, in its order. With `tone`, a section also shows the knobs every instrument has. A setting has a range, `choices` or, with `toggle`, just on and off.
  const SECTIONS = [
    { id: 'piano', name: 'Piano', settings: {
      piano: { name: 'Level', hint: 'how loud the piano is in the mix of the four sounds', ...percent },
      hammer: { name: 'Hammer', hint: 'soft hammers sound round and quiet, hard ones clear and loud', ...percent },
      felt: { name: 'Felt', hint: 'lays felt between hammers and strings, for an intimate, muffled piano', ...percent },
      honky: { name: 'Out of tune', hint: 'detunes the strings of each note, like an old piano in a bar', ...percent },
    } },
    { id: 'tines', name: 'Electric piano', settings: {
      tineType: { name: 'Type', hint: 'tines sound like small bells, reeds rougher and more nasal', choices: { tine: 'Tines', reed: 'Reeds' } },
      tines: { name: 'Level', hint: 'how loud the electric piano is in the mix of the four sounds', ...percent },
      bell: { name: 'Bell', hint: 'the bright ping at the start of a note', ...percent },
      bark: { name: 'Bark', hint: 'how rough it growls. Notes that are played harder growl more', ...percent },
    } },
    { id: 'organ', name: 'Organ', settings: {
      organType: { name: 'Type', hint: 'the electric organ of rock and gospel, or the pipes of a church', choices: { wheel: 'Electric', pipe: 'Pipes' } },
      organ: { name: 'Level', hint: 'how loud the organ is in the mix of the four sounds', ...percent },
      bar16: { name: '16′', hint: 'adds pipes one octave below, for weight', ...percent },
      bar8: { name: '8′', hint: 'the pipes that play the note itself', ...percent },
      bar4: { name: '4′', hint: 'adds pipes one octave above', ...percent },
      bar3: { name: '2⅔′', hint: 'adds pipes an octave and a fifth above, for a nasal colour', ...percent },
      bar2: { name: '2′', hint: 'adds pipes two octaves above, for brilliance', ...percent },
      click: { name: 'Click', hint: 'the short click of the keys at the start of a note', ...percent },
      percussion: { name: 'Percussion', hint: 'a short, high ping at the start of a note', ...percent },
    } },
    { id: 'pad', name: 'Pad', settings: {
      padType: { name: 'Type', hint: 'what the soft carpet of sound is made of', choices: { warm: 'Warm', glass: 'Glass', voices: 'Voices' } },
      pad: { name: 'Level', hint: 'how loud the pad is in the mix of the four sounds', ...percent },
      padColour: { name: 'Colour', hint: 'from dark and covered to bright and open', ...percent },
      padWidth: { name: 'Width', hint: 'spreads the pad between the left and right speaker', ...percent },
      padDetune: { name: 'Detune', hint: 'spreads the pitch of its voices, from still to a big choir', ...percent },
      padMotion: { name: 'Motion', hint: 'lets the pad change slowly by itself, like drifting clouds', ...percent },
      padSwell: { name: 'Swell', hint: 'how slowly the pad fades in behind the other sounds', ...time(1, 4000) },
    } },
    { id: 'touch', name: 'Touch and length', settings: {
      brightness: { name: 'Brightness', hint: 'more or less treble for all four sounds', ...percent },
      touch: { name: 'Touch', hint: 'how much it matters how hard a note is played', ...percent },
      ring: { name: 'Ring', hint: 'how long piano and electric piano ring while a note is held', ...percent },
      attack: { name: 'Attack', hint: 'how slowly a note fades in. Short is punchy, long is soft', ...time(1, 3000) },
      release: { name: 'Release', hint: 'how long a note rings after it ends', ...time(10, 4000) },
    } },
    { id: 'movement', name: 'Movement', settings: {
      move: { name: 'Type', hint: 'what moves: the volume, the side it comes from, or a speaker that turns', choices: { tremolo: 'Tremolo', sides: 'Left and right', rotary: 'Rotary speaker' } },
      moveSync: { name: 'Beat |swing', hint: 'moves in time with the song. With Free, Speed decides', choices: { free: 'Free', '4bars': '4 bars', '2bars': '2 bars', '1/1': '1/1', '1/2': '1/2', '1/4': '1/4', '1/8': '1/8', '1/8T': '1/8 triplet', '1/16': '1/16' } },
      movement: { name: 'Amount', alone: 'Movement', hint: 'how strong the movement is', ...percent },
      moveSpeed: { name: 'Speed', hint: 'how fast it moves when Beat is set to Free', min: 0.1, max: 12, log: true, unit: 'Hz' },
      vibrato: { name: 'Vibrato', hint: 'lets the pitch tremble, like a singer', ...percent },
    } },
    { id: 'colour', name: 'Colour', tone: true, settings: {
      age: { name: 'Old tape', hint: 'makes it sound like a worn cassette: dull, wobbly and a little noisy', ...percent },
    } },
  ];
  const SETTINGS = Object.assign({}, ...SECTIONS.map((s) => s.settings));
  // The knobs that matter most, for places without room for all.
  const MAIN = ['brightness', 'touch', 'ring', 'attack', 'release', 'movement'];
  // The knobs every instrument has that this one replaces by its own.
  const REPLACED = ['brightness', 'ring'];

  // The first preset has every setting; the others only name what they change.
  const PRESETS = {
    grand: { name: 'Grand piano', settings: {
      piano: 0.8, hammer: 0.5, felt: 0, honky: 0.05,
      tineType: 'tine', tines: 0, bell: 0.5, bark: 0.4,
      organType: 'wheel', organ: 0, bar16: 0.6, bar8: 0.8, bar4: 0.5, bar3: 0.3, bar2: 0.2, click: 0.3, percussion: 0,
      padType: 'warm', pad: 0, padColour: 0.4, padWidth: 0.8, padDetune: 0.4, padMotion: 0.3, padSwell: 300,
      brightness: 0.5, touch: 0.5, ring: 0.5, attack: 1, release: 260,
      move: 'tremolo', moveSync: 'free', movement: 0, moveSpeed: 5, vibrato: 0, age: 0,
    } },
    felt: { name: 'Felt piano', settings: { hammer: 0.3, felt: 0.8, honky: 0.12, brightness: 0.45, ring: 0.45, release: 420 } },
    honkyTonk: { name: 'Saloon piano', settings: { hammer: 0.75, honky: 0.75, brightness: 0.6, ring: 0.35, release: 160 } },
    stage: { name: 'Stage piano', settings: { piano: 0, tines: 0.8, bell: 0.6, bark: 0.4, move: 'sides', movement: 0.45, moveSpeed: 4.2, release: 300 } },
    reed: { name: 'Reed piano', settings: { piano: 0, tines: 0.8, tineType: 'reed', bell: 0.25, bark: 0.6, movement: 0.4, moveSpeed: 5.6, ring: 0.4, release: 170 } },
    gospel: { name: 'Gospel organ', settings: { piano: 0, organ: 0.8, bar16: 0.8, bar8: 1, bar4: 0.4, bar3: 0.75, bar2: 0.1, click: 0.35, percussion: 0.3, move: 'rotary', movement: 0.65, moveSpeed: 6.4, release: 60 } },
    rockOrgan: { name: 'Rock organ', settings: { piano: 0, organ: 0.8, bar16: 1, bar8: 0.9, bar4: 0.75, bar3: 0.9, bar2: 0.8, click: 0.8, percussion: 0.15, brightness: 0.62, move: 'rotary', movement: 0.9, moveSpeed: 6.8, release: 40 } },
    church: { name: 'Church organ', settings: { piano: 0, organ: 0.55, organType: 'pipe', bar16: 0.8, bar8: 1, bar4: 0.8, bar3: 0.35, bar2: 0.6, click: 0, attack: 30, touch: 0.1, release: 700 } },
    warm: { name: 'Warm carpet', settings: { piano: 0, pad: 0.8, padColour: 0.4, padWidth: 1, padDetune: 0.5, padMotion: 0.4, padSwell: 350, release: 1400 } },
    glass: { name: 'Glass pad', settings: { piano: 0, pad: 0.8, padType: 'glass', padColour: 0.85, padWidth: 1, padDetune: 0.35, padMotion: 0.7, padSwell: 180, brightness: 0.55, release: 2000 } },
    dark: { name: 'Night pad', settings: { piano: 0, pad: 0.8, padColour: 0.12, padWidth: 0.9, padDetune: 0.65, padMotion: 0.8, padSwell: 900, moveSync: '1/1', movement: 0.3, release: 2200 } },
    voices: { name: 'Quiet choir', settings: { piano: 0, pad: 0.8, padType: 'voices', padColour: 0.45, padWidth: 0.9, padDetune: 0.45, padMotion: 0.35, padSwell: 260, vibrato: 0.2, release: 900 } },
    dream: { name: 'Piano on clouds', settings: { piano: 0.75, hammer: 0.4, felt: 0.2, pad: 0.4, padColour: 0.4, padWidth: 1, padMotion: 0.6, padSwell: 900, ring: 0.6, release: 1100 } },
    lofi: { name: 'Lo-fi keys', settings: { piano: 0.35, felt: 0.6, honky: 0.3, tines: 0.65, bell: 0.35, bark: 0.35, brightness: 0.42, movement: 0.2, moveSpeed: 3.5, release: 240, age: 0.65 } },
  };
  const settingsOf = (preset) => ({ preset, ...PRESETS.grand.settings, ...PRESETS[preset].settings });

  const validValue = ({ choices, min, max }, v) => (choices ? Object.hasOwn(choices, v) : Number.isFinite(v) && v >= min && v <= max);
  const valid = (settings) => Boolean(settings) && Object.hasOwn(PRESETS, settings.preset) && Object.entries(SETTINGS).every(([k, s]) => Object.hasOwn(settings, k) && validValue(s, settings[k]));

  // Lengths of notes in ticks.
  const TICKS = { '1/1': 384, '1/2': 192, '1/4': 96, '1/8': 48, '1/8T': 32, '1/16': 24 }, BARS = { '4bars': 4, '2bars': 2 };
  // How long one swing of the movement takes.
  const swingSeconds = ({ moveSync, moveSpeed }, secondsPerTick, barTicks) => (moveSync === 'free' ? 1 / moveSpeed : (TICKS[moveSync] ?? BARS[moveSync] * barTicks) * secondsPerTick);

  // The General MIDI instrument that comes closest: the one of the loudest of the four sounds.
  const gmOf = (s) => [[s.piano, 0], [s.tines, 4], [s.organ, s.organType === 'pipe' ? 19 : 16], [s.pad, 89]].reduce((a, b) => (b[0] > a[0] ? b : a))[1];

  const api = { gmOf, SECTIONS, SETTINGS, PRESETS, MAIN, REPLACED, swingSeconds, settingsOf, valid };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DrumKeys = api;
})(typeof self !== 'undefined' ? self : globalThis);
