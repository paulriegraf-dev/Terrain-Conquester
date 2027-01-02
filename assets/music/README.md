
## Kampfmusik (01.01.2027)

- `ingame.mp3` – das bisherige Stück („8-bit music for game“, Pixabay-Lizenz), um 7 dB angehoben.
- `kampf_aufmarsch.mp3`, `kampf_gefecht.mp3`, `kampf_entscheidung.mp3` – drei eigene Varianten im selben Stil
  (8-Bit, a-Moll; 88 / 132 / 110 Schläge), mit PixelLab erzeugt, je rund 75 s.

Alle vier liegen bei rund −20 LUFS und wechseln sich im Spiel ab (`GAME_TRACKS` in `src/ui/music.ts`).
Die Startmusik ist lauter gemischt und wird im Code auf rund −18 LUFS gesenkt (`GAIN`).

## Stand 02.01.2027

Im Spiel läuft ein festes Stück: `kampf_ruhig.mp3` (PixelLab, am bisherigen `ingame.mp3` ausgerichtet: reine
Rechteck- und Dreieckstimmen, kein Schlagzeug, rund −26 LUFS). Die drei Varianten vom 01.01. (Aufmarsch, Gefecht,
Entscheidung) sind wieder entfernt – zu hart und zu voll. `ingame.mp3` liegt unverändert bei (Original-Pegel).
