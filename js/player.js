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
  const HISTORY = 3;
  // Seconds from the start that have to be ready in any case, and how much slower than so far the rest may turn out.
  const READY_AHEAD = 4, RESERVE = 1.5;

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
    });
    registerProcessor('drum-shared', class extends AudioWorkletProcessor {
      constructor({ processorOptions }) {
        super();
        this.shared = effects.createShared(processorOptions);
        this.port.onmessage = ({ data }) => { if (data === 'clear') this.shared.clear(); else this.shared.set(data); };
      }
      process([reverb, delay], [[left, right]]) {
        this.shared.process(reverb.length ? reverb : null, delay.length ? delay : null, left, right, left.length);
        return true;
      }
    });`;

  function createPlayer({ sounds, samples, loops, getProject: ownProject, getPattern: ownPattern, hasAudio, onError, onMissing, onEnd, onBegin, onBroken, onInterrupted, onLoading }) {
    let audio = null, starting = null, master = null, input = null, shared = null, sends = null, sendsOpen = true, timer = null, mode = null, tick = 0, nextTime = 0;
    let steps = [], revision = 0, plan = null, resync = false;
    // passed: ticks of all finished rounds of the pattern. origin: when and where playback began. extra: options of `play`. overdub: the take being recorded.
    let passed = 0, origin = null, extra = {}, overdub = null;
    // A loop that can be heard although it is not part of the project, and its mixer channel, or null for a neutral one.
    let guest = null, guestStrip = null;
    // A copy of the project with a beat that is only being tried out. It stands in for the real one while it is set.
    let trial = null;
    const getProject = () => trial?.project ?? ownProject(), getPattern = () => trial?.pattern ?? ownPattern();
    const channels = new Map(), strips = new Map(), trackGains = new Map(), levels = new Map();
    const ringing = new Set(), clipVoices = new Set(), takes = new Map(), lastHeard = new Map(), clicks = new Set(), live = new Set();

    async function open() {
      const context = new AudioContext({ sampleRate: SR, latencyHint: 'interactive' });
      // Not a blob URL: Chrome refuses those here when the page is opened from disk.
      await context.audioWorklet.addModule(`data:text/javascript;charset=utf-8,${encodeURIComponent(PROCESSOR)}`);
      audio = context;
      audio.onstatechange = () => { if (audio.state !== 'running' && timer) onInterrupted(); };
      master = createStripNode('master', true, getProject().mixer.master);
      input = new GainNode(audio, { gain: FX.HEADROOM });
      input.connect(master.node).connect(audio.destination);
      const params = sharedSettings(), node = new AudioWorkletNode(audio, 'drum-shared', {
        numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: params,
      });
      node.onprocessorerror = () => onError(new Error('The mixer effects stopped working. Reload the page'));
      node.connect(master.node);
      shared = { node, params: JSON.stringify(params) };
      sends = ['reverb', 'delay'].map((effect, i) => { const gain = new GainNode(audio); gain.connect(node, 0, i); return { effect, gain }; });
    }

    function sharedSettings() {
      const project = getProject(), { reverb, delay } = project.mixer;
      return { reverb, delay, secondsPerTick: P.secondsPerTick(project) };
    }

    // Hits that still ring after a stop must not start new echoes, so the way into the effects stays shut until the next sound.
    function clearEffects() {
      if (!audio) return;
      shared.node.port.postMessage('clear');
      for (const { gain } of sends) { gain.gain.cancelScheduledValues(audio.currentTime); gain.gain.setTargetAtTime(0, audio.currentTime, 0.003); }
      sendsOpen = false;
    }

    // Every sound starts here.
    function begin(source, at, offset, seconds) {
      // Slightly early, because the next sound can be scheduled a little before this one.
      const open = Math.max(audio.currentTime, at - 0.02);
      if (!sendsOpen) for (const { gain } of sends) { gain.gain.cancelScheduledValues(open); gain.gain.setValueAtTime(1, open); }
      sendsOpen = true;
      source.start(at, offset, seconds);
    }

    // The first time, the browser can freeze for seconds while it opens the sound device. Done early, that does not hit the start of a recording.
    async function prepare() {
      if (audio) return;
      starting ??= open().finally(() => { starting = null; });
      await starting;
    }

    async function start() {
      await prepare();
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

    // The number of a guest can still hold the effects of something deleted, which it would not get when it is added.
    function paramsOf(number) {
      const project = getProject();
      return guest?.mixer === number && !P.usersOf(project, number).length ? guestStrip ?? FX.NEUTRAL_CHANNEL : P.stripOf(project, number);
    }

    function strip(number) {
      if (!strips.has(number)) {
        // The headroom gain sits before the effects, as in exports, so thresholds react to the same levels.
        const params = paramsOf(number), s = createStripNode(number, false, params), gain = new GainNode(audio, { gain: FX.HEADROOM });
        gain.connect(s.node).connect(master.node);
        const out = sends.map(({ effect, gain: way }) => { const amount = new GainNode(audio, { gain: params[effect] }); s.node.connect(amount).connect(way); return [effect, amount.gain]; });
        strips.set(number, { ...s, input: gain, sends: out });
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
      const project = getProject(), melodic = guest ? [...project.loops, guest] : project.loops, ids = new Set([...project.rows, ...melodic].map((r) => r.id)), now = audio.currentTime;
      for (const [id, c] of channels) if (!ids.has(id)) { c.out.disconnect(); channels.delete(id); lastHeard.delete(id); }
      for (const row of project.rows) {
        const c = channel(row);
        c.gain.gain.setTargetAtTime(P.audible(project, row) ? row.volume : 0, now, 0.01);
        c.out.pan.setTargetAtTime(row.pan, now, 0.01);
      }
      for (const loop of melodic) {
        const c = channel(loop);
        c.gain.gain.setTargetAtTime(loop.volume, now, 0.01);
        c.out.pan.setTargetAtTime(loop.pan, now, 0.01);
      }
      for (const track of project.song.tracks) if (trackGains.has(track.id)) trackChannel(track).gain.gain.setTargetAtTime(track.volume, now, 0.01);
      update(master, project.mixer.master);
      update(shared, sharedSettings());
      for (const [number, s] of strips) {
        const params = paramsOf(number);
        update(s, params);
        for (const [effect, amount] of s.sends) amount.setTargetAtTime(params[effect], now, 0.01);
      }
    }

    const spec = (row, layer, variation) => ({
      instrument: row.instrument, sample: row.sample, ...P.soundOf(getProject(), row), velocity: layer,
      variation: P.isSample(row) ? 0 : variation,
    });

    const blocks = root.createBlocks({ sounds, samples, loops, hasAudio, spec, humanized, onReady: refreshLoops });
    const plain = (clip) => !clip.effects;

    // What a scope contains, without song blocks that have effects: 'pattern', 'loop' (the current loop alone), 'jam' (what plays in the Melody tab) or 'song'.
    const eventsOf = (scope) => ({ pattern: () => P.events(getProject(), getPattern()), loop: () => [], jam: () => P.jamEvents(getProject()), song: () => P.songEvents(getProject(), plain) })[scope]();
    const passesOf = (scope) => ({ pattern: () => [], loop: () => P.loopPasses(getProject()), jam: () => P.jamPasses(getProject()), song: () => P.songLoops(getProject(), plain) })[scope]();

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
      const melodic = Promise.all([...new Set(passesOf(scope).map((x) => x.loop))].map((l) => loops.get(l)));
      return Promise.all([...jobs[0], melodic, ...(scope === 'song' ? blocks.all(getProject()).map((b) => b.entry.done) : [])]);
    }

    // Every sound of a scope, with the seconds until it is heard for the first time when playback starts at `from`.
    function needsOf(scope, from, straight) {
      const project = getProject(), spt = P.secondsPerTick(project), range = scope === 'song' && project.song.loop.on && !straight ? project.song.loop : null, first = range && from >= range.end ? range.start : from;
      const due = (start, end) => {
        if (end > first && !(range && start >= range.end)) return Math.max(0, start - first) * spt;
        return range && end > range.start && start < range.end ? (range.end - first + Math.max(0, start - range.start)) * spt : null;
      };
      const found = new Map(), need = (key, at, make) => { if (at !== null && !(found.get(key)?.at <= at)) found.set(key, { at, ...make }); };
      for (const { row, tick: at, velocity } of eventsOf(scope)) if (hasAudio(row)) { const { layer } = layerOf(velocity); need(`${row.id}/${layer}`, due(at, at + 1), { kind: 'drums', get: () => sounds.get(spec(row, layer, 0), true) }); }
      const wantLoop = (loop, at) => need(loop.id, at, { kind: 'loops', loop: loop.id, get: () => loops.get(loop) });
      for (const { loop, start, length } of passesOf(scope)) wantLoop(loop, due(start, start + (length ?? P.loopTicks(loop))));
      if (scope === 'song') for (const { clip, entry } of blocks.all(project)) {
        const at = due(clip.start, clip.start + P.clipTicks(project, clip));
        if (at !== null && clip.loop) wantLoop(P.loopOf(project, clip), at);
        need(entry.key, at, { kind: 'blocks', get() { for (const s of entry.specs) sounds.get(s, true).catch(() => {}); return entry.done; } });
      }
      return [...found.values()].sort((a, b) => a.at - b.at);
    }

    // Resolves when the start is ready and the rest will be in time at the pace so far. `whole`: waits for everything.
    async function load(scope, from, { whole, straight, wanted }) {
      const began = performance.now(), list = needsOf(scope, from, straight), pace = {};
      loops.prefer(list.filter((n) => n.loop).map((n) => n.loop));
      loops.hold(true);
      try {
        await new Promise((resolve, reject) => {
          let playing = false;
          const enough = () => {
            const left = list.filter((n) => !n.done);
            if (!left.length) return true;
            if (whole || left[0].at < READY_AHEAD) return false;
            return ['drums', 'loops', 'blocks'].every((kind) => left.filter((n) => n.kind === kind).every((n, i) => pace[kind] && (i + 1) * pace[kind] * RESERVE < n.at));
          };
          const check = () => {
            if (playing) return;
            if (wanted()) onLoading({ done: list.filter((n) => n.done).length, total: list.length });
            if (!wanted() || enough()) { playing = true; resolve(); }
          };
          for (const n of list) n.get().then(() => { n.done = true; }, (error) => { if (playing) onError(error); else reject(error); });
          // What is ready already says nothing about the pace.
          setTimeout(() => {
            const old = list.filter((n) => n.done);
            check();
            for (const n of list) if (!n.done) n.get().then(() => {
              pace[n.kind] = (performance.now() - began) / 1000 / list.filter((x) => x.done && x.kind === n.kind && !old.includes(x)).length;
              check();
            }, () => {});
          });
        });
      } finally { loops.hold(false); }
      const count = (kind) => `${kind} ${list.filter((n) => n.kind === kind && n.done).length}/${list.filter((n) => n.kind === kind).length}`;
      root.DrumLog.add('ready', `${scope}${wanted() ? '' : ' (stopped)'} after ${root.DrumLog.ms(performance.now() - began)}: ${count('drums')}, ${count('loops')}, ${count('blocks')}`);
      warm(scope).catch(onError);
    }

    function nextTake(row) {
      const take = ((takes.get(row.id) ?? -1) + 1) % VARIATIONS;
      takes.set(row.id, take);
      return take;
    }

    // The fade of a block has its own gain, because `gain` is also used to cut sounds off. `into`: seconds since the start of the block.
    function faded(gain, envelope, into, at) {
      if (!envelope) return gain;
      const fade = new GainNode(audio, { gain: P.gainAt(envelope, into) });
      fade.gain.setValueAtTime(P.gainAt(envelope, into), at);
      for (const [seconds, level] of envelope) if (seconds > into) fade.gain.linearRampToValueAtTime(level, at + seconds - into);
      return gain.connect(fade);
    }

    // Drum hits are scheduled a moment ahead. After a stop or a jump, those that have not begun must stay silent.
    const ahead = new Set();
    function dropAhead() { for (const { source, at } of ahead) if (at > audio.currentTime) source.stop(); }

    function trigger(row, buffer, level, when, envelope = null, into = 0) {
      const at = Math.max(when, audio.currentTime), { chokes, chokeable } = P.infoOf(row);
      if (chokes) for (const voice of ringing) voice.gain.setTargetAtTime(0, at, CHOKE_SECONDS);
      const source = new AudioBufferSourceNode(audio, { buffer }), gain = new GainNode(audio, { gain: level });
      faded(source.connect(gain), envelope, into, at).connect(channel(row).gain);
      begin(source, at);
      const hit = { source, at };
      ahead.add(hit);
      source.addEventListener('ended', () => ahead.delete(hit));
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
      else if (!(buffer = lastHeard.get(row.id))) { root.DrumLog.add('late', row.instrument); return onMissing(row); }
      trigger(row, buffer, level, time + late, event.envelope, Math.max(0, event.into * spt + late));
    }

    function click(time, accent) {
      const tone = new OscillatorNode(audio, { frequency: accent ? 1760 : 1175 }), gain = new GainNode(audio, { gain: 0 }), at = Math.max(time, audio.currentTime);
      gain.gain.setValueAtTime(accent ? 0.5 : 0.3, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
      tone.connect(gain).connect(input);
      tone.start(at); tone.stop(at + 0.06);
      clicks.add(tone);
      tone.onended = () => clicks.delete(tone);
    }

    // A recording always needs a beat to play along to.
    const ticking = (project) => project.metronome || overdub || extra.straight;

    // Remembers when each tick was scheduled, so a key press can be placed even after its moment has passed.
    function mark(step) {
      while (steps.length > 1 && steps[1].time < audio.currentTime - HISTORY) steps.shift();
      steps.push(step);
    }

    function schedulePattern() {
      const project = getProject(), pattern = getPattern();
      const spt = P.secondsPerTick(project), step = P.stepTicks(pattern), end = P.patternTicks(pattern);
      if (nextTime < audio.currentTime - 0.1) nextTime = audio.currentTime + 0.05;
      const events = P.events(project, pattern), grid = P.gridOf(pattern);
      // After a switch to a pattern of another length, the rounds still have to line up with its start.
      passed = Math.ceil(passed / end) * end;
      while (nextTime < audio.currentTime + LOOKAHEAD) {
        // A pattern switch can leave the position off this pattern's grid.
        tick = (Math.ceil(tick / step) * step) % end;
        const now = passed + tick;
        for (const e of events) if (e.tick === tick && !overdub?.replaces(tick, e.row.id, now)) playNote(e, nextTime, spt);
        for (const { note } of overdub?.due(now, now + step) ?? []) {
          const row = project.rows.find((r) => r.id === note.id);
          if (row && P.audible(project, row)) playNote({ row, tick, at: tick + P.swingTicks(project, pattern, tick), velocity: note.v }, nextTime, spt);
        }
        const cell = grid[tick / step];
        if (ticking(project) && cell.beat) click(nextTime, cell.bar);
        mark({ time: nextTime, index: tick / step, pattern: pattern.id, at: now, spt });
        tick += step;
        if (tick >= end) { tick -= end; passed += end; }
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

    // Starts an audio clip or one pass of a loop. `late` is how many seconds of it are already over.
    function startItem(item, late, when) {
      const { loop, clip, track } = item, buffer = loop ? loops.ready(loop) : samples.buffer(clip.audio);
      if (buffer) startPiece(item, buffer, loop ? channel(loop) : trackChannel(track), late, when);
      else { if (loop) root.DrumLog.add('late', loop.instrument); onMissing(null, clip, loop); }
    }

    function startBlock(item, late, when) {
      const { clip, entry, track } = item, { rows, loops: melodic } = getProject();
      if (entry.missing) onMissing(null, clip);
      for (const { id, buffer } of blocks.ready(item) ?? []) {
        const source = clip.audio ? track : (clip.loop ? melodic : rows).find((s) => s.id === id);
        if (source) startPiece(item, buffer, clip.audio ? trackChannel(track) : channel(source), late, when);
      }
    }

    function startPiece(item, buffer, out, late, when) {
      const offset = item.from + late, whole = buffer.duration - offset, seconds = Math.min(whole, (item.length ?? Infinity) - late);
      if (seconds <= EDGE * 2) return;
      const at = Math.max(when, audio.currentTime), source = new AudioBufferSourceNode(audio, { buffer }), gain = new GainNode(audio, { gain: item.level });
      // A loop or a rendered block played from its first note keeps its full attack, and one played to its end rings out.
      const cut = item.clip && !item.entry;
      if (cut || offset > 0) {
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(item.level, at + EDGE);
      }
      if (cut || seconds < whole) {
        gain.gain.setValueAtTime(item.level, at + seconds - EDGE);
        gain.gain.linearRampToValueAtTime(0, at + seconds);
      }
      faded(source.connect(gain), item.envelope, item.into + late, at).connect(out.gain);
      begin(source, at, offset, seconds);
      const voice = { source, gain };
      clipVoices.add(voice);
      source.onended = () => clipVoices.delete(voice);
    }

    function itemsOf(project) {
      const spt = P.secondsPerTick(project);
      return [
        ...blocks.all(project).map(({ clip, track, entry }) => ({ clip, track, entry, start: clip.start, from: 0, length: P.clipTicks(project, clip) * spt, level: clip.audio ? P.audioLevel(clip) : track.volume, envelope: P.envelopeOf(project, clip), into: 0 })),
        ...P.songAudio(project, plain).map(({ clip, track }) => ({ clip, track, start: clip.start, from: clip.from, length: clip.seconds, level: P.audioLevel(clip), envelope: P.envelopeOf(project, clip), into: 0 })),
        ...P.songLoops(project, plain).map((x) => ({ ...x, from: x.from * spt, into: x.into * spt, length: x.length === null ? null : x.length * spt })),
      ];
    }

    const within = (list, from, to) => list.filter((x) => x.tick >= from && x.tick < to);

    function songPlan(project) {
      const items = itemsOf(project), events = P.songEvents(project, plain), { loop, meter } = project.song;
      return {
        signature: items.map((x) => [x.clip, x.entry?.key, x.track?.id, x.loop?.id, x.start, x.from, x.length, x.level, x.envelope]), meter,
        range: loop.on && !extra.straight ? loop : null, end: extra.straight ? Infinity : P.songTicks(project),
        events: (from, to) => within(events, from, to),
        starts: (from, to) => items.filter((x) => x.start >= from && x.start < to),
        running: (tick) => items.filter((x) => x.start < tick),
      };
    }

    // The loops and the beat that play in the Melody tab, each repeating at its own length.
    function jamPlan(project) {
      const { loops: playing, beat, meter } = P.jamOf(project);
      const pass = (loop, start) => ({ loop, start, from: 0, length: null, level: 1 });
      return {
        signature: playing.map((l) => [l.id, P.loopTicks(l)]), meter, range: null, end: playing.length ? Infinity : 0,
        events: (from, to) => (beat ? P.repeated(project, beat, from, to) : []),
        starts: (from, to) => playing.flatMap((l) => {
          const length = P.loopTicks(l), out = [];
          for (let at = Math.ceil(from / length) * length; at < to; at += length) out.push(pass(l, at));
          return out;
        }),
        running: (tick) => playing.filter((l) => tick % P.loopTicks(l)).map((l) => pass(l, tick - (tick % P.loopTicks(l)))),
      };
    }

    function refreshPlan(project) {
      if (plan?.revision === revision) return;
      const next = (mode === 'song' ? songPlan : jamPlan)(project);
      next.revision = revision;
      next.signature = JSON.stringify([project.bpm, next.signature]);
      if (plan && plan.signature !== next.signature) resync = true;
      plan = next;
    }

    function schedulePlan() {
      const project = getProject(), spt = P.secondsPerTick(project);
      refreshPlan(project);
      const { range } = plan;
      if (nextTime < audio.currentTime - 0.1) {
        const next = audio.currentTime + 0.05;
        // The microphone kept recording while playback was held up, so the song skips ahead to stay in line with it.
        if (extra.straight) tick += (next - nextTime) / spt;
        nextTime = next; resync = true;
      }
      while (nextTime < audio.currentTime + LOOKAHEAD) {
        if (range && tick >= range.end) { tick = range.start; resync = true; }
        if (!range && tick >= plan.end) {
          if (audio.currentTime >= nextTime - 0.02) { halt(true); onEnd(); }
          return;
        }
        const next = range ? Math.min(tick + SONG_SLICE, range.end) : tick + SONG_SLICE;
        const timeOf = (t) => nextTime + (t - tick) * spt;
        if (resync) {
          stopClips(nextTime);
          for (const item of plan.running(tick)) (item.entry ? startBlock : startItem)(item, (tick - item.start) * spt, nextTime);
          resync = false;
        }
        for (const e of plan.events(tick, next)) playNote(e, timeOf(e.tick), spt);
        for (const item of plan.starts(tick, next)) (item.entry ? startBlock : startItem)(item, 0, timeOf(item.start));
        for (const { note, at } of overdub?.due(tick, next) ?? []) repeatNote(note, timeOf(at + P.loopSwing(project, note.tick)), note.l * spt);
        if (ticking(project) && plan.meter) for (const beat of P.beatsIn(plan.meter, tick, next)) click(timeOf(beat.tick), beat.bar);
        mark({ time: nextTime, tick, at: tick, spt });
        nextTime = timeOf(next);
        tick = next;
      }
    }

    // countIn: a time signature to click one bar of first. lead: seconds of silence before the start.
    // straight: play on past sections and the end. wanted: asked once everything is loaded, because the user may have stopped by then.
    // Returns when the first tick sounds, or null when no longer wanted.
    async function play(scope, from = 0, { countIn = null, lead = 0.08, wanted = () => true, ...options } = {}) {
      const asked = performance.now();
      root.DrumLog.add('play', scope);
      await start();
      root.DrumLog.add('device', `sound output open after ${root.DrumLog.ms(performance.now() - asked)}`);
      if (!wanted()) return null;
      extra = options;
      sync();
      // What joins late would be missing in the round that is being recorded.
      await load(scope, from, { whole: Boolean(countIn || options.straight), straight: options.straight, wanted });
      if (!wanted()) return null;
      stop();
      extra = options;
      mode = scope; tick = from; passed = 0; plan = null; resync = true; nextTime = audio.currentTime + lead;
      const spt = P.secondsPerTick(getProject()), beats = [];
      if (countIn) {
        for (const beat of P.beatsIn(countIn, 0, P.meterTicks(countIn))) { beats.push(nextTime + beat.tick * spt); click(beats.at(-1), beat.bar); }
        nextTime += P.meterTicks(countIn) * spt;
      }
      origin = { time: nextTime, at: from, spt, beats, begun: false };
      timer = setInterval(() => {
        try {
          if (!origin.begun && audio.currentTime >= origin.time) { origin.begun = true; onBegin(); }
          if (mode === 'pattern') schedulePattern(); else schedulePlan();
        } catch (error) { onBroken(error); stop(); }
      }, 25);
      return nextTime;
    }

    // Beats left of the count-in, or 0.
    const countdown = () => (timer && !origin.begun && origin.beats.length ? Math.min(origin.beats.length, origin.beats.filter((time) => time > audio.currentTime).length + 1) : 0);

    // What someone hears at the moment of an input event was scheduled this much earlier.
    const outputDelay = () => (audio.baseLatency ?? 0) + (audio.outputLatency ?? 0);
    const heardAt = (stamp) => audio.currentTime + (stamp - performance.now()) / 1000 - outputDelay();
    // Absolute tick at a time of the audio clock. It keeps counting while a pattern or loop repeats.
    function tickAt(time) {
      const s = steps.findLast((x) => x.time <= time) ?? steps[0] ?? origin;
      return s.at + (time - s.time) / s.spt;
    }

    // From now on, finished notes of the take sound again every time their place comes up.
    function record(take) { overdub = take; }

    // A note is finished when its key is released. After a long hold its next place may already be scheduled or just over, so it starts late there.
    // If that place is further back, the held key itself has filled it.
    function catchUp(notes, stamp) {
      const project = getProject(), spt = P.secondsPerTick(project);
      for (const { note, at } of overdub.due(tickAt(heardAt(stamp)) - LOOKAHEAD / spt, tick, notes)) {
        const start = nextTime + (at + P.loopSwing(project, note.tick) - tick) * spt, seconds = note.l * spt;
        if (start + seconds > audio.currentTime) repeatNote(note, start, seconds);
      }
    }

    function repeatNote(note, at, seconds) {
      const loop = getProject().loops.find((l) => l.id === overdub.id), { buffer } = note.sound;
      if (!buffer) return onMissing(null, null, loop);
      // The rendered loop already contains an equal note.
      if (!loop.notes.some((n) => n.t === note.tick && n.p === note.id)) startVoice(loop, buffer, at).stop(at + seconds);
    }

    // `rest`: a promise of the whole note, when `buffer` is only its start. Both are the same until the start fades out, so the change cannot be heard.
    function startVoice(loop, buffer, when, onended = () => {}, rest = null) {
      const at = Math.max(when, audio.currentTime), gain = new GainNode(audio), release = loops.releaseOf(loop);
      gain.connect(channel(loop).gain);
      let until = Infinity, source = null, part = null, waiting = Boolean(rest);
      const silent = () => until + release * 8;
      function sound(next, from) {
        const old = source, before = part;
        source = new AudioBufferSourceNode(audio, { buffer: next });
        part = new GainNode(audio);
        source.connect(part).connect(gain);
        if (old) {
          part.gain.setValueAtTime(0, from); part.gain.linearRampToValueAtTime(1, from + EDGE);
          before.gain.setValueAtTime(1, from); before.gain.linearRampToValueAtTime(0, from + EDGE);
          old.onended = null;
          old.stop(from + EDGE);
        }
        source.onended = () => { if (!waiting) finish(); };
        begin(source, from, from - at);
        if (until < Infinity) source.stop(silent());
      }
      const finish = () => { live.delete(voice); onended(); };
      const voice = {
        stop(time) {
          const end = Math.max(time, at);
          // A note that already fades must not jump back to full level.
          if (end >= until) return;
          until = end;
          gain.gain.cancelScheduledValues(0);
          gain.gain.setValueAtTime(1, at);
          gain.gain.setTargetAtTime(0, end, release);
          source.stop(silent());
        },
      };
      sound(buffer, at);
      live.add(voice);
      rest?.then((whole) => {
        waiting = false;
        const from = Math.max(at, audio.currentTime + 0.01);
        if (from < Math.min(silent(), at + whole.duration)) sound(whole, from); else finish();
      }).catch((error) => { waiting = false; finish(); onError(error); });
      return voice;
    }

    function invite(loop, strip = null) { guest = loop; guestStrip = strip; }

    function tryOut(next) { stop(); trial = next; sync(); }

    // Plays the guest once. `onended` is called when it is over or stopped. Resolves with null when `wanted` turned false meanwhile.
    async function preview({ bpm, wanted, onended }) {
      const loop = guest;
      stop();
      await start();
      const buffer = await loops.get(loop, { ...getProject(), bpm });
      if (!wanted()) return null;
      sync();
      return startVoice(loop, buffer, audio.currentTime, onended);
    }

    // Sounds for as long as a key is held. The start of the sound never decides where a recorded note goes.
    function press(loop, pitches, v) {
      const pressed = performance.now(), key = { stop() { key.seconds ??= (performance.now() - pressed) / 1000; } };
      live.add(key);
      const sound = loops.note(loop, { pitches, v }, true);
      (async () => {
        await start();
        sync();
        const buffer = sound.buffer ?? sound.start.buffer ?? await sound.start.ready, at = audio.currentTime, voice = startVoice(loop, buffer, at, undefined, buffer === sound.buffer ? null : sound.ready);
        live.delete(key);
        if (key.seconds !== undefined) voice.stop(at + key.seconds); else key.stop = () => voice.stop(audio.currentTime);
      })().catch((error) => { live.delete(key); onError(error); });
      return { release: () => key.stop() };
    }

    // At the end of a song the effects ring out; a stop cuts them off.
    function stop() { halt(); clearEffects(); }

    // over: the song has reached its end, so its last sounds ring out.
    function halt(over = false) {
      clearInterval(timer);
      timer = null; steps = []; mode = null; overdub = null; extra = {};
      if (!audio) return;
      dropAhead();
      if (!over) stopClips(audio.currentTime);
      for (const tone of clicks) tone.stop();
      for (const voice of live) voice.stop(audio.currentTime);
    }

    // A loop that finishes rendering during a recording waits for its next round, or the notes being played would be cut off.
    // `made`: the id of a loop or a rendered block. If it is not playing now, everything else can go on undisturbed.
    function refreshLoops(made) {
      if (!timer || mode === 'pattern' || overdub) return;
      const spt = P.secondsPerTick(getProject()), sounding = (x) => (x.entry ?? x.loop?.id) === made && x.start + (x.length === null ? P.loopTicks(x.loop) - x.from / spt : x.length / spt) > tick;
      if (!made || !plan || plan.running(tick).some(sounding)) resync = true;
    }

    function seek(to) {
      if (mode !== 'song') return;
      clearEffects(); dropAhead();
      tick = to; steps = []; resync = true; nextTime = audio.currentTime + 0.05;
    }

    function position() {
      if (!timer) return null;
      const step = steps.findLast((s) => s.time <= audio.currentTime);
      if (!step) return null;
      if (mode === 'pattern') return { mode, ...step };
      return { mode, tick: step.tick + Math.min(SONG_SLICE, (audio.currentTime - step.time) / P.secondsPerTick(getProject())) };
    }

    async function audition(row, velocity) {
      await start();
      sync();
      const { layer, gain } = layerOf(velocity), wanted = nextTake(row);
      // A take that is ready sounds at once. The one whose turn it is follows next time.
      const ready = Array.from({ length: VARIATIONS }, (_, i) => (wanted + i) % VARIATIONS).find((v) => sounds.ready(spec(row, layer, v))), variation = ready ?? wanted;
      if (variation !== wanted) sounds.get(spec(row, layer, wanted)).catch(onError);
      const buffer = await sounds.get(spec(row, layer, variation), true);
      if (P.audible(getProject(), row)) trigger(row, buffer, gain, audio.currentTime);
      else {
        // Bypasses the row's mute, so a muted row can still be previewed.
        const source = new AudioBufferSourceNode(audio, { buffer }), level = new GainNode(audio, { gain: gain * row.volume });
        source.connect(level).connect(strip(row.mixer).input); begin(source, audio.currentTime);
      }
      return { buffer, variation };
    }

    // One pitch as a note of a take needs it for its repeats.
    function noteOf(loop, p, v) {
      const sound = loops.note(loop, { pitches: [p], v }, true);
      sound.ready.catch(onError);
      return sound;
    }

    // Some takes of every drum at the preview level, so the first press does not have to wait.
    function prepareRows(velocity, takes = VARIATIONS) {
      const { layer } = layerOf(velocity);
      for (const row of getProject().rows) if (hasAudio(row)) for (let v = 0; v < takes; v++) sounds.get(spec(row, layer, v)).catch(onError);
    }

    async function hits(scope, nameOf) {
      const project = getProject(), spt = P.secondsPerTick(project), turn = new Map();
      const drums = await Promise.all(eventsOf(scope).map(async (e) => {
        const { row } = e, n = turn.get(row.id) ?? 0, { layer, late, level } = humanized(e, spt), { chokes, chokeable } = P.infoOf(row);
        turn.set(row.id, n + 1);
        const buffer = await sounds.get(spec(row, layer, n % VARIATIONS));
        return { mixer: row.mixer, name: nameOf(row), seconds: e.tick * spt + late, envelope: e.envelope, into: Math.max(0, e.into * spt + late), gain: level * row.volume, pan: row.pan, left: buffer.getChannelData(0), right: buffer.getChannelData(1), chokes, chokeable };
      }));
      if (scope === 'pattern') return drums;
      const melodic = async (loop, { start, from, length, level, envelope, into }) => {
        const buffer = await loops.get(loop);
        return { mixer: loop.mixer, name: nameOf(loop), seconds: start * spt, gain: loop.volume * level, pan: loop.pan, left: buffer.getChannelData(0), right: buffer.getChannelData(1), from: Math.round(from * spt * SR), count: length === null ? undefined : Math.round(length * spt * SR), fadeIn: from > 0, fadeOut: length !== null, envelope, into: into * spt };
      };
      const passes = await Promise.all(passesOf(scope).map((x) => melodic(x.loop, x)));
      if (scope !== 'song') return [...drums, ...passes];
      const rendered = await Promise.all(blocks.all(project).map(async ({ clip, track, entry }) => {
        if (entry.missing) throw new Error('an imported audio file is missing. Replace or delete it first');
        await entry.done;
        return entry.parts.map(({ id, buffer }) => {
          const source = clip.audio ? null : (clip.loop ? project.loops : project.rows).find((s) => s.id === id), { mixer, pan } = source ?? track;
          return { mixer, pan, name: nameOf(source, clip), seconds: clip.start * spt, gain: track.volume * (source?.volume ?? P.audioLevel(clip)), left: buffer.getChannelData(0), right: buffer.getChannelData(1), envelope: P.envelopeOf(project, clip), into: 0 };
        });
      }));
      return [...drums, ...passes, ...rendered.flat(), ...P.songAudio(project, plain).map(({ clip, track }) => {
        const buffer = samples.buffer(clip.audio);
        if (!buffer) throw new Error('an imported audio file is missing. Replace or delete it first');
        return { mixer: track.mixer, name: nameOf(null, clip), seconds: clip.start * spt, gain: track.volume * P.audioLevel(clip), left: buffer.getChannelData(0), right: buffer.getChannelData(buffer.numberOfChannels > 1 ? 1 : 0), from: Math.round(clip.from * SR), count: Math.max(0, Math.min(Math.round(clip.seconds * SR), buffer.length - Math.round(clip.from * SR))), fadeIn: true, fadeOut: true, envelope: P.envelopeOf(project, clip), into: 0 };
      })];
    }

    async function auditionNote(loop, note) {
      await start();
      sync();
      const buffer = await loops.note(loop, { ...note, pitches: [note.p] }).ready, source = new AudioBufferSourceNode(audio, { buffer });
      source.connect(channel(loop).gain);
      begin(source, audio.currentTime);
    }

    return {
      prepare, play, stop, seek, warm, sync, audition, auditionNote, press, invite, preview, tryOut, noteOf, prepareRows, prepareNotes: loops.prepare, pitchesOf: loops.pitchesOf, record, catchUp, countdown, outputDelay, refreshLoops, position,
      facts: () => (audio ? [`Sound output: ${audio.sampleRate} Hz, ${audio.state}, delay ${root.DrumLog.ms(outputDelay() * 1000)}`] : ['Sound output: not open']),
      context: async () => { await start(); return audio; }, now: () => audio.currentTime, masterDelay: () => FX.createStrip({ limiter: true }).latency / SR,
      tickAtEvent: (stamp) => (timer ? tickAt(heardAt(stamp)) : null),
      hits, spec, level: (key) => (timer || audio?.state === 'running' ? levels.get(key) ?? 0 : 0), get playing() { return timer !== null; }, get mode() { return mode; },
    };
  }

  root.createDrumPlayer = createPlayer;
})(self);
