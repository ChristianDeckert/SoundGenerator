(function (root) {
  'use strict';

  // What took how long since the page was opened. It stays in this window until someone copies or saves it, and names no songs or files.
  const LIMIT = 800, SLOW_FRAME = 250, BEAT = 100;
  const entries = [], first = [];
  let dropped = 0;

  function add(what, details = '') {
    const line = `${(performance.now() / 1000).toFixed(2).padStart(8)} s  ${what.padEnd(8)} ${details}`;
    // The beginning is kept, because that is where loading happens.
    if (first.length < LIMIT / 2) { first.push(line); return; }
    entries.push(line);
    if (entries.length > LIMIT / 2) { entries.shift(); dropped++; }
  }
  const ms = (value) => `${Math.round(value)} ms`;

  // Safari does not report long tasks, so a late timer shows when the page could not react.
  function watch() {
    let last = performance.now();
    setInterval(() => {
      const now = performance.now(), late = now - last - BEAT;
      if (late > SLOW_FRAME && !document.hidden) add('blocked', `page did not react for ${ms(late)}`);
      last = now;
    }, BEAT);
  }

  function text(facts = []) {
    return ['BroccoLoops loading times', new Date().toISOString(), navigator.userAgent, `Processor cores: ${navigator.hardwareConcurrency ?? 'unknown'}`, ...facts, '', ...first, ...(dropped ? [`... ${dropped} left out ...`] : []), ...entries].join('\n');
  }

  root.DrumLog = { add, ms, watch, text };
})(self);
