# Phase B: Titelbild mit neuer Menütafel (Übergabe)

Stand 02.12.2026, Branch `feat/menue-fraktionswahl`. Vorlage: `docs/ui-mockups/terrain-conquester-menue.html`.
**Nachtrag:** Skalierung (kein Rand mehr, die Bühne wächst), Tafel-Seite „Einzelspieler“ und die Platzhalter-Grafiken
sind überholt – siehe `c-notizen.md` (Fraktionswahl, Mehrspieler, Skalierung) und `e-notizen.md` (Pausemenü).

## Was gebaut ist

- **Menütafel** (`index.html`, Menü-Block in `src/styles.css`): zwei Ketten, Tafel mit Stahlrahmen, gravierte Plakette,
  Knöpfe in eingelassenen Fassungen mit Halteklammer, darunter an kurzen Ketten die zweite kleine Tafel. Harter
  Pixel-Schatten nach rechts unten plus weicher Schatten. Hover hellt die Platte auf, Klick drückt sie 3 px ein.
- **Seiten:** Hauptmenü (Einzelspieler, Mehrspieler, Übersicht; kleine Tafel: Optionen), Einzelspieler (Gegen die KI,
  Tutorial, Test-Box, Grundlagen; kleine Tafel: Zurück), Optionen (Musik an/aus, Lautstärke, Startmusik, Partien
  exportieren; kleine Tafel: Zurück). Musik-Hinweis und Mitwirkende stehen auf der Optionen-Seite als Textblock links
  neben der Tafel. Nichts ist entfallen.
- **Bühne** (`src/ui/stage.ts`, Test `tests/stage.test.ts`): 960×540 Logikpixel, ganzzahlig in Gerätepixeln skaliert,
  mittig, Rest dunkel (`#07060a`). TitleFx und TitleHero sind unverändert; ihre Canvas liegen in der Bühne und zeichnen
  auf 960×540 (sie lesen `clientWidth`/`clientHeight`, die eine CSS-Skalierung nicht verändert), genau wie im Mock-up.
- **Logo** unten rechts: Position aus der gemessenen Breite (`--lx`/`--ly`, auch nach `document.fonts.ready`),
  Messing-Verlauf in drei Stufen, Pixel-Schlagschatten, Glanzstreifen alle 6 s. Der Untertitel ist entfallen.
- **Fußzeile** unten links: `Version <Fingerabdruck>`, daneben die Bilanz (▲ Siege, ▼ Niederlagen), nur wenn es
  Partien mit Ausgang gibt. Die Bilanz steht nicht mehr in der Tafel.
- **Schriften lokal** (`assets/fonts`, `@font-face` am Anfang von `styles.css`), Google-Fonts-Links entfernt.
- **Tastatur:** ↑/↓ wandern mit Umlauf durch alle sichtbaren Einträge beider Tafeln einschließlich Lautstärke-Regler
  (←/→ stellt ihn), Enter löst aus, Esc geht zurück und setzt den Fokus auf den Knopf, von dem man kam.
  Fokus sieht anders aus als Hover: heller Pixelrahmen um die Fassung, der Bolzen der Halteklammer leuchtet.
- `prefers-reduced-motion`: kein Glanz, kein Übergang beim Drücken.

## Festgelegte Maße und Werte

| Was | Wert |
|---|---|
| Bühne | 960×540 Logikpixel, `transform: scale(s)`, Ursprung oben links, Versatz auf ganze Gerätepixel gerundet |
| Skalierung `s` | `floor(min(B/960, H/540) · dpr) / dpr`. dpr 1: 1, 2, 3 … · dpr 2: Schritte von 0,5 |
| Ausnahme 1 | Fenster kleiner als 960×540 CSS-Pixel: Bühne = Fenstergröße, `s = 1` (siehe „Kleine Bildschirme“) |
| Ausnahme 2 | gebrochene Systemskalierung und der einzige ganzzahlige Schritt läge unter 1: `s = 1` (Kacheln leicht weich) |
| Tafel | rechts 46, oben −8, Breite 252 (Optionen 300); Unterseiten oben −32, damit sie über dem Logo enden |
| Rahmen | `frame_board.png` 36 px, Slice 12, 2× (Rand 24 px) |
| Tafelgrund | `plate_steel.png` 48×18, 2× gekachelt (96×36) |
| Knopf | `btn_copper*.png` / `btn_brass.png` 20×16, Slice 6, 2× (Rand 12 px), Mindesthöhe 40, Fassung 3 px |
| Kette | `chain.png` 8×16, 3× (24×48) |
| Halteklammer | `bracket.png` 16×22, 2× (32×44) |
| Logo | Silkscreen fett, 48 px (kleine Fenster 32 px), 36 px vom rechten, 30 px vom unteren Rand |
| Schriftgrößen | Knöpfe 17 px Pixelify Sans 600 · Plakette 13 px · Lautstärke 15 px · Hinweistext 13 px Sofia Sans · Fußzeile 11 px IBM Plex Mono |

