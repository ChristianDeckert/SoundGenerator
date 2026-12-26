# BroccoLoops 🥦

**Eat your beats.** A rock drum generator for your browser.

Create rock drum sounds and beats in your browser, then export them as WAV or MIDI for FL Studio and other music software. The drums are synthesized on your computer, and a library of drum machine samples is included: no account, no uploads.

## Getting started

**Use it online:** https://christiandeckert.github.io/SoundGenerator/

Or run it on your own computer:

1. Download the project (**Code**, then **Download ZIP**) and unpack it, or clone it:
   ```sh
   git clone https://github.com/ChristianDeckert/SoundGenerator.git
   ```
2. Open `index.html` in your browser. There is nothing to install or build, and it works offline.

So far it has been tested in Chrome only.

## Features

- **19 instruments:** kick, snare, rimshot, side stick, stick click, three toms, four hi-hats, crash, ride, ride bell, china, shaker and two hand drums
- **Five reference sounds:** Punchy, 70s, 80s, 90s and Garage, adjustable per drum and savable as your own
- **Sample library:** 255 drum machine sounds with preview and search, for drum rows and the song
- **Your own audio:** import WAV or MP3 files of up to 30 seconds as drum rows
- **Step grid:** tempo, six time signatures, swing, humanize, velocity per step, several patterns
- **Starter beats:** 7 basics and 50 approximations of well-known grooves from the 70s, 80s and 90s ([list and accuracy](docs/beats.md)); no affiliation with the artists
- **Song timeline:** arrange patterns and imported audio (up to 10 minutes per file) on tracks; move, copy, shorten, repeat and split blocks, and loop a section
- **Mixer:** the selected drum's effects below its sound settings, and all channels in a panel (M): three-band EQ, drive, compressor and volume for every mixer number and the whole mix, plus a limiter
- **Export:** single sounds, kits with velocity layers and variations, loops, whole songs, separate tracks and MIDI (WAV: 44.1 kHz, 24-bit)
- **Saving:** your work is kept in the browser, and **Project**, **Save project** writes it to a file, including imported audio
- **English and German:** follows your browser's language; add `?lang=de` or `?lang=en` to the address to choose

## Controls

| Action | How |
| --- | --- |
| Show all shortcuts | ? |
| Start or stop | Space |
| Switch between Beat and Song | 1, 2 |
| Show or hide the mixer | M |
| Play one of the first nine rows | A S D F G H J K L |
| Set steps | Click or drag |
| Clear steps | Right-click or drag with the right button |
| Mute or solo a row | Click or right-click its green light |
| Rename, replace, fill, duplicate or delete a row | Right-click its name, or **Options** below the grid |
| Rename, duplicate or delete a pattern | Right-click its name, or **⋯** |
| Reorder rows | Drag the name, or Alt + Up/Down |
| Select several rows | Shift-click the slim selector |
| Copy, paste or clear the selected rows | Cmd/Ctrl + C, Cmd/Ctrl + V, Delete |
| Place a pattern or audio in the song | Pick it on the left, then click a track, or drag it there |
| Move or copy a block | Drag it, or Alt-drag for a copy |
| Shorten or repeat a block | Drag its left or right edge |
| Repeat or select all blocks | Cmd/Ctrl + D, Cmd/Ctrl + A |
| Set the song start or loop a section | Click or drag in the ruler |
| Undo or redo | Cmd/Ctrl + Z, Shift + Cmd/Ctrl + Z |

## Using it with FL Studio

- **Sounds:** choose **Export**, then **Export kit**, and unpack the ZIP. Drag WAVs into the Channel Rack, or load the velocity layers into FPC (`_v1` is the softest).
- **Beats:** export MIDI to keep editing the notes, or one WAV per mixer number for finished audio. Imported sounds use MIDI notes from 84 upward.

## Development

Plain HTML, CSS and JavaScript without dependencies. Run the tests with Node.js:

```sh
node --test
```

After adding or removing WAVs in `samples/<kit>/<category>/`, rebuild the library (needs macOS):

```sh
node tools/build-library.js
```

| File | Purpose |
| --- | --- |
| `js/library.js`, `library/` | Sample picker and its generated sound files |
| `js/engine.js` | Synthesizes the drums and processes imported audio |
| `js/sounds.js` | Renders sounds in background workers |
| `js/samples.js` | Reads and stores imported audio |
| `js/project.js` | Rows, patterns, timing and project files |
| `js/effects.js` | EQ, drive, compressor and limiter |
| `js/player.js` | Playback |
| `js/exports.js`, `js/wav.js` | WAV, MIDI and ZIP files |
| `js/app.js` | Interface and the Beat workspace |
| `js/beats.js` | Starter beats from three decades |
| `js/song.js`, `js/mixer.js` | Song timeline and mixer |
| `js/i18n.js` | German translation |

## License

Copyright © 2026 Christian Deckert

- **The tool** is free for noncommercial use under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). Commercial use needs permission from the author.
- **The recordings in `samples/` and `library/`** come from a third party (folder name: DR660) and are not covered by this project's licenses. Check their terms before you use them in a release.
- **Sounds, loops and MIDI files made with it** are also free for noncommercial use. Commercial use requires a separate license, whose terms are still to be defined: see [License for generated sounds](SOUNDS-LICENSE.md).
