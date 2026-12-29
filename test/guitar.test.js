const test = require('node:test');
const assert = require('node:assert');
const M = require('../js/melody.js');
const G = require('../js/guitarsettings.js');
const { createSynth } = require('../js/synth.js');
const { createKeys } = require('../js/keys.js');
const { createGuitar } = require('../js/guitar.js');
const { createWind } = require('../js/wind.js');
const { createInstruments } = require('../js/instruments.js');

const SR = 44100, SPT = 60 / 120 / 96, fresh = () => createInstruments(SR, createSynth, createKeys, createGuitar, createWind), instruments = fresh();
const chord = [40, 47, 52].map((p) => ({ t: 0, l: 240, p, v: 104 })), single = [{ t: 0, l: 240, p: 57, v: 104 }];
const render = (settings, notes = chord, ticks = 288, by = instruments) => by.renderLoop({ instrument: 'jalapeno', tone: { ...M.toneOf('jalapeno'), space: 0, synth: settings }, notes, ticks, spt: SPT, swing: 0, humanize: 0, lfoSeconds: G.swingSeconds(settings, SPT) });
const energy = (x, from = 0, to = x.length) => { let e = 0; for (let i = Math.round(from); i < to; i++) e += x[i] * x[i]; return e / (to - from); };
const strength = (x, f, from, size) => { let a = 0, b = 0; for (let i = 0; i < size; i++) { const y = x[from + i] * Math.sin((Math.PI * i) / size) ** 2, w = (2 * Math.PI * f * i) / SR; a += y * Math.cos(w); b += y * Math.sin(w); } return a * a + b * b; };
const hz = (p) => 440 * 2 ** ((p - 69) / 12), dB = (ratio) => 10 * Math.log10(ratio);
const plain = { ...G.settingsOf('crystal'), spring: 0, distance: 0 };
const range = (x, low, high) => { let e = 0; for (let f = low; f < high; f *= 1.02) e += strength(x, f, 3000, 8192); return e; };
const sharp = (x) => dB(range(x, 1800, 5000) / range(x, 80, 1000));

test('every preset is complete, valid, in a group, close in loudness, centered and silent at the end', () => {
  for (const [id, { group }] of Object.entries(G.PRESETS)) {
    const settings = G.settingsOf(id);
    assert.ok(G.valid(settings) && Object.hasOwn(G.GROUPS, group), id);
    assert.deepEqual(Object.keys(settings).sort(), ['preset', ...Object.keys(G.SETTINGS)].sort());
    const { left, right } = render(settings), loud = Math.sqrt((energy(left, 0, 1.2 * SR) + energy(right, 0, 1.2 * SR)) / 2);
    assert.ok(loud > 0.05 && loud < 0.16, `${id}: ${loud}`);
    for (const x of [left, right]) {
      assert.ok(Math.abs(x.reduce((a, y) => a + y, 0) / x.length) < 1e-4, id);
      assert.ok(energy(x, x.length - 0.1 * SR) < energy(x, 0, SR) / 1e4, id);
    }
  }
  assert.ok(G.MAIN.every((id) => Object.hasOwn(G.SETTINGS, id)));
  for (const section of G.SECTIONS) if (section.power) assert.ok(section.settings[section.power].toggle, section.id);
});

test('every guitar plays the right note through every amplifier', () => {
  for (const guitar of Object.keys(G.SETTINGS.guitar.choices)) for (const amp of Object.keys(G.SETTINGS.amp.choices)) for (const p of [40, 57, 76]) {
    const { left } = render({ ...plain, guitar, amp }, [{ ...single[0], p }]), at = (cents) => [1, 2, 3].reduce((sum, h) => sum + strength(left, h * hz(p) * 2 ** (cents / 1200), 4000, 32768), 0);
    assert.ok(Math.max(at(-6), at(0), at(6)) > 3 * Math.max(at(-40), at(40)), `${guitar} ${amp} ${p}`);
  }
});

test('no setting at its limit breaks the sound', () => {
  const on = Object.fromEntries(G.SECTIONS.filter((s) => s.power).map((s) => [s.power, true])), all = { ...plain, ...on, twelve: true, double: 1, spring: 1, release: 20, echoBeat: 'free', echoTime: 60 };
  const extremes = [all, { ...all, gain: 1, drive: 1, driveLevel: 1, comp: 1, bass: 1, treble: 1, presence: 1, bend: 1, vibrato: 1, eq100: 12, modType: 'flanger', modPlace: 'front', repeats: 1, distance: 1 }];
  const notes = [{ t: 0, l: 20, p: 24, v: 127 }, { t: 6, l: 12, p: 108, v: 127, m: 1 }];
  for (const base of extremes) for (const [id, x] of Object.entries(G.SETTINGS)) for (const v of x.choices ? Object.keys(x.choices) : x.toggle ? [true, false] : [x.min, x.max]) {
    const { left, right } = render({ ...base, [id]: v }, notes, 48);
    // The limiter keeps everything below 1, so a sound that runs away shows in how often it is at work and in what is left at the end.
    for (const x of [left, right]) {
      let hot = 0;
      for (const y of x) if (!(Math.abs(y) <= 0.8)) hot++;
      assert.ok(hot < x.length * 0.01, `${id} ${v}: ${hot} of ${x.length}`);
      assert.ok(energy(x, x.length - 2205) < 1e-4, `${id} ${v} rings on`);
    }
  }
});

