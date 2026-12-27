const test = require('node:test');
const assert = require('node:assert');
const { createHash } = require('node:crypto');
const { SR } = require('../js/engine.js');
const { createEffects } = require('../js/effects.js');
const P = require('../js/project.js');
const X = require('../js/exports.js');

const FX = createEffects(SR);
const at120 = 60 / 120 / P.PPQ;
const top = (x) => x.reduce((m, y) => Math.max(m, Math.abs(y)), 0);
const distance = (a, b) => a.reduce((m, y, i) => Math.max(m, Math.abs(y - b[i])), 0);
const settings = (reverb = {}, delay = {}, secondsPerTick = at120) => ({ reverb: { ...FX.SHARED.reverb, ...reverb }, delay: { ...FX.SHARED.delay, ...delay }, secondsPerTick });
const wave = (n, step = 3) => Float32Array.from({ length: n }, (_, i) => 0.6 * Math.sin((i * i) / 9000 + i / step) * Math.exp(-i / 4000));
const impulse = (n) => { const x = new Float32Array(n); x[0] = 1; return x; };

// Feeds the same sound into both effects, in blocks.
function run(shared, left, right = left, block = left.length) {
  const L = new Float32Array(left.length), R = new Float32Array(left.length);
  for (let i = 0; i < left.length; i += block) {
    const send = [left.subarray(i, i + block), right.subarray(i, i + block)];
    shared.process(send, send, L.subarray(i, i + block), R.subarray(i, i + block), send[0].length);
  }
  return [L, R];
}

const hit = (seconds, more = {}) => { const x = wave(9000, 3 + (more.mixer ?? 1)); return { mixer: 1, name: 'x', seconds, gain: 1, pan: 0, left: x, right: x.map((y) => y * 0.7), ...more }; };
const mixerWith = (strips, shared = {}, limiter = true) => ({ master: { ...FX.NEUTRAL_STRIP, limiter }, ...settings(shared.reverb, shared.delay), strips: Object.fromEntries(Object.entries(strips).map(([n, s]) => [n, { ...FX.NEUTRAL_CHANNEL, ...s }])) });

test('projects of versions 1 to 3 are upgraded once, with neutral sends', () => {
  const make = (version) => {
    const p = P.newProject();
    p.version = version;
    p.mixer.strips = { 3: { ...FX.NEUTRAL_STRIP, drive: 0.4 } };
    delete p.mixer.reverb; delete p.mixer.delay;
    if (version < 3) { delete p.loops; delete p.loop; }
    if (version < 2) { delete p.song; delete p.mixer; }
    return JSON.parse(JSON.stringify(p));
  };
  for (const version of [1, 2, 3]) {
    const p = P.validate(make(version)), text = JSON.stringify(p);
    assert.equal(p.version, 6);
    assert.ok(!('withBeat' in p));
    assert.deepEqual({ reverb: p.mixer.reverb, delay: p.mixer.delay }, FX.SHARED);
    if (version > 1) assert.deepEqual(p.mixer.strips[3], { ...FX.NEUTRAL_CHANNEL, drive: 0.4 });
    assert.ok(!('reverb' in p.mixer.master));
    assert.equal(JSON.stringify(P.validate(p)), text);
  }
  assert.throws(() => P.validate({ ...make(3), mixer: undefined }), /mixer/);
});

test('sends and shared settings are checked', () => {
  const broken = (change) => { const p = P.newProject(); p.mixer.strips[1] = { ...FX.NEUTRAL_CHANNEL }; change(p.mixer); return () => P.validate(p); };
  broken(() => {})();
  for (const time of Object.keys(FX.DELAY_TICKS)) broken((m) => { m.delay.time = time; })();
  for (const v of [-0.1, 1.1, undefined, 'x', NaN]) {
    assert.throws(broken((m) => { m.strips[1].reverb = v; }), /mixer/);
    assert.throws(broken((m) => { m.strips[1].delay = v; }), /mixer/);
    assert.throws(broken((m) => { m.reverb.size = v; }), /reverb/);
    assert.throws(broken((m) => { m.reverb.tone = v; }), /reverb/);
    assert.throws(broken((m) => { m.delay.repeats = v; }), /delay/);
    assert.throws(broken((m) => { m.delay.tone = v; }), /delay/);
  }
  assert.throws(broken((m) => { m.delay.time = 'toString'; }), /delay/);
  assert.throws(broken((m) => { delete m.reverb; }), /reverb/);
});

