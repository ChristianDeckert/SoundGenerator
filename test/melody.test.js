const test = require('node:test');
const assert = require('node:assert');
const M = require('../js/melody.js');
const P = require('../js/project.js');
const X = require('../js/exports.js');
const { createInstruments } = require('../js/instruments.js');
const { createSynth } = require('../js/synth.js');
const { createKeys } = require('../js/keys.js');
const { createGuitar } = require('../js/guitar.js');
const { createWind } = require('../js/wind.js');

const project = (...names) => {
  const p = P.newProject();
  for (const n of names) p.loops.push(P.newLoop(p, M.STARTERS.find((s) => s.name === n), p.loops[0]));
  p.loop = p.loops.at(-1)?.id ?? null;
  return p;
};

test('chords are named and built from the key', () => {
  assert.deepEqual(['I', 'vi', 'V7', 'bVII', 'ii7', 'Imaj7', 'viidim'].map((c) => M.chordName(c, 0)), ['C', 'Am', 'G7', 'B♭', 'Dm7', 'Cmaj7', 'Bdim']);
  assert.equal(M.chordName('i', 9), 'Am');
  for (const list of [...Object.values(M.CHOICES), ...Object.values(M.PROGRESSIONS).map((p) => p.chords)]) for (const c of list) assert.ok(M.parse(c).tones);
  assert.throws(() => M.parse('H'));
});

test('every style writes playable notes in every time signature, at every fullness', () => {
  for (const [style, { family }] of Object.entries(M.STYLES).filter(([id]) => id !== 'own')) for (const meter of Object.keys(P.METERS)) for (const energy of [0, 0.3, 0.5, 0.8, 1]) {
    const p = project(), [instrument] = M.FIRST_STYLE[family], loop = { ...P.newLoop(p, { ...M.STARTERS[0], instrument, style, bars: 4 }), meter, energy };
    P.writeLoop(loop);
    const size = P.loopTicks(loop) / 4;
    for (let bar = 0; bar < 4; bar++) assert.ok(loop.notes.some((n) => n.t >= bar * size && n.t < (bar + 1) * size), `${style} ${meter} ${energy} leaves bar ${bar + 1} empty`);
    assert.ok(loop.notes.every((n) => Number.isInteger(n.t) && n.l > 0 && n.t + n.l <= P.loopTicks(loop) + 6 && n.p >= 21 && n.p <= 108 && n.v >= 1 && n.v <= 127), `${style} ${meter}`);
  }
});

test('the first bass note and the lowest strummed note are the root of the chord', () => {
  for (let key = 0; key < 12; key++) for (const [instrument, style] of [['finger', 'roots'], ['steel', 'strum'], ['rock', 'power']]) {
    const loop = P.newLoop(project(), { ...M.STARTERS[0], instrument, style, key });
    loop.chords.forEach((chord, bar) => {
      const first = loop.notes.filter((n) => n.t === bar * 384).map((n) => n.p);
      assert.equal(Math.min(...first) % 12, (key + M.parse(chord).offset) % 12, `${style} ${M.chordName(chord, key)}`);
    });
  }
});

test('the same settings give the same notes, another idea gives others', () => {
  const [loop] = project('Rock riff').loops, first = JSON.stringify(loop.notes), seen = new Set();
  P.writeLoop(loop);
  assert.equal(JSON.stringify(loop.notes), first);
  for (loop.seed = 1; loop.seed < 12; loop.seed++) { P.writeLoop(loop); seen.add(JSON.stringify(loop.notes)); }
  assert.ok(seen.size > 3);
});

test('an empty loop stays as written', () => {
  for (const starter of M.EMPTY) {
    const p = project(), loop = P.newLoop(p, starter);
    p.loops.push(loop); p.loop = loop.id;
    assert.deepEqual(loop.notes, []);
    loop.notes.push({ t: 0, l: 48, p: 60, v: 96 });
    P.writeLoop(loop);
    assert.equal(loop.notes.length, 1);
    assert.ok(P.validate(JSON.parse(JSON.stringify(p))));
  }
});

