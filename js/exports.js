(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const { SR } = node ? require('./engine.js') : root.DrumEngine;
  const P = node ? require('./project.js') : root.DrumProject;

  const GM = { kick: 36, snare: 38, rimshot: 40, sideStick: 37, stickClick: 31, tomHigh: 50, tomMid: 47, tomFloor: 43, hatClosed: 42, hatHalf: 26, hatOpen: 46, hatPedal: 44, crash: 49, ride: 51, rideBell: 53, china: 52, shaker: 82, handOpen: 63, handSlap: 62 };
  const FIRST_FREE_NOTE = 84;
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
    if (offset + directorySize > 0xffffffff || files.length > 65535) throw new Error('The ZIP would be too large');
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, directorySize, true); end.setUint32(16, offset, true);
    return [...parts, ...directory, new Uint8Array(end.buffer)];
  }

  function midi(project, pattern) {
    const bytes = [];
    const variable = (n) => {
      const out = [n & 127];
      while ((n >>= 7)) out.unshift((n & 127) | 128);
      return out;
    };
    const [top, bottom] = pattern.meter.split('/').map(Number);
    const tempo = Math.round(60e6 / project.bpm);
    bytes.push(0, 0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255);
    bytes.push(0, 0xff, 0x58, 4, top, Math.log2(bottom), 24, 8);
    const imported = [...P.samplesIn(project)];
    const noteOf = (row) => (P.isSample(row) ? Math.min(127, FIRST_FREE_NOTE + imported.indexOf(row.sample)) : GM[row.instrument]);
    const notes = new Map();
    for (const e of P.events(project, pattern)) {
      const at = Math.round(e.at), note = noteOf(e.row), key = `${at}/${note}`;
      notes.set(key, { at, note, velocity: Math.max(e.velocity, notes.get(key)?.velocity ?? 0) });
    }
    const messages = [...notes.values()].flatMap(({ at, note, velocity }) => [
      { at, order: 1, data: [0x99, note, velocity] },
      { at: at + 12, order: 0, data: [0x89, note, 0] },
    ]).sort((a, b) => a.at - b.at || a.order - b.order);
    let last = 0;
    for (const m of messages) { bytes.push(...variable(m.at - last), ...m.data); last = m.at; }
    bytes.push(...variable(Math.max(0, P.patternTicks(pattern) - last)), 0xff, 0x2f, 0);
    const size = bytes.length;
    return Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, P.PPQ,
      0x4d, 0x54, 0x72, 0x6b, size >>> 24, (size >> 16) & 255, (size >> 8) & 255, size & 255, ...bytes]);
  }

  // Matches the browser's StereoPannerNode for stereo input, so exports sound like playback.
  function panned(l, r, pan) {
    const x = ((pan <= 0 ? pan + 1 : pan) * Math.PI) / 2, c = Math.cos(x), s = Math.sin(x);
    return pan <= 0 ? [l + r * c, r * s] : [l * c, r + l * s];
  }

  // hits: [{ row, seconds, gain, left, right }]. In a loop, tails that pass the end continue at the start.
  function mixdown(hits, seconds, loop) {
    const length = Math.round(seconds * SR);
    const wrap = (t) => ((t % length) + length) % length;
    const placed = hits.map((h) => {
      const at = Math.round(h.seconds * SR);
      return { ...h, at: loop ? wrap(at) : Math.max(0, at) };
    });
    const total = loop ? length : placed.reduce((m, h) => Math.max(m, h.at + h.left.length), length);
    const chokes = placed.filter((h) => P.infoOf(h.row).chokes);
    const tracks = new Map();
    const track = (n) => {
      if (!tracks.has(n)) tracks.set(n, { mixer: n, rows: new Set(), left: new Float32Array(total), right: new Float32Array(total) });
      return tracks.get(n);
    };
    for (const h of placed) {
      let cut = Infinity;
      if (P.infoOf(h.row).chokeable) for (const c of chokes) {
        const gap = c === h ? (loop ? length : Infinity) : loop ? wrap(c.at - h.at) : c.at - h.at;
        if (gap > 0) cut = Math.min(cut, gap);
      }
      const out = track(h.row.mixer), gain = h.gain * h.row.volume;
      out.rows.add(h.row);
      for (let i = 0; i < h.left.length; i++) {
        const g = i > cut ? gain * Math.exp(-(i - cut) / SR / CHOKE_SECONDS) : gain;
        if (g < 1e-6) break;
        const [l, r] = panned(h.left[i] * g, h.right[i] * g, h.row.pan);
        const at = loop ? (h.at + i) % length : h.at + i;
        out.left[at] += l; out.right[at] += r;
      }
    }
    const mix = { left: new Float32Array(total), right: new Float32Array(total), sampleRate: SR };
    let peak = 0;
    for (const t of tracks.values()) for (const side of ['left', 'right']) for (let i = 0; i < total; i++) {
      mix[side][i] += t[side][i];
      peak = Math.max(peak, Math.abs(t[side][i]));
    }
    for (const side of ['left', 'right']) for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(mix[side][i]));
    // One gain for everything, so the separate tracks still add up to the mix.
    const gain = peak > 0.97 ? 0.97 / peak : 1;
    if (gain < 1) for (const t of [mix, ...tracks.values()]) for (const x of [t.left, t.right]) for (let i = 0; i < total; i++) x[i] *= gain;
    return { mix, tracks: [...tracks.values()].map((t) => ({ ...t, sampleRate: SR })).sort((a, b) => a.mixer - b.mixer) };
  }

  const api = { zip, midi, mixdown, GM, CHOKE_SECONDS };
  if (node) module.exports = api;
  else root.DrumExport = api;
})(typeof self !== 'undefined' ? self : globalThis);
