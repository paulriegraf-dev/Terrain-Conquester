# Pult-Oberfläche (Spiel-UI der HD-2D-Ansicht)

Pixelbilder von PixelLab (01.01.2027), im Spiel in doppelter Größe (`image-rendering: pixelated`). Eingebunden über
`src/ui/pultAssets.ts`, Stil in `src/pult.css`, Aufbau in `src/ui/hudC.ts`.

| Datei | Maß | Zweck |
|---|---|---|
| `pult_tc.png`, `pult_myr.png`, `pult_tf.png` | 960 × 96 / 99 / 116 | Pult unten je Fraktion: oben der Schlitz (Lanes, Reiter, Tempo), darunter die Mulde (Energie, Befehle, Forschung, Ansicht) |
| `rahmen_<f>_s.png` | 565 × 170 (tf 182) | Fensterrahmen klein: Markt, Späher, Schlusssteine, Lage |
| `rahmen_<f>_b.png` | 565 × 205 (tf 214) | Fensterrahmen groß: Fertigungshalle |
| `raum_<f>.webp` | 528 × 224 | Raum der Fraktion hinter den Fenstern und als Kulisse der Fertigungshalle |
| `ic/<f>_<name>.png` | 64 × 64 | Symbole je Fraktion: Energie, Haltungen, Reiter, Bauteile, Erdwall, Gelände, Späher, Verlegen |

Pult und Rahmen sind aus den PixelLab-Bildern auf Zielmaß zusammengesetzt: nur ganze Pixelspalten und -zeilen wiederholt,
nie skaliert. Maße, Job-Nummern und Entscheidungen stehen im Projekt-Dokument „Ingame-UI: Entwurf“.