test('a second loop takes over key and chords and gets its own mixer number', () => {
  const { loops: [a, b] } = project('Pop piano', 'Bachata bass');
  assert.deepEqual([b.key, b.mode, b.chords], [a.key, a.mode, a.chords]);
  assert.notEqual(a.mixer, b.mixer);
});

test('projects with loops survive saving, and damaged ones are refused', () => {
  const p = project('Pop piano', 'Rock bass');
  p.song.clips.push({ id: 'c', track: p.song.tracks[0].id, start: 0, loop: p.loops[0].id, length: 384, offset: 0 });
  assert.ok(P.validate(JSON.parse(JSON.stringify(p))));
  for (const damage of [(q) => { q.loops[0].style = 'pick'; }, (q) => { q.loops[0].style = 'walking'; }, (q) => { q.loop = 'gone'; }, (q) => { q.loops[0].notes[0].p = 500; }, (q) => { q.loops[0].chords.pop(); }, (q) => { q.song.clips[0].loop = 'gone'; }]) {
    const q = JSON.parse(JSON.stringify(p));
    damage(q);
    assert.throws(() => P.validate(q));
  }
});

test('version 2 projects are upgraded without losing anything', () => {
  const p = P.newProject(), old = JSON.parse(JSON.stringify(p));
  old.version = 2; delete old.loops; delete old.loop;
  assert.deepEqual(P.validate(old), JSON.parse(JSON.stringify(p)));
});

test('a block plays its loop from the right place and stops with the block', () => {
  const p = project('Pop piano'), [loop] = p.loops, size = P.loopTicks(loop), track = p.song.tracks[2].id;
  p.song.clips.push({ id: 'c', track, start: 384, loop: loop.id, length: size + 384, offset: 384 });
  assert.deepEqual(P.songLoops(p).map(({ start, from, length }) => [start, from, length]), [[384, 384, null], [size, 0, 768]]);
  const notes = P.loopNotes(p, P.songLoops(p));
  assert.ok(notes.every((n) => n.at >= 384 && n.at + n.length <= 384 + size + 384));
  p.song.tracks[2].muted = true;
  assert.equal(P.songLoops(p).length, 0);
});

test('loops together last as long as the longest and leave out what is off', () => {
  const p = project('Blues guitar', 'Rock bass');
  p.loops[1].bars = 4; p.loops[1].chords = M.fitChords(p.loops[1].chords, 4); P.writeLoop(p.loops[1]);
  p.loop = p.loops[1].id;
  assert.deepEqual(P.jamOf(p), { loops: [p.loops[1]], beat: null, ticks: 4 * 384, meter: '4/4' });
  p.loops[0].along = true;
  assert.equal(P.jamOf(p).ticks, 12 * 384);
  assert.equal(P.jamPasses(p).length, 1 + 3);
  p.loops[0].along = false;
  assert.equal(P.jamOf(p).ticks, 4 * 384);
});

test('the open loop sets the time signature of loops that play together', () => {
  const p = project('Blues guitar', 'Rock bass');
  p.loops[1].meter = '3/4'; p.loops[0].along = true; p.loop = p.loops[1].id;
  assert.equal(P.jamOf(p).meter, '3/4');
});

test('the highest notes of every instrument are valid sound', () => {
  for (const id of Object.keys(M.INSTRUMENTS)) for (const m of [undefined, 1]) {
    const { left } = render(id, [{ t: 0, l: 48, p: 120, v: 100, m }]);
    assert.ok(left.every(Number.isFinite), id);
  }
});

