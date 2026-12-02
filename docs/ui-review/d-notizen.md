# Übergabe D: Übersicht (F1), Reiter „Einheiten“

Stand 02.12.2026, Branch `feat/uebersicht`. Vorlage: `docs/ui-mockups/terrain-conquester-uebersicht.html`.

## Was gebaut ist

- **Bühne 960×540 Logikpixel**, ganzzahlig skaliert und mittig; der Rest ist dunkler Rand. Kopfzeile mit Titel, Fraktionsreitern und Schließen (F1/Escape), darunter eine zweite, kleinere Reiterzeile für die Themen.
- **Einheiten-Ansicht** nach dem Mock-up: links Porträt-Liste je Fabrik, Mitte animierte Figur mit Name, Herkunft, Tags und Rolle, darunter Ausbau in drei Feldern, rechts Werte, Wirkung und Konter.
- **Übrige Reiter** (Konter, Grundlagen, Ausbau, Gelände, Eigenheiten) zeigen den bisherigen Inhalt unverändert, im selben Pixelrahmen. Ihr HTML ist Zeichen für Zeichen gleich wie auf main (für alle Reiter und Fraktionspaare verglichen).
- **Rechenlogik** bleibt in `src/ui/codex.ts`. Neu sind nur Exporte, die zwei Konter-Konstanten und das Feld `building` in `factionEntries`.

### Dateien

| Datei | Inhalt |
|---|---|
| `src/ui/codexUnits.ts` | Ansicht: Gerüst, Skalierung, Liste, Figur und Animationsschleife, Tooltip, Fokus. Einstieg `showCodex`, `hideCodex`, `codexKey`. |
| `src/ui/codexUnitData.ts` | Daten ohne DOM: `unitGroups`, `unitOrder`, `unitSheet`, Fraktionsfarben. |
| `src/ui/unitPortrait.ts` | neu: `portraitCanvas`, `PORTRAIT_FILES`, `sheetImage`, `spriteBounds`. Das alte `portrait()` bleibt für die übrigen Reiter. |
| `src/codex.css` | alle neuen Styles, jede Regel hängt an `#codex`. |
| `src/ui/codex.ts` | Konstanten und Exporte, sonst unverändert. |
| `tests/codexUnits.test.ts` | vier Tests auf die Daten (jede Einheit genau einmal, kein leeres Feld, Konter-Stufen, gekaufte Schlusssteine). |

### Eingriffe in fremde Dateien (für das Zusammenführen)

- `src/ui/game.ts`, vier Stellen, alle in Codex-Code:
  1. Import: `renderCodex` entfällt, neu `import { codexKey, hideCodex, showCodex } from './codexUnits';`
  2. `onKey`, Zweig `if (this.codexOpen)`: zusätzlich `else if (codexKey(key)) ev.preventDefault();` (Pfeiltasten).
  3. `closeCodex`: zusätzlich `hideCodex();`
  4. `renderCodex`: die zwei Zeilen (`innerHTML = …` und die Schleife über `.codex-tab`) sind durch `showCodex(this.doc, { ...this.codex, bought });` ersetzt.
  `openCodex` und die `codex-*`-Fälle in `onAction` sind unverändert.
- `index.html`: nur der Block `<div class="codex" id="codex" …>` (bis vor `<div class="app">`).
- `src/styles.css`: eine Zeile ganz oben, `@import "./codex.css";`. Die alten `.codex-*`-Regeln stehen noch drin; `.codex-head`, `.codex-tabs`, `.codex-tab` und `.codex-close` greifen nicht mehr und können später weg.

## Festgelegte Maße und Werte

Logikpixel auf der 960×540-Bühne:

| Teil | Lage |
|---|---|
| Kopfzeile | x 12–948, y 6–40 |
| Themenreiter | y 42–58, Schrift 12 px |
| Liste | x 12, y 62, 214 breit, bis y 528 |
| Bühne | x 234, y 62, 404×258 |
| Ausbau | x 234, y 326, 404 breit, bis y 528 (202 hoch); Felder 114 / 102 / Rest |
| Werte | x 646, y 62, 302 breit, bis y 528 |
| Rahmen | `assets/ui/frame_thin.png`, Slice 6, 12 px breit gezeichnet (ein Kachelpixel = 2 Logikpixel) |
| Porträts | Liste 50 (Bild 46), harte Konter 38 (Bild 34), schnelle Konter 28 (Bild 24) |
| Figur | Faktor `max(2, round(4 × scale × (cell ≤ 48 ? 1,1 : 1)))`, höchstens 190 hoch; Mitte bei 62 % der Breite, Füße 44 über dem unteren Rand |
| Animation | Stand und Laufen 100 ms je Bild, Angriff 75 ms; Bildzahlen aus `UNIT_SPRITES[].frames` |
| Gleiten | 180 ms raus, dann 350 ms rein |
| Balken | 12 Segmente (`BAR_SEGMENTS`) |

