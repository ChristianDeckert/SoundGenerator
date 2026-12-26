const test = require('node:test');
const assert = require('node:assert');
const M = require('../js/melody.js');
const P = require('../js/project.js');
const X = require('../js/exports.js');
const { createInstruments } = require('../js/instruments.js');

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
  old.version = 2; delete old.loops; delete old.loop; delete old.withBeat;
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

test('beat and loops together last as long as the longest and leave out what is off', () => {
  const p = project('Blues guitar', 'Rock bass');
  p.loops[1].bars = 4; p.loops[1].chords = M.fitChords(p.loops[1].chords, 4); P.writeLoop(p.loops[1]);
  assert.equal(P.jamOf(p).ticks, 12 * 384);
  assert.equal(P.jamPasses(p).length, 1 + 3);
  assert.equal(Math.floor(Math.max(...P.jamEvents(p).map((e) => e.tick)) / 384), 11);
  p.loops[0].muted = true; p.withBeat = false;
  assert.equal(P.jamOf(p).ticks, 4 * 384);
  assert.equal(P.jamEvents(p).length, 0);
});

test('MIDI gives every loop a track of its own next to the drums', () => {
  const p = project('Pop piano', 'Rock bass'), pattern = p.patterns[0];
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

const instruments = createInstruments(44100);
const render = (instrument, notes, more = {}) => instruments.renderLoop({ instrument, tone: { ...M.toneOf(instrument), chorus: 0, space: 0 }, notes, ticks: 192, spt: 60 / 120 / 96, swing: 0, humanize: 0, ...more });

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