// The hashes come from the version before reverb and delay existed.
test('with all sends at zero, mixdown is bit for bit what it was', async () => {
  const strips = { 1: { low: 5, comp: 0.5, volume: 0.8 }, 4: { drive: 0.6, high: -4 } }, hits = [hit(0), hit(0.3, { mixer: 4, pan: -0.4 }), hit(0.45, { mixer: 7, pan: undefined, gain: 1.3 })];
  const hash = createHash('md5'), feed = (k) => { hash.update(Buffer.from(k.left.buffer)).update(Buffer.from(k.right.buffer)); };
  for (const loop of [false, true]) for (const limiter of [false, true]) {
    const options = { hits, seconds: 0.5, loop, mixer: mixerWith(strips, {}, limiter) };
    feed((await X.mixdown(options)).mix);
    await X.mixdown({ ...options, onTrack: feed });
  }
  assert.equal(hash.digest('hex'), 'adcf045bff0d19deb24096ad09f093da');
});

test('an unused effect outputs exact zeros, and a tail ends in exact zeros', () => {
  const shared = FX.createShared(settings({ size: 0 }, { time: '1/16', repeats: 0.2 }));
  assert.equal(top(run(shared, new Float32Array(1000))[0]), 0);
  const [L, R] = run(shared, wave(SR * 8));
  assert.ok(top(L) > 0.05);
  assert.equal(top(L.subarray(SR * 7)) + top(R.subarray(SR * 7)), 0);
});

test('the effects do not depend on the block size and do not feed each other', () => {
  const x = wave(SR), whole = run(FX.createShared(settings()), x, x.map((y) => -y / 2)), blocks = run(FX.createShared(settings()), x, x.map((y) => -y / 2), 128);
  assert.ok(distance(whole[0], blocks[0]) < 1e-6 && distance(whole[1], blocks[1]) < 1e-6);
  const alone = (first, second) => { const L = new Float32Array(SR), R = new Float32Array(SR); FX.createShared(settings()).process(first, second, L, R); return L; };
  const reverb = alone([x, x], null), delay = alone(null, [x, x]);
  assert.ok(distance(run(FX.createShared(settings()), x)[0], reverb.map((y, i) => y + delay[i])) < 1e-6);
});

test('the effects are linear', () => {
  const a = wave(SR), b = wave(SR, 7).map((y) => y * 0.3), make = () => FX.createShared(settings({ size: 1 }));
  const both = run(make(), a.map((y, i) => y + b[i]))[0], one = run(make(), a)[0], other = run(make(), b)[0];
  assert.ok(distance(both, one.map((y, i) => y + other[i])) < 1e-5);
});

test('the source text of the effects works on its own', () => {
  const alone = new Function(`return (${createEffects})(${SR})`)(), x = wave(5000);
  assert.deepEqual(run(alone.createShared(settings()), x), run(FX.createShared(settings()), x));
});

test('echoes follow the tempo and get quieter by at most a quarter', () => {
  for (const [time, bpm] of [['1/8.', 120], ['1/16', 240], ['1/2', 40], ['1/8T', 97], ['1/4.', 73]]) {
    const spt = 60 / bpm / P.PPQ, gap = Math.round(FX.DELAY_TICKS[time] * spt * SR), L = new Float32Array(gap * 3 + 2000), x = impulse(L.length);
    FX.createShared(settings({}, { time, repeats: 1, tone: 1 }, spt)).process(null, [x, x], L, L.slice());
    const peaks = [1, 2, 3].map((n) => { const part = L.subarray(gap * n - 900, gap * n + 900); return part.indexOf(Math.max(...part)) - 900; });
    assert.deepEqual(peaks, [0, 0, 0], `${time} at ${bpm}`);
    assert.ok(L[gap] > 0.8 && L[gap * 2] / L[gap] <= 0.75 && top(L.subarray(0, gap)) === 0);
  }
});

