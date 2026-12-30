# BroccoLoops 🥦

**Eat your beats.** A beat and loop generator for your browser.

Create drum beats and piano, guitar, string, bass, synth and wind loops in your browser, then export them as WAV or MIDI for FL Studio and other music software. All instruments are synthesized on your computer, and a library of drum machine samples is included: no account, no uploads.

## Getting started

**Use it online:** https://christiandeckert.github.io/SoundGenerator/

Or run it on your own computer:

1. Download the project (**Code**, then **Download ZIP**) and unpack it, or clone it:
   ```sh
   git clone https://github.com/ChristianDeckert/SoundGenerator.git
   ```
2. Open `index.html` in your browser. There is nothing to install or build, and it works offline.

So far it has been tested in Chrome only. In some browsers, such as Firefox, recording a microphone may not work.

## Features

- **32 generated sounds:** kick, snare, rimshot, hand clap, finger snap, four hi-hats, crash, ride, ride bell, china, three toms, side stick, stick click, shaker, tambourine, cowbell, claves, two hand drums, three 808s, two basses, bell, pluck and a minor chord stab. The 808s, basses, bell, pluck and chord are in C, and the tuning moves them in semitones
- **Example songs:** four short songs to play and take apart: drum and bass with the Amen break, synth-pop rock, dirty drum and bass with dubstep growls, and bachata. New visitors start with the first one, and all of them are always in the project menu
- **Playback follows you:** switch between Beat, Melody and Song while playing, and the new workspace plays from its start
- **Five reference sounds:** Punchy, 70s, 80s, 90s and Garage, adjustable per sound and savable as your own
- **Sample library:** 1,047 single drum, 808, bass and instrument sounds with preview and search, for beat rows and the song
- **Your own audio:** import WAV or MP3 files of up to 30 seconds as beat rows
- **Step grid:** tempo, six time signatures, swing, humanize, velocity per step, several patterns
- **Starter beats:** 7 basics and 50 approximations of well-known grooves from the 70s, 80s and 90s ([list and accuracy](docs/beats.md)); no affiliation with the artists. Filter them by decade and style or search, and listen before you add one
- **Melody loops:** 115 ready-made loops for keys, guitar (rock, metal, punk, bachata, acoustic and more), strings (violins, plucked, tremolo, cello), bass and synth (heavy saws, trance, hardstyle, rave, acid, 8-bit, synthwave, trap, ambient) and wind, with 52 instruments and 75 playing styles. Click a loop to hear it and try its sound with the keys A to K before you add it. Choose key, chords and fullness, press **New idea** for another version, or edit the notes in the piano roll. Start with an **Empty loop** to write everything yourself. New loops take over the key and chords of the open one, so they fit together
- **Romanesco:** a saw synth to shape yourself. Press **+ Romanesco synth** in Melody, pick a sound, and all its knobs open in the sound panel below the notes. It has 13 ready-made sounds, up to eight detuned voices, sync, noise, a second oscillator, filter, two envelopes, LFO, glide, arpeggiator and phaser. LFO and arpeggiator follow the tempo. Choose Romanesco for any loop to play its notes with it
- **Kohlrabi:** pianos, electric pianos, organs and pads to mix yourself. Press **+ Kohlrabi keys**, start from one of 14 sounds, and blend the four layers. Hammer, felt, drawbars, touch and movement each have their own knobs
- **Jalapeño:** an electric or acoustic guitar with everything behind it. Press **+ Jalapeño guitar**, start from one of 35 sounds (clean, rock, metal, solo, acoustic, special), and follow the signal: guitar and playing, noise gate, compressor, wah, drive pedal, six amps, loudspeaker and microphone, equalizer, chorus/flanger/phaser, tremolo, echo and spring reverb. Each pedal has its own switch
- **Zucchini:** brass, flutes, saxophone, clarinet, bagpipes, accordion and harmonica. Press **+ Zucchini wind**, start from one of 23 sounds, and shape air, breath, tongue, slides, vibrato and grace notes. Each instrument shows only the knobs it has: mutes for brass, registers and musette for the accordion, and drones for the bagpipes, which follow the key of the loop. Notes without a gap are played in one breath
- **Piano roll:** the whole keyboard from A0 to C8, to scroll with marked octaves, so one melody can use all of them. To move the letter keys to another octave, point at it on the piano keys and click **A – K**, right-click the keys, or press **Page up** or **Page down**
- **Sound menu:** every melody loop has one place for its sound: favorites, ready-made sounds, the way back, and **Save sound**. Choosing a sound replaces all knobs of the instrument; notes, pan and volume stay
- **Guitar amp:** every guitar loop has an amp to choose, from clean to high gain and mega crunch, with Gain, Bass, Middle, Treble and Presence
- **Song timeline:** arrange patterns, loops and imported audio (up to 10 minutes per file) on tracks; move, copy, shorten, repeat and split blocks, fade them in or out (linear or as a curve), and loop a section
- **Block panel:** select a block, and a panel at the right shows where it is, its actions, effects and fades
- **Block effects:** reverse, slow, stutter, chop, tape stop, opening or closing filter, telephone and lo-fi for any block in the song, also combined, with sliders for speed, rhythm, depth and more. A filter can also move once over several blocks MIDI files contain the notes without these effects
- **Vocals:** the record button in Song, or V anywhere, records your voice while the music plays. In Song the take lands on the timeline. All takes are kept in the sample library under Recordings, on this browser only, and can be added to a song, renamed or saved as WAV. The microphone settings have a volume boost and a timing correction of up to a second; both can also be changed later for each recording in the song
- **Edit audio:** trim a recording, cut parts out, silence them or give them their own volume; change volume, fades, bass and treble, and remove rumble or noise in the pauses. The original is always kept, so everything can be adjusted or taken back later. Open it with **Edit** in the sample library, or with a double-click on an audio block in the song, where it also works for your own WAV and MP3 files
- **Recording:** one button (R) for everything. In Beat you play sounds into the pattern, in Melody notes into the open loop, and in Song your microphone onto the timeline (up to 10 minutes). It counts in one bar, the metronome keeps ticking, and what you played repeats. When you play again in the next round, that round replaces the one before, so you can keep trying until it fits (switch this off in the options to add up rounds instead). **Start over** throws the take away and counts in again. One undo removes the whole take. The arrow next to the button has the options, including a level test and a timing correction for the microphone. Recordings stay on your computer
- **Mixer:** the effects of the selected sound or loop beside its sound settings, and all channels in a panel (M), which in the song shows what belongs to the selected block: three-band EQ, drive, compressor and volume for every mixer number and the whole mix, plus a limiter. When several things share a mixer number, the effects say what else they change, and **Separate** gives a loop its own
- **Reverb and delay:** shared by all channels, with a knob on each for how much goes in. The delay follows the tempo
- **Export:** single sounds, kits with velocity layers and variations, loops, whole songs, separate tracks and MIDI (WAV: 44.1 kHz, 24-bit)
- **Saving:** save projects in the browser, including imported audio. Click the project's name at the top left to open, copy, rename or delete them. **Save as file** writes a backup or takes a project to another computer
- **Favorites:** mark ready-made beats and loops with a star, or save your own beats, loops and tuned sounds with their effects to use them in later projects. A project file carries its sounds, so opening it on another computer and pressing **Save sound** moves them there
- **Velocity bars:** drag them up or down. The line marks the default, and a double-click brings a bar back to it
- **Knobs and sliders:** drag them, or point at one and use the mouse wheel. The arrow keys turn the one you clicked last. **Shift** makes it slower, a **double-click** or **Enter** brings back the default
- **Explanations:** point at any knob, slider or menu, and the line at the bottom left says in plain words what it does
- **English and German:** follows your browser's language; add `?lang=de` or `?lang=en` to the address to choose

