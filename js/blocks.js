(function (root) {
  'use strict';

  const { SR } = root.DrumEngine;
  const P = root.DrumProject;
  const X = root.DrumExport;
  const { speedOf } = root.DrumBlockEffects;
  const { layerOf, VARIATIONS } = root.DrumSounds;

  // Song blocks with effects. They are rendered as a whole, with one part for each sound, so every part still goes through its own mixer channel.
  function createBlocks({ sounds, samples, loops, hasAudio, spec, humanized, onReady }) {
    // latest: what a block sounded like last, which plays on while a change renders.
    const entries = new Map(), latest = new Map();

    // Effects of long blocks take so long that the page would stop reacting, and playback with it.
    const worker = new Worker(URL.createObjectURL(new Blob([`const { applyEffects } = (${root.createBlockEffects})(${SR});
      onmessage = ({ data: { left, right, block, beat, length } }) => {
        try {
          const done = [left, right].map((x) => applyEffects(x, block, beat, length));
          postMessage({ done }, done.map((x) => x.buffer));
        } catch (error) { postMessage({ error: error.message }); }
      };`], { type: 'text/javascript' }))), jobs = [];
    worker.onmessage = ({ data }) => { const { resolve, reject } = jobs.shift(); if (data.error) reject(new Error(data.error)); else resolve(data.done); };
    worker.onerror = (e) => { for (const { reject } of jobs.splice(0)) reject(new Error(e.message || 'Effect worker failed')); };
    const affect = (job) => new Promise((resolve, reject) => { jobs.push({ resolve, reject }); worker.postMessage(job, [job.left.buffer, job.right.buffer]); });

    // Everything a render depends on, taken when it is asked for: the project may change before the render is done.
    function sourceOf(project, clip) {
      const spt = P.secondsPerTick(project), only = (c) => c === clip;
      if (clip.pattern) {
        const events = P.songEvents(project, only), rows = [...new Set(events.map((e) => e.row))], specs = [];
        return {
          key: [events.map((e) => [e.row.id, e.into, e.at - e.tick, e.velocity]), rows.map((r) => [spec(r, 1, 0), hasAudio(r)]), project.humanize],
          missing: rows.some((r) => !hasAudio(r)), specs,
          hits() {
            const turn = new Map();
            return Promise.all(events.filter((e) => hasAudio(e.row)).map(async (e) => {
              const { row } = e, n = turn.get(row.id) ?? 0, { layer, late, level } = humanized({ ...e, level: 1 }, spt), { chokes, chokeable } = P.infoOf(row);
              turn.set(row.id, n + 1);
              const needed = spec(row, layer, n % VARIATIONS);
              specs.push(needed);
              const buffer = await sounds.get(needed);
              return { id: row.id, at: Math.max(0, Math.round((e.into * spt + late) * SR)), gain: level, left: buffer.getChannelData(0), right: buffer.getChannelData(1), chokes, chokeable };
            }));
          },
        };
      }
      if (clip.loop) {
        const loop = P.loopOf(project, clip), passes = P.songLoops(project, only), { instrument, tone, notes } = loop;
        return {
          key: [loop.id, instrument, tone, notes, P.loopTicks(loop), clip.offset, project.swing, project.humanize], missing: false,
          async hits() {
            const buffer = await loops.get(loop);
            return passes.map((x) => ({ id: loop.id, at: Math.round(x.into * spt * SR), from: Math.round(x.from * spt * SR), count: x.length === null ? undefined : Math.round(x.length * spt * SR), fadeIn: x.from > 0, fadeOut: x.length !== null, gain: 1, left: buffer.getChannelData(0), right: buffer.getChannelData(1) }));
          },
        };
      }
      const buffer = samples.buffer(clip.audio);
      return {
        key: [clip.audio, clip.from, Boolean(buffer)], missing: !buffer,
        hits: async () => (buffer ? [{ id: clip.audio, at: 0, from: Math.min(buffer.length, Math.round(clip.from * SR)), fadeIn: true, gain: 1, left: buffer.getChannelData(0), right: buffer.getChannelData(buffer.numberOfChannels > 1 ? 1 : 0) }] : []),
      };
    }

    async function render(clip, source, seconds, beat) {
      const length = Math.round(seconds * SR), needed = Math.ceil(length * speedOf(clip)), hits = (await source.hits()).filter((h) => h.at < needed), parts = [], began = performance.now();
      for (const id of new Set(hits.map((h) => h.id))) {
        const { left, right } = X.layBlock(hits, (h) => h.id === id, needed), buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: SR });
        const channels = await affect({ left, right, block: { effects: clip.effects, settings: clip.settings }, beat, length });
        channels.forEach((x, i) => buffer.copyToChannel(x, i));
        parts.push({ id, buffer });
      }
      root.DrumLog.add('effects', `${clip.effects.join(' + ')}, ${seconds.toFixed(1)} s, ${parts.length} parts: ${root.DrumLog.ms(performance.now() - began)}`);
      return parts;
    }

    function entryOf(project, clip) {
      const spt = P.secondsPerTick(project), seconds = P.clipTicks(project, clip) * spt, source = sourceOf(project, clip), key = JSON.stringify([clip.effects, clip.effects.map((e) => clip.settings?.[e]), seconds, spt, source.key]);
      let entry = entries.get(key);
      if (!entry) {
        entries.set(key, (entry = { key, missing: source.missing, specs: source.specs ?? [], parts: null }));
        entry.done = render({ ...clip }, source, seconds, P.PPQ * spt * SR).then((parts) => { entry.parts = parts; onReady(entry); }, (error) => { entries.delete(key); throw error; });
      }
      return entry;
    }

    // Every block with effects that can be heard, as { clip, track, entry }.
    function all(project) {
      const list = project.song.clips.filter((c) => c.effects).map((clip) => ({ clip, track: P.trackPlays(project, clip.track) })).filter((b) => b.track).map((b) => ({ ...b, entry: entryOf(project, b.clip) }));
      const used = new Set(list.map((b) => b.entry.key)), ids = new Set(list.map((b) => b.clip.id));
      for (const [key, entry] of entries) if (entry.parts && !used.has(key)) entries.delete(key);
      for (const id of latest.keys()) if (!ids.has(id)) latest.delete(id);
      return list;
    }

    // The parts to play now, or null while the first render of the block is running.
    function ready({ clip, entry }) {
      if (entry.parts) latest.set(clip.id, entry.parts);
      return latest.get(clip.id) ?? null;
    }

    return { all, ready };
  }

  root.createBlocks = createBlocks;
})(self);