test('reverb lasts as long as its size says', () => {
  const lasts = (size) => {
    const x = impulse(SR * 7), L = new Float32Array(x.length);
    FX.createShared(settings({ size, tone: 1 })).process([x, x], null, L, L.slice());
    const energy = L.reduce((s, y) => s + y * y, 0);
    let left = 0, i = L.length;
    while (left < energy * 1e-6) left += L[--i] ** 2;
    return i / SR;
  };
  assert.ok(Math.abs(lasts(0) - 0.4) < 0.1 && Math.abs(lasts(1) - 6) < 1);
});

test('extreme settings stay bounded', () => {
  const x = Float32Array.from({ length: SR }, (_, i) => Math.sin(i / 11) * ((i * 7919) % 13 > 6 ? 1 : -1)), shared = FX.createShared(settings({ size: 1, tone: 1 }, { time: '1/16', repeats: 1, tone: 1 }));
  const peaks = Array.from({ length: 60 }, () => top(run(shared, x)[0]));
  assert.ok(peaks.every(Number.isFinite) && Math.max(...peaks) < 40 && Math.max(...peaks.slice(40)) < Math.max(...peaks.slice(15, 40)) * 1.05);
});

test('a new delay time or tempo fades over without a jump', () => {
  const x = Float32Array.from({ length: SR * 3 }, (_, i) => 0.5 * Math.sin(i / 30)), L = new Float32Array(x.length), R = L.slice();
  const shared = FX.createShared(settings({}, { repeats: 0 }));
  const part = (from, to) => shared.process(null, [x.subarray(from, to), x.subarray(from, to)], L.subarray(from, to), R.subarray(from, to));
  part(0, SR);
  shared.set(settings({}, { repeats: 0, time: '1/16' }));
  part(SR, SR + 500);
  shared.set(settings({}, { repeats: 0, time: '1/16' }, at120 * 1.37));
  part(SR + 500, SR * 3);
  const steps = L.subarray(SR / 2 + 1).map((y, i) => y - L[SR / 2 + i]);
  assert.ok(top(steps) <= 2 * top(steps.subarray(0, SR / 2 - 10)));
  const gap = Math.round(24 * at120 * 1.37 * SR), fresh = new Float32Array(x.length);
  FX.createShared(settings({}, { repeats: 0, time: '1/16' }, at120 * 1.37)).process(null, [x, x], fresh, R);
  assert.ok(gap > 0 && distance(L.subarray(SR * 2), fresh.subarray(SR * 2)) < 1e-6);
});

test('clearing fades out within 30 ms and leaves nothing behind', () => {
  const shared = FX.createShared(settings({ size: 1 }, { repeats: 1 }));
  run(shared, wave(SR / 4));
  shared.clear();
  const [L] = run(shared, new Float32Array(SR), undefined, 128), end = Math.round(0.03 * SR);
  assert.ok(top(L.subarray(0, 200)) > 0.01 && top(L.subarray(end)) === 0);
  assert.deepEqual(run(shared, wave(3000)), run(FX.createShared(settings({ size: 1 }, { repeats: 1 })), wave(3000)));
});

test('songs get room for the tail, the same in every separate track', async () => {
  const hits = [hit(0), hit(0.79), hit(0.2, { mixer: 2 })], options = (strips, shared) => ({ hits, seconds: 1, loop: false, secondsPerTick: at120, mixer: mixerWith(strips, shared) });
  const length = async (...x) => (await X.mixdown(options(...x))).mix.left.length;
  assert.equal(await length({}), SR);
  assert.equal(await length({ 9: { reverb: 1 } }), SR);
  const tail = Math.ceil(FX.tailSeconds({ reverb: { size: 0.5, tone: 0.5 }, secondsPerTick: at120 }) * SR);
  assert.equal(await length({ 1: { reverb: 0.5 } }), SR + tail);
  const tracks = [];
  await X.mixdown({ ...options({ 1: { reverb: 0.5 } }), onTrack: (k) => { tracks.push(k); } });
  assert.deepEqual(tracks.map((k) => k.left.length), [SR + tail, SR + tail]);
  assert.ok(top(tracks[0].left.subarray(SR + 2000)) > 1e-3 && top(tracks[1].left.subarray(SR + 2000)) === 0);
  const slow = { delay: { time: '1/2', repeats: 1 } }, { mix } = await X.mixdown({ ...options({ 1: { delay: 1 } }, slow), secondsPerTick: 60 / 40 / P.PPQ });
  assert.equal(mix.left.length, SR * 31);
  assert.ok(Math.abs(mix.left[SR * 31 - 1]) < 1e-4 && top(mix.left.subarray(SR * 27)) > 0.01);
  await assert.rejects(X.mixdown({ ...options({ 1: { delay: 1 } }), secondsPerTick: undefined }), /secondsPerTick/);
  await assert.rejects(X.mixdown({ ...options({}), seconds: 901 }), /longer/);
});

