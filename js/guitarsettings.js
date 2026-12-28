(function (root) {
  'use strict';

  const percent = { min: 0, max: 1, unit: '%' };
  const time = (min, max) => ({ min, max, log: true, unit: 'ms' });
  const band = { min: -12, max: 12, step: 0.5, unit: 'dB' };
  const speed = (min, max) => ({ min, max, log: true, unit: 'Hz' });
  const power = { name: 'Pedal', hint: 'switches this pedal on or off', toggle: true };
  const beats = { free: 'Free', '1/1': '1/1', '1/2': '1/2', '1/4': '1/4', '1/4T': '1/4 triplet', '1/8D': '1/8 dotted', '1/8': '1/8', '1/8T': '1/8 triplet', '1/16': '1/16' };

  // Everything the panel of the guitar shows, in the order the sound runs through it. `power`: the setting that switches the whole section on. `wide`: it has many knobs and gets twice the width. With `tone`, a section also shows the knobs every instrument has.
  const SECTIONS = [
    { id: 'guitar', name: 'Guitar', settings: {
      guitar: { name: 'Type', hint: 'single coils sound clear and twangy, humbuckers thick, hollow bodies round', choices: { single: 'Single coils', humbucker: 'Humbuckers', hollow: 'Hollow body', steel: 'Steel-string acoustic', nylon: 'Nylon-string acoustic' } },
      pickup: { name: 'Pickup', hint: 'where an electric guitar listens to its strings: warm at the neck, biting at the bridge', ...percent },
      tone: { name: 'Tone |guitar', hint: 'the tone knob on the guitar. Turn it down for a dark, smooth sound', ...percent },
      twelve: { name: '12 strings', hint: 'adds a second, higher string to each one, which shimmers', toggle: true },
    } },
    { id: 'playing', name: 'Playing', wide: true, settings: {
      pick: { name: 'Pick', hint: 'from soft fingertips to a hard pick', ...percent },
      spot: { name: 'Spot', hint: 'where the strings are picked: thin near the bridge, round near the neck', ...percent },
      mute: { name: 'Palm mute', hint: 'the hand rests on the strings, for short, tight notes', ...percent },
      ring: { name: 'Sustain |strings', alone: 'Ring', hint: 'how long the strings ring while a note is held', ...percent },
      touch: { name: 'Touch', hint: 'how much it matters how hard a note is played', ...percent },
      bend: { name: 'Bend', hint: 'lets each note slide up from below, for solos', ...percent },
      vibrato: { name: 'Vibrato', hint: 'lets held notes tremble, like a finger on the string', ...percent },
      release: { name: 'Release', hint: 'how long a note rings after it ends', ...time(10, 2500) },
      double: { name: 'Double', hint: 'plays everything twice, once on the left and once on the right. This makes rock guitars wide', ...percent },
    } },
    { id: 'gate', name: 'Noise gate', power: 'gateOn', settings: {
      gateOn: power,
      gate: { name: 'Threshold', hint: 'cuts off everything quieter than this, for hard stops between notes', ...percent },
    } },
    { id: 'compressor', name: 'Compressor', power: 'compOn', settings: {
      compOn: power,
      comp: { name: 'Amount', hint: 'evens out loud and quiet notes, so they snap and ring longer', ...percent },
    } },
    { id: 'wah', name: 'Wah', power: 'wahOn', settings: {
      wahOn: power,
      wahMode: { name: 'Moved by', hint: 'who moves the pedal: how hard the notes are played, the beat, or nobody', choices: { touch: 'Touch', beat: 'Beat |swing', still: 'Nobody' } },
      wahBeat: { name: 'Beat |swing', hint: 'moves in time with the song. With Free, Speed decides', choices: beats },
      wah: { name: 'Position', hint: 'how far the pedal is pressed at the start, from dull to sharp', ...percent },
      wahDepth: { name: 'Depth', hint: 'how far the pedal moves', ...percent },
      wahSpeed: { name: 'Speed', hint: 'how fast it moves when Beat is set to Free', ...speed(0.1, 10) },
    } },
    { id: 'drive', name: 'Drive pedal', power: 'driveOn', settings: {
      driveOn: power,
      driveType: { name: 'Type', hint: 'a boost pushes the amp, overdrive growls, distortion saws, fuzz falls apart', choices: { boost: 'Boost', overdrive: 'Overdrive', distortion: 'Distortion |pedal', fuzz: 'Fuzz' } },
      drive: { name: 'Drive', hint: 'how strongly the pedal distorts', ...percent },
      driveTone: { name: 'Tone |pedal', hint: 'from dark to sharp', ...percent },
      driveLevel: { name: 'Push', hint: 'how hard the pedal pushes the amp behind it', ...percent },
    } },
    { id: 'amp', name: 'Amp', settings: {
      amp: { name: 'Type', hint: 'from clean to heavily distorted. Gain sets how much', choices: { none: 'No amp', clean: 'Clean amp', vintage: 'Vintage amp', crunch: 'Crunch amp', lead: 'High-gain amp', mega: 'Mega crunch amp', punk: 'Punk amp' } },
      gain: { name: 'Gain', hint: 'how strongly the amp distorts', ...percent },
      bass: { name: 'Bass', hint: 'more or less low end, for a thick or tight sound', ...percent },
      middle: { name: 'Middle', hint: 'turn it down for metal, up for solos that cut through', ...percent },
      treble: { name: 'Treble', hint: 'more or less bite', ...percent },
      presence: { name: 'Presence', hint: 'the sparkle and sizzle at the very top', ...percent },
    } },
    { id: 'cabinet', name: 'Cabinet and microphone', settings: {
      cab: { name: 'Cabinet', hint: 'the box with the loudspeakers. It shapes a guitar as much as the amp', choices: { own: 'Matches the amp', small: 'Small combo', open: 'Open back', stack: 'Big stack', old: 'Old wooden box', radio: 'Pocket radio', none: 'No cabinet' } },
      mic: { name: 'Mic', hint: 'moves the microphone from the edge of the speaker, dark, to its middle, bright', ...percent },
      distance: { name: 'Distance', hint: 'moves the microphone back into the room', ...percent },
    } },
    { id: 'eq', name: 'Equalizer', power: 'eqOn', settings: {
      eqOn: power,
      eq100: { name: '100 Hz', hint: 'turns the boom up or down', ...band },
      eq300: { name: '300 Hz', hint: 'turns the warmth up or down. Too much sounds muddy', ...band },
      eq800: { name: '800 Hz', hint: 'turns the nasal middle up or down', ...band },
      eq2500: { name: '2.5 kHz', hint: 'turns the bite up or down', ...band },
      eq6000: { name: '6 kHz', hint: 'turns the air and hiss up or down', ...band },
    } },
    { id: 'modulation', name: 'Chorus, flanger, phaser', power: 'modOn', settings: {
      modOn: power,
      modType: { name: 'Type', hint: 'chorus shimmers, a flanger whooshes like a jet, a phaser swirls', choices: { chorus: 'Chorus', flanger: 'Flanger', phaser: 'Phaser' } },
      modPlace: { name: 'Place', hint: 'in front of the amp it gets rougher, behind it clearer and wider', choices: { front: 'Before the amp', behind: 'After the amp' } },
      modSpeed: { name: 'Speed', hint: 'how fast it moves', ...speed(0.05, 10) },
      modDepth: { name: 'Depth', hint: 'how far it moves', ...percent },
      modMix: { name: 'Mix', hint: 'how much of the effect is heard', ...percent },
    } },
    { id: 'tremolo', name: 'Tremolo', power: 'tremOn', settings: {
      tremOn: power,
      tremBeat: { name: 'Beat |swing', hint: 'moves in time with the song. With Free, Speed decides', choices: beats },
      tremolo: { name: 'Depth', hint: 'how much the volume goes up and down', ...percent },
      tremSpeed: { name: 'Speed', hint: 'how fast it moves when Beat is set to Free', ...speed(0.5, 16) },
      chop: { name: 'Chop', hint: 'from soft waves to a hard on and off', ...percent },
    } },
    { id: 'echo', name: 'Echo', power: 'echoOn', settings: {
      echoOn: power,
      echoBeat: { name: 'Beat |swing', hint: 'repeats in time with the song. With Free, Time decides', choices: beats },
      echo: { name: 'Level', hint: 'how loud the echo is', ...percent },
      echoTime: { name: 'Time |delay', hint: 'the gap between the echoes when Beat is set to Free', ...time(40, 1200) },
      repeats: { name: 'Repeats', hint: 'how many echoes follow each other', ...percent },
      pingPong: { name: 'Left and right', hint: 'the echoes jump from one side to the other', toggle: true },
    } },
    { id: 'room', name: 'Room', tone: true, settings: {
      spring: { name: 'Spring', hint: 'the metallic reverb inside old guitar amps, known from surf music', ...percent },
    } },
  ];
  const SETTINGS = Object.assign({}, ...SECTIONS.map((s) => s.settings));
  // The knobs that matter most, for places without room for all.
  const MAIN = ['gain', 'bass', 'middle', 'treble', 'presence', 'ring'];
  // The knobs every instrument has that this one replaces by its own.
  const REPLACED = ['brightness', 'ring', 'drive', 'chorus'];

  const GROUPS = { clean: 'Clean', rock: 'Rock and blues', metal: 'Metal', solo: 'Solo', acoustic: 'Acoustic', special: 'Special' };
  const HEAVY = { guitar: 'humbucker', pickup: 0.9, pick: 0.7, spot: 0.3, release: 35, double: 1 };
  const NO_AMP = { amp: 'none', cab: 'none', tone: 1, pickup: 0.5 };
  // The first preset has every setting; the others only name what they change.
  const PRESETS = {
    crystal: { name: 'Crystal clean', group: 'clean', settings: {
      guitar: 'single', pickup: 0.45, tone: 0.9, twelve: false,
      pick: 0.5, spot: 0.45, mute: 0, ring: 0.5, touch: 0.5, bend: 0, vibrato: 0, release: 90, double: 0,
      gateOn: false, gate: 0.4, compOn: false, comp: 0.5,
      wahOn: false, wahMode: 'touch', wahBeat: '1/4', wah: 0.2, wahDepth: 0.7, wahSpeed: 2,
      driveOn: false, driveType: 'overdrive', drive: 0.5, driveTone: 0.5, driveLevel: 0.5,
      amp: 'clean', gain: 0.2, bass: 0.5, middle: 0.5, treble: 0.5, presence: 0.5,
      cab: 'own', mic: 0.5, distance: 0.15,
      eqOn: false, eq100: 0, eq300: 0, eq800: 0, eq2500: 0, eq6000: 0,
      modOn: false, modType: 'chorus', modPlace: 'behind', modSpeed: 0.7, modDepth: 0.5, modMix: 0.6,
      tremOn: false, tremBeat: 'free', tremolo: 0.6, tremSpeed: 5, chop: 0.2,
      echoOn: false, echoBeat: '1/8D', echo: 0.35, echoTime: 320, repeats: 0.4, pingPong: false,
      spring: 0.1,
    } },
    jazz: { name: 'Jazz club', group: 'clean', settings: { guitar: 'hollow', pickup: 0.05, tone: 0.35, pick: 0.35, spot: 0.7, gain: 0.15, cab: 'old', mic: 0.35, treble: 0.4, spring: 0.12 } },
    funk: { name: 'Funky scratch', group: 'clean', settings: { pickup: 0.7, tone: 1, pick: 0.7, spot: 0.3, ring: 0.35, release: 30, compOn: true, comp: 0.65, gain: 0.15, bass: 0.35, treble: 0.6, spring: 0 } },
    country: { name: 'Country twang', group: 'clean', settings: { pickup: 1, tone: 1, pick: 0.8, spot: 0.15, compOn: true, comp: 0.7, gain: 0.35, treble: 0.6, echoOn: true, echoBeat: 'free', echoTime: 115, echo: 0.3, repeats: 0.1 } },
    eighties: { name: 'Eighties chorus', group: 'clean', settings: { pickup: 0.65, compOn: true, comp: 0.5, gain: 0.1, modOn: true, modSpeed: 0.6, modDepth: 0.65, modMix: 0.85, release: 180 } },
    surf: { name: 'Surf wave', group: 'clean', settings: { pickup: 0.85, tone: 1, pick: 0.8, spot: 0.2, amp: 'vintage', gain: 0.12, treble: 0.6, tremOn: true, tremolo: 0.45, tremSpeed: 6.5, spring: 0.75 } },
    floating: { name: 'Floating echoes', group: 'clean', settings: { pickup: 0.3, release: 500, compOn: true, comp: 0.6, modOn: true, modSpeed: 0.3, modDepth: 0.5, modMix: 0.6, echoOn: true, echo: 0.6, repeats: 0.65, pingPong: true, spring: 0.25 } },
    blues: { name: 'Smoky blues', group: 'rock', settings: { guitar: 'hollow', pickup: 0.35, tone: 0.7, amp: 'vintage', gain: 0.45, middle: 0.6, spring: 0.2 } },
    classic: { name: 'Classic rock', group: 'rock', settings: { guitar: 'humbucker', pickup: 0.8, pick: 0.6, spot: 0.35, amp: 'crunch', gain: 0.4, middle: 0.6, release: 45, double: 0.8, spring: 0 } },
    arena: { name: 'Arena rock', group: 'rock', settings: { ...HEAVY, amp: 'crunch', gain: 0.65, driveOn: true, driveType: 'boost', drive: 0.4, presence: 0.55, distance: 0.45, spring: 0.05 } },
    garage: { name: 'Garage band', group: 'rock', settings: { pickup: 0.9, pick: 0.8, amp: 'vintage', gain: 0.8, cab: 'small', driveOn: true, driveType: 'overdrive', drive: 0.45, driveTone: 0.6, distance: 0.55, release: 50, spring: 0.12 } },
    punk: { name: 'Punk power', group: 'rock', settings: { ...HEAVY, pick: 0.85, amp: 'punk', gain: 0.5, spring: 0 } },
    grunge: { name: 'Grunge', group: 'rock', settings: { ...HEAVY, amp: 'crunch', gain: 0.5, driveOn: true, driveType: 'distortion', drive: 0.55, driveTone: 0.4, cab: 'stack', middle: 0.45, spring: 0 } },
    jangle: { name: 'Indie jangle', group: 'rock', settings: { pickup: 0.75, twelve: true, compOn: true, comp: 0.5, amp: 'vintage', gain: 0.2, treble: 0.58, double: 0.5, release: 120 } },
    metal: { name: 'Modern metal', group: 'metal', settings: { ...HEAVY, gateOn: true, gate: 0.4, amp: 'lead', gain: 0.55, middle: 0.42, spring: 0, distance: 0.05 } },
    thrash: { name: 'Thrash', group: 'metal', settings: { ...HEAVY, pickup: 1, pick: 0.9, spot: 0.15, gateOn: true, gate: 0.5, driveOn: true, driveType: 'overdrive', drive: 0.15, driveTone: 0.7, driveLevel: 0.7, amp: 'lead', gain: 0.65, middle: 0.28, treble: 0.6, spring: 0, distance: 0 } },
    tight: { name: 'Low and tight', group: 'metal', settings: { ...HEAVY, pick: 0.95, spot: 0.1, mute: 0.45, ring: 0.4, release: 15, gateOn: true, gate: 0.65, driveOn: true, driveType: 'overdrive', drive: 0.1, driveTone: 0.75, driveLevel: 0.8, amp: 'lead', gain: 0.5, bass: 0.42, presence: 0.6, spring: 0, distance: 0 } },
    wall: { name: 'Wall of crunch', group: 'metal', settings: { ...HEAVY, amp: 'mega', gain: 0.5, spring: 0, distance: 0.1 } },
    doom: { name: 'Doom', group: 'metal', settings: { ...HEAVY, pickup: 0.35, tone: 0.6, ring: 0.7, driveOn: true, driveType: 'fuzz', drive: 0.55, driveTone: 0.35, amp: 'crunch', gain: 0.55, bass: 0.62, cab: 'stack', mic: 0.4, release: 90, spring: 0.05 } },
    singing: { name: 'Singing solo', group: 'solo', settings: { guitar: 'humbucker', pickup: 0.35, tone: 0.75, ring: 0.8, vibrato: 0.5, bend: 0.25, amp: 'lead', gain: 0.5, middle: 0.65, echoOn: true, echoBeat: '1/4', echo: 0.35, repeats: 0.35, release: 90, spring: 0.05 } },
    guitarHero: { name: 'Stadium hero', group: 'solo', settings: { guitar: 'humbucker', pickup: 0.95, ring: 0.8, vibrato: 0.4, driveOn: true, driveType: 'overdrive', drive: 0.35, amp: 'lead', gain: 0.6, middle: 0.6, modOn: true, modDepth: 0.35, modMix: 0.4, echoOn: true, echo: 0.4, repeats: 0.45, pingPong: true, release: 70, spring: 0 } },
    talking: { name: 'Talking wah', group: 'solo', settings: { pickup: 0.7, ring: 0.65, vibrato: 0.3, wahOn: true, wah: 0.15, wahDepth: 0.75, amp: 'crunch', gain: 0.55, spring: 0.1 } },
    bluesSolo: { name: 'Crying blues', group: 'solo', settings: { pickup: 0.1, tone: 0.8, ring: 0.7, vibrato: 0.45, bend: 0.5, driveOn: true, driveType: 'overdrive', drive: 0.4, amp: 'vintage', gain: 0.45, middle: 0.6, spring: 0.3 } },
    steel: { name: 'Western guitar', group: 'acoustic', settings: { ...NO_AMP, guitar: 'steel', release: 120, distance: 0.2, spring: 0 } },
    twelve: { name: 'Twelve strings', group: 'acoustic', settings: { ...NO_AMP, guitar: 'steel', twelve: true, release: 160, distance: 0.2, spring: 0 } },
    nylon: { name: 'Nylon strings', group: 'acoustic', settings: { ...NO_AMP, guitar: 'nylon', pick: 0.3, spot: 0.6, release: 140, distance: 0.25, spring: 0 } },
    requinto: { name: 'Bachata lead', group: 'acoustic', settings: { ...NO_AMP, guitar: 'steel', pick: 0.62, spot: 0.12, ring: 0.42, vibrato: 0.15, touch: 0.6, compOn: true, comp: 0.6, driveOn: true, driveType: 'boost', drive: 0.1, driveLevel: 0.75, eqOn: true, eq100: -5, eq300: -2, eq2500: 2.5, modOn: true, modSpeed: 0.9, modDepth: 0.3, modMix: 0.5, echoOn: true, echoBeat: '1/8', echo: 0.14, repeats: 0.2, release: 110, distance: 0.1, spring: 0 } },
    segunda: { name: 'Bachata rhythm', group: 'acoustic', settings: { ...NO_AMP, guitar: 'steel', tone: 0.8, pick: 0.4, spot: 0.5, ring: 0.3, mute: 0.12, touch: 0.6, double: 0.35, compOn: true, comp: 0.4, driveOn: true, driveType: 'boost', drive: 0.1, driveLevel: 0.6, eqOn: true, eq100: -2, eq300: -1.5, release: 50, distance: 0.2, spring: 0 } },
    latin: { name: 'Latin lead', group: 'acoustic', settings: { ...NO_AMP, guitar: 'nylon', pick: 0.85, spot: 0.15, ring: 0.4, compOn: true, comp: 0.4, modOn: true, modSpeed: 0.8, modDepth: 0.35, modMix: 0.5, echoOn: true, echoBeat: '1/8', echo: 0.2, repeats: 0.2, release: 70, spring: 0 } },
    sixties: { name: 'Sixties fuzz', group: 'special', settings: { pickup: 0.6, ring: 0.7, driveOn: true, driveType: 'fuzz', drive: 0.6, driveTone: 0.65, amp: 'vintage', gain: 0.35, cab: 'open', release: 50, spring: 0.15 } },
    swirl: { name: 'Purple swirl', group: 'special', settings: { pickup: 0.6, amp: 'vintage', gain: 0.4, modOn: true, modType: 'phaser', modPlace: 'front', modSpeed: 0.45, modDepth: 0.8, modMix: 0.9, spring: 0.15 } },
    jet: { name: 'Jet engine', group: 'special', settings: { ...HEAVY, amp: 'crunch', gain: 0.6, modOn: true, modType: 'flanger', modSpeed: 0.12, modDepth: 0.85, modMix: 0.8, spring: 0 } },
    helicopter: { name: 'Helicopter', group: 'special', settings: { ...HEAVY, double: 0.6, ring: 0.8, amp: 'crunch', gain: 0.45, tremOn: true, tremBeat: '1/16', tremolo: 1, chop: 0.8, spring: 0 } },
    robotWah: { name: 'Dancing wah', group: 'special', settings: { pickup: 0.8, compOn: true, comp: 0.6, wahOn: true, wahMode: 'beat', wahBeat: '1/4', wah: 0.1, wahDepth: 0.85, gain: 0.3, release: 60, spring: 0.05 } },
    radio: { name: 'Pocket radio', group: 'special', settings: { pickup: 0.8, amp: 'crunch', gain: 0.55, cab: 'radio', release: 60, distance: 0, spring: 0 } },
  };
  const settingsOf = (preset) => ({ preset, ...PRESETS.crystal.settings, ...PRESETS[preset].settings });

  const validValue = ({ choices, toggle, min, max }, v) => (choices ? Object.hasOwn(choices, v) : toggle ? typeof v === 'boolean' : Number.isFinite(v) && v >= min && v <= max);
  const valid = (settings) => Boolean(settings) && Object.hasOwn(PRESETS, settings.preset) && Object.entries(SETTINGS).every(([k, s]) => Object.hasOwn(settings, k) && validValue(s, settings[k]));

  // Lengths of notes in ticks.
  const TICKS = { '1/1': 384, '1/2': 192, '1/4': 96, '1/4T': 64, '1/8D': 72, '1/8': 48, '1/8T': 32, '1/16': 24 };
  // Three pedals can follow the song, each with its own length in seconds.
  function swingSeconds(s, secondsPerTick) {
    const of = (beat, free) => (beat === 'free' ? free : TICKS[beat] * secondsPerTick);
    return { wah: of(s.wahBeat, 1 / s.wahSpeed), tremolo: of(s.tremBeat, 1 / s.tremSpeed), echo: of(s.echoBeat, s.echoTime / 1000) };
  }

  // The General MIDI instrument that comes closest.
  const DRIVEN = { none: 27, clean: 27, vintage: 29, crunch: 29, lead: 30, mega: 30, punk: 30 };
  const gmOf = (s) => (s.guitar === 'nylon' ? 24 : s.guitar === 'steel' ? 25 : s.mute > 0.6 ? 28 : s.driveOn && s.driveType !== 'boost' ? 30 : s.guitar === 'hollow' && s.amp === 'clean' ? 26 : DRIVEN[s.amp]);

  const api = { gmOf, SECTIONS, SETTINGS, PRESETS, GROUPS, MAIN, REPLACED, swingSeconds, settingsOf, valid };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DrumGuitar = api;
})(typeof self !== 'undefined' ? self : globalThis);