Der Tausch gegen die PixelLab-Grafiken ist ein reiner Dateiwechsel (gleiche Namen, Maße, Slice-Werte). Die Schrift
des Primärknopfs ist hell mit dunkler Kontur, damit sie auf der blauen Platzhalter-Platte und auf Messing lesbar ist.
Für den Primärknopf gibt es nur eine Datei; Hover und Gedrückt entstehen dort über `filter: brightness()`.

## Schriften

Aus den `@fontsource`-Paketen, nur `latin` (enthält Umlaute, ß, „“ und –), alle unter der SIL Open Font License
(`assets/fonts/LICENSE-*.txt`): Silkscreen 400 und 700, Pixelify Sans 600, Sofia Sans Semi Condensed 400/600/700,
IBM Plex Mono 400/500. Das sind dieselben Familien und Gewichte, die der Google-Fonts-Link bisher lud, plus Pixelify
Sans und der fette Silkscreen-Schnitt. Letzterer heißt absichtlich `"Silkscreen Bold"` (eigene Familie): Als Gewicht 700
von „Silkscreen“ würde er überall im HUD greifen, wo bisher der vom Browser verdickte Normalschnitt steht.
Geprüft: Im Build (offline, `file://`) und im Dev-Server werden alle acht Schnitte geladen, es geht keine Anfrage
ins Netz, und sechs HUD-Stichproben haben dieselbe Familie, dasselbe Gewicht und dieselbe Größe wie vorher.
Zeichen außerhalb von `latin` (▲ ▼ ♪) kommen wie bisher aus einer Systemschrift.

`dist/index.html`: vorher 7 589 306 Bytes, nachher 7 733 065 Bytes (+ 143 759 Bytes, rund 140 KB; fast alles Schriften in Base64).

## Kleine Bildschirme

Unter 960×540 CSS-Pixel würde die feste Bühne nur verkleinert passen (390×844: Faktor 0,4). Lösung: Die Bühne nimmt
dort die Fenstergröße an, Skalierung 1, nichts wird verkleinert; das Layout ist an den Rändern verankert.
Schmal (≤ 620 px): Tafel mittig, Hinweistext unten. Niedrig (< 540 px): obere Ketten und Plakette fallen weg, Knöpfe
34 px hoch, auf Unterseiten ist das Logo ausgeblendet. Screenshots `menue-b-nachher-390x844*.png`, `…844x390*.png`.

## Abweichungen vom Mock-up

1. **Plakette in normaler Schreibweise** („Kommando“ statt gesperrter Versalien): Vorgabe „keine gesperrten Versalien
   im Titelmenü“.
2. **Halteklammer 2×** statt 1,5×: Vorgabe „nur ganzzahlig vergrößern“. Sie wirkt dadurch etwas kräftiger.
3. **Logo 48 px** statt 46 px: Silkscreen liegt auf einem Achtel-Raster und ist nur bei Vielfachen von 8 pixelgenau.
4. **Glanz nur auf den Buchstaben** (zweite Hintergrundebene mit `background-clip: text`) statt eines Streifens über
   dem ganzen Logo-Rechteck mit `mix-blend-mode`; so hellt er das Bild dahinter nicht auf.
5. **Primärknopf mit `btn_brass.png`** (Vorgabe); im Mock-up war er nur durch die Schriftfarbe abgesetzt. Der
   Platzhalter ist noch blau.
