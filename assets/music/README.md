
## Kampfmusik (01.01.2027)

- `ingame.mp3` – das bisherige Stück („8-bit music for game“, Pixabay-Lizenz), um 7 dB angehoben.
- `kampf_aufmarsch.mp3`, `kampf_gefecht.mp3`, `kampf_entscheidung.mp3` – drei eigene Varianten im selben Stil
  (8-Bit, a-Moll; 88 / 132 / 110 Schläge), mit PixelLab erzeugt, je rund 75 s.

Alle vier liegen bei rund −20 LUFS und wechseln sich im Spiel ab (`GAME_TRACKS` in `src/ui/music.ts`).
Die Startmusik ist lauter gemischt und wird im Code auf rund −18 LUFS gesenkt (`GAIN`).