test('echoes die away before the loop ends, however far apart they are', () => {
  for (const bpm of [60, 120]) for (const more of [{ echoBeat: '1/1', repeats: 1 }, { echoBeat: '1/1', repeats: 0.65, pingPong: true }, { echoBeat: '1/4', repeats: 1 }]) {
    const settings = { ...plain, mute: 1, echoOn: true, echo: 1, ...more }, spt = 60 / bpm / 96, swings = G.swingSeconds(settings, spt);
    const { left, right } = instruments.renderLoop({ instrument: 'jalapeno', tone: { ...M.toneOf('jalapeno'), space: 0, synth: settings }, notes: [{ ...single[0], l: 24 }], ticks: 96, spt, swing: 0, humanize: 0, lfoSeconds: swings });
    const both = left.map((y, i) => y + right[i]), round = swings.echo * (more.pingPong ? 2 : 1), size = Math.round(0.2 * SR);
    let last = 0, first = 0;
    for (let i = 0; i + size < both.length; i += size) { const e = energy(both, i, i + size); if (i < SR) first = Math.max(first, e); if (i > both.length - round * SR) last = Math.max(last, e); }
    assert.ok(dB(last / first) < -38, `${bpm} ${JSON.stringify(more)}: ${dB(last / first)}`);
  }
});

test('every setting can be heard', () => {
  // Some only matter together with others.
  const NEEDS = { wahBeat: { wahMode: 'beat', wahSpeed: 3.7 }, eqOn: { eq800: 12 }, wahSpeed: { wahMode: 'beat', wahBeat: 'free' }, echoTime: { echoBeat: 'free' }, pick: { amp: 'none', cab: 'none', tone: 1 }, gate: { mute: 0.6 }, pingPong: { double: 1 }, gateOn: { mute: 0.6, gate: 1 } };
  const slow = ['release', 'echo', 'spring'], soft = chord.map((n) => ({ ...n, l: 150, v: 70 }));
  const silent = [];
  for (const section of G.SECTIONS) for (const [id, x] of Object.entries(section.settings)) {
    const base = { ...plain, ...(section.power && { [section.power]: true }), ...NEEDS[id] };
    const values = x.choices ? Object.keys(x.choices) : x.toggle ? [false, true] : [x.min, x.max], heard = values.map((v) => render({ ...base, [id]: v }, soft, 384));
    for (let k = 1; k < heard.length; k++) {
      let apart = -Infinity;
      for (const side of ['left', 'right']) {
        const a = heard[0][side], b = heard[k][side], top = Math.max(energy(a, 0, SR), energy(b, 0, SR));
        for (let i = 0; i + 4410 <= Math.min(a.length, b.length); i += 4410) { let gap = 0; for (let j = i; j < i + 4410; j++) gap += (a[j] - b[j]) ** 2; apart = Math.max(apart, dB(gap / 4410 / top)); }
      }
      if (apart < (slow.includes(id) ? -35 : -26)) silent.push(`${id} ${values[k]}: ${apart}`);
    }
  }
  assert.deepEqual(silent, []);
});