test('MIDI gives every loop a track of its own next to the drums', () => {
  const p = project('Pop piano', 'Rock bass'), pattern = p.patterns[0];
  p.loops[0].along = true;
  const bytes = X.midi(p, { events: P.events(p, pattern), melodies: P.loopNotes(p, P.jamPasses(p)), meter: '4/4', ticks: 1536 });
  assert.deepEqual([bytes[9], bytes[11]], [1, 3]);
  let at = 14;
  const programs = [], open = [];
  while (at < bytes.length) {
    assert.equal(String.fromCharCode(...bytes.slice(at, at + 4)), 'MTrk');
    const end = at + 8 + new DataView(bytes.buffer).getUint32(at + 4);
    let i = at + 8, sounding = 0;
    while (i < end) {
      while (bytes[i++] & 128);
      const status = bytes[i++], kind = status >> 4;
      if (status === 0xff) { i++; i += bytes[i] + 1; } else if (kind === 12) programs.push(bytes[i++]); else { sounding += kind === 9 ? 1 : -1; i += 2; }
    }
    assert.equal(i, end);
    open.push(sounding);
    at = end;
  }
  assert.deepEqual(programs, [0, 34]);
  assert.deepEqual(open, [0, 0, 0]);
});

const instruments = createInstruments(44100, createSynth, createKeys, createGuitar, createWind);
const render = (instrument, notes, more = {}) => instruments.renderLoop({ instrument, tone: { ...M.toneOf(instrument), chorus: 0, space: 0 }, notes, ticks: 192, spt: 60 / 120 / 96, swing: 0, humanize: 0, lfoSeconds: 0.25, ...more });

test('every instrument plays in tune, at a sensible level, and falls silent', () => {
  assert.deepEqual(Object.keys(instruments.SOUNDS).sort(), Object.keys(M.INSTRUMENTS).sort());
  for (const id of Object.keys(M.INSTRUMENTS)) for (const p of [36, 52, 64, 76]) {
    const { left, right } = render(id, [{ t: 0, l: 180, p, v: 100 }]), f = 440 * 2 ** ((p - 69) / 12);
    const strength = (cents) => [1, 2, 3].reduce((sum, h) => {
      const w = (2 * Math.PI * f * h * 2 ** (cents / 1200)) / 44100;
      let a = 0, b = 0;
      for (let i = 0; i < 30000; i++) { const y = left[i + 3000] * Math.sin((Math.PI * i) / 30000); a += y * Math.cos(w * i); b += y * Math.sin(w * i); }
      return sum + a * a + b * b;
    }, 0);
    const here = Math.max(strength(-8), strength(0), strength(8));
    for (const off of [-60, 60]) assert.ok(here > strength(off) * 1.5, `${id} at ${p} is out of tune`);
    const peak = Math.max(...[left, right].map((x) => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0)));
    assert.ok(peak > 0.05 && peak < 1, `${id} at ${p}: peak ${peak}`);
    assert.ok(Math.abs(left.at(-1)) < 1e-4);
  }
});

test('higher velocity is louder, muted notes are shorter, and swing delays off-beat sixteenths', () => {
  const energy = (x, from = 0) => x.slice(from).reduce((e, y) => e + y * y, 0), note = { t: 0, l: 180, p: 52, v: 110 };
  for (const id of ['piano', 'steel', 'finger']) assert.ok(energy(render(id, [note]).left) > 3 * energy(render(id, [{ ...note, v: 50 }]).left));
  const muted = render('rock', [{ ...note, m: 1 }]).left, free = render('rock', [note]).left;
  assert.ok(energy(muted, 26000) / energy(muted) < 0.3 * (energy(free, 26000) / energy(free)));
  const first = (swing) => render('piano', [{ ...note, t: 24 }], { swing }).left.findIndex((y) => Math.abs(y) > 0.001);
  assert.ok(Math.abs(first(100) - first(0) - 8 * (60 / 120 / 96) * 44100) < 200);
  assert.throws(() => render('kazoo', [note]));
});