## Controls

| Action | How |
| --- | --- |
| Show all shortcuts | ? |
| Start or stop | Space |
| Start or stop recording | R |
| Start the recording over | Backspace |
| Switch between Beat, Melody and Song | 1, 2, 3 |
| Show or hide the mixer | M |
| Play one of the first nine rows | A S D F G H J K L |
| Play the selected row, wherever it is in the list | B |
| Set steps | Click or drag |
| Clear steps | Right-click or drag with the right button |
| Change the velocity of a step | Shift + Up/Down |
| Mute or solo a row | Click or right-click its green light |
| Rename, replace, fill, duplicate or delete a row | Right-click its name, or **Options** below the grid |
| Rename, duplicate or delete a pattern | Right-click its name, or **⋯** |
| Reorder rows, patterns, loops or tracks | Drag the name, or Alt + Up/Down |
| Select several rows | Shift-click the slim selector |
| Copy, paste or clear the selected rows | Cmd/Ctrl + C, Cmd/Ctrl + V, Delete |
| Let other loops play along with the selected one | Click the light next to its name (Melody) |
| Stop loading before a song plays | Space, the play button or Cancel |
| Find out why something loads slowly | Shortcuts, Loading times: copy or save the text |
| Let a beat play along with the melody | Click it under Beats, below the loops (Melody) |
| Play the open loop's instrument | A to L, with W E T Y U O P as black keys, or the keys on the left; notes sound as long as you hold them (Melody) |
| Add reverb or delay to a channel | Turn its knob in the mixer |
| Add, move, lengthen or delete a note | Click, drag, drag its right edge, right-click. By touch: tap to add or select a note, then drag it or the handle at its end; everywhere else a finger scrolls |
| Change the length or velocity of the selected note | Shift + Left/Right, Shift + Up/Down |
| Add a note after the selected one | Enter |
| Place a pattern, loop or audio in the song | Pick it on the left, then click a track, or drag it there |
| Move or copy a block | Drag it, or Alt-drag for a copy |
| Shorten or repeat a block | Drag its left or right edge, or Shift + Left/Right |
| Repeat or select all blocks | Cmd/Ctrl + D, Cmd/Ctrl + A |
| Set the song start or loop a section | Click or drag in the ruler, or select it with Tab and use Left/Right or Shift + Left/Right |
| Undo or redo | Cmd/Ctrl + Z, Shift + Cmd/Ctrl + Z |