Der Rahmen steht als `--cx-frame` an genau einer Stelle in `codex.css`. Die endgültige Grafik mit gleichen Maßen ersetzt nur die Datei.

Schriften als Variablen an `#codex`: `--f-menu` (Pixelify Sans, dann Silkscreen), `--f-body` (Sofia Sans Semi Condensed), `--f-data` (IBM Plex Mono). Kleinste Schrift 11 px, nur die Tastenkappe „F1“ hat 10 px. Keine gesperrten Versalien.

### Skalierung (`fit()` in `codexUnits.ts`)

Stand Runde 2 (Entscheidung des Nutzers): immer ganzzahlig auf Gerätepixel, nie stufenlos, solange das Fenster mindestens 960×540 CSS-Pixel hat. Die 75-%-Regel des Mock-ups ist entfallen.

1. passende Größe `s = min(Breite / 960, Höhe / 540)`
2. ab `s ≥ 1`: `s = max(1, floor(s × dpr + 0,01) / dpr)`, also die größte Stufe k / dpr, die hineinpasst; der Rest ist dunkler Rand.
3. Gebrochene Systemskalierung (125 %, 150 %) in einem Fenster, in das nur eine Stufe unter 1 passt: Skalierung 1. Ein Logikpixel ist dann 1,25 bzw. 1,5 Gerätepixel, die Kacheln sind leicht weich; verkleinert wird nicht.
4. Fenster kleiner als 960×540: Rückfall, die Bühne wird stufenlos verkleinert, damit alles sichtbar bleibt.

Das sind Regel und Stufen von `fitStage` in `src/ui/stage.ts` des Menü-Umbaus (Worktree `code-menue`), einschließlich des Zuschlags 0,01. **Nach dem Merge können beide Stellen auf eine gemeinsame Funktion gelegt werden**: `fit()` in `codexUnits.ts` ruft dann `fitStage` auf. Einziger Unterschied ist Punkt 4: Die Titel-Bühne nimmt unter 960×540 die Fenstergröße an und ordnet ihr Layout neu, die Übersicht hat ein festes Layout und wird verkleinert.

| Fenster | Ergebnis |
|---|---|
| 1920×1080 | 2×, füllt das Fenster |
| 1280×720 | 1×, 960×540 mit Rand |
| 2560×1440 | 2×, 1920×1080 mit Rand |
| 1280×720 bei dpr 2 | 1× (2 Gerätepixel je Logikpixel) |
| 1536×864 bei dpr 1,25 | 1,6× (genau 2 Gerätepixel) |
| 1920×950 (Browserfenster mit Leisten) | 1×, 960×540 mit dunklem Rand |
| 1536×730 bei dpr 1,25 | 1× (Ausnahme Punkt 3: die nächste ganze Stufe 1,6× passt in der Höhe nicht, 0,8× würde verkleinern) |
| 1097×617 bei dpr 1,75 | 1,14× (genau 2 Gerätepixel) |
| unter 960×540, z. B. 844×390 | Rückfall: stufenlos verkleinert (0,72×), alles bleibt sichtbar, Schrift entsprechend klein |

Die übrigen Reiter liegen neben der Bühne und werden mit `max(1, 0,75 × s)` vergrößert (`OLD_ZOOM_SHARE`), bei 1080p also 1,5×.

## Konter-Konstanten

In `src/ui/codex.ts`:

```ts
export const COUNTER_HARD_SECONDS = 8;   // Stufe 3, „sehr schnell“: harter Konter, 38-px-Porträt
export const COUNTER_FAST_SECONDS = 16;  // Stufe 2, „schnell“: schneller Konter, 28-px-Porträt, gedimmt
const COUNTER_SLOW_SECONDS = 32;         // Stufe 1
```

