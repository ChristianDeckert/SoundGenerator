(function (root) {
  'use strict';

  const DE = {
    'Sample library': 'Sample-Bibliothek', 'Search': 'Suchen', 'Categories': 'Kategorien', 'All': 'Alle', 'No sound matches this search.': 'Kein Sound passt zu dieser Suche.', 'Use sound': 'Sound verwenden', 'Add sound': 'Sound hinzufügen', '{name} could not be loaded from the library': '{name} konnte nicht aus der Bibliothek geladen werden', '+ Add audio': '+ Audio',
    'Add sounds from the library or your own WAV and MP3 files': 'Sounds aus der Bibliothek oder eigene WAV- und MP3-Dateien hinzufügen', 'Add an instrument, a library sound or your own WAV or MP3 file': 'Instrument, Sound aus der Bibliothek oder eigene WAV- oder MP3-Datei hinzufügen', 'Cymbal': 'Becken', 'FX': 'Effekte', 'HiHat': 'Hi-Hat', 'Percussions': 'Percussion', 'Toms': 'Toms', 'Sticks': 'Sticks',
    'Stop beat': 'Beat stoppen', 'Stop song': 'Song stoppen', 'Click in time to set the tempo': 'Im Takt klicken, um das Tempo zu setzen', 'Project': 'Projekt', 'New, open or save': 'Neu, öffnen oder speichern', 'Save as WAV, MIDI or a drum kit': 'Als WAV, MIDI oder Drum-Kit speichern', 'New project': 'Neues Projekt', 'Open project': 'Projekt öffnen',
    'New pattern': 'Neues Pattern', 'Pattern options': 'Pattern-Optionen', 'Rename, duplicate or delete this pattern': 'Dieses Pattern umbenennen, duplizieren oder löschen', 'Reference sound of all drums': 'Grundsound aller Instrumente', 'Sound': 'Sound', 'My sounds': 'Meine Sounds', 'Manage': 'Verwalten', 'Rhythm': 'Rhythmus',
    'Delays every second step for a shuffling feel': 'Verzögert jeden zweiten Step für ein Shuffle-Gefühl', 'Small timing and volume differences, like a real drummer': 'Kleine Unterschiede bei Timing und Lautstärke, wie bei echten Drummern', '+ Add drum': '+ Instrument', '+ Add track': '+ Spur', 'Options': 'Optionen',
    'Reset sound': 'Sound zurücksetzen', 'Copy steps': 'Steps kopieren', 'Paste steps': 'Steps einfügen', 'Fill steps': 'Steps füllen', 'Effects': 'Effekte', 'Mixer {n}: {names}': 'Mixer {n}: {names}', 'Double-click to reset': 'Doppelklick setzt zurück',
    // Page
    'New': 'Neu', 'Open': 'Öffnen', 'Save project': 'Projekt speichern', 'Undo': 'Rückgängig', 'Redo': 'Wiederholen',
    'Undo (Cmd/Ctrl+Z)': 'Rückgängig (Cmd/Strg+Z)', 'Redo (Shift+Cmd/Ctrl+Z)': 'Wiederholen (Umschalt+Cmd/Strg+Z)', 'Space': 'Leertaste', 'Stop': 'Stopp', 'Play beat': 'Beat starten', 'Play song': 'Song starten', 'Start or stop (Space)': 'Start oder Stopp (Leertaste)', 'Plays': 'Spielt',
    'Shortcuts': 'Tastenkürzel', 'Show all shortcuts (?)': 'Alle Tastenkürzel anzeigen (?)', 'Workspace': 'Arbeitsbereich', 'Arrange patterns': 'Patterns anordnen',
    'Build short patterns step by step (1)': 'Kurze Patterns Schritt für Schritt bauen (1)', 'Arrange patterns and audio on a timeline (2)': 'Patterns und Audio auf einer Zeitleiste anordnen (2)', 'Show or hide the mixer with all channels (M)': 'Mixer mit allen Kanälen ein- oder ausblenden (M)',
    'On': 'An', 'Track': 'Spur', 'Vol': 'Laut', 'Mix': 'Mix', 'Drum': 'Instrument',
    'Add to song': 'In den Song', 'Put this pattern at the end of the song': 'Dieses Pattern ans Ende des Songs setzen', 'Pattern {name} added to the song at bar {bar}': 'Pattern {name} im Song ab Takt {bar} hinzugefügt',
    'Click a track to place the chosen pattern or audio. Drag blocks to move them, drag their edges to resize, double-click to edit the pattern': 'Klick auf eine Spur platziert das gewählte Pattern oder Audio. Blöcke ziehen zum Verschieben, an den Rändern ziehen für die Länge, Doppelklick bearbeitet das Pattern',
    'Click or drag to set steps. Right-click or right-drag to clear them. Set how hard each step hits in the bars below': 'Klicken oder ziehen setzt Steps, mit der rechten Maustaste löschst du sie. Die Balken darunter bestimmen die Anschlagstärke',
    'Drag up or down to set how hard each step hits': 'Nach oben oder unten ziehen, um die Anschlagstärke jedes Steps zu ändern', 'Drag up or down, double-click to reset': 'Nach oben oder unten ziehen, Doppelklick setzt zurück',
    'Song: arrange your patterns and audio. Point at anything to see what it does': 'Song: Patterns und Audio anordnen. Zeige auf ein Element, um zu sehen, was es macht', 'Beat: build a pattern step by step. Point at anything to see what it does': 'Beat: ein Pattern Schritt für Schritt bauen. Zeige auf ein Element, um zu sehen, was es macht',
    'Remove all effects from this channel': 'Alle Effekte dieses Kanals entfernen',
    'Ctrl': 'Strg', 'Everywhere': 'Überall', 'Start or stop': 'Start oder Stopp', 'Beat or Song': 'Beat oder Song', 'Show or hide the mixer': 'Mixer ein- oder ausblenden', 'Fine-tune a knob': 'Regler fein einstellen', 'Reset a knob': 'Regler zurücksetzen', 'Double-click': 'Doppelklick', 'This list': 'Diese Liste',
    'Play one of the first nine drums': 'Eines der ersten neun Instrumente spielen', 'Set steps': 'Steps setzen', 'Click or drag': 'Klicken oder ziehen', 'Clear steps': 'Steps löschen', 'Right-click': 'Rechtsklick', 'Move between steps': 'Zwischen Steps wechseln', 'Set or clear the focused step': 'Aktuellen Step setzen oder löschen', 'Enter': 'Eingabe',
    'Solo a drum': 'Instrument solo hören', 'Right-click the light': 'Rechtsklick auf die Lampe', 'Right-click the name': 'Rechtsklick auf den Namen', 'Select several rows': 'Mehrere Zeilen auswählen', '⇧ click the selector': '⇧ Klick auf den Auswahlbalken', 'Copy or paste rows': 'Zeilen kopieren oder einfügen', 'Clear selected rows': 'Ausgewählte Zeilen leeren', 'Delete key': 'Entf', 'Move a row': 'Zeile verschieben',
    'Place the chosen block': 'Gewählten Block platzieren', 'Click a track': 'Klick auf eine Spur', 'Edit a pattern': 'Pattern bearbeiten', 'Copy while moving': 'Beim Verschieben kopieren', '⌥ drag': '⌥ ziehen', 'Select several blocks': 'Mehrere Blöcke auswählen', '⇧ click': '⇧ Klick', 'Repeat blocks': 'Blöcke wiederholen', 'Copy or paste blocks': 'Blöcke kopieren oder einfügen', 'Select all blocks': 'Alle Blöcke auswählen', 'Delete blocks': 'Blöcke löschen', 'Move the focused block': 'Aktuellen Block verschieben', 'Loop a section': 'Abschnitt wiederholen', 'Drag in the ruler': 'Im Lineal ziehen', 'Back to the start': 'Zurück zum Anfang', 'Home key': 'Pos1',
    'Transport display': 'Transportanzeige', 'Bar.Beat.Step': 'Takt.Schlag.Step', 'BPM': 'BPM', 'Time': 'Taktart', 'Tempo in BPM': 'Tempo in BPM', 'Time signature': 'Taktart',
    'Tap': 'Tippen', 'Metronome': 'Metronom', 'Export': 'Exportieren', 'Beat': 'Beat', 'Song': 'Song', 'Mixer': 'Mixer',
    'Reference sound': 'Grundsound', 'Save as my sound': 'Als eigenen Sound sichern', 'Delete my sound': 'Eigenen Sound löschen',
    'Bars': 'Takte', 'Steps': 'Raster', 'Swing': 'Swing', 'Humanize': 'Natürlichkeit',
    'Channel rack': 'Channel Rack', 'Pattern': 'Pattern', 'Patterns': 'Patterns', 'Duplicate': 'Duplizieren', 'Delete': 'Löschen',
    'Add a starter beat': 'Start-Beat hinzufügen', 'Copy': 'Kopieren', 'Paste': 'Einfügen', 'Clear': 'Leeren',
    'Fill': 'Füllen', 'Every step': 'Jeder Step', 'Every 2 steps': 'Jeder 2. Step', 'Every 4 steps': 'Jeder 4. Step', 'Every 8 steps': 'Jeder 8. Step', 'Add an instrument': 'Instrument hinzufügen',
    'Sound editor': 'Sound-Editor', 'Row options': 'Zeilenoptionen', 'Download WAV': 'WAV herunterladen', 'Waveform of the selected drum': 'Wellenform des ausgewählten Instruments',
    'Free for noncommercial use': 'Kostenlos für nichtkommerzielle Nutzung', 'Source on GitHub': 'Quellcode auf GitHub', 'Cancel': 'Abbrechen', 'Save': 'Speichern', 'Close': 'Schließen',
    'Import audio': 'Audio importieren', 'Add track': 'Spur hinzufügen', 'Snap': 'Einrasten', 'Bar': 'Takt', '16th note': '16tel', 'Zoom': 'Zoom', 'Loop section': 'Abschnitt wiederholen',
    'Drag in the ruler to choose the section': 'Im Lineal ziehen, um den Abschnitt zu wählen', 'Repeat': 'Wiederholen', 'Split': 'Teilen',
    'Click: set the start. Drag: loop a section': 'Klicken: Startpunkt setzen. Ziehen: Abschnitt wiederholen', 'Choose a pattern from the list, then click on a track to place it.': 'Wähle ein Pattern aus der Liste und klicke dann auf eine Spur, um es zu platzieren.',
    'What': 'Was', 'Whole song': 'Ganzer Song', 'Seamless loop (ring-out continues at the start)': 'Nahtloser Loop (Ausklang läuft am Anfang weiter)',
    'Everything as one stereo file, with all mixer effects': 'Alles in einer Stereodatei, mit allen Mixer-Effekten', 'Export WAV': 'WAV exportieren', 'One WAV per mixer number': 'Eine WAV pro Mixer-Nummer',
    'Separate tracks in a ZIP, without the master effects': 'Einzelne Spuren als ZIP, ohne Master-Effekte', 'Export ZIP': 'ZIP exportieren', 'MIDI': 'MIDI', 'The drum notes, to edit in FL Studio': 'Die Drum-Noten zum Bearbeiten in FL Studio', 'Export MIDI': 'MIDI exportieren',
    'Single sounds': 'Einzelne Sounds', 'Which': 'Welche', 'My rows, with their settings': 'Meine Zeilen mit ihren Einstellungen', 'All 19 instruments': 'Alle 19 Instrumente', 'Velocity layers': 'Anschlagsstufen', 'Variations': 'Variationen',
    'Kit': 'Kit', '24-bit, 44.1 kHz WAVs for the Channel Rack or FPC, in a ZIP': 'WAVs mit 24 Bit und 44,1 kHz für Channel Rack oder FPC, als ZIP', 'Export kit': 'Kit exportieren',
    'Exported sounds are free for noncommercial use. Commercial use requires a': 'Exportierte Sounds sind für nichtkommerzielle Nutzung kostenlos. Kommerzielle Nutzung erfordert eine', 'separate license': 'separate Lizenz',
    // Instruments and grid
    'Kick': 'Kick', 'Snare': 'Snare', 'Rimshot': 'Rimshot', 'Side stick': 'Sidestick', 'Stick click': 'Stick-Klick', 'Tom high': 'Tom hoch', 'Tom mid': 'Tom mittel', 'Floor tom': 'Standtom',
    'Hi-hat closed': 'Hi-Hat zu', 'Hi-hat half-open': 'Hi-Hat halb offen', 'Hi-hat open': 'Hi-Hat offen', 'Hi-hat pedal': 'Hi-Hat Pedal', 'Crash': 'Crash', 'Ride': 'Ride', 'Ride bell': 'Ride-Glocke', 'China': 'China', 'Shaker': 'Shaker',
    'Hand drum open': 'Handtrommel offen', 'Hand drum slap': 'Handtrommel Slap', '8th notes': 'Achtel', '16th notes': '16tel', 'Triplets': 'Triolen',
    'Straight rock': 'Gerader Rock', 'Driving eighths': 'Treibende Achtel', 'Half-time heavy': 'Schweres Halftime', 'Punk (try 180 BPM)': 'Punk (gut bei 180 BPM)', 'Shuffle': 'Shuffle', '6/8 ballad (try 70 BPM)': '6/8-Ballade (gut bei 70 BPM)', 'Tom groove': 'Tom-Groove',
    'Add starter beat': 'Start-Beat', 'Basics': 'Grundlagen', '{n}s': '{n}er', 'Like {artist}: {track}': 'Wie {artist}: {track}', 'Import audio file (WAV, MP3)': 'Audiodatei importieren (WAV, MP3)',
    'Tuning': 'Stimmung', 'Decay': 'Ausklang', 'Attack': 'Attack', 'Brightness': 'Helligkeit', 'Room': 'Raum', 'Preview velocity': 'Vorschau', '{n} semitones': '{n} Halbt.',
    'Pan': 'Pan', 'Volume': 'Lautstärke', '{n}% left': '{n} % links', '{n}% right': '{n} % rechts', 'center': 'Mitte',
    'Mixer number: rows sharing a number are mixed and exported together': 'Mixer-Nummer: Zeilen mit gleicher Nummer werden zusammen gemischt und exportiert', '{name} mixer number': 'Mixer-Nummer von {name}', 'Next mixer number': 'Nächste Mixer-Nummer', 'Previous mixer number': 'Vorherige Mixer-Nummer',
    'Click: mute. Right-click: solo': 'Klick: stumm. Rechtsklick: Solo', '{name} on': '{name} an', 'key {key}': 'Taste {key}', 'Right-click for options, drag to reorder': 'Rechtsklick für Optionen, Ziehen zum Umsortieren',
    'Select row. Shift-click to select several': 'Zeile auswählen. Umschalt-Klick für mehrere', 'Select {name}': '{name} auswählen', '{name}, step {n}': '{name}, Step {n}', '{name}, step {n}: velocity {v}': '{name}, Step {n}: Anschlagstärke {v}', 'Velocity: {name}': 'Anschlag: {name}', 'Velocity': 'Anschlag',
    'No drum selected': 'Kein Instrument ausgewählt', 'Audio file missing': 'Audiodatei fehlt', 'Imported audio': 'Importiertes Audio', 'Imported sound': 'Importierter Sound', 'Variation {n} of {all}': 'Variation {n} von {all}',
    'Rename': 'Umbenennen', 'Rename row': 'Zeile umbenennen', 'Replace sound': 'Sound ersetzen',
    // Messages
    "That didn't work: {problem}": 'Das hat nicht geklappt: {problem}', 'An audio file on the timeline is missing': 'Auf der Zeitleiste fehlt eine Audiodatei',
    'The audio file of {name} is missing. Use Options, Replace sound': 'Die Audiodatei von {name} fehlt. Nutze Optionen, Sound ersetzen', 'Still preparing {name}; it joins in a moment': '{name} wird noch vorbereitet und setzt gleich ein',
    'the browser could not keep your changes ({problem}). Use Save project': 'Der Browser konnte deine Änderungen nicht behalten ({problem}). Nutze Projekt speichern',
    '{name} works until you close this page, because the browser could not store it. Use Save project to keep it': '{name} funktioniert nur, bis du diese Seite schließt, weil der Browser die Datei nicht speichern konnte. Nutze Projekt speichern, um sie zu behalten',
    'Imported {names}': '{names} importiert', 'Importing {name}': '{name} wird importiert', 'Deleted {name} from every pattern. Undo brings it back': '{name} aus allen Patterns gelöscht. Rückgängig holt die Zeile zurück',
    'Copied {n} rows': 'Kopierte Zeilen: {n}', 'Select a row first': 'Wähle zuerst eine Zeile aus', 'Copy a row first': 'Kopiere zuerst eine Zeile', 'Pasted; {n} steps moved to fit this grid': 'Eingefügt; an dieses Raster angepasste Steps: {n}', 'Pasted': 'Eingefügt',
    'The song is empty. Place a pattern on a track first': 'Der Song ist leer. Platziere zuerst ein Pattern auf einer Spur', 'Preparing the drums': 'Drums werden vorbereitet', 'Enter a tempo from 40 to 240 BPM': 'Gib ein Tempo von 40 bis 240 BPM ein', 'Tempo is limited to 40 to 240 BPM': 'Das Tempo ist auf 40 bis 240 BPM begrenzt', 'Keep tapping in time': 'Tippe im Takt weiter',
    'Triplets are not available in this time signature, so steps are now 16th notes.': 'Triolen gibt es in dieser Taktart nicht, deshalb ist das Raster jetzt 16tel.', '{n} steps moved to fit the new grid. Undo restores them': 'An das neue Raster angepasste Steps: {n}. Rückgängig stellt sie wieder her',
    'Saved {name}': '{name} gespeichert', 'there is nothing audible to export': 'Es gibt nichts Hörbares zum Exportieren', 'Mixed {n} of {all} tracks': '{n} von {all} Spuren gemischt', 'there are no drum notes to export': 'Es gibt keine Drum-Noten zum Exportieren', 'there are no rows to export': 'Es gibt keine Zeilen zum Exportieren', 'Rendered {n} of {all} sounds': '{n} von {all} Sounds berechnet',
    '{name} is not a drum project file': '{name} ist keine Drum-Projektdatei', '{name} does not contain all of its imported audio': 'In {name} fehlt importiertes Audio', 'Opened {name}. Undo returns to your previous project': '{name} geöffnet. Rückgängig bringt dein voriges Projekt zurück', 'The browser could not store its imported audio, so keep the project file': 'Der Browser konnte das importierte Audio nicht speichern, bewahre die Projektdatei also auf',
    'Your last project could not be loaded, so this is a new one: {problem}': 'Dein letztes Projekt konnte nicht geladen werden, deshalb ist dies ein neues: {problem}', 'This is not a valid drum project ({what})': 'Das ist kein gültiges Drum-Projekt ({what})',
    'Deleted pattern {name}. Undo brings it back': 'Pattern {name} gelöscht. Rückgängig holt es zurück', 'Deleted pattern {name} and its {n} blocks in the song. Undo brings them back': 'Pattern {name} und seine Blöcke im Song ({n}) gelöscht. Rückgängig holt sie zurück',
    '{beat} added as pattern {name}': '{beat} als Pattern {name} hinzugefügt', '{beat} added as pattern {name}, tempo set to {bpm} BPM': '{beat} als Pattern {name} hinzugefügt, Tempo auf {bpm} BPM gesetzt', '{beat} added as pattern {name}. It was made for {bpm} BPM': '{beat} als Pattern {name} hinzugefügt. Gedacht für {bpm} BPM',
    'Name your version of this sound': 'Gib deiner Version dieses Sounds einen Namen', 'My {name}': 'Mein {name}', 'Saved {name} with this project': '{name} mit diesem Projekt gespeichert', 'Deleted {name}. Undo brings it back': '{name} gelöscht. Rückgängig macht das ungeschehen', 'Started a new project. Undo returns to the previous one': 'Neues Projekt begonnen. Rückgängig bringt das vorige zurück',
    'The browser no longer has the audio of {names}. Import it again or open a saved project': 'Der Browser hat das Audio von {names} nicht mehr. Importiere es erneut oder öffne ein gespeichertes Projekt', 'Your imported audio could not be loaded: {problem}': 'Dein importiertes Audio konnte nicht geladen werden: {problem}',
    '{name} could not be read as audio. Use a WAV or MP3 file': '{name} konnte nicht als Audio gelesen werden. Nutze eine WAV- oder MP3-Datei', '{name} is {n} seconds long; the limit is {limit}': '{name} ist {n} Sekunden lang, erlaubt sind {limit}', '{name} contains only silence': '{name} enthält nur Stille', '{name} is larger than {n} MB': '{name} ist größer als {n} MB',
    'an imported audio file is missing. Replace or delete it first': 'Eine importierte Audiodatei fehlt. Ersetze oder lösche sie zuerst', 'An imported audio file is missing. Replace or delete its row': 'Eine importierte Audiodatei fehlt. Ersetze oder lösche ihre Zeile', 'the audio of {name} is damaged in this project file': 'Das Audio von {name} ist in dieser Projektdatei beschädigt',
    'the song is longer than {n} minutes': 'Der Song ist länger als {n} Minuten', 'the ZIP would be too large': 'Die ZIP-Datei wäre zu groß', 'The mixer effects stopped working. Reload the page': 'Die Mixer-Effekte funktionieren nicht mehr. Lade die Seite neu',
    // Song and mixer
    'Track {n}': 'Spur {n}', 'Pattern {name}': 'Pattern {name}', 'Missing audio': 'Fehlendes Audio', 'Click, then click on a track to place it. Or drag it there. Right-click for options': 'Anklicken und dann auf eine Spur klicken. Oder dorthin ziehen. Rechtsklick für Optionen', 'Edit pattern': 'Pattern bearbeiten', 'Rename pattern': 'Pattern umbenennen', '{name}. Double-click to rename, right-click for options': '{name}. Doppelklick zum Umbenennen, Rechtsklick für Optionen', 'Rename a pattern': 'Pattern umbenennen', 'Double-click its name': 'Doppelklick auf den Namen', 'Audio': 'Audio', 'Used by a drum row': 'Wird von einer Drum-Zeile genutzt', 'Rename audio': 'Audio umbenennen', 'Remove from song': 'Aus dem Song entfernen',
    'Track options': 'Spuroptionen', 'Rename track': 'Spur umbenennen', 'Change color': 'Farbe ändern', 'Move up': 'Nach oben', 'Move down': 'Nach unten', 'Delete track': 'Spur löschen', 'Mixer number for audio on this track. Patterns use the numbers of their drums': 'Mixer-Nummer für Audio auf dieser Spur. Patterns nutzen die Nummern ihrer Drums',
    '{name}, starts at bar {bar}': '{name}, beginnt bei Takt {bar}', 'Removed {name} and {n} blocks. Undo brings them back': '{name} und zugehörige Blöcke ({n}) entfernt. Rückgängig holt sie zurück', 'A song needs at least one track': 'Ein Song braucht mindestens eine Spur', 'Copied {n} blocks': 'Kopierte Blöcke: {n}', 'Copy a block first': 'Kopiere zuerst einen Block', 'Copied': 'Kopiert',
    'Click in the ruler to put the start marker inside the selected block, then split': 'Setze mit einem Klick ins Lineal den Startpunkt in den ausgewählten Block und teile ihn dann', 'Split here': 'Hier teilen',
    'Low': 'Bässe', 'Mid': 'Mitten', 'Mid freq.': 'Mittenfreq.', 'High': 'Höhen', 'Drive': 'Verzerrung', 'Compress': 'Kompressor', 'Limiter': 'Limiter', 'Keeps loud moments from distorting': 'Verhindert, dass laute Stellen verzerren', 'Reset': 'Zurücksetzen', 'Master': 'Master', 
  };

  const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('lang');
  const locale = asked || (typeof document === 'undefined' ? 'en' : navigator.languages?.[0] || navigator.language || 'en');
  const german = /^de\b/i.test(locale);

  function t(text, values = {}) {
    const pattern = german && Object.hasOwn(DE, text) ? DE[text] : text;
    return pattern.replace(/\{(\w+)\}/g, (hole, key) => (key in values ? values[key] : hole));
  }

  function translatePage(document) {
    document.documentElement.lang = german ? 'de' : 'en';
    if (!german) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode, text = node.data.trim();
      if (text && !node.parentElement.closest('script, style')) node.data = node.data.replace(text, () => t(text));
    }
    for (const el of document.body.querySelectorAll('[title], [aria-label], [data-hint], [placeholder]')) {
      for (const name of ['title', 'aria-label', 'data-hint', 'placeholder']) if (el.hasAttribute(name)) el.setAttribute(name, t(el.getAttribute(name)));
    }
  }

  const api = { t, locale: german ? locale : /^en\b/i.test(locale) ? locale : 'en', translatePage, DE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DrumText = api;
})(typeof self !== 'undefined' ? self : globalThis);
