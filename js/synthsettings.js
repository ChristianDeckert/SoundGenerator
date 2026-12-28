(function (root) {
  'use strict';

  const percent = { min: 0, max: 1, unit: '%' }, both = { min: -1, max: 1, unit: '%' };
  const time = (min, max) => ({ min, max, log: true, unit: 'ms' });

  // Everything the panel of the synth shows, in its order. With `tone`, a section also shows the knobs every instrument has. A setting has a range, `choices` or, with `toggle`, just on and off.
  const SECTIONS = [
    { id: 'saw', name: 'Saws', settings: {
      voices: { name: 'Voices', hint: 'how many saws play each note. More sound bigger', min: 1, max: 8, step: 1 },
      detune: { name: 'Detune', hint: 'spreads the pitch of the voices, from clean to a thick swarm', ...percent },
      width: { name: 'Width', hint: 'spreads the voices between the left and right speaker', ...percent },
      sync: { name: 'Sync', hint: 'tears the saw apart into a sharp, screaming tone', ...percent },
      noise: { name: 'Noise', hint: 'adds hiss, like wind or breath', ...percent },
      octave: { name: 'Octave up', hint: 'every second voice plays an octave higher', toggle: true },
      restart: { name: 'Restart', hint: 'all voices begin together at every note, for a harder start', toggle: true },
    } },
    { id: 'sub', name: 'Second oscillator', settings: {
      subShape: { name: 'Wave', hint: 'saw is rich and sharp, square is hollow', choices: { saw: 'Saw', square: 'Square' } },
      sub: { name: 'Level', hint: 'how loud the second oscillator is. An octave lower it adds weight', ...percent },
      subOctave: { name: 'Octave', hint: 'how much lower or higher the second oscillator plays', min: -2, max: 2, step: 1 },
      subDetune: { name: 'Detune', hint: 'puts the second oscillator slightly out of tune, so both beat against each other', ...both },
      subPhase: { name: 'Phase', hint: 'shifts one wave against the other. Move it with the LFO for a hollow, swirling tone', ...percent },
      subInvert: { name: 'Invert', hint: 'turns the second wave upside down', toggle: true },
    } },
    { id: 'filter', name: 'Filter', graph: true, settings: {
      filter: { name: 'Type', hint: 'low-pass keeps the bass, high-pass the treble, band-pass what is in between', choices: { low24: 'Low-pass 24 dB', low12: 'Low-pass 12 dB', band: 'Band-pass', high: 'High-pass' } },
      cutoff: { name: 'Cutoff', hint: 'where the filter starts to cut. The most important knob of a synth', min: 30, max: 16000, log: true, step: 1, unit: 'Hz' },
      resonance: { name: 'Resonance', hint: 'makes the tone at the cutoff stand out, up to a whistle', ...percent },
      keyTrack: { name: 'Key track', hint: 'opens the filter for high notes, so they stay as bright as low ones', ...percent },
      velocityTrack: { name: 'Velocity', hint: 'notes that are played harder sound brighter', ...percent },
    } },
    { id: 'filterEnvelope', name: 'Filter envelope', envelope: ['filterAttack', 'filterDecay', 'filterSustain', 'filterRelease'], settings: {
      filterTarget: { name: 'Moves', hint: 'what this envelope moves at every note', choices: { cutoff: 'Cutoff', sync: 'Sync', subPhase: 'Phase', pitch: 'Pitch' } },
      filterAmount: { name: 'Amount', hint: 'how far it moves. To the left it moves the other way', ...both },
      filterAttack: { name: 'Attack', hint: 'how long it takes to get there', ...time(1, 5000) },
      filterDecay: { name: 'Decay |envelope', hint: 'how fast it falls afterwards', ...time(5, 5000) },
      filterSustain: { name: 'Sustain |envelope', hint: 'where it stays while the note is held', ...percent },
      filterRelease: { name: 'Release', hint: 'how fast it goes back after the note', ...time(5, 4000) },
    } },
    { id: 'envelope', name: 'Volume envelope', envelope: ['attack', 'decay', 'sustain', 'release'], settings: {
      attack: { name: 'Attack', hint: 'how slowly a note fades in. Short is punchy, long is soft', ...time(1, 5000) },
      decay: { name: 'Decay |envelope', hint: 'how fast a note gets quieter after its start', ...time(5, 5000) },
      sustain: { name: 'Sustain |envelope', hint: 'how loud a note stays while it is held', ...percent },
      release: { name: 'Release', hint: 'how long a note rings after it ends', ...time(5, 4000) },
    } },
    { id: 'lfo', name: 'LFO', settings: {
      lfoTarget: { name: 'Moves', hint: 'what swings up and down all the time. On Cutoff it wobbles', choices: { cutoff: 'Cutoff', pitch: 'Pitch', sync: 'Sync', subPhase: 'Phase', noise: 'Noise', level: 'Volume', pan: 'Pan' } },
      lfoShape: { name: 'Shape', hint: 'how it swings: smoothly, in one direction, on and off, or by chance', choices: { triangle: 'Triangle', saw: 'Saw', square: 'Square', random: 'Random' } },
      lfoSync: { name: 'Beat |swing', hint: 'swings in time with the song. With Free, Speed decides', choices: { free: 'Free', '4bars': '4 bars', '2bars': '2 bars', '1/1': '1/1', '1/2': '1/2', '1/4': '1/4', '1/8': '1/8', '1/8T': '1/8 triplet', '1/16': '1/16' } },
      lfoSpeed: { name: 'Speed', hint: 'how fast it swings when Beat is set to Free', min: 0.05, max: 20, log: true, unit: 'Hz' },
      lfoAmount: { name: 'Amount', hint: 'how far it swings', ...percent },
      lfoFade: { name: 'Fade in', hint: 'lets the swinging begin gradually after the start of a note', ...time(1, 4000) },
      lfoRestart: { name: 'Restart', hint: 'begins again at every note', toggle: true },
      lfoInvert: { name: 'Invert', hint: 'swings the other way round', toggle: true },
    } },
    { id: 'pitch', name: 'Pitch and glide', settings: {
      transpose: { name: 'Transpose', hint: 'plays everything higher or lower, 12 are one octave', min: -24, max: 24, step: 1, unit: 'semitones' },
      fine: { name: 'Fine', hint: 'tunes the synth in hundredths of a semitone', min: -100, max: 100, step: 1, unit: 'cents' },
      glide: { name: 'Glide', hint: 'slides from one note to the next. Turn it all the way down to switch it off', min: 0, max: 1000, step: 1, unit: 'ms' },
      mono: { name: 'One note', hint: 'only one note at a time, as on old synths. Overlapping notes flow into each other', toggle: true },
      glideHeld: { name: 'Only connected', hint: 'slides only between notes that overlap', toggle: true },
      glideFar: { name: 'Longer when far', hint: 'takes the glide time per octave, so big jumps slide longer', toggle: true },
    } },
    { id: 'arp', name: 'Arpeggiator', settings: {
      arp: { name: 'Order', hint: 'plays the notes of a chord one after another', choices: { off: 'Off', up: 'Up', down: 'Down', upDown: 'Up and down', random: 'Random' } },
      arpRate: { name: 'Speed', hint: 'how fast the notes follow each other', choices: { '1/4': '1/4', '1/8': '1/8', '1/8T': '1/8 triplet', '1/16': '1/16', '1/16T': '1/16 triplet', '1/32': '1/32' } },
      arpRange: { name: 'Octaves', hint: 'over how many octaves the notes climb', min: 1, max: 4, step: 1 },
      arpGate: { name: 'Length', hint: 'how long each note is, from short and choppy to connected', min: 0.1, max: 1, unit: '%' },
    } },
    { id: 'phaser', name: 'Colour', tone: true, settings: {
      phaser: { name: 'Phaser', hint: 'a swirling sound, like a jet flying past', ...percent },
      phaserSpeed: { name: 'Phaser speed', hint: 'how fast it swirls', min: 0.05, max: 8, log: true, unit: 'Hz' },
    } },
  ];
  const SETTINGS = Object.assign({}, ...SECTIONS.map((s) => s.settings));

  // The first preset has every setting; the others only name what they change.
  const PRESETS = {
    classic: { name: 'Classic saw', settings: {
      voices: 2, detune: 0.3, width: 0.4, sync: 0, noise: 0, octave: false, restart: false,
      subShape: 'saw', sub: 0.4, subOctave: -1, subDetune: 0.05, subPhase: 0, subInvert: false,
      filter: 'low24', cutoff: 1800, resonance: 0.2, keyTrack: 0.5, velocityTrack: 0.4,
      filterTarget: 'cutoff', filterAmount: 0.3, filterAttack: 2, filterDecay: 400, filterSustain: 0.4, filterRelease: 200,
      attack: 3, decay: 600, sustain: 0.75, release: 180,
      lfoTarget: 'cutoff', lfoShape: 'triangle', lfoSync: 'free', lfoSpeed: 4, lfoAmount: 0, lfoFade: 1, lfoRestart: true, lfoInvert: false,
      transpose: 0, fine: 0, glide: 0, mono: false, glideHeld: false, glideFar: false,
      arp: 'off', arpRate: '1/16', arpRange: 2, arpGate: 0.7, phaser: 0, phaserSpeed: 0.3,
    } },
    wall: { name: 'Wall of saws', settings: { voices: 8, detune: 0.5, width: 1, sub: 0.35, filter: 'low12', cutoff: 6500, resonance: 0.05, filterAmount: 0.15, filterDecay: 500, sustain: 0.85, release: 350 } },
    screamer: { name: 'Screaming sync', settings: { voices: 2, detune: 0.2, width: 0.5, sync: 0.12, sub: 0.2, filter: 'low12', cutoff: 7000, resonance: 0.1, filterTarget: 'sync', filterAmount: 0.45, filterDecay: 700, filterSustain: 0.25, glide: 40, sustain: 0.8 } },
    brass: { name: 'Big brass', settings: { voices: 3, detune: 0.35, width: 0.6, sub: 0.45, cutoff: 500, resonance: 0.08, filterAmount: 0.5, filterAttack: 70, filterDecay: 700, filterSustain: 0.65, attack: 25, sustain: 0.9, release: 220 } },
    hollow: { name: 'Hollow swirl', settings: { voices: 1, width: 0, sub: 1, subOctave: 0, subDetune: 0, subPhase: 0.5, subInvert: true, cutoff: 3500, lfoTarget: 'subPhase', lfoSpeed: 0.7, lfoAmount: 0.7, lfoRestart: false, sustain: 0.8, release: 300 } },
    pluck: { name: 'Glass pluck', settings: { voices: 3, detune: 0.25, width: 0.7, octave: true, sub: 0.2, cutoff: 700, resonance: 0.3, filterAmount: 0.6, filterDecay: 220, filterSustain: 0, decay: 700, sustain: 0, release: 350 } },
    running: { name: 'Running lights', settings: { voices: 2, detune: 0.2, width: 0.6, cutoff: 900, resonance: 0.35, filterAmount: 0.35, filterDecay: 180, filterSustain: 0.1, decay: 350, sustain: 0.3, release: 160, lfoSync: '4bars', lfoAmount: 0.35, lfoRestart: false, arp: 'upDown', arpRate: '1/16', arpRange: 2, arpGate: 0.6 } },
    sunrise: { name: 'Slow sunrise', settings: { voices: 6, detune: 0.4, width: 1, noise: 0.08, sub: 0.4, cutoff: 600, resonance: 0.12, filterAmount: 0.4, filterAttack: 2200, filterDecay: 2500, filterSustain: 0.6, filterRelease: 1500, attack: 700, sustain: 1, release: 1600, lfoSpeed: 0.2, lfoAmount: 0.15, lfoRestart: false, phaser: 0.3, phaserSpeed: 0.15 } },
    deep: { name: 'Deep bass', settings: { voices: 1, width: 0, restart: true, subShape: 'square', sub: 0.8, subDetune: 0, cutoff: 350, resonance: 0.2, filterAmount: 0.4, filterDecay: 180, filterSustain: 0.15, sustain: 0.8, release: 60, mono: true } },
    wobble: { name: 'Wobble bass', settings: { voices: 3, detune: 0.3, width: 0.3, subShape: 'square', sub: 0.7, cutoff: 600, resonance: 0.45, filterAmount: 0, lfoSync: '1/8', lfoAmount: 0.65, sustain: 1, release: 60, mono: true, glide: 60, glideHeld: true } },
    squelch: { name: 'Squelchy bass', settings: { voices: 1, width: 0, sub: 0, cutoff: 280, resonance: 0.85, keyTrack: 0.3, velocityTrack: 0.8, filterAmount: 0.55, filterDecay: 200, filterSustain: 0, sustain: 0.7, release: 40, mono: true, glide: 70, glideHeld: true } },
    robot: { name: 'Robot chatter', settings: { voices: 2, sync: 0.2, sub: 0.3, subShape: 'square', cutoff: 1100, resonance: 0.65, filterAmount: 0, lfoShape: 'random', lfoSync: '1/16', lfoAmount: 0.7, lfoRestart: false, sustain: 0.9, release: 80 } },
    wind: { name: 'Night wind', settings: { voices: 1, sub: 0, noise: 1, filter: 'band', cutoff: 900, resonance: 0.8, keyTrack: 1, filterAmount: 0, lfoSpeed: 0.3, lfoAmount: 0.3, lfoRestart: false, attack: 600, sustain: 1, release: 1200 } },
  };
  const settingsOf = (preset) => ({ preset, ...PRESETS.classic.settings, ...PRESETS[preset].settings });

  const validValue = ({ choices, toggle, min, max, step }, v) => (choices ? Object.hasOwn(choices, v) : toggle ? typeof v === 'boolean' : Number.isFinite(v) && v >= min && v <= max && (step !== 1 || Number.isInteger(v)));
  const valid = (settings) => Boolean(settings) && Object.hasOwn(PRESETS, settings.preset) && Object.entries(SETTINGS).every(([k, s]) => Object.hasOwn(settings, k) && validValue(s, settings[k]));

  // Lengths of notes in ticks.
  const TICKS = { '1/1': 384, '1/2': 192, '1/4': 96, '1/8': 48, '1/8T': 32, '1/16': 24, '1/16T': 16, '1/32': 12 };

  const BARS = { '4bars': 4, '2bars': 2 };
  // How long one swing of the LFO takes.
  const swingSeconds = ({ lfoSync, lfoSpeed }, secondsPerTick, barTicks) => (lfoSync === 'free' ? 1 / lfoSpeed : (TICKS[lfoSync] ?? BARS[lfoSync] * barTicks) * secondsPerTick);

  // Plays held notes one after another, on a grid that ends after `ticks`. The order starts again with every new chord.
  function arpeggiate(notes, { arp, arpRate, arpRange, arpGate }, ticks) {
    if (arp === 'off' || !notes.length) return notes;
    const size = TICKS[arpRate], out = [];
    const held = notes.map((n) => { const from = Math.min(Math.round(n.t / size), Math.ceil(ticks / size) - 1); return { n, from, to: Math.max(from + 1, Math.round((n.t + n.l) / size)) }; });
    let chord = '', index = 0;
    for (let step = 0, end = Math.max(...held.map((h) => h.to)); step < end; step++) {
      const now = held.filter((h) => step >= h.from && step < h.to).map((h) => h.n).sort((a, b) => a.p - b.p || b.v - a.v).filter((n, i, all) => n.p !== all[i - 1]?.p);
      const name = now.map((n) => n.p).join();
      if (name !== chord) { chord = name; index = 0; }
      if (!now.length) continue;
      const up = Array.from({ length: arpRange }, (_, octave) => now.map((n) => ({ p: n.p + 12 * octave, v: n.v }))).flat().filter((n) => n.p <= 120);
      const order = arp === 'down' ? up.toReversed() : arp === 'upDown' ? [...up, ...up.slice(1, -1).reverse()] : up;
      const at = arp === 'random' ? Math.imul((step + 1) ^ 0x5bd1e995, 0x9e3779b1) >>> 16 : index;
      out.push({ t: step * size, l: Math.max(1, size * arpGate), ...order[at % order.length] });
      index++;
    }
    return out;
  }

  // The knobs every instrument has that this one replaces by its own.
  const REPLACED = ['brightness', 'ring'];
  const api = { SECTIONS, SETTINGS, PRESETS, REPLACED, MAIN: ['cutoff', 'resonance', 'detune', 'attack', 'release'], swingSeconds, settingsOf, valid, arpeggiate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DrumSynth = api;
})(typeof self !== 'undefined' ? self : globalThis);