test('every family has a first style, an empty loop and its note ranges', () => {
  const families = Object.keys(M.FAMILIES);
  assert.deepEqual([...new Set(Object.values(M.INSTRUMENTS).map((i) => i.family))].sort(), [...families].sort());
  for (const table of [M.FIRST_STYLE, M.RANGES]) assert.deepEqual(Object.keys(table), families);
  assert.deepEqual(M.EMPTY.map((s) => M.chipOf(s.instrument)), [...M.READY_FAMILIES, ...Object.keys(M.MAKERS)]);
  assert.deepEqual(families.filter((f) => !M.READY_FAMILIES.includes(f)), ['wind']);
  for (const f of families) {
    const [instrument, style] = M.FIRST_STYLE[f];
    assert.ok(M.INSTRUMENTS[instrument].family === f && M.STYLES[style].family === f && Number.isInteger(M.RANGES[f].middle) && Number.isInteger(M.RANGES[f].typed), f);
  }
  for (const s of M.STARTERS) assert.ok(M.styleFits(s.style, s.instrument), s.name);
  for (const [id, { family }] of Object.entries(M.STYLES)) if (family === 'synth') assert.ok(!M.styleFits(id, 'piano') && !M.styleFits(id, 'synth') && M.styleFits(id, 'warmPad'), id);
});

const REFERENCE = {
  violin: 'strings', violins: 'strings', orchestra: 'strings', spiccato: 'steel', pizzicato: 'steel', tremolo: 'strings', cello: 'strings',
  megaSaw: 'strings', hoover: 'strings', hardLead: 'epiano', acid: 'epiano', syncLead: 'epiano', chip: 'epiano', polySynth: 'strings', choir: 'strings', darkPad: 'strings', sawBass: 'finger', growl: 'finger', subBass: 'finger',
  sawLead: 'epiano', squareLead: 'epiano', synthPluck: 'epiano', synthBell: 'epiano', supersaw: 'strings', warmPad: 'strings', bass808: 'finger', reese: 'finger', romanesco: 'epiano' };
const peakOf = ({ left, right }) => Math.max(...[left, right].map((x) => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0)));

test('synths are as loud as the instruments they stand next to, and chords do not clip', () => {
  const chords = [[57, 60, 64], [53, 60, 65], [55, 59, 62]].flatMap((c, i) => c.map((p) => ({ t: i * 192, l: 184, p, v: 90 }))), bass = [33, 41, 36, 43].map((p, i) => ({ t: i * 144, l: 136, p, v: 100 }));
  const level = (id, notes) => { const { left, right } = render(id, notes, { ticks: 576 }); return 10 * Math.log10([left, right].reduce((sum, x) => x.reduce((e, y) => e + y * y, sum), 0) / left.length); };
  for (const [id, like] of Object.entries(REFERENCE)) {
    const notes = like === 'finger' ? bass : like === 'steel' ? chords.map((c) => ({ ...c, l: 24 })) : chords, off = level(id, notes) - level(like, notes);
    assert.ok(Math.abs(off) < 3, `${id} is ${off} dB off`);
    for (const chord of [[36, 40, 43, 48], [60, 64, 67, 71]]) assert.ok(peakOf(render(id, chord.map((p) => ({ t: 0, l: 180, p, v: 127 })))) < 1, id);
  }
});

test('synths stay clean from the lowest to the highest note at every slider extreme', () => {
  for (const id of Object.keys(REFERENCE)) for (const p of [24, 60, 108]) for (let bits = 0; bits < 32; bits++) {
    const tone = Object.fromEntries(['brightness', 'ring', 'drive', 'chorus', 'space'].map((k, i) => [k, (bits >> i) & 1]));
    if (M.hasSynth(id)) tone.synth = M.toneOf(id).synth;
    for (const x of Object.values(render(id, [{ t: 0, l: 60, p, v: 127 }], { ticks: 48, tone })).slice(0, 2)) {
      const mean = x.reduce((a, y) => a + y, 0) / x.length;
      assert.ok(Math.abs(mean) < 0.01, `${id} at ${p}: ${mean}`);
    }
  }
});