test('the knobs do what they say', () => {
  const left = (more, notes) => render({ ...plain, ...more }, notes).left, rock = { guitar: 'humbucker', amp: 'crunch' };
  assert.ok(sharp(left({ pickup: 1 })) > sharp(left({ pickup: 0 })) + 3);
  assert.ok(sharp(left({ tone: 1 })) > sharp(left({ tone: 0 })) + 8);
  assert.ok(sharp(left({ ...rock, gain: 1 })) > sharp(left({ ...rock, gain: 0 })) + 3);
  assert.ok(sharp(left({ ...rock, mic: 1 })) > sharp(left({ ...rock, mic: 0 })) + 6);
  assert.ok(sharp(left({ ...rock, treble: 1 })) > sharp(left({ ...rock, treble: 0 })) + 6);
  const late = (x) => energy(x, 0.6 * SR, 1.1 * SR) / energy(x, 0, 0.2 * SR);
  assert.ok(late(left({ mute: 1 })) < late(left({ mute: 0 })) / 20);
  assert.ok(late(left({ ring: 1 })) > 2 * late(left({ ring: 0 })));
  // A compressor lets the end of a note come up, a gate shuts behind it.
  assert.ok(late(left({ compOn: true, comp: 1 })) > 1.3 * late(left({})));
  const after = (more) => { const x = left({ ...rock, gain: 0.9, mute: 0.8, ...more }); return energy(x, 0.6 * SR, 1.1 * SR); };
  assert.ok(after({ gateOn: true, gate: 0.8 }) < after({}) / 100);
  const side = ({ left: a, right: b }) => dB(energy(a.map((y, i) => y - b[i])) / energy(a.map((y, i) => y + b[i])));
  assert.ok(side(render({ ...plain, ...rock })) < -40 && side(render({ ...plain, ...rock, double: 1 })) > -10);
  const high = left({ twelve: true }, [{ ...single[0], p: 45 }]), alone = left({}, [{ ...single[0], p: 45 }]);
  // The higher string fills the gap that the picking spot leaves in the sixth overtone.
  const sum = (x, parts) => parts.reduce((all, k) => all + strength(x, k * hz(45), 1000, 32768), 0), octave = (x) => sum(x, [6]) / sum(x, [1, 3, 5, 7]);
  assert.ok(octave(high) > 1.5 * octave(alone));
});

test('gain and pedals change the sound, not how loud it is in the mix', () => {
  const loud = (more) => dB(energy(render({ ...plain, guitar: 'humbucker', amp: 'crunch', ...more }).left, 0, 1.2 * SR)), base = loud({});
  for (const more of [{ gain: 0 }, { gain: 1 }, { amp: 'mega' }, { amp: 'clean' }, { cab: 'radio' }, { compOn: true, comp: 1 }, ...Object.keys(G.SETTINGS.driveType.choices).map((driveType) => ({ driveOn: true, driveType, drive: 1 }))]) assert.ok(Math.abs(loud(more) - base) < 3.5, `${JSON.stringify(more)}: ${loud(more) - base}`);
});

test('echo and tremolo follow the tempo of the song', () => {
  const swings = G.swingSeconds({ ...plain, echoBeat: '1/8D', tremBeat: '1/16', wahBeat: 'free', wahSpeed: 4 }, SPT);
  assert.deepEqual(swings, { wah: 0.25, tremolo: 0.125, echo: 0.375 });
  const x = render({ ...plain, mute: 1, echoOn: true, echoBeat: '1/4', echo: 1, repeats: 0.5 }, [{ ...single[0], l: 24 }]).left;
  assert.ok(energy(x, 0.5 * SR, 0.56 * SR) > 20 * energy(x, 0.42 * SR, 0.48 * SR));
  const chopped = render({ ...plain, tremOn: true, tremBeat: '1/4', tremolo: 1, chop: 1 }).left;
  assert.ok(energy(chopped, 0.2 * SR, 0.3 * SR) < energy(chopped, 0.45 * SR, 0.55 * SR) / 50);
});

test('palm-muted notes stay short, and a loop always sounds the same', () => {
  const settings = G.settingsOf('metal'), muted = render(settings, chord.map((n) => ({ ...n, m: 1 }))).left, free = render(settings).left;
  assert.ok(energy(muted, 0.7 * SR, SR) < energy(free, 0.7 * SR, SR) / 100);
  for (const id of ['metal', 'singing', 'twelve']) {
    const other = fresh();
    render(G.settingsOf(id), chord.map((n) => ({ ...n, l: 900 })), 960, other);
    assert.deepEqual(render(G.settingsOf(id), chord, 288, other).left, render(G.settingsOf(id), chord, 288, fresh()).left, id);
  }
});

test('damaged settings are refused', () => {
  const settings = G.settingsOf('metal');
  for (const change of [{ preset: 'toString' }, { release: 1 }, { amp: 'constructor' }, { gain: null }, { gateOn: 1 }, { eq100: 13 }, { mic: NaN }]) assert.ok(!G.valid({ ...settings, ...change }), JSON.stringify(change));
  const { mic, ...missing } = settings;
  assert.ok(!G.valid(missing) && !G.valid(null) && !G.valid(undefined));
});

test('it has its own amplifier, and MIDI files name the guitar that comes closest', () => {
  assert.ok(!M.hasAmp('jalapeno') && M.hasAmp('crunch') && !('amp' in M.toneOf('jalapeno')));
  assert.deepEqual(['crystal', 'jazz', 'steel', 'nylon', 'classic', 'metal'].map((id) => G.gmOf(G.settingsOf(id))), [27, 26, 25, 24, 29, 30]);
});
