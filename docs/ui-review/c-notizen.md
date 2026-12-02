# Phase C: Fraktionswahl und Mehrspieler-Lobby (Übergabe)

Stand 02.12.2026, Branch `feat/menue-fraktionswahl`. Vorlage: `docs/ui-mockups/terrain-conquester-menue.html`,
Zustand `faction`. Dateien: `src/ui/faction.ts`, `src/faction.css`, Verdrahtung in `src/ui/game.ts`.
Der Plan `c-plan.md` ist umgesetzt und gelöscht. Pausemenü: `e-notizen.md`.

## Skalierung (Schritt 0, ersetzt den Abschnitt in `b-notizen.md`)

`fitStage` liefert Faktor und Logikgröße: Faktor = größte Stufe k / dpr, mit der 960×540 ins Fenster passt (nie unter
1); Logikgröße = Fenster geteilt durch den Faktor. 1920×1080 → 2 und 960×540, 1920×950 → 1 und 1920×950, 2560×1440 → 2
und 1280×720. Es gibt keinen Rand mehr; alles hängt an den Ecken der Bühne. Die Übersicht nimmt denselben Faktor, ihr
960×540-Raster steht mittig, der Hintergrund füllt das Fenster. Folge: In einem Fenster knapp unter 1920×1080 ist alles
halb so groß wie im Vollbild (Faktor 1 statt 2). Das ist der Preis für scharfe Pixel ohne Rand.

## Aufbau

- **Zustand:** `titleScreen: 'start' | 'faction'` in `game.ts`, gespiegelt als `data-screen` auf `#title-stage`.
  `titleOpen` bleibt in beiden Zuständen wahr. Mehrspieler: zusätzlich `lobbyOpen` (Fraktionswahl im Modus `mp`).
- **Übergang** (rein CSS auf `data-screen`, gut 1,1 s): Menüpunkte gestaffelt hinaus (je 50 ms), Tafel fährt nach
  rechts oben weg, Logo fliegt nach oben links (850 ms, Skalierung 0,3), Titelbild weicht zurück und dunkelt ab
  (900 ms), Plakate schieben sich als schräge Schotten ein (700 ms, Versatz 120 ms, Terra-Former zuerst), Text und
  Einstellungen ab 550 ms. „‹ Hauptmenü“ und Esc spielen alles rückwärts. Ein Abbruch mittendrin kehrt einfach um.
  `prefers-reduced-motion` schaltet alle Übergänge der Bühne ab. Das Gefecht hinter den Plakaten ruht nach 1,2 s.
- **Plakate:** je ein Canvas in Logikpixeln (Himmel, `berge.webp`, Boden, Gebäude aus `buildings.webp`, Einheiten aus
  den Sprite-Blättern, Partikel, Schnittkante mit Schatten und Linie in der Fraktionsfarbe). Füße und Schatten sitzen
  auf der gemessenen untersten Pixelreihe jeder Figur. Figurenmaßstab: ganze Zahl, 2 bei 960×540, aus der Bühnengröße.
  - Technoclan: HQ, Werkstatt, Kaserne; Batterie, Koloss, Schütze, Scharfschütze. Bei Hover und Wahl: Angriffsreihe.
  - Myriaden: HQ, Werkstatt, Kaserne; Katapult, Kanone, Sphäre, Hund, sieben Drohnen. Bei Hover: Drohnen kreisen
    weiter und schneller, alles läuft schneller.
  - Terra-Former: HQ und alle fünf Linienfabriken; Wiesenwächter, Waldspezialist, Wiesenspezialist, Landformer.
    Bei Hover: Angriffsreihe (Zauber) und schnellerer Blütenstaub.
- **Text unten links** ohne Kasten: Eyebrow, Emblem (32 px) und Name Buchstabe für Buchstabe (28 ms), Untertitel
  kursiv, drei Stichpunkte (80 ms versetzt). Untertitel und Stichpunkte sind aus `FACTIONS[].description` abgeleitet;
  die Zeilen des Mock-ups, die dort nicht belegt sind („Lebensuhr“, „früh verwundbar, spät übermächtig“,
  „Protokolle zur Elite“), stehen nicht drin.
- **Einstellungen unten rechts** als Textzeilen: Karte (Pfeile, sechs Karten und „Zufällige Karte“), Gegner (Chips,
  „Zufall“ ist Vorgabe), Schwierigkeit (Normal, Paulslike in Rot, mit Erklärzeile), Seite, „Mehr Einstellungen“ →
  Stationen. „Partie starten“ ist die Messingplatte und erst nach der Wahl aktiv.
- **Tastatur:** ←/→ wandern über die Plakate bzw. stellen die Zeile (Karte, Chips), ↑/↓ wandern durch Plakatreihe,
  Zeilen und Startknopf, Enter wählt bzw. startet (ohne Fokus erst nach der Wahl), Tab geht alles der Reihe nach
  durch, Esc geht zurück. Gamepad wie in den anderen Menüs. Fokus am Plakat: heller Balken an der Oberkante.

## Wohin die alten Funktionen gewandert sind

