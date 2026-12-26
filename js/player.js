(function (root) {
  'use strict';

  const { SR } = root.DrumEngine;
  const P = root.DrumProject;
  const { layerOf, VARIATIONS } = root.DrumSounds;
  const LOOKAHEAD = 0.2;

  function createPlayer({ sounds, getProject, getPattern, hasAudio, onError, onMissing }) {
    let audio = null, master = null, timer = null, tick = 0, nextTime = 0;
    let steps = [];
    const channels = new Map(), ringing = new Set(), takes = new Map(), lastHeard = new Map();

    async function start() {
      if (!audio) {
        audio = new AudioContext({ sampleRate: SR, latencyHint: 'interactive' });
        master = audio.createGain();
        // Simultaneous peaks add up past full scale; the limiter only acts on dense hits.
        master.gain.value = 0.5;
        const limiter = new DynamicsCompressorNode(audio, { threshold: -3, knee: 0, ratio: 20, attack: 0.002, release: 0.08 });
        master.connect(limiter).connect(audio.destination);
      }
      if (audio.state !== 'running') await audio.resume();
    }

    function channel(row) {
      if (!channels.has(row.id)) {
        const gain = audio.createGain(), pan = audio.createStereoPanner();
        gain.connect(pan).connect(master);
        channels.set(row.id, { gain, pan });
      }
      return channels.get(row.id);
    }

    function sync() {
      if (!audio) return;
      const project = getProject(), ids = new Set(project.rows.map((r) => r.id));
      for (const [id, c] of channels) if (!ids.has(id)) { c.pan.disconnect(); channels.delete(id); lastHeard.delete(id); }
      for (const row of project.rows) {
        const c = channel(row);
        c.gain.gain.setTargetAtTime(P.audible(project, row) ? row.volume : 0, audio.currentTime, 0.01);
        c.pan.pan.setTargetAtTime(row.pan, audio.currentTime, 0.01);
      }
    }

    const spec = (row, layer, variation) => ({
      instrument: row.instrument, sample: row.sample, ...P.soundOf(getProject(), row), velocity: layer,
      variation: P.isSample(row) ? 0 : variation,
    });

    // First takes of everything come before second takes, so playback can start early.
    function warm() {
      const needed = new Map();
      for (const { row, velocity } of P.events(getProject(), getPattern())) {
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
      if (chokes) for (const voice of ringing) voice.gain.setTargetAtTime(0, at, root.DrumExport.CHOKE_SECONDS);
      const source = new AudioBufferSourceNode(audio, { buffer }), gain = new GainNode(audio, { gain: level });
      source.connect(gain).connect(channel(row).gain);
      source.start(at);
      if (chokeable) {
        ringing.add(gain);
        source.addEventListener('ended', () => ringing.delete(gain));
      }
    }

    function playNote({ row, velocity, at: eventTick, tick: gridTick }, base, spt) {
      if (!hasAudio(row)) return onMissing(row);
      const loose = getProject().humanize / 100;
      const { layer, gain } = layerOf(velocity);
      const take = nextTake(row);
      const order = Array.from({ length: VARIATIONS }, (_, i) => (take + i) % VARIATIONS);
      let buffer = null;
      for (const v of order) if ((buffer = sounds.ready(spec(row, layer, v)))) break;
      // While a changed sound is still rendering, the row keeps its previous one instead of dropping out.
      if (buffer) lastHeard.set(row.id, buffer);
      else if (!(buffer = lastHeard.get(row.id))) return onMissing(row);
      const time = base + (eventTick - gridTick) * spt + (Math.random() - 0.5) * 0.024 * loose;
      trigger(row, buffer, gain * (1 + (Math.random() - 0.5) * 0.4 * loose), time);
    }

    function click(time, accent) {
      const tone = new OscillatorNode(audio, { frequency: accent ? 1760 : 1175 }), gain = new GainNode(audio, { gain: 0 });
      gain.gain.setValueAtTime(accent ? 0.5 : 0.3, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
      tone.connect(gain).connect(master);
      tone.start(time); tone.stop(time + 0.06);
    }

    function schedule() {
      const project = getProject(), pattern = getPattern();
      const spt = P.secondsPerTick(project), step = P.stepTicks(pattern), end = P.patternTicks(pattern);
      if (nextTime < audio.currentTime - 0.1) nextTime = audio.currentTime + 0.05;
      const events = P.events(project, pattern), grid = P.gridOf(pattern);
      while (nextTime < audio.currentTime + LOOKAHEAD) {
        // A pattern switch can leave the position off this pattern's grid.
        tick = (Math.ceil(tick / step) * step) % end;
        for (const e of events) if (e.tick === tick) playNote(e, nextTime, spt);
        const cell = grid[tick / step];
        if (project.metronome && cell.beat) click(Math.max(nextTime, audio.currentTime), cell.bar);
        steps.push({ time: nextTime, index: tick / step, pattern: pattern.id });
        tick = (tick + step) % end;
        nextTime += step * spt;
      }
    }

    async function play() {
      await start();
      sync();
      await warm();
      tick = 0; steps = []; nextTime = audio.currentTime + 0.08;
      clearInterval(timer);
      timer = setInterval(() => { try { schedule(); } catch (error) { stop(); onError(error); } }, 25);
    }

    function stop() {
      clearInterval(timer);
      timer = null; steps = [];
    }

    function position() {
      if (!timer) return null;
      while (steps.length > 1 && steps[1].time <= audio.currentTime) steps.shift();
      return steps[0]?.time <= audio.currentTime ? steps[0] : null;
    }

    async function audition(row, velocity) {
      await start();
      sync();
      const { layer, gain } = layerOf(velocity), variation = nextTake(row);
      const buffer = await sounds.get(spec(row, layer, variation), true);
      // Bypasses the row's mute, so a muted row can still be previewed.
      const muted = !P.audible(getProject(), row);
      if (muted) {
        const source = new AudioBufferSourceNode(audio, { buffer }), level = new GainNode(audio, { gain: gain * row.volume });
        source.connect(level).connect(master); source.start();
      } else trigger(row, buffer, gain, audio.currentTime);
      return { buffer, variation };
    }

    async function patternHits() {
      const project = getProject(), spt = P.secondsPerTick(project), loose = project.humanize / 100, turn = new Map();
      return Promise.all(P.events(project, getPattern()).map(async ({ row, at, velocity }) => {
        const n = turn.get(row.id) ?? 0;
        turn.set(row.id, n + 1);
        const { layer, gain } = layerOf(velocity);
        const seconds = at * spt + (Math.random() - 0.5) * 0.024 * loose, level = gain * (1 + (Math.random() - 0.5) * 0.4 * loose);
        const buffer = await sounds.get(spec(row, layer, n % VARIATIONS));
        return { row: { ...row }, seconds, gain: level, left: buffer.getChannelData(0), right: buffer.getChannelData(1) };
      }));
    }

    return { play, stop, warm, sync, audition, position, patternHits, spec, get playing() { return timer !== null; } };
  }

  root.createDrumPlayer = createPlayer;
})(self);
