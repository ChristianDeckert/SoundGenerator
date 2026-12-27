(function (root) {
  'use strict';

  const { SR } = root.DrumEngine;
  const { t } = root.DrumText;
  const $ = (id) => document.getElementById(id);
  const TOO_LOUD = 0.98, PATIENCE = 5000;

  // Silent output, but connected, because Chrome only runs nodes that lead to the speakers.
  const CAPTURE = `registerProcessor('drum-capture', class extends AudioWorkletProcessor {
    constructor() { super(); this.data = new Float32Array(1024); this.size = 0; this.next = 0; }
    flush() {
      if (this.size) this.port.postMessage({ frame: this.next - this.size, data: this.data.slice(0, this.size) });
      this.size = 0;
    }
    process([[input]]) {
      if (!input || currentFrame !== this.next) this.flush();
      if (!input) return true;
      this.data.set(input, this.size);
      this.size += input.length;
      this.next = currentFrame + input.length;
      if (this.size + input.length > this.data.length) this.flush();
      return true;
    }
  });`;

  const PROBLEMS = {
    NotAllowedError: () => t('The microphone is blocked. Allow it in your browser settings for this page'),
    SecurityError: () => t('The microphone is blocked. Allow it in your browser settings for this page'),
    NotFoundError: () => t('No microphone found'),
    NotReadableError: () => t('Another program is using the microphone. Close it there and try again'),
    OverconstrainedError: () => t('The chosen microphone is not connected. Choose another one in the microphone settings'),
  };
  // `plain` errors are shown as they are, without an introduction.
  const plain = (message, cause) => Object.assign(new Error(message, { cause }), { plain: true });

  // boost: the volume of the microphone in decibels.
  const gainOf = (boost) => 10 ** (boost / 20);

  const shiftText = (ms) => (!ms ? '0 ms' : t(ms > 0 ? '{n} ms earlier' : '{n} ms later', { n: Math.abs(ms) }));

  function createMicrophone(app) {
    const { element, report, guarded, player, preferences } = app;
    let session = null, loading = null;

    const supported = () => Boolean(navigator.mediaDevices?.getUserMedia);

    // Asks for the microphone and calls onSound(frame, data) for every piece of sound. Resolves with the session once sound arrives.
    // Resolves with null when `wanted` turned false in the meantime, for example because the user pressed Stop during the question.
    async function open({ wanted, onSound, onEnd }) {
      release();
      if (!supported()) throw plain(t('This browser cannot record a microphone here'));
      const audio = await player.context(), { id } = preferences.mic;
      loading ??= audio.audioWorklet.addModule(`data:text/javascript;charset=utf-8,${encodeURIComponent(CAPTURE)}`).catch((error) => { loading = null; throw error; });
      await loading;
      if (!wanted()) return null;
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: {
          echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 1 }, sampleRate: { ideal: SR }, ...(id && { deviceId: { exact: id } }),
        } });
      } catch (error) {
        if (!wanted()) { console.warn(error); return null; }
        throw PROBLEMS[error.name] ? plain(PROBLEMS[error.name](), error) : error;
      }
      const [track] = stream.getAudioTracks(), stopTracks = () => { for (const k of stream.getTracks()) k.stop(); };
      if (!wanted()) { stopTracks(); return null; }
      let source;
      try { source = audio.createMediaStreamSource(stream); } catch (error) {
        stopTracks();
        throw plain(t('This browser cannot use this microphone. Try Chrome, Edge or Safari'), error);
      }
      const node = new AudioWorkletNode(audio, 'drum-capture', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' });
      const mine = { delay: track.getSettings().latency ?? 0, release() {
        stopTracks(); source.disconnect(); node.disconnect(); node.port.onmessage = null;
        if (session === mine) session = null;
        clearTimeout(timer); first();
      } };
      session = mine;
      let first = null, timer = null, broken = null, sounds = false;
      const sounding = new Promise((resolve) => { first = resolve; });
      const end = (message, cause) => { broken = plain(message, cause); first(); if (sounds && session === mine) onEnd(broken); };
      node.port.onmessage = ({ data }) => {
        const gain = gainOf(preferences.boost);
        for (let i = 0; i < data.data.length; i++) data.data[i] *= gain;
        first(); onSound(data.frame, data.data);
      };
      node.onprocessorerror = (e) => end(t('The recording stopped working. Reload the page'), e);
      track.onended = () => end(t('The microphone was disconnected'));
      source.connect(node).connect(audio.destination);
      timer = setTimeout(() => end(t('The microphone delivers no sound')), PATIENCE);
      await sounding;
      clearTimeout(timer);
      if (broken) { mine.release(); throw broken; }
      if (session !== mine || !wanted()) { mine.release(); return null; }
      sounds = true;
      return mine;
    }

    function release() { session?.release(); }
    window.addEventListener('pagehide', release);

    // ---- Settings ----

    const dialog = $('mic-dialog');
    let test = null, peak = 0, loud = 0;

    async function showDevices() {
      const { id, label } = preferences.mic, option = (value, textContent) => element('option', { value, textContent });
      const devices = (supported() ? await navigator.mediaDevices.enumerateDevices() : []).filter((d) => d.kind === 'audioinput' && d.label && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
      const absent = id && !devices.some((d) => d.deviceId === id);
      $('mic-device').replaceChildren(option('', t('Default microphone')), ...devices.map((d) => option(d.deviceId, d.label)),
        ...(absent ? [option(id, devices.length ? t('{name} (not connected)', { name: label }) : label)] : []));
      $('mic-device').value = id;
    }

    function showShift() {
      const ms = preferences.shift;
      $('mic-shift').value = -ms;
      $('mic-shift-value').textContent = shiftText(ms);
      $('mic-shift').setAttribute('aria-valuetext', $('mic-shift-value').textContent);
    }

    function showBoost() {
      $('mic-boost').value = preferences.boost;
      $('mic-boost-value').textContent = app.percent(gainOf(preferences.boost));
      $('mic-boost').setAttribute('aria-valuetext', $('mic-boost-value').textContent);
    }

    function showLevel() {
      const now = performance.now(), bar = $('mic-level'), db = 20 * Math.log10(Math.max(peak, 1e-4)), value = Math.round(Math.max(0, Math.min(100, ((db + 60) / 60) * 100)));
      if (peak >= TOO_LOUD) loud = now;
      const over = loud && now - loud < 1000;
      bar.setAttribute('aria-valuenow', value);
      bar.setAttribute('aria-valuetext', over ? t('Too loud') : `${value}%`);
      bar.firstElementChild.style.width = `${value}%`;
      bar.firstElementChild.classList.toggle('hot', Boolean(over));
      $('mic-loud').textContent = over ? t('Too loud') : '';
      peak *= 0.9;
      if (test) requestAnimationFrame(showLevel);
    }

    function endTest() {
      if (!test) return;
      test = null; peak = 0; loud = 0;
      release();
      $('mic-test').setAttribute('aria-pressed', false);
      showLevel();
    }

    const startTest = guarded(async () => {
      endTest();
      const mine = (test = {});
      $('mic-test').setAttribute('aria-pressed', true);
      report(t('Allow the microphone in the browser window'));
      try {
        const opened = await open({
          wanted: () => test === mine, onSound: (_, data) => { for (const y of data) peak = Math.max(peak, Math.abs(y)); },
          onEnd: (error) => { if (test === mine) { endTest(); app.fail(error); } },
        });
        if (!opened) return;
        report('');
        await showDevices();
        showLevel();
      } catch (error) {
        if (test !== mine) { console.warn(error); return; }
        endTest();
        throw error;
      }
    });

    $('mic-test').onclick = () => (test ? (endTest(), report('')) : startTest());
    $('mic-device').onchange = (e) => {
      preferences.mic = { id: e.target.value, label: e.target.selectedOptions[0].textContent };
      app.savePreferences();
      report('');
      if (test) startTest();
    };
    const setShift = (value) => { preferences.shift = -value || 0; app.savePreferences(); showShift(); };
    app.homing($('mic-boost'));
    app.setHome($('mic-boost'), 0);
    $('mic-boost').oninput = (e) => { preferences.boost = Number(e.target.value); app.savePreferences(); showBoost(); };
    app.homing($('mic-shift'), 0.005);
    app.setHome($('mic-shift'), 0);
    $('mic-shift').oninput = (e) => setShift(Number(e.target.value));
    $('mic-close').onclick = () => dialog.close();
    dialog.onclose = endTest;
    navigator.mediaDevices?.addEventListener('devicechange', guarded(async () => { if (dialog.open) await showDevices(); }));

    const openSettings = guarded(async () => {
      report('');
      // The menu entry that was clicked is gone, so the dialog would not know where to return the focus.
      $('record-options').focus();
      showBoost();
      showShift();
      dialog.showModal();
      if (!supported()) throw plain(t('This browser cannot record a microphone here'));
      await showDevices();
    });

    return { open, release, supported, openSettings, shiftText };
  }

  root.createMicrophone = createMicrophone;
})(self);