6. **Tastenkürzel am Knopf** („1v1“, „F1“ bei Hover) weggelassen: Sie waren schon einmal entfernt worden
   (DESIGN.md, „Kein ↵/F1 mehr“), F1 steht im Tooltip.
7. **Version:** Das Spiel hat keine Versionsnummer („Version 66“ im Mock-up). Angezeigt wird der Fingerabdruck der
   Spielwerte (`gameVersion()`), derselbe, den die Lobby beim Versionsvergleich nutzt.
8. **Unterseiten und Hinweistext** kommen im Mock-up nicht vor; sie folgen dem Tafel-Aufbau (siehe oben).
9. **Knopftext** „Partien exportieren (N)“ statt „Gespeicherte Partien (N) herunterladen“ (passt in die Tafel, der
   Tooltip erklärt es weiter).

## Offen

1. **Entscheidung Skalierung im Fenster:** Die strenge Regel füllt den Bildschirm nur bei Vollbild in 16:9 (1920×1080
   bei 100, 125, 150 und 175 % Systemskalierung, 2560×1440 mit Rand). In einem maximierten Browserfenster ohne
   Vollbild bleibt viel Rand: `menue-b-nachher-1920x950.png` (Faktor 1, Bühne füllt ein Viertel) und
   `…1536x730-dpr1.25.png` (125 %, Ausnahme 2, Faktor 1). Möglichkeiten: (a) so lassen und Vollbild (F11) empfehlen;
   (b) wie im Mock-up unscharf füllen, sobald der ganzzahlige Schritt mehr als ein Viertel verschenkt; (c) die Bühne
   wächst im ganzzahligen Schritt bis an die Fensterränder (Logikgröße größer als 960×540, Tafel, Logo und Fußzeile
   bleiben an ihren Ecken, alles scharf, kein Rand; das Layout ist schon so verankert, `fitStage` müsste nur die
   Logikgröße statt des Rands ausgeben). Empfehlung: (c), vor Phase C entscheiden, weil die Plakate davon abhängen.
2. **Gamepad am Lautstärke-Regler:** Steuerkreuz links/rechts wandert in `gamepad.ts` wie hoch/runter weiter, stellt
   den Regler also nicht. War schon vorher so; `gamepad.ts` gehörte nicht zu diesem Auftrag.
3. **Startbild-Varianten:** Fest aktiv ist F. Die Hintergründe der Varianten B, D, E, G und `setTitleVariant` sind
   erhalten (jetzt auf der Bühne), TitleHero ist unberührt. Entfernt sind nur die Regeln der Varianten, die die alte
   Tafel und den alten Schriftzug umgebaut haben (`.ts-b .tp`, `.ts-g .tp-board`, `.ts-e .title-logo` …); sie hätten die
   neue Tafel zerlegt. Mit der neuen Tafel sind die anderen Varianten nicht durchgesehen. Der Umschalter
   (`.ts-switch`, Aktion `title-variant`) steht weiter im Code, im HTML gibt es ihn schon länger nicht mehr.
4. **Alte, schon vorher tote Regeln** stehen noch in `styles.css`: `.title-inner`, `.title-kicker`, `.title-actions`,
   `.title-play`, `.title-mp`, `.title-actions-small`, `.tp-foot`.
5. **Echtes Gamepad, Firefox, Safari** nicht geprüft (nur Edge/Chromium über Playwright, Gamepad simuliert).
6. **Bilanz-Zeile:** Markup und Logik sind umgestellt, im Screenshot-Lauf gab es aber keine gespeicherten Partien;
   die gefüllte Zeile ist nicht fotografiert.

## Geprüft

`npm run typecheck`, `npm run build`, `tests/stage.test.ts`. Playwright (Edge) am gebauten Spiel: 1280×720, 1920×1080,
2560×1440, 1280×720 bei dpr 2, 1440×900 bei dpr 2 (Faktor 1,5); Ruhe, Hover, gedrückt, Tastaturfokus, Regler-Fokus;
Optionen- und Einzelspieler-Seite; 390×844 und 844×390 mit Tippen; Ziele von Gegen die KI (Startkarte), Tutorial,
Test-Box, Grundlagen, Mehrspieler (Lobby), Übersicht; simuliertes Gamepad (runter, A, B); `prefers-reduced-motion`;
keine Konsolenfehler.