| Früher | Jetzt |
|---|---|
| Tafel-Seite „Einzelspieler“ → Gegen die KI | „Einzelspieler“ öffnet die Fraktionswahl |
| Startkarte: Karte | Zeile „Karte“ |
| Startkarte: Deine Fraktion | die drei Plakate |
| Startkarte: Fraktion der KI | Zeile „Gegner“, neu mit „Zufall“ als Vorgabe |
| Startkarte: Gegner Normal / Paulslike | Zeile „Schwierigkeit“ |
| Startkarte: Deine Seite | Zeile „Seite“ |
| Startkarte: Stationen | „Mehr Einstellungen“ → Zeile „Stationen“ |
| Startkarte: Verlängerung (war versteckt) | bleibt aus; im Mehrspieler „Beschleuniger“ |
| Startkarte: Runde starten | „Partie starten“ |
| Tafel: Tutorial, Test-Box | Textzeilen oben rechts in der Fraktionswahl |
| Tafel: Grundlagen | Übersicht → Reiter „Grundlagen“ |
| Auswertung: Neue Runde | öffnet die Fraktionswahl (letzte Auswahl bleibt) |
| Lobby-Karte: Raum erstellen, Code, Beitreten, Zwei-Tab-Test | Raumzeile oben in der Fraktionswahl |
| Lobby-Karte: Link kopieren, Status, Ping | Raumzeile |
| Lobby-Karte: Fraktion beider Spieler | Plakate bzw. Zeile „Mitspieler“ |
| Lobby-Karte: Karte, Spielbeschleuniger, Seite (Host) | Zeilen „Karte“, „Beschleuniger“, „Seite“ (Gast sieht sie) |
| Lobby-Karte: Runde starten, Raum verlassen | „Partie starten“, „‹ Raum verlassen“ bzw. Esc |
| Einladungslink `?raum=CODE` | landet in der Fraktionswahl (Modus Mehrspieler) |

Entfernt: `#start-overlay`, `#mp-overlay`, `hud.showStart`/`startOptions`/`startOpen`, `renderLobby`,
`factionPicker.ts`, die Tafel-Seite `single` und das zugehörige CSS. Das Protokoll in `src/net` ist unverändert.

## Mehrspieler

Ohne Raum zeigt die Raumzeile „Raum erstellen“ und das Code-Feld; mit Raum den Code, „Link kopieren“ (Host) und
den Stand. Der Host stellt Karte, Seite und Beschleuniger, der Gast sieht dieselben Zeilen ohne Pfeile. Der Gast
meldet seine Fraktion erst nach der Wahl eines Plakats (früher stand sofort Technoclan fest); beim Host steht im
Protokoll von Anfang an „Technoclan“, der Gast sieht das also schon, bevor der Host gewählt hat – „Partie starten“
wird beim Host trotzdem erst nach dessen eigener Wahl aktiv. Nach einer Runde kehrt jeder über „Zurück in die
Lobby“ selbst zurück (wie bisher), die Fraktionen bleiben gewählt.

## Kleine Fenster

Unter 960×540: Logo kleiner, Kopfzeile schmaler. Schmal (≤ 620 px): Text und Einstellungen untereinander, Szene im
oberen Drittel, schmalerer Schrägschnitt (28 px). Niedrig (< 540 px): ohne Überschrift, Stichpunkte und Erklärzeilen.

## Abweichungen vom Mock-up

1. **Plakate als Canvas** statt vieler DOM-Elemente: gleiche Ebenen, aber Füße, Schatten und Maßstab pixelgenau.
2. **Terra-Former mit Einheiten** (Vorgabe); im Mock-up nur Gebäude.
3. **Stichpunkte** aus den Fraktionsbeschreibungen statt der Mock-up-Texte (siehe oben).
4. **Tutorial und Test-Box** oben rechts neben „‹ Hauptmenü“ (im Mock-up nicht enthalten).
5. **Zeilen „Seite“ und „Mehr Einstellungen“** (im Mock-up nicht enthalten), Erklärzeilen einzeilig mit Tooltip.
6. **„Partie starten“** als Messingplatte (`btn_brass.png`) statt des schrägen Messingbalkens.
7. **Kartenpfeile** sind die Pixel-Symbole `icon_arrow_left/right.png` (zweifach).
8. **Schnittkante** jedes Plakats mit Schattenband und Farblinie, damit die Schotten übereinander liegen.
9. **Erklärzeilen der Schwierigkeit** folgen den Stufenwerten der KI (Denktempo, zweitbeste Wahl), nicht den
   Mock-up-Sätzen („Persona“, „Spähberichte“), die im Code nicht belegt sind.
10. **Horizont und Größe der Szene** richten sich nach der Bühnengröße (im Mock-up fest für 960×540).

## Offen

- „Zufall“ beim Gegner würfelt aus allen drei Fraktionen, auch der eigenen (Spiegelpartie möglich).
- Die Vorschau-Partie läuft hinter dem Titel weiter und wird weiter gezeichnet, obwohl man sie nicht sieht; das
  kostet Rechenzeit während des Übergangs. War schon vorher so.
- Die Startbild-Varianten außer F sind mit der Fraktionswahl nicht durchgesehen.
- Echtes Gamepad, Firefox und Safari sind nicht geprüft; der Mehrspieler nur über den Zwei-Tab-Weg, nicht über PeerJS.
