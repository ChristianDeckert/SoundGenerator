(function (root) {
  'use strict';

  // bpm counts quarter notes in every meter, as the player does, so 6/8 and 12/8 beats look faster than their felt pulse.
  const TAGS = ['Rock', 'Metal', 'Grunge', 'Punk', 'Pop', 'Ballad', 'Funk', 'Disco', 'Hip-hop', 'Electronic', 'Shuffle'];
  const BEATS = [
    { name: 'Racing proto-metal eighths', artist: 'Black Sabbath', track: 'Paranoid', tags: ['Metal', 'Rock'], year: 1970, bpm: 163, meter: '4/4', steps: '16', bars: 2, rows: {
      crash: 'X...............................',
      hatClosed: '..x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X.....x.X.......X.....x.X.x.....',
    } },
    { name: 'Galloping riff rock', artist: 'Led Zeppelin', track: 'Immigrant Song', tags: ['Rock'], year: 1970, bpm: 112, meter: '4/4', steps: '16', bars: 1, rows: {
      hatHalf: 'X.x.X.x.X.x.X.x.',
      snare: '....X.......X...',
      kick: 'X.xx..xxX.xx..xx',
    } },
    { name: 'Ghost-note funk break', artist: 'James Brown', track: 'Funky Drummer', tags: ['Funk'], year: 1970, bpm: 96, meter: '4/4', steps: '16', bars: 1, rows: {
      hatClosed: 'XxxxXxx.XxxxX.xx',
      hatOpen: '.......x.....x..',
      snare: '....X..g.g.gX..g',
      kick: 'X.x...x...x..x..',
    } },
    { name: 'Huge roomy slow stomp', artist: 'Led Zeppelin', track: 'When the Levee Breaks', tags: ['Rock'], year: 1971, bpm: 72, meter: '4/4', steps: '16', bars: 1, rows: {
      hatHalf: 'X.x.X.x.X.x.X.x.',
      snare: '....X.......X...',
      kick: 'Xx.....x..Xx....',
    } },
    { name: 'Swaggering clavinet funk', artist: 'Stevie Wonder', track: 'Superstition', tags: ['Funk'], year: 1972, bpm: 100, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'X.x.X.xxX.x.X.xxX.xxX.x.X.xxX.x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X...X...X...X...X...X...X...X...',
    } },
    { name: 'Steady riff-rock cruise', artist: 'Deep Purple', track: 'Smoke on the Water', tags: ['Rock'], year: 1972, bpm: 114, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'X.x.X.x.X.x.X.xxX.x.X.x.X.x.X.x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X......xX.......X......xX.x.....',
    } },
    { name: 'Stately heavy march', artist: 'Led Zeppelin', track: 'Kashmir', tags: ['Rock'], year: 1975, bpm: 80, meter: '4/4', steps: '16', bars: 1, rows: {
      hatHalf: 'X.x.X.x.X.x.X.x.',
      snare: '....X.......X...',
      kick: 'X.......X.x.....',
    } },
    { name: 'Greasy funk-rock strut', artist: 'Aerosmith', track: 'Walk This Way', tags: ['Rock', 'Funk'], year: 1975, bpm: 109, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: '..x.X.x.X.x.X.x...x.X.x.X.x.X.x.',
      hatOpen: 'X...............X...............',
      snare: '....X.......X.......X.......X...',
      kick: 'X......xX.x.....X......xX.x.....',
    } },
    { name: 'Gliding europop disco', artist: 'ABBA', track: 'Dancing Queen', tags: ['Disco', 'Pop'], year: 1976, bpm: 101, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'XoxoXoxoXoxoXoxoXoxoXoxoXoxoXo..',
      hatOpen: '..............................x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X...x...X...x...X...x...X...x...',
    } },
    { name: 'Gospel twelve-eight ballad', artist: 'Queen', track: 'Somebody to Love', tags: ['Rock', 'Ballad'], year: 1976, bpm: 110, meter: '12/8', steps: '8', bars: 2, rows: {
      ride: 'XxxXxxXxxXxxXxxXxxXxxXxx',
      snare: '...X.....X.....X.....X..',
      kick: 'X....xX.....X....xX....x',
    } },
    { name: 'Stadium stomp and clap', artist: 'Queen', track: 'We Will Rock You', tags: ['Rock'], year: 1977, bpm: 81, meter: '4/4', steps: '8', bars: 1, rows: {
      kick: 'XX..XX..',
      tomFloor: 'xx..xx..',
      snare: '..X...X.',
      handSlap: '..X...X.',
    } },
    { name: 'Strutting disco loop', artist: 'Bee Gees', track: "Stayin' Alive", tags: ['Disco'], year: 1977, bpm: 103, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X...',
      hatOpen: '..............................x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X...X...X...X...X...X...X...X...',
    } },
    { name: 'Hypnotic soft-rock pulse', artist: 'Fleetwood Mac', track: 'Dreams', tags: ['Rock', 'Pop'], year: 1977, bpm: 120, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'X.o.x.o.X.o.x.o.X.o.x.o.X.o.x.oo',
      snare: '....x.......x.......x.......x...',
      kick: 'X.....x.x.......X.....x.x.......',
    } },
    { name: 'Walking seven pulse', artist: 'Peter Gabriel', track: 'Solsbury Hill', tags: ['Rock', 'Pop'], year: 1977, bpm: 102, meter: '7/8', steps: '8', bars: 2, rows: {
      kick: 'X.x.x.x.x.x.x.',
      shaker: 'xoxoxoxoxoxoxo',
      hatPedal: '..x...x...x...',
    } },
    { name: 'Pushed triplet rock', artist: 'Toto', track: 'Hold the Line', tags: ['Rock', 'Shuffle'], year: 1978, bpm: 97, meter: '4/4', steps: 'triplet', bars: 2, rows: {
      hatClosed: 'XxxXxxXxxXxxXxxXxxXxxXxx',
      snare: '...X.....X.....X.....X..',
      kick: 'X....X......X....X......',
    } },
    { name: 'Glittering disco party', artist: 'Michael Jackson', track: "Don't Stop 'Til You Get Enough", tags: ['Disco', 'Funk'], year: 1979, bpm: 119, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'x.X.x.X.x.X.x.X.x.X.x.X.x.X.x...',
      hatOpen: '..............................X.',
      shaker: 'xoxoxoxoxoxoxoxoxoxoxoxoxoxoxoxo',
      snare: '....X.......X.......X.......X...',
      kick: 'X...X...X...X...X...X...X...X...',
    } },
    { name: 'No-frills pub rock', artist: 'AC/DC', track: 'Highway to Hell', tags: ['Rock'], year: 1979, bpm: 116, meter: '4/4', steps: '16', bars: 2, rows: {
      hatHalf: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X.......X.......X.......X.x.....',
    } },
    { name: 'Dry bass-line disco rock', artist: 'Queen', track: 'Another One Bites the Dust', tags: ['Rock', 'Disco'], year: 1980, bpm: 110, meter: '4/4', steps: '16', bars: 1, rows: {
      hatClosed: 'x.x.x.x.x.x.x.x.',
      snare: '....X.......X...',
      kick: 'X...X...X...X...',
    } },
    { name: 'Heavy pocket rock', artist: 'AC/DC', track: 'Back in Black', tags: ['Rock'], year: 1980, bpm: 94, meter: '4/4', steps: '16', bars: 1, rows: {
      hatClosed: 'X.x.X.x.X.x.X.x.',
      snare: '....X.......X...',
      kick: 'X.......X.x.....',
    } },
    { name: 'Prog rock in seven', artist: 'Rush', track: 'Tom Sawyer', tags: ['Rock'], year: 1981, bpm: 88, meter: '7/8', steps: '16', bars: 2, rows: {
      ride: 'X.x.x.x.x.x.x.X.x.x.x.x.x.x.',
      snare: '....X.....X.......X.....X...',
      kick: 'X.....x.X.....X.x...x.X...x.',
    } },
    { name: 'Minimal midnight pop', artist: 'Michael Jackson', track: 'Billie Jean', tags: ['Pop'], year: 1982, bpm: 117, meter: '4/4', steps: '16', bars: 1, rows: {
      hatClosed: 'X.x.x.x.X.x.x.x.',
      snare: '....X.......X...',
      kick: 'X.......X.......',
    } },
    { name: 'Heavy metal gallop', artist: 'Iron Maiden', track: 'Run to the Hills', tags: ['Metal'], year: 1982, bpm: 174, meter: '4/4', steps: '16', bars: 2, rows: {
      ride: 'X...x...X...x...X...x...X...x...',
      snare: '....X.......X.......X.......X...',
      kick: 'X.xx..x.X.xx..x.X.xx..x.X.xx..xx',
    } },
    { name: 'Ghosted half-time shuffle', artist: 'Toto', track: 'Rosanna', tags: ['Rock', 'Shuffle'], year: 1982, bpm: 164, meter: '4/4', steps: 'triplet', bars: 4, rows: {
      hatClosed: 'X.xx.xX.xx.xX.xx.xX.xx.xX.xx.xX.xx.xX.xx.xX.xx.x',
      snare: '.g..g.Xg..g..g..g.Xg..g..g..g.Xg..g..g..g.Xg..g.',
      kick: 'X....x...x.....x.....x..X....x.........x.....x..',
    } },
    { name: 'Marching protest rock', artist: 'U2', track: 'Sunday Bloody Sunday', tags: ['Rock'], year: 1983, bpm: 100, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'XxxxXxxxXxxxXxxxXxxxXxxxXxxxXxxx',
      snare: '....X.......X.xx....X..x.x..X...',
      kick: 'X.......X.......X.......X.x.....',
    } },
    { name: 'Cold synth-pop pulse', artist: 'Eurythmics', track: 'Sweet Dreams (Are Made of This)', tags: ['Pop', 'Electronic'], year: 1983, bpm: 125, meter: '4/4', steps: '16', bars: 1, rows: {
      hatClosed: 'x.ooX.oox.ooX.oo',
      snare: '....X.......X...',
      kick: 'X...X...X...X...',
    } },
    { name: 'Restrained new-wave eighths', artist: 'The Police', track: 'Every Breath You Take', tags: ['Rock', 'Pop'], year: 1983, bpm: 117, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X.......X.......X.......X.....x.',
    } },
    { name: 'Knocking drum-machine funk', artist: 'Prince', track: 'When Doves Cry', tags: ['Pop', 'Funk'], year: 1984, bpm: 127, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.',
      snare: '....X.......X.......X.......X...',
      sideStick: '..x....x..x....x..x....x..x..xx.',
      kick: 'X.......X.......X.......X.x.....',
    } },
    { name: 'Slow epic ballad', artist: 'Prince', track: 'Purple Rain', tags: ['Ballad', 'Rock'], year: 1984, bpm: 113, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'x...x...x...x...x...x...x...x...',
      snare: '........X...............X.......',
      kick: 'X.............x.X...............',
    } },
    { name: 'Bright arena synth rock', artist: 'Van Halen', track: 'Jump', tags: ['Rock'], year: 1984, bpm: 129, meter: '4/4', steps: '16', bars: 2, rows: {
      hatHalf: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X.....x.X.....x.X.....x.X.x.....',
    } },
    { name: 'Thrash downstroke drive', artist: 'Metallica', track: 'Master of Puppets', tags: ['Metal'], year: 1986, bpm: 212, meter: '4/4', steps: '8', bars: 2, rows: {
      hatHalf: 'X.X.X.X.X.X.X.X.',
      snare: '..X...X...X...X.',
      kick: 'Xx.xXx.xXx.xXxxx',
    } },
    { name: 'Block-party rap rock', artist: 'Run-DMC', track: "It's Tricky", tags: ['Hip-hop'], year: 1986, bpm: 128, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.',
      snare: '....X.......X.......X.......X...',
      handSlap: '....X.......X.......X.......X...',
      kick: 'X..x....X.x.....X..x..x.X.x.....',
    } },
    { name: 'Big chorus arena rock', artist: 'Bon Jovi', track: "Livin' on a Prayer", tags: ['Rock'], year: 1986, bpm: 123, meter: '4/4', steps: '16', bars: 2, rows: {
      crash: 'X...............................',
      hatHalf: '....X.x.X.x.X.x.X.x.X.x.X.x.X.x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X...x...X.x.x...X...x...X.x.x...',
    } },
    { name: 'Loose sunset hard rock', artist: "Guns N' Roses", track: "Sweet Child o' Mine", tags: ['Rock'], year: 1987, bpm: 125, meter: '4/4', steps: '16', bars: 2, rows: {
      hatHalf: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X.......X.x.....X.....x.X.x.....',
    } },
    { name: 'Finger-snap pop shuffle', artist: 'Michael Jackson', track: 'The Way You Make Me Feel', tags: ['Pop', 'Shuffle'], year: 1987, bpm: 114, meter: '4/4', steps: 'triplet', bars: 1, rows: {
      hatClosed: 'X.xX.xX.xX.x',
      snare: '...X.....X..',
      kick: 'X....xX.....',
    } },
    { name: 'Explosive grunge chorus', artist: 'Nirvana', track: 'Smells Like Teen Spirit', tags: ['Grunge', 'Rock'], year: 1991, bpm: 117, meter: '4/4', steps: '16', bars: 2, rows: {
      crash: 'X...............................',
      hatOpen: '....X.x.X.x.X.x.X.x.X.x.X.x.X.x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X.....xxX.x.....X.....xxX.x.....',
    } },
    { name: 'Murky mid-tempo grunge', artist: 'Nirvana', track: 'Come as You Are', tags: ['Grunge', 'Rock'], year: 1991, bpm: 120, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X......xX.x.....X......xX.......',
    } },
    { name: 'Weighty metal groove', artist: 'Metallica', track: 'Enter Sandman', tags: ['Metal'], year: 1991, bpm: 123, meter: '4/4', steps: '16', bars: 2, rows: {
      hatHalf: 'X...X...X...X...X...X...X...X...',
      snare: '....X.......X.......X.......X...',
      kick: 'X.....x...x.....X.....x...x.....',
    } },
    { name: 'Candlelit six-eight ballad', artist: 'Metallica', track: 'Nothing Else Matters', tags: ['Ballad', 'Metal'], year: 1991, bpm: 71, meter: '6/8', steps: '8', bars: 2, rows: {
      ride: 'XxxXxxXxxXxx',
      snare: '...X.....X..',
      kick: 'X.....X....x',
    } },
    { name: 'Slap-bass funk rock', artist: 'Red Hot Chili Peppers', track: 'Give It Away', tags: ['Funk', 'Rock'], year: 1991, bpm: 92, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.',
      snare: '....X..g.g..X..g....X..g.g..X..g',
      kick: 'X..x..x...xx....X..x..x..xx.....',
    } },
    { name: 'Rolling Seattle groove', artist: 'Pearl Jam', track: 'Even Flow', tags: ['Grunge', 'Rock'], year: 1991, bpm: 105, meter: '4/4', steps: '16', bars: 2, rows: {
      hatOpen: 'X...X...X...X...X...X...X...X...',
      snare: '....X....g..X.......X....g..X...',
      kick: 'X..x..x.X.x.....X..x..x...xx....',
    } },
    { name: 'Defiant drop-tuned funk', artist: 'Rage Against the Machine', track: 'Killing in the Name', tags: ['Metal', 'Funk'], year: 1992, bpm: 89, meter: '4/4', steps: '16', bars: 2, rows: {
      hatHalf: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.',
      snare: '....X.......X.......X.......X...',
      kick: 'X.x....xX.x.....X.x....x..xx....',
    } },
    { name: 'Laid-back west coast bounce', artist: 'Dr. Dre', track: "Nuthin' but a 'G' Thang", tags: ['Hip-hop'], year: 1992, bpm: 95, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'XoxoXoxoXoxoXoxoXoxoXoxoXoxoXoxo',
      snare: '....X.......X.......X.......X...',
      handSlap: '....X.......X.......X.......X...',
      kick: 'X......x..x.....X......x..x..x..',
    } },
    { name: 'Lopsided grunge in five', artist: 'Soundgarden', track: 'My Wave', tags: ['Grunge', 'Rock'], year: 1994, bpm: 127, meter: '5/4', steps: '8', bars: 2, rows: {
      hatHalf: 'X.x.X.x.x.X.x.X.x.x.',
      snare: '..X...X.....X...X...',
      kick: 'X..xX...xxX..xX...x.',
    } },
    { name: 'Pop-punk sprint', artist: 'Green Day', track: 'Basket Case', tags: ['Punk', 'Rock'], year: 1994, bpm: 170, meter: '4/4', steps: '8', bars: 2, rows: {
      ride: 'XxXxXxXxXxXxXxXx',
      snare: '..X...X...X...X.',
      kick: 'X..xX...X..xXx..',
    } },
    { name: 'Grinding industrial pulse', artist: 'Nine Inch Nails', track: 'Closer', tags: ['Electronic', 'Rock'], year: 1994, bpm: 90, meter: '4/4', steps: '16', bars: 1, rows: {
      hatClosed: '..x...x...x...x.',
      snare: '....X.......X...',
      kick: 'X.......X.x.....',
    } },
    { name: 'Sweeping waltz ballad', artist: 'Seal', track: 'Kiss from a Rose', tags: ['Ballad', 'Pop'], year: 1994, bpm: 132, meter: '3/4', steps: '8', bars: 2, rows: {
      hatClosed: 'x.x.x.x.x.x.',
      shaker: 'xoxoxoxoxoxo',
      snare: '......X.....',
      kick: 'X.........x.',
    } },
    { name: 'Shuffling Britpop strum', artist: 'Oasis', track: 'Wonderwall', tags: ['Rock', 'Pop'], year: 1995, bpm: 87, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'XoxoXoxoXoxoXoxoXoxoXoxoXoxoXoxo',
      snare: '....X..g.g..X.......X..g.g..X...',
      kick: 'X.....x..xx.....X.....x...x.....',
    } },
    { name: 'Menacing big-beat break', artist: 'The Prodigy', track: 'Breathe', tags: ['Electronic'], year: 1996, bpm: 130, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'X.x.X.x.X.x.X...X.x.X.x.X.x.X...',
      hatOpen: '..............x...............x.',
      snare: '....X..g.g..X.......X..g.g....X.',
      kick: 'X.x.......x.....X.x.......xx....',
    } },
    { name: 'Jerky alt-metal bounce', artist: 'System of a Down', track: 'Sugar', tags: ['Metal'], year: 1998, bpm: 131, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.',
      snare: '....X.......X.......X.......X.x.',
      kick: 'X..x..x...x.....X..x..x.X..x....',
    } },
    { name: 'Brooding tom-laced crawl', artist: 'System of a Down', track: 'Spiders', tags: ['Metal'], year: 1998, bpm: 69, meter: '4/4', steps: '16', bars: 2, rows: {
      hatClosed: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X...',
      snare: '....X.......X.......X.......X...',
      tomMid: '..............................x.',
      tomFloor: '...............................x',
      kick: 'X......x.xx.....X......x.xx.....',
    } },
  ];

  if (typeof module !== 'undefined' && module.exports) module.exports = { BEATS, TAGS };
  else root.DrumBeats = { BEATS, TAGS };
})(typeof self !== 'undefined' ? self : globalThis);
