# Rock Drum Generator

Create rock drum sounds and beats in your browser, then export them as WAV or MIDI for FL Studio and other music software. The drums are synthesized on your computer: no sample packs, no account, no uploads.

## Getting started

1. Download the project (**Code**, then **Download ZIP**) and unpack it, or clone it:
   ```sh
   git clone https://github.com/ChristianDeckert/SoundGenerator.git
   ```
2. Open `index.html` in your browser. There is nothing to install or build, and it works offline.

So far it has been tested in Chrome only.

## Features

- **19 instruments:** kick, snare, rimshot, side stick, stick click, three toms, four hi-hats, crash, ride, ride bell, china, shaker and two hand drums
- **Five reference sounds:** Punchy, 70s, 80s, 90s and Garage, adjustable per drum and savable as your own
- **Your own audio:** import WAV or MP3 files, up to 30 seconds and 20 MB each
- **Step grid:** tempo, six time signatures, swing, humanize, velocity per step, several patterns and starter beats
- **Export:** single sounds, kits with velocity layers and variations, loops, separate tracks and MIDI (WAV: 44.1 kHz, 24-bit)
- **Saving:** your work is kept in the browser, and **Save project** writes it to a file, including imported audio

## Controls

| Action | How |
| --- | --- |
| Start or stop | Space |
| Play one of the first nine rows | A S D F G H J K L |
| Set steps | Click or drag |
| Clear steps | Right-click or drag with the right button |
| Mute or solo a row | Click or right-click its green light |
| Rename, replace, duplicate or delete a row | Right-click its name, or **Row options** |
| Reorder rows | Drag the name, or Alt + Up/Down |
| Select several rows | Shift-click the slim selector |
| Copy, paste or clear the selected rows | Cmd/Ctrl + C, Cmd/Ctrl + V, Delete |
| Undo or redo | Cmd/Ctrl + Z, Shift + Cmd/Ctrl + Z |

## Using it with FL Studio

- **Sounds:** choose **Export**, then **Export kit**, and unpack the ZIP. Drag WAVs into the Channel Rack, or load the velocity layers into FPC (`_v1` is the softest).
- **Beats:** export MIDI to keep editing the notes, or one WAV per mixer number for finished audio. Imported sounds use MIDI notes from 84 upward.

## Development

Plain HTML, CSS and JavaScript without dependencies. Run the tests with Node.js:

```sh
node --test
```

| File | Purpose |
| --- | --- |
| `js/engine.js` | Synthesizes the drums and processes imported audio |
| `js/sounds.js` | Renders sounds in background workers |
| `js/samples.js` | Reads and stores imported audio |
| `js/project.js` | Rows, patterns, timing and project files |
| `js/player.js` | Playback |
| `js/exports.js`, `js/wav.js` | WAV, MIDI and ZIP files |
| `js/app.js` | Interface |

## License

Copyright © 2026 Christian Deckert

- **The tool** is free for noncommercial use under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). Commercial use needs permission from the author.
- **Sounds, loops and MIDI files made with it** are also free for noncommercial use. Commercial use requires a separate license, whose terms are still to be defined: see [License for generated sounds](SOUNDS-LICENSE.md).
