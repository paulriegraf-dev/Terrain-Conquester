# UI-Grafiken (Menü-Umbau)

Stand 02.12.2026: **Platzhalter** aus `docs/ui-mockups/pixel-kacheln/`. Die PixelLab-Fassungen ersetzen sie mit
denselben Maßen und Dateinamen. Alle Grafiken werden nur ganzzahlig vergrößert (`image-rendering: pixelated`).

| Datei | Maß (1×) | Slice | Zweck |
|---|---|---|---|
| `frame_board.png` | 36×36 | 12 | Tafelrahmen (9-Teile-Grafik) |
| `frame_thin.png` | 18×18 | 6 | schmaler Rahmen: Übersicht, Pausemenü |
| `plate_steel.png` | 48×18 | kachelbar | Tafelgrund |
| `btn_copper.png`, `_hover`, `_down` | 20×16 | 6 | Knopfplatte in drei Zuständen |
| `btn_brass.png` | 20×16 | 6 | Primärknopf |
| `chain.png` | 8×16 | vertikal kachelbar | Aufhängung |
| `bracket.png` | 16×22 | – | Halteklammer links am Knopf |

In CSS als `url(../assets/ui/<datei>)` einbinden; der Build bettet sie in die Einzeldatei ein.