test('real guitars and basses have no buzz above their loudspeaker, and lose brightness while they ring', () => {
  const above = (x, hz) => { const w = Math.exp((-2 * Math.PI * hz) / 44100); let low = [0, 0, 0], all = 0, high = 0; for (const y of x) { let z = y; for (let k = 0; k < 3; k++) { low[k] = w * low[k] + (1 - w) * z; z -= low[k]; } all += y * y; high += z * z; } return 10 * Math.log10(high / all); };
  const chord = (id) => render(id, [40, 47, 52].map((p) => ({ t: 0, l: 380, p, v: 110 })), { ticks: 384 }).left;
  assert.ok(above(chord('crunch'), 7000) < above(chord('rock'), 7000) - 6);
  for (const id of ['finger', 'pick', 'slap', 'steel', 'nylon', 'clean']) {
    const x = render(id, [{ t: 0, l: 380, p: 40, v: 100 }], { ticks: 384 }).left;
    assert.ok(above(x.slice(44100, 60000), 1200) < above(x.slice(400, 16300), 1200) - 3, id);
  }
});

test('guitars have an amplifier whose knobs shape the tone, and older guitars get theirs', () => {
  assert.deepEqual(Object.keys(instruments.AMPS), Object.keys(M.AMPS));
  const p = project('Arena rock guitar', 'Rock bass'), old = JSON.parse(JSON.stringify(p));
  for (const k of ['amp', 'bass', 'middle', 'treble', 'presence']) delete old.loops[0].tone[k];
  assert.deepEqual(P.validate(old).loops[0].tone, p.loops[0].tone);
  assert.equal(p.loops[1].tone.amp, undefined);
  const damaged = JSON.parse(JSON.stringify(p)); damaged.loops[0].tone.amp = 'toString';
  assert.throws(() => P.validate(damaged));
  const chord = [45, 52, 57].map((n) => ({ t: 0, l: 180, p: n, v: 110 })), at = (x, f) => { let a = 0, b = 0; for (let i = 0; i < 30000; i++) { const w = (2 * Math.PI * f * i) / 44100; a += x[i] * Math.cos(w); b += x[i] * Math.sin(w); } return a * a + b * b; };
  for (const [knob, f] of [['bass', 110], ['middle', 660], ['treble', 2200]]) {
    const [low, high] = [0, 1].map((v) => at(render('crunch', chord, { tone: { ...M.toneOf('crunch'), chorus: 0, space: 0, [knob]: v } }).left, f));
    assert.ok(high / low > 30, knob);
  }
  for (const amp of Object.keys(M.AMPS)) for (const drive of [0, 1]) { const peak = peakOf(render('metal', chord, { tone: { ...M.toneOf('metal'), amp, drive } })); assert.ok(peak > 0.05 && peak < 1.5, `${amp} ${drive}: ${peak}`); }
});

test('the mega crunch amp distorts most, without more fizz, and is silent between muted notes', () => {
  const play = (amp, notes) => render('crunch', notes, { ticks: 384, tone: { ...M.toneOf('crunch'), amp, chorus: 0, space: 0 } }).left, power = (t, l, m) => [40, 47, 52].map((p) => ({ t, l, p, v: 110, ...(m && { m }) }));
  const energy = (x) => x.reduce((a, y) => a + y * y, 0) / x.length;
  // The more a wave is distorted, the less its peaks stand out.
  const crest = (x) => { const part = x.slice(2000, 40000); return 10 * Math.log10(part.reduce((a, y) => Math.max(a, y * y), 0) / energy(part)); };
  const fizz = (x) => { const w = Math.exp((-2 * Math.PI * 7000) / 44100), low = [0, 0, 0]; let high = 0; for (const y of x) { let z = y; for (let k = 0; k < 3; k++) { low[k] = w * low[k] + (1 - w) * z; z -= low[k]; } high += z * z; } return high / x.length / energy(x); };
  const chord = Object.fromEntries(['crunch', 'lead', 'mega', 'punk'].map((amp) => [amp, play(amp, power(0, 380))]));
  for (const amp of ['crunch', 'lead']) assert.ok(crest(chord.mega) < crest(chord[amp]) - 1, amp);
  assert.ok(fizz(chord.mega) < fizz(chord.punk));
  const spt = 60 / 120 / P.PPQ, from = Math.round(150 * spt * 44100), muted = play('mega', [...power(0, 20, 1), ...power(192, 20, 1)]);
  assert.ok(energy(muted.slice(from, from + 4000)) < energy(muted.slice(0, 4000)) / 1e4);
});