## Using it with FL Studio

- **Sounds:** choose **Export**, then **Export kit**, and unpack the ZIP. Drag WAVs into the Channel Rack, or load the velocity layers into FPC (`_v1` is the softest).
- **Beats and loops:** export MIDI to keep editing the notes (each loop gets its own track), or one WAV per mixer number for finished audio. Imported sounds use MIDI notes from 84 upward.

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
| `js/listkeys.js`, `js/search.js` | Arrow keys and search in the lists of samples, beats and loops |
| `js/engine.js` | Synthesizes the drums and processes imported audio |
| `js/sounds.js` | Renders sounds in background workers |
| `js/samples.js` | Reads and stores imported audio |
| `js/project.js` | Rows, patterns, timing and project files |
| `js/effects.js` | EQ, drive, compressor, limiter, reverb and delay |
| `js/player.js` | Playback |
| `js/take.js` | Timing of recorded notes and microphone sound |
| `js/panes.js` | Panels with adjustable width |
| `js/picker.js` | List of ready-made and saved loops and sounds with preview |
| `js/soundbox.js` | Sound menu of a loop: favorites, ready-made sounds, way back and saving |
| `js/minikeys.js` | Small keyboard for trying a sound |
| `js/shelf.js`, `js/projects.js` | Stores and manages saved projects and favorites |
| `js/beatpicker.js` | List of starter beats with filters and preview |
| `js/recordings.js` | Stores recorded vocals in the browser |
| `js/audioedit.js`, `js/editor.js` | Changes to a recording and the window for them |
| `js/recorder.js`, `js/mic.js` | Record button, microphone and its settings |
| `js/blockfx.js`, `js/blocks.js` | Effects of song blocks and their rendering |
| `js/demosongs.js`, `js/demo.js` | The example songs as data, and what builds projects from them |
| `js/exports.js`, `js/wav.js` | WAV, MIDI and ZIP files |
| `js/app.js` | The open project, undo, transport, files and tabs, and what connects the rest |
| `js/beatview.js` | Beat workspace with patterns, steps and the selected sound |
| `js/controls.js`, `js/menus.js`, `js/sorting.js` | Knobs and sliders, menus and windows, and moving items of a list |
| `js/beats.js` | Starter beats from three decades |
| `js/melody.js` | Chords, playing styles and ready-made loops |
| `js/instruments.js`, `js/loops.js` | Synthesizes piano, guitar, strings, bass and synths, in a background worker |
| `js/synth.js`, `js/synthsettings.js` | Romanesco: its sound, and its settings with presets and arpeggiator |
| `js/keys.js`, `js/keysettings.js` | Kohlrabi: its sound, and its settings with presets |
| `js/guitar.js`, `js/guitarsettings.js` | Jalapeño: its pedals, amp and speaker, and its settings with presets |
| `js/wind.js`, `js/windsettings.js` | Zucchini: its sound, and its settings with presets |
| `js/synthview.js` | The knobs of all three |
| `js/loopview.js` | Melody workspace with piano roll |
| `js/song.js`, `js/mixer.js` | Song timeline and mixer |
| `js/i18n.js` | German translation |

## License

Copyright © 2026 Christian Deckert

- **The tool** is free for noncommercial use under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). Commercial use needs permission from the author.
- **The recordings in `samples/` and `library/`** are recordings from third parties: DR660, single sounds from Producergrind packs and a few 808 collections, and single hits cut from the loops of a dembow collection (each folder is named after its pack). They are not covered by this project's licenses.
- **Sounds, loops and MIDI files made with it** are also free for noncommercial use. Commercial use requires a separate license, whose terms are still to be defined: see [License for generated sounds](SOUNDS-LICENSE.md).
