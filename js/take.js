(function (root) {
  'use strict';

  const P = typeof module !== 'undefined' && module.exports ? require('./project.js') : root.DrumProject;
  const SIXTEENTH = P.PPQ / 4, SHORTEST = 6, MAX_NOTES = 5000;

  // Notes played during a recording. They stay outside the project until the recording ends.
  // Times are absolute ticks: they keep counting while the target, `length` ticks long, repeats.
  // `taken` tells whether the target already has a note at (tick, id), which a new one replaces. `room` is how many more fit.
  function createTake({ kind, id, length, step, swingAt, snap = true, room = Infinity, taken = () => false }) {
    const notes = [], holds = new Set();
    let full = false;

    // Compares with the time a slot really sounds, so playing along with a swung beat hits the delayed slots.
    function slotOf(at) {
      if (at < -step / 2) return null;
      if (snap) {
        const near = Math.floor(at / step), late = (slot) => Math.abs(slot + swingAt(slot % length) - at);
        return [near - 1, near, near + 1].filter((k) => k >= 0).map((k) => k * step).reduce((a, b) => (late(b) < late(a) ? b : a));
      }
      const slot = Math.max(0, Math.round(at));
      // Playback delays notes exactly on this tick. This one was already played late, so it moves aside.
      return swingAt(slot % length) ? slot + (at >= slot ? 1 : -1) : slot;
    }

    function put(slot, id, data) {
      const tick = slot % length, old = notes.findIndex((n) => n.tick === tick && n.id === id);
      if (old >= 0) notes.splice(old, 1);
      else if (!taken(tick, id)) {
        if (room <= 0) { full = true; return null; }
        room--;
      }
      // `first` is one round after the slot. An early press must not sound again when its own slot comes up.
      const note = { id, tick, first: slot + length, ...data };
      notes.push(note);
      if (room <= 0) full = true;
      return note;
    }

    function hit(at, id, data) { const slot = slotOf(at); return slot === null ? null : put(slot, id, data); }

    function press(at, ids, data) {
      const slot = slotOf(at);
      if (slot === null) return null;
      const hold = { at, slot, ids, data };
      holds.add(hold);
      return hold;
    }

    function lengthOf({ at, slot }, end) {
      const raw = end - at, long = snap ? Math.max(SIXTEENTH, Math.round(raw / SIXTEENTH) * SIXTEENTH) : Math.max(SHORTEST, Math.round(raw));
      return Math.min(long, length - (slot % length));
    }

    // Returns the new notes, without those that replace an equal one of this take: that one has sounded in their place so far.
    function lift(hold, end) {
      if (!holds.delete(hold)) return [];
      const l = lengthOf(hold, end), tick = hold.slot % length;
      return hold.ids.flatMap((id, i) => {
        const again = notes.some((n) => n.tick === tick && n.id === id), note = put(hold.slot, id, { ...hold.data[i], l });
        return note && !again ? [note] : [];
      });
    }

    // Every repeat of finished notes between two absolute ticks.
    function due(from, to, list = notes) {
      return list.flatMap((note) => {
        const out = [];
        for (let at = note.first + Math.max(0, Math.ceil((from - note.first) / length)) * length; at < to; at += length) out.push({ note, at });
        return out;
      });
    }

    return {
      kind, id, length, notes, hit, press, lift, due,
      liftAll(end) { for (const hold of [...holds]) lift(hold, end); },
      held: (now) => [...holds].flatMap((h) => h.ids.map((id) => ({ id, tick: h.slot % length, l: lengthOf(h, now) }))),
      replaces: (tick, id, at) => notes.some((n) => n.tick === tick && n.id === id && n.first <= at),
      get full() { return full; },
    };
  }

  function stepTake(project, pattern) {
    return createTake({ kind: 'steps', id: pattern.id, length: P.patternTicks(pattern), step: P.stepTicks(pattern), swingAt: (tick) => P.swingTicks(project, pattern, tick) });
  }

  function noteTake(project, loop, snap) {
    const before = new Set(loop.notes.map((n) => `${n.t}/${n.p}`));
    return createTake({
      kind: 'notes', id: loop.id, length: P.loopTicks(loop), step: SIXTEENTH, snap, swingAt: (tick) => P.loopSwing(project, tick),
      room: MAX_NOTES - loop.notes.length, taken: (tick, p) => before.has(`${tick}/${p}`),
    });
  }

  // Writes a finished take into the project and returns the number of notes. An empty one changes nothing.
  function merge(project, { kind, id, notes }) {
    if (!notes.length) return 0;
    if (kind === 'steps') {
      const pattern = project.patterns.find((p) => p.id === id);
      if (!pattern || notes.some((n) => !project.rows.some((r) => r.id === n.id))) throw new Error('the pattern or drum you recorded into no longer exists');
      for (const n of notes) (pattern.notes[n.id] ??= {})[n.tick] = n.v;
      return notes.length;
    }
    const loop = project.loops.find((l) => l.id === id);
    if (!loop) throw new Error('the loop you recorded into no longer exists');
    const fresh = new Set(notes.map((n) => `${n.tick}/${n.id}`));
    // New notes go to the end, because the small random differences of the others depend on their order.
    loop.notes = [...loop.notes.filter((n) => !fresh.has(`${n.t}/${n.p}`)), ...notes.map((n) => ({ t: n.tick, l: n.l, p: n.id, v: n.v }))];
    loop.edited = true;
    loop.muted = false;
    return notes.length;
  }

  // Microphone sound with the frame number of each piece. Missing pieces stay silent, so later sound keeps its time.
  function createTape() {
    let pieces = [], missing = 0;
    const endOf = ({ frame, data }) => frame + data.length;
    return {
      push(frame, data) {
        if (pieces.length) missing += Math.max(0, frame - endOf(pieces.at(-1)));
        pieces.push({ frame, data });
      },
      // Drops what was heard before a frame, as far as whole pieces allow.
      trim(frame) { const keep = pieces.findIndex((x) => endOf(x) > frame); pieces = keep < 0 ? [] : pieces.slice(keep); },
      join() {
        const out = new Float32Array(this.end - this.first);
        for (const { frame, data } of pieces) out.set(data, frame - pieces[0].frame);
        return out;
      },
      get first() { return pieces[0]?.frame ?? 0; },
      get end() { return pieces.length ? endOf(pieces.at(-1)) : 0; },
      get missing() { return missing; },
    };
  }

  // Which part of the tape belongs on the timeline. `shift` is how much later the microphone hears what the page plays.
  function cut({ marker, stop, shift, first, frames, rate }) {
    const from = Math.max(0, (marker * rate - first) / rate + shift);
    return { from, seconds: Math.max(0, Math.min(stop - marker, frames / rate - from)) };
  }

  // Turns a take that is too loud down, because a WAV file cannot hold more than full level.
  function level(samples) {
    let peak = 0;
    for (let i = 0; i < samples.length; i++) {
      const y = Math.abs(samples[i]);
      if (!(y < Infinity)) throw new Error('the microphone delivered damaged sound');
      if (y > peak) peak = y;
    }
    if (peak > 1) for (let i = 0; i < samples.length; i++) samples[i] *= 0.97 / peak;
    return peak;
  }

  // The track for a microphone take: the previous one, or the first audible one with only audio, if nothing is in the way. Otherwise null.
  function trackFor(project, start, ticks, previous) {
    const { tracks, clips, solo } = project.song, on = (track) => clips.filter((c) => c.track === track.id);
    const audible = (k) => (solo ? solo === k.id : !k.muted), free = (k) => on(k).every((c) => c.start + P.clipTicks(project, c) <= start || c.start >= start + ticks);
    const fits = (k) => audible(k) && free(k);
    return tracks.find((k) => k.id === previous && fits(k)) ?? tracks.find((k) => fits(k) && on(k).every((c) => c.audio)) ?? null;
  }

  const api = { createTake, stepTake, noteTake, merge, createTape, cut, level, trackFor, MAX_NOTES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DrumTake = api;
})(typeof self !== 'undefined' ? self : globalThis);
