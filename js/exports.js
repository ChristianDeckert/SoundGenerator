(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const { SR } = node ? require('./engine.js') : root.DrumEngine;
  const P = node ? require('./project.js') : root.DrumProject;
  const { INSTRUMENTS, MAKERS } = node ? require('./melody.js') : root.DrumMelody;

  const GM = { kick: 36, snare: 38, rimshot: 40, sideStick: 37, stickClick: 31, tomHigh: 50, tomMid: 47, tomFloor: 43, hatClosed: 42, hatHalf: 26, hatOpen: 46, hatPedal: 44, crash: 49, ride: 51, rideBell: 53, china: 52, shaker: 82, handOpen: 63, handSlap: 62,
    // General MIDI has no place for the tuned sounds on its drum channel, so they take keys that are rarely used.
    handClap: 39, fingerSnap: 27, tambourine: 54, cowbell: 56, claves: 75, bass808: 35, bass808Hard: 33, rumble808: 41, synthBass: 32, pluckedBass: 30, bell: 34, pluck: 29, minorStab: 28 };
  const FX = (node ? require('./effects.js').createEffects : root.createEffects)(SR);
  const { t } = node ? require('./i18n.js') : root.DrumText;
  const FIRST_FREE_NOTE = 84;
  const MAX_SECONDS = 15 * 60;
  const FADE = 220;
  const BLOCK = 4096;
  const CHOKE_SECONDS = 0.012;

  const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  // Stored without compression: WAV noise barely shrinks. Returns Blob parts.
  function zip(files) {
    const parts = [], directory = [];
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    let offset = 0, directorySize = 0;
    for (const { name, data } of files) {
      const bytes = new Uint8Array(data), label = new TextEncoder().encode(name), crc = crc32(bytes);
      const common = (view, at) => {
        view.setUint16(at, 20, true); view.setUint16(at + 2, 0x0800, true);
        view.setUint16(at + 6, time, true); view.setUint16(at + 8, date, true);
        view.setUint32(at + 10, crc, true); view.setUint32(at + 14, bytes.length, true);
        view.setUint32(at + 18, bytes.length, true); view.setUint16(at + 22, label.length, true);
      };
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true); common(local, 4);
      const entry = new DataView(new ArrayBuffer(46));
      entry.setUint32(0, 0x02014b50, true); entry.setUint16(4, 20, true); common(entry, 6); entry.setUint32(42, offset, true);
      parts.push(new Uint8Array(local.buffer), label, bytes);
      directory.push(new Uint8Array(entry.buffer), label);
      offset += 30 + label.length + bytes.length;
      directorySize += 46 + label.length;
    }
    if (offset + directorySize > 0xffffffff || files.length > 65535) throw new Error(t('the ZIP would be too large'));
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, directorySize, true); end.setUint32(16, offset, true);
    return [...parts, ...directory, new Uint8Array(end.buffer)];
  }

  // melodies: notes of loops from P.loopNotes. Each loop gets its own track, so other programs can tell them apart.
  function midi(project, { events, meter, ticks, melodies = [] }) {
    const bytes = [];
    const variable = (n) => {
      const out = [n & 127];
      while ((n >>= 7)) out.unshift((n & 127) | 128);
      return out;
    };
    const [top, bottom] = meter.split('/').map(Number);
    const tempo = Math.round(60e6 / project.bpm);
    bytes.push(0, 0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255);
    bytes.push(0, 0xff, 0x58, 4, top, Math.log2(bottom), 24, 8);
    const imported = [...P.rowSamples(project)];
    const noteOf = (row) => (P.isSample(row) ? Math.min(127, FIRST_FREE_NOTE + imported.indexOf(row.sample)) : GM[row.instrument]);
    const notes = new Map(), spt = P.secondsPerTick(project);
    for (const e of events) {
      const at = Math.round(e.at), note = noteOf(e.row), key = `${at}/${note}`;
      notes.set(key, { at, note, velocity: Math.max(1, Math.round(e.velocity * P.gainAt(e.envelope, e.into * spt)), notes.get(key)?.velocity ?? 0) });
    }
    const write = (out, messages) => {
      let last = 0;
      for (const m of messages.sort((a, b) => a.at - b.at || a.order - b.order)) { out.push(...variable(m.at - last), ...m.data); last = m.at; }
      out.push(...variable(Math.max(0, Math.round(ticks) - last)), 0xff, 0x2f, 0);
      const size = out.length;
      return [0x4d, 0x54, 0x72, 0x6b, size >>> 24, (size >> 16) & 255, (size >> 8) & 255, size & 255, ...out];
    };
    const tracks = [write(bytes, [...notes.values()].flatMap(({ at, note, velocity }) => [
      { at, order: 1, data: [0x99, note, velocity] },
      { at: at + 12, order: 0, data: [0x89, note, 0] },
    ]))];
    [...new Set(melodies.map((n) => n.loop))].forEach((loop, i) => {
      // Channel 10 belongs to the drums. With more than 15 loops, channels are shared.
      const channel = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15][i % 15], name = [...new TextEncoder().encode(loop.name)].slice(0, 120);
      const starts = new Map();
      for (const n of melodies) if (n.loop === loop) starts.set(`${Math.round(n.at)}/${n.pitch}`, n);
      const list = [...starts.values()].sort((a, b) => a.at - b.at);
      tracks.push(write([0, 0xff, 3, name.length, ...name, 0, 0xc0 | channel, MAKERS[loop.instrument]?.gmOf?.(loop.tone.synth) ?? INSTRUMENTS[loop.instrument].gm], list.flatMap((n) => {
        const at = Math.round(n.at), again = list.find((o) => o.pitch === n.pitch && Math.round(o.at) > at);
        const end = Math.min(at + Math.max(1, Math.round(n.length)), again ? Math.round(again.at) : Infinity);
        return [{ at, order: 1, data: [0x90 | channel, n.pitch, Math.round(n.velocity)] }, { at: end, order: 0, data: [0x80 | channel, n.pitch, 0] }];
      })));
    });
    return Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, tracks.length > 1 ? 1 : 0, 0, tracks.length, 0, P.PPQ, ...tracks.flat()]);
  }

  // Matches the browser's StereoPannerNode for stereo input, so exports sound like playback.
  function panGains(pan) {
    const x = ((pan <= 0 ? pan + 1 : pan) * Math.PI) / 2, c = Math.cos(x), s = Math.sin(x);
    return pan <= 0 ? [1, c, 0, s] : [c, 0, s, 1];
  }

  // Samples until the next hit that silences this one; in a loop, the search continues at the start.
  function chokeFinder(placed, length, loop) {
    const times = [...new Set(placed.filter((h) => h.chokes).map((h) => h.at))].sort((a, b) => a - b);
    return (h) => {
      if (!h.chokeable) return Infinity;
      let low = 0, high = times.length;
      while (low < high) { const m = (low + high) >> 1; if (times[m] > h.at) high = m; else low = m + 1; }
      if (low < times.length) return times[low] - h.at;
      return loop && times.length ? times[0] + length - h.at : Infinity;
    };
  }

  // Adds the shared effects to L and R. sends: { reverb, delay }, each { left, right, amount } or null, and may be L and R themselves.
  // Without a loop, L and R already have room for the tail. In a loop, the tail goes around until it has faded.
  function addShared(L, R, sends, settings, loop) {
    const used = { reverb: sends.reverb && settings.reverb, delay: sends.delay && settings.delay, secondsPerTick: settings.secondsPerTick };
    const shared = FX.createShared(settings), length = L.length, end = loop ? length + Math.ceil(FX.decaySeconds(used, 100) * SR) : length;
    const fade = !loop && FX.decaySeconds(used) > FX.TAIL_LIMIT ? SR / 2 : 0, wet = [new Float32Array(BLOCK), new Float32Array(BLOCK)];
    const inputs = [sends.reverb, sends.delay].map((send) => send && { send, block: [new Float32Array(BLOCK), new Float32Array(BLOCK)] });
    for (let start = 0; start < end;) {
      const from = start % length, n = Math.min(BLOCK, length - from, end - start);
      if (start < length) for (const input of inputs) if (input) {
        const { send: { left, right, amount }, block: [l, r] } = input;
        for (let i = 0; i < n; i++) { l[i] = left[from + i] * amount; r[i] = right[from + i] * amount; }
      }
      const [toReverb, toDelay] = inputs.map((input) => (start < length ? input?.block : null));
      shared.process(toReverb, toDelay, wet[0], wet[1], n);
      for (let i = 0; i < n; i++) {
        const g = fade ? Math.min(1, (end - start - i) / fade) : 1;
        L[from + i] += wet[0][i] * g; R[from + i] += wet[1][i] * g;
      }
      start += n;
    }
  }

  // Reads the volume of a block sample by sample, starting `into` seconds after its beginning.
  function envelopeReader(envelope, into) {
    let next = 0;
    return (i) => {
      const seconds = into + i / SR;
      while (next < envelope.length && envelope[next][0] <= seconds) next++;
      if (next === 0 || next === envelope.length) return envelope[Math.max(0, next - 1)][1];
      const [from, low] = envelope[next - 1], [to, high] = envelope[next];
      return low + ((high - low) * (seconds - from)) / (to - from);
    };
  }

  // Adds a placed hit to L and R. After `cut` samples another hit silences it. `round`: length of a loop, whose end continues at its start.
  function lay(L, R, h, gain, cut, round = 0) {
    const [ll, lr, rl, rr] = h.pan === undefined ? [1, 0, 0, 1] : panGains(h.pan), fade = Math.min(FADE, h.count / 2), volume = h.envelope && envelopeReader(h.envelope, h.into);
    for (let i = 0; i < h.count; i++) {
      let g = i > cut ? gain * Math.exp(-(i - cut) / SR / CHOKE_SECONDS) : gain;
      if (i > cut && g < 1e-6) break;
      if (h.fadeIn && i < fade) g *= i / fade;
      if (h.fadeOut && h.count - i < fade) g *= (h.count - i) / fade;
      if (volume) g *= volume(i);
      const l = h.left[h.from + i] * g, r = h.right[h.from + i] * g, at = round ? (h.at + i) % round : h.at + i;
      L[at] += l * ll + r * lr; R[at] += l * rl + r * rr;
    }
  }

  // Joins what one sound plays in a block to one piece of `length` samples. hits: like those of `mixdown`, but with `at` in samples and all sounds of the block for the chokes.
  function layBlock(hits, wanted, length) {
    const left = new Float32Array(length), right = new Float32Array(length), cutOf = chokeFinder(hits, length, false);
    for (const h of hits) {
      if (!wanted(h)) continue;
      const from = h.from ?? 0, count = Math.min(h.count ?? Infinity, h.left.length - from, length - h.at);
      lay(left, right, { ...h, from, count }, h.gain, cutOf(h));
    }
    return { left, right };
  }

  // hits: [{ mixer, name, seconds, gain, pan, left, right, from?, count?, fadeIn?, fadeOut?, envelope?, into?, chokes?, chokeable? }]
  // fadeIn and fadeOut only keep cut edges from clicking. envelope is the fade of the block, and into the seconds since its start.
  // One mixer number is rendered at a time, because a whole song of separate tracks would not fit in memory.
  async function mixdown({ hits, seconds, loop, mixer, secondsPerTick, scale = 1, onTrack = null, onProgress = null }) {
    const length = Math.round(seconds * SR);
    const placed = hits.map((h) => {
      const at = Math.round(h.seconds * SR), from = h.from ?? 0;
      // Nothing rings on after a fade-out.
      const audible = h.envelope?.at(-1)[1] === 0 ? Math.max(0, Math.ceil((h.envelope.at(-1)[0] - h.into) * SR)) : Infinity;
      return { ...h, from, count: Math.min(h.count ?? Infinity, h.left.length - from, audible), at: loop ? ((at % length) + length) % length : Math.max(0, at) };
    });
    const dry = loop ? length : placed.reduce((m, h) => Math.max(m, h.at + h.count), length);
    if (dry > MAX_SECONDS * SR) throw new Error(t('the song is longer than {n} minutes', { n: MAX_SECONDS / 60 }));
    const numbers = [...new Set(placed.map((h) => h.mixer))].sort((a, b) => a - b);
    const sent = (effect) => numbers.some((n) => mixer.strips[n]?.[effect] > 0);
    const shared = (sent('reverb') || sent('delay')) && { reverb: mixer.reverb, delay: mixer.delay, secondsPerTick };
    if (shared && !(secondsPerTick > 0)) throw new Error('mixdown needs secondsPerTick for the delay');
    const total = shared && !loop ? dry + Math.ceil(FX.tailSeconds({ ...shared, reverb: sent('reverb') && mixer.reverb, delay: sent('delay') && mixer.delay }) * SR) : dry;
    const cutOf = chokeFinder(placed, length, loop);
    const run = (strip, L, R) => {
      // The first pass only fills the effects with the end of the loop, so the start continues from it.
      if (loop) strip.process(L.slice(), R.slice());
      strip.process(L, R);
    };
    const mix = { left: new Float32Array(total), right: new Float32Array(total), sampleRate: SR };
    const bus = (effect) => (!onTrack && sent(effect) ? { left: new Float32Array(total), right: new Float32Array(total), amount: 1 } : null);
    const buses = { reverb: bus('reverb'), delay: bus('delay') };
    let peak = 0, done = 0;
    for (const number of numbers) {
      const left = new Float32Array(total), right = new Float32Array(total), names = new Set();
      for (const h of placed) {
        if (h.mixer !== number) continue;
        names.add(h.name);
        lay(left, right, h, h.gain * FX.HEADROOM, cutOf(h), loop ? length : 0);
      }
      const strip = FX.createStrip();
      strip.set(mixer.strips[number]);
      run(strip, left, right);
      const sends = shared && Object.fromEntries(['reverb', 'delay'].map((effect) => [effect, mixer.strips[number]?.[effect] > 0 ? { left, right, amount: mixer.strips[number][effect] } : null]));
      if (sends && onTrack) { if (sends.reverb || sends.delay) addShared(left, right, sends, shared, loop); }
      else if (sends) for (const [effect, send] of Object.entries(sends)) if (send) {
        const { left: l, right: r } = buses[effect];
        for (let i = 0; i < total; i++) { l[i] += left[i] * send.amount; r[i] += right[i] * send.amount; }
      }
      for (let i = 0; i < total; i++) {
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
        mix.left[i] += left[i]; mix.right[i] += right[i];
      }
      if (onTrack) {
        if (scale !== 1) for (let i = 0; i < total; i++) { left[i] *= scale; right[i] *= scale; }
        await onTrack({ mixer: number, names: [...names], left, right, sampleRate: SR });
      }
      onProgress?.(++done, numbers.length);
      await new Promise((next) => setTimeout(next));
    }
    if (onTrack) return { peak };
    if (shared) addShared(mix.left, mix.right, buses, shared, loop);
    const master = FX.createStrip({ limiter: true }), late = master.latency;
    master.set(mixer.master);
    const pad = (x) => { const y = new Float32Array(total + late); y.set(x); if (loop) for (let i = 0; i < late; i++) y[total + i] = x[i % total]; return y; };
    const L = pad(mix.left), R = pad(mix.right);
    if (loop) master.process(mix.left, mix.right);
    master.process(L, R);
    mix.left = L.slice(late); mix.right = R.slice(late);
    let top = 0;
    for (let i = 0; i < total; i++) top = Math.max(top, Math.abs(mix.left[i]), Math.abs(mix.right[i]));
    if (top > 1) for (let i = 0; i < total; i++) { mix.left[i] *= FX.CEILING / top; mix.right[i] *= FX.CEILING / top; }
    return { mix, peak: top };
  }

  const api = { zip, midi, mixdown, layBlock, panGains, GM, CHOKE_SECONDS };
  if (node) module.exports = api;
  else root.DrumExport = api;
})(typeof self !== 'undefined' ? self : globalThis);
