# Grafik-Leitfaden: Menüs und Übersicht

Gilt für Titelbild, Fraktionswahl, F1-Übersicht und Pausemenü. Regeln für die Spielszene stehen in `hd2d-einbau.md`.

## Palette
Alle Grafiken in `assets/ui/` teilen eine Palette mit 37 Farben; die vollständige Liste steht in `assets/ui/README.md`.

| Rolle | Farbe |
|---|---|
| Grund | dunkles Nachtblau-Violett |
| Rahmen, Klammern, Ketten | kühler Stahl mit hellen Kanten |
| Ränder, Primärknopf | Messing |
| Knopfplatten | Rot-Braun bis Kupfer, Hover heller und wärmer, gedrückt dunkler |
| Akzent Technoclan / Myriaden / Terra-Former | `#5fd0ff` / `#ff9a3c` / `#9bd65a` |

Fraktionsfarben sind nur Akzent (Reiter, Balken, Namen), nie Fläche. Ausnahme: die Plakate der Fraktionswahl
(getönter Himmel). Das Pausemenü nutzt das Holo-Blau der Schlussstein-Karten (`#7fe3ff`) statt dieser Palette. Porträts haben eine eigene Palette je Fraktion
(`assets/ui/portraits/README.md`).

## Schriften (lokal in `assets/fonts/`, keine Anfrage ins Netz)
| Schrift | Einsatz |
|---|---|
| Silkscreen | nur das Logo, in Vielfachen von 8 px |
| Pixelify Sans | Menütext, Überschriften, Etiketten; normale Groß-/Kleinschreibung, keine gesperrten Versalien |
| Sofia Sans Semi Condensed | Fließtext |
| IBM Plex Mono | Zahlen |

Das HUD im Spiel nutzt weiterhin Silkscreen für Etiketten; es ist nicht Teil dieses Umbaus.

## Skalierung
- Entworfen wird auf 960×540 Logikpixeln. Ein Logikpixel ist immer eine ganze Zahl Gerätepixel (`src/ui/stage.ts`).
  Die Bühne wächst dabei bis an die Fensterränder; Elemente sind an den Ecken verankert. Bei gebrochener
  Systemskalierung in knappen Fenstern gilt Faktor 1, die Kacheln sind dort leicht weich.
- Kacheln, Porträts und Figuren werden nur ganzzahlig vergrößert (`image-rendering: pixelated`), nie frei gestreckt.
- 9-Teile-Grafiken: Slice-Werte aus `assets/ui/README.md`, `border-image` mit ganzzahligem Vielfachen.

## Neue Grafik aufnehmen
1. PixelLab-Ergebnis auf das Zielmaß schneiden, Kanten begradigen, halbtransparente Pixel entfernen.
2. Auf die gemeinsame Palette reduzieren, dann erst ins Repo legen und in der README eintragen.
3. Porträt: `assets/ui/portraits/<unitId>.png` (64×64) ablegen und in `src/ui/unitPortrait.ts` bei `PORTRAIT_FILES`
   eintragen. Ohne Eintrag zeigt die Übersicht das Brustbild aus dem Sprite.

## Alte Fassung
Branch `menue-alt` = letzter Stand vor dem Menü-Umbau, `grafik-alt` = Stand vor der HD-2D-Ansicht. Beide bleiben baubar.
`?klassisch` an der Adresse öffnet die klassische Spielansicht.