test('bright high synth notes add no wrong tones', () => {
  const n = 16384, f = 440 * 2 ** (15 / 12);
  for (const id of ['sawLead', 'squareLead', 'synthPluck', 'acid', 'syncLead', 'chip']) {
    const { left } = render(id, [{ t: 0, l: 180, p: 84, v: 127 }], { tone: { ...M.toneOf(id), brightness: 1, chorus: 0, space: 0 } });
    const at = (hz) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { const y = left[i + 2000] * (0.42 - 0.5 * Math.cos((2 * Math.PI * i) / n) + 0.08 * Math.cos((4 * Math.PI * i) / n)), w = (2 * Math.PI * hz * i) / 44100; a += y * Math.cos(w); b += y * Math.sin(w); } return a * a + b * b; };
    // Folded overtones land between the real ones.
    const wrong = [];
    for (let k = 0; k < 16; k++) for (const part of [0.25, 0.4, 0.5, 0.6, 0.75]) wrong.push(at((k + part) * f));
    assert.ok(10 * Math.log10(Math.max(...wrong) / at(f)) < -40, id);
  }
});

test('the instruments run on their own, as in the worker', () => {
  const alone = require('node:vm').runInNewContext(`(${createInstruments})(44100, ${createSynth}, ${createKeys}, ${createGuitar}, ${createWind})`), notes = [{ t: 0, l: 40, p: 60, v: 90 }], settings = (id) => ({ instrument: id, tone: M.toneOf(id), notes, ticks: 48, spt: 0.005, swing: 0, humanize: 0, lfoSeconds: 0.25 });
  for (const id of Object.keys(M.INSTRUMENTS)) assert.deepEqual([...alone.renderLoop(settings(id)).left.slice(0, 3000)], [...instruments.renderLoop(settings(id)).left.slice(0, 3000)], id);
});

test('tones are compared by value, whatever the order of their keys', () => {
  const reversed = (x) => Object.fromEntries(Object.entries(x).reverse().map(([k, v]) => [k, typeof v === 'object' ? reversed(v) : v]));
  for (const id of ['piano', 'crunch', 'romanesco']) {
    const tone = M.toneOf(id);
    assert.ok(M.sameTone(tone, reversed(tone)), id);
    assert.ok(!M.sameTone(tone, { ...tone, space: 0.9 }) && !M.sameTone(tone, { ...tone, more: 1 }) && !M.sameTone({ ...tone, more: 1 }, tone), id);
  }
  const tone = M.toneOf('romanesco');
  assert.ok(!M.sameTone(tone, { ...tone, synth: { ...tone.synth, cutoff: 999 } }));
  assert.ok(!M.sameTone(tone, M.toneOf('romanesco', 'wall')));
});

test('a loop can remember the saved sound it came from', () => {
  const p = project('Pop piano'), [loop] = p.loops, copy = () => JSON.parse(JSON.stringify(p));
  p.loop = loop.id;
  assert.ok(P.validate(copy()));
  loop.sound = 'fabc';
  assert.equal(P.validate(copy()).loops[0].sound, 'fabc');
  for (const wrong of [3, null, {}]) { loop.sound = wrong; assert.throws(() => P.validate(copy()), /loops/); }
});
