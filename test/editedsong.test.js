const test = require('node:test');
const assert = require('node:assert');
const P = require('../js/project.js');
const E = require('../js/audioedit.js');

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
function songWith(...clips) {
  const project = P.newProject(), track = project.song.tracks[0]?.id ?? P.addTrack(project).id;
  project.song.audio.push({ id: 'a', name: 'Vocals', recording: 'v' });
  clips.forEach((c, i) => project.song.clips.push({ id: `c${i}`, track, audio: 'a', start: 960, from: 0, seconds: 4, ...c }));
  return project;
}

test('a trimmed recording keeps its words in place and its project valid', () => {
  const project = songWith({}, { from: 2, seconds: 1, start: 4000 }, { from: 0.1, seconds: 0.4 }), spt = P.secondsPerTick(project), shown = E.fresh(4), next = { ...shown, from: 1 };
  const gone = P.replaceAudio(project, 'a', { id: 'b', name: 'Vocals', recording: 'v', edit: { ...next, source: 'a' } }, shown, next);
  assert.equal(gone, 1);
  const [whole, part] = project.song.clips;
  near(whole.start, 960 + 1 / spt); near(whole.from, 0); near(whole.seconds, 3);
  near(part.start, 4000); near(part.from, 1); near(part.seconds, 1);
  assert.equal(whole.audio, 'b');
  assert.deepEqual([...P.samplesIn(project)], ['b', 'a']);
  P.validate(JSON.parse(JSON.stringify(project)));
  // Back to the original.
  P.replaceAudio(project, 'b', { id: 'a', name: 'Vocals' }, next, shown);
  near(project.song.clips[0].start, 960); near(project.song.clips[0].seconds, 4);
});

test('reversed and slow blocks, and blocks at the very beginning', () => {
  const shown = E.fresh(4), next = { ...shown, from: 1 }, edited = (clip) => { const p = songWith(clip); return [P.editedBlock(p, p.song.clips[0], null, shown, next), P.secondsPerTick(p)]; };
  const [back] = edited({ effects: ['reverse'] });
  near(back.start, 960); near(back.seconds, 3);
  const [slow, spt] = edited({ effects: ['half'], seconds: 8 });
  near(slow.start, 960 + 2 / spt); near(slow.seconds, 6);
  const p = songWith({ start: 0, seconds: 3 }), early = P.editedBlock(p, p.song.clips[0], next, next, shown);
  near(early.start, 0); near(early.from, 1); near(early.seconds, 3);
});

test('damaged changes in a project file are refused', () => {
  const project = songWith({});
  project.song.audio[0].edit = { from: 0 };
  assert.throws(() => P.validate(project));
});
