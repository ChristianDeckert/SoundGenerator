// Turns samples/<kit>/<category>/*.wav into library/, which the page can load even when opened from disk.
// Run `node tools/build-library.js` after changing samples/. Needs macOS, because it uses afconvert.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const run = promisify(require('node:child_process').execFile);

const root = path.join(__dirname, '..'), source = path.join(root, 'samples'), target = path.join(root, 'library');
const FLAC_BLOCK = 4608;
const folders = (dir) => fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();

(async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'library-')), index = [], jobs = [];
  fs.rmSync(target, { recursive: true, force: true });
  for (const kit of folders(source)) {
    for (const category of folders(path.join(source, kit))) {
      const from = path.join(source, kit, category), to = path.join(target, kit, category);
      const files = fs.readdirSync(from).filter((f) => /\.wav$/i.test(f)).map((f) => f.slice(0, -4)).sort();
      if (!files.length) continue;
      fs.mkdirSync(to, { recursive: true });
      index.push({ kit, category, files });
      for (const file of files) jobs.push({ wav: path.join(from, `${file}.wav`), js: path.join(to, `${file}.js`), key: `${kit}/${category}/${file}` });
    }
  }
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async (_, worker) => {
    const flac = path.join(temp, `${worker}.flac`);
    while (next < jobs.length) {
      const { wav, js, key } = jobs[next++];
      const { stdout } = await run('afinfo', [wav]);
      // Browsers cannot read afconvert's files when the sound is shorter than one FLAC block, so those stay WAV.
      const short = Number(stdout.match(/audio packets: (\d+)/)[1]) < FLAC_BLOCK;
      if (!short) await run('afconvert', ['-f', 'flac', '-d', 'flac', wav, flac]);
      fs.writeFileSync(js, `DrumLibrary.deliver(${JSON.stringify(key)}, '${fs.readFileSync(short ? wav : flac).toString('base64')}');\n`);
    }
  }));
  fs.writeFileSync(path.join(target, 'index.js'), `self.DRUM_LIBRARY = ${JSON.stringify(index, null, 1)};\n`);
  fs.rmSync(temp, { recursive: true });
  console.log(`${jobs.length} samples in ${index.length} categories`);
})();