test('a loop with sends is seamless and keeps its length', async () => {
  const strips = { 1: { reverb: 0.8 }, 2: { delay: 0.7, volume: 0.6 } }, shared = { reverb: { size: 1 }, delay: { time: '1/8.', repeats: 0.8 } }, seconds = 0.5, length = SR * seconds;
  const hits = [hit(0), hit(0.4, { mixer: 2 })], mixer = mixerWith(strips, shared, false), passes = 24;
  const { mix } = await X.mixdown({ hits, seconds, loop: true, mixer, secondsPerTick: at120 });
  assert.equal(mix.left.length, length);
  const many = Array.from({ length: passes }, (_, n) => hits.map((h) => ({ ...h, seconds: h.seconds + n * seconds }))).flat();
  const long = (await X.mixdown({ hits: many, seconds: seconds * passes, loop: false, mixer, secondsPerTick: at120 })).mix;
  for (const side of ['left', 'right']) assert.ok(distance(mix[side], long[side].subarray(length * (passes - 1), length * passes)) < 1e-3);
});

test('separate tracks with their own reverb and delay add up to the mix', async () => {
  const strips = { 1: { reverb: 0.8, delay: 0.3 }, 2: { delay: 0.7, drive: 0.5 } }, hits = [hit(0), hit(0.4, { mixer: 2 }), hit(0.2, { mixer: 3 })];
  for (const loop of [true, false]) for (const scale of [1, 0.5]) {
    const options = { hits, seconds: 0.5, loop, mixer: mixerWith(strips, {}, false), secondsPerTick: at120 }, tracks = [];
    await X.mixdown({ ...options, scale, onTrack: (k) => { tracks.push(k); } });
    const { mix } = await X.mixdown(options);
    assert.equal(tracks.length, 3);
    for (const side of ['left', 'right']) assert.ok(distance(mix[side], mix[side].map((_, i) => tracks.reduce((s, k) => s + k[side][i], 0) / scale)) < 1e-4);
  }
});

test('playback in small blocks and export give the same result', async () => {
  const strips = { 1: { reverb: 0.8, comp: 0.4 }, 2: { delay: 0.7, drive: 0.5, volume: 0.8 } }, mixer = mixerWith(strips), hits = [hit(0, { pan: undefined }), hit(0.4, { mixer: 2, pan: undefined })];
  const { mix } = await X.mixdown({ hits, seconds: 0.5, loop: false, mixer, secondsPerTick: at120 }), length = mix.left.length, shared = FX.createShared(settings()), master = FX.createStrip({ limiter: true });
  master.set(mixer.master);
  const channels = hits.map((h) => {
    const strip = FX.createStrip(), L = new Float32Array(length + 128), R = L.slice(), at = Math.round(h.seconds * SR);
    strip.set(mixer.strips[h.mixer]);
    h.left.forEach((y, i) => { L[at + i] = y * FX.HEADROOM; R[at + i] = h.right[i] * FX.HEADROOM; });
    return { strip, L, R };
  });
  const out = [new Float32Array(length + 128), new Float32Array(length + 128)];
  for (let i = 0; i + 128 <= length + 128; i += 128) {
    const parts = channels.map(({ strip, L, R }) => { const part = [L.subarray(i, i + 128), R.subarray(i, i + 128)]; strip.process(...part); return part; });
    const [L, R] = out.map((x) => x.subarray(i, i + 128));
    shared.process(parts[0].map((x) => x.map((y) => y * 0.8)), parts[1].map((x) => x.map((y) => y * 0.7)), L, R);
    for (const [l, r] of parts) for (let k = 0; k < 128; k++) { L[k] += l[k]; R[k] += r[k]; }
    master.process(L, R);
  }
  for (const [k, side] of [mix.left, mix.right].entries()) assert.ok(distance(side.subarray(0, length - 128), out[k].subarray(master.latency)) < 1e-3);
});