`counterLevel` und die Texte der Konter-Tafel (`COUNTER_TEXT`) lesen diese Werte. Die Werte sind die bisherigen, die Tafel ist unverändert. Zwei Dinge weichen vom Auftragstext ab und sind NICHT geändert:

- Die Grenzen gelten **einschließlich** (`s <= 8`, `s <= 16`), nicht „unter 8 s“.
- Kamikaze-Einheiten ohne Sprengladungen rechnet `counterLevel` nicht nach Zeit, sondern nach dem Anteil am Leben des Ziels, den eine Explosion nimmt (ab 50 % Stufe 3, ab 25 % Stufe 2, ab 10 % Stufe 1). Diese drei Anteile stehen weiter als Zahlen im Code.

Je Zeile zeigt die Ansicht höchstens 6 harte und 8 schnelle Konter (`COUNTER_MAX_HARD`, `COUNTER_MAX_FAST` in `codexUnitData.ts`), mehr passt nicht in die Spalte. Der Rest steht als „+N“ mit den Namen im Tooltip. Die Reihenfolge ist die Bau-Reihenfolge der Gegner, nicht die Stärke des Konters.

## Porträt-Dateien später einhängen

Eine Funktion, eine Stelle: `portraitCanvas(unit, box)` in `src/ui/unitPortrait.ts` zeichnet jedes Porträt der Ansicht. Sie nimmt die Datei aus `PORTRAIT_FILES`, sonst das Sprite-Brustbild.

1. Datei ablegen: `assets/ui/portraits/<unitId>.png` (64×64).
2. In `unitPortrait.ts` importieren und eintragen:
   ```ts
   import p_sniper from '../../assets/ui/portraits/sniper.png';
   export const PORTRAIT_FILES = { sniper: p_sniper };
   ```
3. Die Aufrufstellen bleiben, wie sie sind.

Ganz ohne Codezeile geht es nicht: Der Build bettet Bilder nur über Importe ein, ein Ordner lässt sich zur Laufzeit nicht durchsuchen. Soll das Ablegen der Datei allein genügen, braucht `scripts/build.mjs` (und `dev.mjs`) einen Schritt, der den Ordner liest und die Tabelle erzeugt. Diese Skripte gehören nicht zu meinem Auftrag.

Gezeichnet wird ein gemaltes Porträt so: in der 50er-Kachel 1:1 (oben-mittig auf 46 px beschnitten), in den Konter-Kacheln halbiert (32 px, geglättet). Das ist ein Vorschlag und sollte mit der ersten echten Datei geprüft werden.

Sprite-Brustbild: Stand-Bild 0, auf die sichtbaren Pixel beschnitten. Passt die Figur mindestens 2× ganz in die Kachel, steht sie ganz darin, sonst als Brustbild mit Kopf oben. Immer ganzzahlig vergrößert, mindestens 1×.

## Neue Einheiten und Fraktionen

