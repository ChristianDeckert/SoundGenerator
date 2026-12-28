// The sound of the adjustable saw synth. Self-contained, because its source text is also run inside a worker.
function createSynth(SR) {
  'use strict';

  const TAU = Math.PI * 2, BLOCK = 16;
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  const chance = (seed) => { let x = Math.imul((seed | 0) ^ 0x2545f491, 0x9e3779b1); x = Math.imul(x ^ (x >>> 15), 0x85ebca6b); return ((x ^ (x >>> 13)) >>> 0) / 4294967296; };

  // Rises in a straight line, then falls toward the sustain level and, once the note ends, toward zero.
  function createEnvelope(attack, decay, sustain, release, hold) {
    const block = BLOCK / SR, up = block / (attack / 1000), down = 1 - Math.exp((-4 * block) / (decay / 1000)), out = 1 - Math.exp((-4 * block) / (release / 1000));
    let level = 0, rising = true;
    return (t) => {
      if (t >= hold) level -= level * out;
      else if (rising) { level += up; if (level >= 1) { level = 1; rising = false; } } else level += (sustain - level) * down;
      return level;
    };
  }

  const WAVES = {
    triangle: (x) => 1 - 4 * Math.abs(((x + 0.25) % 1) - 0.5), saw: (x) => 1 - 2 * (x % 1), square: (x) => (x % 1 < 0.5 ? 1 : -1), random: (x) => chance(Math.floor(x) + 7) * 2 - 1,
  };

  const tailOf = (s) => (1.6 * s.release) / 1000 + 0.02;

  // One voice. `steps` is [[seconds, pitch, pitch it glides from]]: a single note, or connected notes that flow into each other.
  function voice(s, { steps, v, hold, start, seed }, lfoSeconds) {
    const n = Math.ceil((hold + tailOf(s)) * SR), L = new Float32Array(n), R = new Float32Array(n);
    const count = s.voices, loud = 1 / Math.sqrt(count), synced = s.sync > 0 || (s.filterTarget === 'sync' && s.filterAmount !== 0) || (s.lfoTarget === 'sync' && s.lfoAmount > 0);
    const oscillators = Array.from({ length: count }, (_, k) => {
      const place = count > 1 ? (2 * k) / (count - 1) - 1 : 0, side = place * (Math.min(k, count - 1 - k) % 2 ? -1 : 1) * s.width, angle = ((side + 1) * Math.PI) / 4;
      const p = s.restart ? 0 : chance(seed + k * 31);
      return { ratio: 2 ** ((place * s.detune ** 1.5 * 60) / 1200) * (s.octave && k % 2 ? 2 : 1), left: Math.SQRT2 * Math.cos(angle) * loud, right: Math.SQRT2 * Math.sin(angle) * loud, p, q: p, sub: (p + s.subPhase) % 1, last: 0, lastSub: 0 };
    });
    const main = createEnvelope(s.attack, s.decay, s.sustain, s.release, hold), second = createEnvelope(s.filterAttack, s.filterDecay, s.filterSustain, s.filterRelease, hold);
    const wave = WAVES[s.lfoShape], swing = s.lfoAmount * (s.lfoInvert ? -1 : 1), from = s.lfoRestart ? 0 : start;
    const subRatio = 2 ** (s.subOctave + (s.subDetune * 50) / 1200), subLevel = (s.subInvert ? -1 : 1) * s.sub, square = s.subShape === 'square', kind = s.filter;
    const steep = kind === 'low24', damping = steep ? 0.765 * 0.06 ** s.resonance : 1.414 * 0.035 ** s.resonance;
    const state = new Float64Array(8);
    let gain = 0, pan = 0, offset = 0, step = 0, noiseSeed = (seed * 2654435761) >>> 0;

    for (let at = 0; at < n; at += BLOCK) {
      const t = at / SR, end = Math.min(n, at + BLOCK);
      while (step + 1 < steps.length && steps[step + 1][0] <= t) step++;
      const [since, target, before] = steps[step], far = Math.abs(target - before) / 12, glide = (s.glide / 1000) * (s.glideFar ? far : 1), slid = glide > 0 ? Math.min(1, (t - since) / glide) : 1;
      const env = second(t) * s.filterAmount, lfo = wave((t + from) / lfoSeconds) * swing * Math.min(1, (t * 1000) / s.lfoFade);
      const moved = (id) => (s.lfoTarget === id ? lfo : 0), pushed = (id) => (s.filterTarget === id ? env : 0);

      const pitch = before + (target - before) * slid + s.transpose + s.fine / 100 + pushed('pitch') * 24 + moved('pitch') * Math.abs(moved('pitch')) * 12;
      const f = 440 * 2 ** ((pitch - 69) / 12), ratio = synced ? clamp(1 + 7 * (s.sync + pushed('sync') + moved('sync') * 0.5), 1, 12) : 1;
      const shift = pushed('subPhase') + moved('subPhase') * 0.45, slip = (shift - offset) / BLOCK;
      offset = shift;
      const cutoff = clamp(s.cutoff * 2 ** ((s.keyTrack * (pitch - 60)) / 12 + s.velocityTrack * (v - 0.8) * 4 + pushed('cutoff') * 7 + moved('cutoff') * 4), 20, SR * 0.42);
      const g = Math.tan((Math.PI * cutoff) / SR), a = 1 / (1 + g * (g + damping)), soft = 1 / (1 + g * (g + 1.848));
      const noise = clamp(s.noise + moved('noise'), 0, 1) ** 2, level = main(t) * (1 - Math.abs(moved('level')) / 2 + moved('level') / 2), aside = moved('pan');
      const rise = (level - gain) / BLOCK, turn = (aside - pan) / BLOCK;

      for (const o of oscillators) {
        const dp = Math.min(0.45, (f * o.ratio) / SR), dq = Math.min(0.45, dp * ratio), ds = Math.min(0.45, dp * subRatio) + slip;
        let { p, q, sub, last, lastSub } = o;
        for (let i = at; i < end; i++) {
          // Every jump of a wave is rounded over the sample before and after it, or it would add wrong tones.
          let y, x, jump;
          p += dp;
          if (synced) {
            q += dq;
            if (p >= 1) {
              p -= 1; x = p / dp;
              let there = q - x * dq, extra = 0;
              if (there >= 1) { there -= 1; const early = Math.min(1, x + there / dq); last -= early * early; extra = (1 - early) ** 2; }
              jump = -2 * there; q = x * dq;
              last += (jump * x * x) / 2;
              y = 2 * q - 1 - (jump * (1 - x) ** 2) / 2 + extra;
            } else if (q >= 1) { q -= 1; x = q / dq; last -= x * x; y = 2 * q - 1 + (1 - x) ** 2; } else y = 2 * q - 1;
          } else if (p >= 1) { p -= 1; x = p / dp; last -= x * x; y = 2 * p - 1 + (1 - x) ** 2; } else y = 2 * p - 1;
          let sum = last;
          last = y;
          if (subLevel) {
            const was = sub;
            sub += ds;
            let z;
            if (sub >= 1) {
              sub -= 1; x = Math.min(1, sub / ds);
              if (square) { lastSub += x * x; z = 1 - (1 - x) ** 2; } else { lastSub -= x * x; z = 2 * sub - 1 + (1 - x) ** 2; }
            } else if (sub < 0) { sub += 1; z = square ? -1 : 2 * sub - 1; } else if (square && was < 0.5 && sub >= 0.5) { x = Math.min(1, (sub - 0.5) / ds); lastSub -= x * x; z = -1 + (1 - x) ** 2; } else z = square ? (sub < 0.5 ? 1 : -1) : 2 * sub - 1;
            sum += lastSub * subLevel;
            lastSub = z;
          }
          L[i] += sum * o.left; R[i] += sum * o.right;
        }
        Object.assign(o, { p, q, sub, last, lastSub });
      }

      for (let i = at; i < end; i++) {
        gain += rise; pan += turn;
        for (let side = 0; side < 2; side++) {
          const x = side ? R : L, m = side * 4;
          let y = x[i];
          if (noise) { noiseSeed = (Math.imul(noiseSeed, 1664525) + 1013904223) >>> 0; y += (noiseSeed / 2147483648 - 1) * noise * 4; }
          if (steep) {
            const high = (y - (1.848 + g) * state[m + 2] - state[m + 3]) * soft, band = g * high + state[m + 2], low = g * band + state[m + 3];
            state[m + 2] = g * high + band; state[m + 3] = g * band + low;
            y = low;
          }
          const high = (y - (damping + g) * state[m] - state[m + 1]) * a, band = g * high + state[m], low = g * band + state[m + 1];
          state[m] = g * high + band; state[m + 1] = g * band + low;
          y = kind === 'high' ? high : kind === 'band' ? band * damping : low;
          x[i] = Math.tanh(y * 0.7) * gain * (side ? Math.min(1, 1 + pan) : Math.min(1, 1 - pan));
        }
      }
    }
    return [L, R];
  }

  // Settings change the loudness a lot, so a trial note finds the level that puts every sound at the same one. It has to hear a whole swing of the LFO.
  function evenLevel(s, lfoSeconds) {
    const quick = { ...s, attack: Math.min(s.attack, 40), filterAttack: Math.min(s.filterAttack, 200), lfoFade: 1 };
    const [L, R] = voice(quick, { steps: [[0, 60, 60]], v: 0.8, hold: 0.7, start: 0, seed: 1 }, Math.min(lfoSeconds, 0.35)), size = Math.round(0.1 * SR);
    let most = 0;
    for (let at = 0; at + size <= 0.7 * SR; at += size) {
      let sum = 0;
      for (let i = at; i < at + size; i++) sum += L[i] ** 2 + R[i] ** 2;
      most = Math.max(most, Math.sqrt(sum / size / 2));
    }
    return clamp(1 / Math.max(most, 1e-6), 0.2, 5);
  }

  // Notes that start together form a chord. Each voice glides from where the same voice of the chord before has got to.
  // Which notes overlap is decided by how they were written (`from`, `to`), because playing loosely shifts their times.
  function phrases(notes, s) {
    const chords = [];
    for (const note of [...notes].sort((a, b) => a.at - b.at || a.p - b.p)) {
      const chord = chords.at(-1);
      if (chord && note.at - chord[0].at < 0.03) chord.push(note); else chords.push([note]);
    }
    const reached = ([at, p, start], t) => { const time = (s.glide / 1000) * (s.glideFar ? Math.abs(p - start) / 12 : 1); return time > 0 ? start + (p - start) * clamp((t - at) / time, 0, 1) : p; };
    const out = [];
    // `last`: [seconds, pitch, pitch it glides from] of every voice of the chord before. `held`: the notes of a connected line, the sounding one at the end.
    let last = [], lastTo = -Infinity, line = null, held = [];
    const step = (note, t) => { const next = [t, note.p, s.glide > 0 ? reached(last[0], t) : note.p]; line.steps.push([t - line.at, next[1], next[2]]); last = [next]; };
    // When the sounding note ends before one that began earlier, the line returns to that one.
    const returnBefore = (t) => {
      while (held.length > 1) {
        const top = held.at(-1), end = top.at + top.hold;
        if (end >= t) return;
        held.pop();
        held = held.filter((n) => n.at + n.hold > end + 0.005);
        if (held.length) step(held.at(-1), end);
      }
    };
    for (const chord of chords) {
      const begin = chord[0].at, overlaps = Math.min(...chord.map((n) => n.from)) < lastTo, slides = s.glide > 0 && last.length > 0 && (overlaps || !s.glideHeld);
      const playing = s.mono ? [chord.reduce((a, b) => (b.p > a.p ? b : a))] : chord.sort((a, b) => a.p - b.p), to = Math.max(...playing.map((n) => n.to));
      if (s.mono) returnBefore(begin);
      if (s.mono && line && overlaps) {
        const [note] = playing;
        step(note, note.at);
        held.push(note);
        line.hold = Math.max(line.hold, note.at + note.hold - line.at);
        lastTo = Math.max(lastTo, to);
      } else {
        const next = playing.map((note, i) => [note.at, note.p, slides ? reached(last[Math.min(i, last.length - 1)], note.at) : note.p]);
        playing.forEach((note, i) => out.push((line = { at: note.at, hold: note.hold, v: note.v, gain: note.gain, steps: [[0, next[i][1], next[i][2]]] })));
        last = next; held = playing; lastTo = to;
      }
    }
    if (s.mono) returnBefore(Infinity);
    return out;
  }

  // Torn and lopsided waves have an offset, which would use up room for the sound.
  function center(x) {
    const keep = Math.exp((-TAU * 20) / SR);
    let before = 0, y = 0;
    for (let i = 0; i < x.length; i++) { y = keep * y + x[i] - before + 1e-20; before = x[i]; x[i] = y; }
  }

  function phase(channels, s) {
    if (!s.phaser) return;
    channels.forEach((x, side) => {
      const z = new Float64Array(6);
      let back = 0, a = 0;
      for (let i = 0; i < x.length; i++) {
        if ((i & 31) === 0) { const f = 900 * 2 ** (1.8 * Math.sin((TAU * s.phaserSpeed * i) / SR + side * 0.9)), w = Math.tan((Math.PI * f) / SR); a = (w - 1) / (w + 1); }
        let y = x[i] + back * 0.55 * s.phaser;
        for (let k = 0; k < 6; k++) { const out = a * y + z[k]; z[k] = y - a * out + 1e-20; y = out; }
        back = y;
        x[i] = x[i] * (1 - s.phaser * 0.5) + y * s.phaser * 0.5;
      }
    });
  }

  // Low notes are played louder, like the basses. `notes`: { at, hold, p, v, gain } with times in seconds, and { from, to } in ticks. `lfoSeconds`: how long one swing takes.
  function render(s, notes, n, lfoSeconds) {
    const L = new Float32Array(n), R = new Float32Array(n), even = evenLevel(s, lfoSeconds), made = new Map(), all = phrases(notes, s);
    const free = s.lfoAmount > 0 && !s.lfoRestart, fade = Math.round(0.004 * SR);
    all.forEach((part, index) => {
      const key = JSON.stringify([part.steps, part.v, part.hold, index % 3]);
      const sound = made.get(key) ?? voice(s, { ...part, start: part.at, seed: Math.round(part.steps[0][1] * 97 + (index % 3) * 13 + 5) }, lfoSeconds);
      // With a free LFO no two notes are the same, so keeping them would only fill the memory.
      if (!free) made.set(key, sound);
      const [left, right] = sound, at = Math.round(part.at * SR), next = s.mono && all[index + 1] ? Math.round(all[index + 1].at * SR) - at : Infinity;
      const length = Math.min(left.length, n - at, next + fade), gain = part.gain * even * clamp(2 ** ((60 - part.steps[0][1]) / 24), 1, 2);
      for (let i = 0; i < length; i++) {
        const g = gain * (i > next ? 1 - (i - next) / fade : 1);
        L[at + i] += left[i] * g; R[at + i] += right[i] * g;
      }
    });
    phase([L, R], s);
    center(L); center(R);
    return [L, R];
  }

  return { render, tailOf };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { createSynth };
