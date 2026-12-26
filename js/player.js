(function (root) {
  'use strict';

  const { SR } = root.DrumEngine;
  const P = root.DrumProject;
  const FX = root.createEffects(SR);
  const { layerOf, VARIATIONS } = root.DrumSounds;
  const { CHOKE_SECONDS } = root.DrumExport;
  const LOOKAHEAD = 0.2;
  const SONG_SLICE = 24;
  const EDGE = 0.005;

  const PROCESSOR = `const effects = (${root.createEffects})(sampleRate);
    registerProcessor('drum-strip', class extends AudioWorkletProcessor {
      constructor({ processorOptions: { limiter, params } }) {
        super();
        this.strip = effects.createStrip({ limiter });
        this.strip.set(params);
        this.port.onmessage = ({ data }) => this.strip.set(data);
        this.peak = 0; this.blocks = 0;
      }
      process([input], [[left, right]]) {
        if (input.length) { left.set(input[0]); right.set(input[1] ?? input[0]); }
        this.strip.process(left, right, left.length);
        for (let i = 0; i < left.length; i++) this.peak = Math.max(this.peak, Math.abs(left[i]), Math.abs(right[i]));
        if (++this.blocks === 16) { this.port.postMessage(this.peak); this.peak = 0; this.blocks = 0; }
        return true;
      }
    });`;

  function createPlayer({ sounds, samples, getProject, getPattern, hasAudio, onError, onMissing, onEnd }) {
    let audio = null, starting = null, master = null, input = null, timer = null, mode = null, tick = 0, nextTime = 0;
    let steps = [], revision = 0, song = null, resync = false;
    const channels = new Map(), strips = new Map(), trackGains = new Map(), levels = new Map();
    const ringing = new Set(), clipVoices = new Set(), takes = new Map(), lastHeard = new Map();

    async function open() {
      const context = new AudioContext({ sampleRate: SR, latencyHint: 'interactive' });
      // Not a blob URL: Chrome refuses those here when the page is opened from disk.
      await context.audioWorklet.addModule(`data:text/javascript;charset=utf-8,${encodeURIComponent(PROCESSOR)}`);
      audio = context;
      master = createStripNode('master', true, getProject().mixer.master);
      input = new GainNode(audio, { gain: FX.HEADROOM });
      input.connect(master.node).connect(audio.destination);
    }

    async function start() {
      if (!audio) {
        starting ??= open().finally(() => { starting = null; });
        await starting;
      }
      if (audio.state !== 'running') await audio.resume();
    }

    function createStripNode(key, limiter, params) {
      const node = new AudioWorkletNode(audio, 'drum-strip', {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit',
        processorOptions: { limiter, params },
      });
      node.port.onmessage = ({ data }) => levels.set(key, data);
      node.onprocessorerror = () => onError(new Error('The mixer effects stopped working. Reload the page'));
      return { node, params: JSON.stringify(params) };
    }

    function strip(number) {
      if (!strips.has(number)) {
        // The headroom gain sits before the effects, as in exports, so thresholds react to the same levels.
        const s = createStripNode(number, false, P.stripOf(getProject(), number)), gain = new GainNode(audio, { gain: FX.HEADROOM });
        gain.connect(s.node).connect(master.node);
        strips.set(number, { ...s, input: gain });
      }
      return strips.get(number);
    }

    function update(s, params) {
      const text = JSON.stringify(params);
      if (s.params !== text) { s.params = text; s.node.port.postMessage(params); }
    }

    function route(map, id, mixer, create) {
      let c = map.get(id);
      if (!c) map.set(id, (c = create()));
      if (c.mixer !== mixer) {
        c.out.disconnect();
        c.out.connect(strip(mixer).input);
        c.mixer = mixer;
      }
      return c;
    }

    const channel = (row) => route(channels, row.id, row.mixer, () => {
      const gain = audio.createGain(), out = audio.createStereoPanner();
      gain.connect(out);
      return { gain, out };
    });
    const trackChannel = (track) => route(trackGains, track.id, track.mixer, () => {
      const gain = new GainNode(audio, { gain: track.volume });
      return { gain, out: gain };
    });

    function sync() {
      revision++;
      if (!audio) return;
      const project = getProject(), ids = new Set(project.rows.map((r) => r.id)), now = audio.currentTime;
      for (const [id, c] of channels) if (!ids.has(id)) { c.out.disconnect(); channels.delete(id); lastHeard.delete(id); }
      for (const row of project.rows) {
        const c = channel(row);
        c.gain.gain.setTargetAtTime(P.audible(project, row) ? row.volume : 0, now, 0.01);
        c.out.pan.setTargetAtTime(row.pan, now, 0.01);
      }
      for (const track of project.song.tracks) if (trackGains.has(track.id)) trackChannel(track).gain.gain.setTargetAtTime(track.volume, now, 0.01);
      update(master, project.mixer.master);
      for (const [number, s] of strips) update(s, P.stripOf(project, number));
    }

    const spec = (row, layer, variation) => ({
      instrument: row.instrument, sample: row.sample, ...P.soundOf(getProject(), row), velocity: layer,
      variation: P.isSample(row) ? 0 : variation,
    });

    const eventsOf = (scope) => (scope === 'song' ? P.songEvents(getProject()) : P.events(getProject(), getPattern()));

    // First takes of everything come before second takes, so playback can start early.
    function warm(scope = 'pattern') {
      const needed = new Map();
      for (const { row, velocity } of eventsOf(scope)) {
        if (!hasAudio(row)) continue;
        const { layer } = layerOf(velocity);
        needed.set(`${row.id}/${layer}`, [row, layer]);
      }
      const jobs = Array.from({ length: VARIATIONS }, (_, v) => [...needed.values()].map(([row, layer]) => sounds.get(spec(row, layer, v))));
      Promise.all(jobs.flat()).catch(onError);
      return Promise.all(jobs[0]);
    }

    function nextTake(row) {
      const take = ((takes.get(row.id) ?? -1) + 1) % VARIATIONS;
      takes.set(row.id, take);
      return take;
    }

    function trigger(row, buffer, level, when) {
      const at = Math.max(when, audio.currentTime), { chokes, chokeable } = P.infoOf(row);
      if (chokes) for (const voice of ringing) voice.gain.setTargetAtTime(0, at, CHOKE_SECONDS);
      const source = new AudioBufferSourceNode(audio, { buffer }), gain = new GainNode(audio, { gain: level });
      source.connect(gain).connect(channel(row).gain);
      source.start(at);
      if (chokeable) {
        ringing.add(gain);
        source.addEventListener('ended', () => ringing.delete(gain));
      }
    }

    function humanized(event, spt) {
      const loose = getProject().humanize / 100, { layer, gain } = layerOf(event.velocity);
      return {
        layer,
        late: (event.at - event.tick) * spt + (Math.random() - 0.5) * 0.024 * loose,
        level: gain * (event.level ?? 1) * (1 + (Math.random() - 0.5) * 0.4 * loose),
      };
    }

    function playNote(event, time, spt) {
      const { row } = event;
      if (!hasAudio(row)) return onMissing(row);
      const { layer, late, level } = humanized(event, spt), take = nextTake(row);
      let buffer = null;
      for (let i = 0; i < VARIATIONS && !buffer; i++) buffer = sounds.ready(spec(row, layer, (take + i) % VARIATIONS));
      // While a changed sound is still rendering, the row keeps its previous one instead of dropping out.
      if (buffer) lastHeard.set(row.id, buffer);
      else if (!(buffer = lastHeard.get(row.id))) return onMissing(row);
      trigger(row, buffer, level, time + late);
    }

    function click(time, accent) {
      const tone = new OscillatorNode(audio, { frequency: accent ? 1760 : 1175 }), gain = new GainNode(audio, { gain: 0 }), at = Math.max(time, audio.currentTime);
      gain.gain.setValueAtTime(accent ? 0.5 : 0.3, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
      tone.connect(gain).connect(input);
      tone.start(at); tone.stop(at + 0.06);
    }

    function schedulePattern() {
      const project = getProject(), pattern = getPattern();
      const spt = P.secondsPerTick(project), step = P.stepTicks(pattern), end = P.patternTicks(pattern);
      if (nextTime < audio.currentTime - 0.1) nextTime = audio.currentTime + 0.05;
      const events = P.events(project, pattern), grid = P.gridOf(pattern);
      while (nextTime < audio.currentTime + LOOKAHEAD) {
        // A pattern switch can leave the position off this pattern's grid.
        tick = (Math.ceil(tick / step) * step) % end;
        for (const e of events) if (e.tick === tick) playNote(e, nextTime, spt);
        const cell = grid[tick / step];
        if (project.metronome && cell.beat) click(nextTime, cell.bar);
        steps.push({ time: nextTime, index: tick / step, pattern: pattern.id });
        tick = (tick + step) % end;
        nextTime += step * spt;
      }
    }

    function stopClips(when) {
      for (const { source, gain } of clipVoices) {
        gain.gain.cancelScheduledValues(when);
        gain.gain.setTargetAtTime(0, when, EDGE / 3);
        source.stop(when + EDGE * 2);
      }
      clipVoices.clear();
    }

    function startClip({ clip, track }, late, when) {
      const buffer = samples.buffer(clip.audio);
      if (!buffer) return onMissing(null, clip);
      const seconds = Math.min(clip.seconds, buffer.duration - clip.from) - late;
      if (seconds <= EDGE * 2) return;
      const at = Math.max(when, audio.currentTime), source = new AudioBufferSourceNode(audio, { buffer }), gain = new GainNode(audio, { gain: 0 });
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(1, at + EDGE);
      gain.gain.setValueAtTime(1, at + seconds - EDGE);
      gain.gain.linearRampToValueAtTime(0, at + seconds);
      source.connect(gain).connect(trackChannel(track).gain);
      source.start(at, clip.from + late, seconds);
      const voice = { source, gain };
      clipVoices.add(voice);
      source.onended = () => clipVoices.delete(voice);
    }

    function refreshSong(project) {
      if (song?.revision === revision) return;
      const clips = P.songAudio(project), signature = JSON.stringify([project.bpm, clips.map(({ clip, track }) => [clip, track.id])]);
      if (song && song.signature !== signature) resync = true;
      song = { revision, signature, clips, events: P.songEvents(project), end: P.songTicks(project) };
    }

    function scheduleSong() {
      const project = getProject(), spt = P.secondsPerTick(project), loop = project.song.loop.on ? project.song.loop : null;
      refreshSong(project);
      if (nextTime < audio.currentTime - 0.1) { nextTime = audio.currentTime + 0.05; resync = true; }
      while (nextTime < audio.currentTime + LOOKAHEAD) {
        if (loop && tick >= loop.end) { tick = loop.start; resync = true; }
        if (!loop && tick >= song.end) {
          if (audio.currentTime >= nextTime - 0.02) { stop(); onEnd(); }
          return;
        }
        const next = loop ? Math.min(tick + SONG_SLICE, loop.end) : tick + SONG_SLICE;
        const timeOf = (t) => nextTime + (t - tick) * spt;
        if (resync) {
          stopClips(nextTime);
          for (const c of song.clips) {
            const late = (tick - c.clip.start) * spt;
            if (late > 0 && late < c.clip.seconds) startClip(c, late, nextTime);
          }
          resync = false;
        }
        for (const e of song.events) {
          if (e.tick >= next) break;
          if (e.tick >= tick) playNote(e, timeOf(e.tick), spt);
        }
        for (const c of song.clips) if (c.clip.start >= tick && c.clip.start < next) startClip(c, 0, timeOf(c.clip.start));
        if (project.metronome) for (const beat of P.songBeats(project, tick, next)) click(timeOf(beat.tick), beat.bar);
        steps.push({ time: nextTime, tick });
        nextTime = timeOf(next);
        tick = next;
      }
    }

    async function play(scope, from = 0) {
      await start();
      sync();
      await warm(scope);
      stop();
      mode = scope; tick = from; song = null; resync = true; nextTime = audio.currentTime + 0.08;
      timer = setInterval(() => {
        try { if (mode === 'song') scheduleSong(); else schedulePattern(); } catch (error) { stop(); onError(error); }
      }, 25);
    }

    function stop() {
      clearInterval(timer);
      timer = null; steps = []; mode = null;
      if (audio) stopClips(audio.currentTime);
    }

    function seek(to) {
      if (mode !== 'song') return;
      tick = to; steps = []; resync = true; nextTime = audio.currentTime + 0.05;
    }

    function position() {
      if (!timer) return null;
      while (steps.length > 1 && steps[1].time <= audio.currentTime) steps.shift();
      const step = steps[0];
      if (!step || step.time > audio.currentTime) return null;
      if (mode === 'pattern') return { mode, ...step };
      return { mode, tick: step.tick + Math.min(SONG_SLICE, (audio.currentTime - step.time) / P.secondsPerTick(getProject())) };
    }

    async function audition(row, velocity) {
      await start();
      sync();
      const { layer, gain } = layerOf(velocity), variation = nextTake(row);
      const buffer = await sounds.get(spec(row, layer, variation), true);
      if (P.audible(getProject(), row)) trigger(row, buffer, gain, audio.currentTime);
      else {
        // Bypasses the row's mute, so a muted row can still be previewed.
        const source = new AudioBufferSourceNode(audio, { buffer }), level = new GainNode(audio, { gain: gain * row.volume });
        source.connect(level).connect(strip(row.mixer).input); source.start();
      }
      return { buffer, variation };
    }

    async function hits(scope, nameOf) {
      const project = getProject(), spt = P.secondsPerTick(project), turn = new Map();
      const drums = await Promise.all(eventsOf(scope).map(async (e) => {
        const { row } = e, n = turn.get(row.id) ?? 0, { layer, late, level } = humanized(e, spt), { chokes, chokeable } = P.infoOf(row);
        turn.set(row.id, n + 1);
        const buffer = await sounds.get(spec(row, layer, n % VARIATIONS));
        return { mixer: row.mixer, name: nameOf(row), seconds: e.tick * spt + late, gain: level * row.volume, pan: row.pan, left: buffer.getChannelData(0), right: buffer.getChannelData(1), chokes, chokeable };
      }));
      if (scope !== 'song') return drums;
      return drums.concat(P.songAudio(project).map(({ clip, track }) => {
        const buffer = samples.buffer(clip.audio);
        if (!buffer) throw new Error('an imported audio file is missing. Replace or delete it first');
        return { mixer: track.mixer, name: nameOf(null, clip), seconds: clip.start * spt, gain: track.volume, left: buffer.getChannelData(0), right: buffer.getChannelData(buffer.numberOfChannels > 1 ? 1 : 0), from: Math.round(clip.from * SR), count: Math.round(clip.seconds * SR), faded: true };
      }));
    }

    return { play, stop, seek, warm, sync, audition, position, hits, spec, level: (key) => (timer || audio?.state === 'running' ? levels.get(key) ?? 0 : 0), get playing() { return timer !== null; }, get mode() { return mode; } };
  }

  root.createDrumPlayer = createPlayer;
})(self);