Liste, Gruppen, Texte, Werte, Konter und Ausbau kommen aus `UNITS`, `FACTIONS`, `KEYSTONES`, `BLOCKS`, `MOVE_PROFILES` und `RULES`. Im Darstellungscode stehen keine Einheiten-IDs und keine Fabriknamen. Eine neue Fraktion braucht genau einen Eintrag: ihre Farbe in `CODEX_FACTION_COLOR` (`codexUnitData.ts`); der Typ erzwingt ihn. Die Farben des Mock-ups (#5fd0ff, #ff9a3c, #9bd65a) weichen von `FACTION_COLOR` im Renderer ab (dort sind die Myriaden pink), deshalb eine eigene Tabelle.

Aus `codex.ts` übernommen und dort weiter fest verdrahtet: die Zuordnung Boden → gerufene Einheit, der Schlammling und die Kurztexte der Herkunft (`factionEntries`, `shortSource`).

## Bedienung

- Tab-Reihenfolge: Fraktionsreiter, Schließen, Themenreiter, Liste, Pfeil links, Stand/Laufen/Angriff, Pfeil rechts, Schlussstein-Feld (zeigt die volle Regel), Konter-Porträts. Tab bleibt in der Übersicht.
- Pfeil links/rechts: vorige/nächste Einheit der Fraktion, mit Umlauf. Escape und F1 schließen; der Fokus geht zurück auf den Auslöser.
- Fokus: heller Rahmen, anders als Überfahren und Auswahl. Tooltips erscheinen auch bei Tastatur- und Gamepad-Fokus.
- Gamepad: `src/ui/gamepad.ts` ist unverändert und läuft über die Knöpfe der Übersicht (mit nachgebildetem Pad geprüft: Steuerkreuz, A, B).
- `prefers-reduced-motion`: kein Gleiten, kein Buchstaben-Aufbau, keine Balken-Animation. Die Figur selbst bleibt animiert, sie ist der Inhalt.
- Die Animationsschleife läuft nur, solange die Übersicht offen ist und „Einheiten“ zeigt. Das Gerüst entsteht einmal; ein Einheitenwechsel füllt nur die Felder. Alle Listener hängen einmalig an `#codex`, nur der `resize`-Listener kommt beim Öffnen und geht beim Schließen.

## Abweichungen vom Mock-up

| Abweichung | Grund |
|---|---|
| Zweite Reiterzeile; Kopfzeile 6–40 statt 8–48, Felder ab y 62 statt 52. Liste und Werte 466 statt 476 hoch, Ausbau 202 statt 212. | Die übrigen Reiter müssen erreichbar bleiben. Bühne (404×258) und alle Breiten sind unverändert. |
| Fraktionsreiter nur im Reiter „Einheiten“ sichtbar. | Die übrigen Reiter haben ihre eigene Fraktionswahl im Inhalt (Konter braucht zwei). |
| Konter: Etikett über den Porträts statt links daneben; zwei Zeilen je Richtung. | Zwei Stufen mit bis zu 14 Porträts passen neben einem 96-px-Etikett nicht in die Spalte. |
| Takt zeigt Sekunden („1,6 s“) statt „schnell/mittel/langsam“; Balken gemessen an der langsamsten Waffe (3,2 s) statt fest an 4 s. | Vorgabe „Zahl rechts“ und „relativ zum Maximum“; keine fest verdrahteten Wortgrenzen. |
| „Bauwerk“ statt „Gebäude“. | So heißt die Panzerung in den Daten (`ARMOR_NAMES`). |
| Etiketten in normaler Schreibung ohne Sperrung, mindestens 11 px. | Vorgabe und Schriftregeln aus `BERICHT.md`. „Spezialisierung“ ist ganz lesbar. |
| Schlussstein-Feld zeigt Name und Kurztext (`KEYSTONE_SHORT`), nicht Regel und Zügel. | Entscheidung des Nutzers (Runde 2): Lange Regeln passten nicht ins Feld. Regel und Zügel stehen im Tooltip. |
| Zeit-Tor-Hinweis in der Kopfzeile des Ausbau-Felds („Schlusssteine: Zeit-Tor ab 10:00“), nicht im Schlussstein-Feld. | gilt für alle Schlusssteine, steht einmal am Feld. |
| Feld 2 heißt bei den Terra-Formern „Alle Fabriken“ (Mock-up: „Fraktion“). Helden und Geworfene ohne Fabrik: „Kein Ausbau – kommt nicht aus einer Fabrik.“ | klarer als ein Strich. |
| Gerufene der Terra-Former zeigen die Spezialisierung ihrer Linie (Mock-up: keine). | Der Kniff nennt beide Einheiten, der Reiter „Ausbau“ ordnet ihn ebenso der Fabrik zu. |
| Liste enger gesetzt (72 statt 78 je Gruppe). | Sechs Gruppen der Terra-Former passen ohne Rollen. |
| Name bricht nur nach Leerzeichen oder Bindestrich um. | Das Mock-up bräche mitten im Wort. |
| Hintergrund deckend statt durchscheinend. | „Rest dunkler Rand“. |

## Offen

- **Schlussstein-Feld** (Runde 2 erledigt): Im Feld steht der Kurztext, nichts rollt mehr, der Pfeil mit Verlauf ist weg. Die volle Regel samt Zügel zeigt der Tooltip beim Überfahren und bei Fokus; das Feld ist dafür mit Tab und Gamepad erreichbar und trägt `aria-describedby` auf den vollen Text. Alle 23 Schlusssteine haben einen Kurztext, bei allen 29 Einheiten bleiben im Feld mindestens 64 px frei. Fehlt einer neuen Einheit der Kurztext, steht die volle Regel im Feld und wird bei Überlänge abgeschnitten; der Test `tests/codexUnits.test.ts` schlägt dann an.
- **Gebrochene Systemskalierung** in knappen Fenstern (Punkt 3 der Skalierung) zeichnet die Kacheln leicht weich.
- **Rollentext**: bei 7 von 29 Einheiten länger als vier Zeilen (mit „…“, ganzer Satz im Tooltip).
- **Schnelle Konter (28 px)** zeigen bei großen Figuren nur einen kleinen Ausschnitt um den Kopf und sind schwer zu erkennen. Mit gemalten Porträts erledigt sich das.
- **Übrige Reiter** sind nur eingerahmt, nicht neu gestaltet: alte Farben (Navy), alte Schriften mit Versalien, Porträts nicht ganzzahlig skaliert.
- **Stufen-Leiste I/II/III**: die letzte Stufe ist wie im Mock-up messingfarben. Das ist Schmuck und zeigt keinen Forschungsstand.
- **Titelbild** rendert unter der deckenden Übersicht weiter (nicht mein Bereich). Im Test lief die Seite dadurch mit etwa 8 Bildern je Sekunde.
- **Gekaufte Schlusssteine** einer laufenden Partie (Rand in Fraktionsfarbe, „gewählt, Tor N“) sind nur über den Datentest geprüft, nicht im Browser nach 10 Spielminuten.

## Prüfung

Skripte liegen im Scratchpad (`pw/d/`), nicht im Repo. Schriften wurden im Playwright-Skript zur Laufzeit von Google Fonts nachgeladen (Link des Mock-ups), damit die Bilder dem Endzustand entsprechen. Mit den heutigen Font-Links (ohne Pixelify Sans) greift Silkscreen: breite Versalien, Etiketten und lange Namen laufen dann über.

Screenshots in `docs/ui-review/`: `uebersicht-d-vorher-einheiten.png`, `uebersicht-d-nachher-technoclan.png`, `-myriaden.png`, `-terraformer.png`, `-angriff-tooltip.png`, `-reiter-konter.png`, `-1280x720.png`, `-2560x1440.png`, `-1280x720-dpr2.png`, `-1920x950.png`, `-1536x730-dpr125.png`, `-844x390-rueckfall.png`.

Ergebnisse (02.12.):

- `npm run typecheck`: fehlerfrei. `npm run build`: fehlerfrei (`dist/index.html`, 7451 KB).
- Tests: 505 von 505 bestanden, in 71 von 72 Testdateien. `tests/raum.test.ts` beendet sich auf diesem Rechner nicht (hing 11 Minuten ohne Rechenzeit, im Worktree `code-menue` zur selben Zeit ebenso). Die Datei und `src/net` sind von diesem Branch nicht berührt; ich habe sie ausgelassen und nicht untersucht.
- Im gebauten Spiel mit Playwright (Edge): alle 29 Einheiten einmal gewählt, ohne Konsolenfehler, ohne leeres Feld, ohne leeres Porträt, ohne abgeschnittenes Etikett; Werte-Spalte und Liste laufen bei keiner Einheit über. Stand/Laufen/Angriff, Pfeile und Pfeiltasten mit Umlauf, schnelles Wechseln, Konter-Porträt (Tooltip, Sprung zu Fraktion und Einheit), alle fünf übrigen Reiter samt Gegner-Wahl und ganzer Tafel, Tab-Falle, Escape/F1, zehnmal Öffnen und Schließen (danach genau eine Schleife, nach dem Schließen keine), Öffnen vom Titelbild und aus einer laufenden Partie.
- Gemaltes Porträt: in einer Kopie des Worktrees mit einem Testbild über `PORTRAIT_FILES` eingehängt, gebaut und angesehen (Liste 1:1 beschnitten, Konter halbiert). Die Kopie ist gelöscht.

Runde 2 (02.12., Kurztext im Schlussstein-Feld, Skalierung nur ganzzahlig): Typecheck und Build fehlerfrei; `tests/codexUnits.test.ts` und `tests/stammdaten.test.ts` bestanden (5 von 5), die übrigen Tests sind in dieser Runde nicht erneut gelaufen. Alle 29 Einheiten erneut durchgeklickt: kein Überlauf in einem Ausbau-Feld, keine Konsolenfehler. Schlussstein-Tooltip mit Maus, Tab und nachgebildetem Gamepad geprüft.

Nicht geprüft: echtes Gamepad, Firefox und Safari, `npm run dev` (der Dev-Server lädt `codex.css` über das native `@import`), die eingebetteten Schriften des Titelmenüs, die endgültige Rahmengrafik.
