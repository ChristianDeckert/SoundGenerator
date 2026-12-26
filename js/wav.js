(function (root) {
  'use strict';

  function encodeWav24({ left, right, sampleRate }) {
    if (left.length !== right.length) throw new Error('Left and right channels differ in length');
    const dataSize = left.length * 6;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);
    const text = (at, s) => { for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i)); };
    text(0, 'RIFF'); view.setUint32(4, 36 + dataSize, true); text(8, 'WAVE');
    text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
    view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 6, true);
    view.setUint16(32, 6, true); view.setUint16(34, 24, true);
    text(36, 'data'); view.setUint32(40, dataSize, true);
    let at = 44;
    for (let i = 0; i < left.length; i++) {
      for (const sample of [left[i], right[i]]) {
        if (!(Math.abs(sample) <= 1)) throw new Error('Sample outside the valid range at ' + i);
        const value = Math.round(sample * 8388607);
        view.setUint8(at, value & 255);
        view.setInt16(at + 1, value >> 8, true);
        at += 3;
      }
    }
    return buffer;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { encodeWav24 };
  else root.encodeWav24 = encodeWav24;
})(typeof self !== 'undefined' ? self : globalThis);
