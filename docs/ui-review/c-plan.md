# Phase C: Fraktionswahl zwischen Titel und Partie (Plan, noch nicht gebaut)

Stand 02.12.2026, Branch `feat/menue-fraktionswahl`. Vorlage: `docs/ui-mockups/terrain-conquester-menue.html`
(Zustand `data-screen="faction"`). Grundlage ist die Bühne aus Phase B (`#title-stage`, `src/ui/stage.ts`).

## 1. Zustand `faction` in `game.ts`

Heute gibt es vier Wahrheitswerte (`titleOpen`, `menuOpen`, `lobbyOpen`, `hud.startOpen`) und die Seite der Tafel
(`titlePageId`). Die Fraktionswahl ist kein fünfter Wahrheitswert, sondern ein zweiter Zustand **derselben Bühne**:

- Neues Feld `titleScreen: 'start' | 'faction'`, gespiegelt als `data-screen` auf `#title-stage` (wie im Mock-up).
  `titleOpen` bleibt für beide wahr; damit gelten alle bestehenden Sperren weiter (Karten-Tasten, Gamepad-Bereich,
  Counter-Tafel, Sandbox-Leiste), ohne dass die bestehenden Abfragen angefasst werden.
- `openFaction(mode: 'ki' | 'host' | 'gast')` und `closeFaction()` setzen `data-screen`; der Übergang (Tafel fährt weg,
  Logo fliegt nach oben links, Plakate schieben sich darüber) ist reines CSS auf `data-screen`.
- Tasten in `onKey`, Zweig `titleOpen`: bei `faction` wählen ←/→ das Plakat, ↑/↓ wandern durch Karte, Gegner,
  Schwierigkeit und „Partie starten“, Enter bestätigt, Esc ruft `closeFaction()`. Der Gamepad-Bereich in
  `startMenuGamepad` liefert bei `faction` den Container der Fraktionswahl statt `.tp`.
- Neue Datei `src/ui/faction.ts` (Aufbau der Plakate, Texte, Auswahl-Zustand, liefert die Startoptionen im selben
  Format wie `hud.startOptions()`), dazu `src/faction.css` per `@import` (der Build setzt lokale Importe schon ein).
  `game.ts` bekommt nur die Verdrahtung. Die Plakate sollen die Sprite-Blätter nutzen, die schon im Bundle liegen (vor dem Bau prüfen, welche das sind).

## 2. Wohin jede heutige Startoption wandert

| Option heute (`#start-overlay`) | Ziel |
|---|---|
| Karte (`opt-map`, inkl. „Zufällige Karte“) | Fraktionswahl, Zeile „Karte“ mit ◀ ▶ und Beschreibung; „Zufall“ ist der erste Eintrag |
| Deine Fraktion (`opt-faction`) | die drei Plakate (Klick oder ←/→ + Enter) |
| Fraktion der KI (`opt-enemy-faction`) | Fraktionswahl, Zeile „Gegner“: Zufall, Technoclan, Myriaden, Terra-Former. „Zufall“ ist neu und wird Vorgabe |
| Gegner-Stufe (`opt-level`: Normal, Paulslike) | Fraktionswahl, Zeile „Schwierigkeit“ mit Erklärzeile |
| Deine Seite (`opt-side`) | Fraktionswahl, kleine Zeile „Seite: Links / Rechts“ unter der Schwierigkeit (im Mock-up nicht enthalten) |
| Stationen (`opt-stations`, hängt von der Karte ab) | Fraktionswahl, eingeklappt hinter „Mehr Einstellungen“; Vorgabe „Zufall“ wie heute |
| Verlängerung (`opt-overtime`, heute schon `hidden`) | bleibt versteckt und auf „aus“; der Wert wird weiter durchgereicht. Im Mehrspieler bleibt „Spielbeschleuniger“ sichtbar (dort ist er es heute auch) |
| Seed | gibt es als Einstellung nicht (`randomSeed()` beim Start); nichts zu verschieben |
| Musik, Lautstärke, Übersicht im Start-Overlay | Optionen-Seite der Tafel bzw. Menüpunkt „Übersicht“ (schon vorhanden) |

Tutorial und Test-Box werden Textzeilen unten links in der Fraktionswahl („Tutorial spielen“, „Test-Box öffnen“),
Grundlagen bleibt über „Übersicht“ erreichbar (Reiter Grundlagen). Die Tafel-Seite `single` entfällt dann.

## 3. Start-Overlay und Pausemenü

`#start-overlay` hat heute drei Rollen: Startkarte vor der Runde, Pausemenü (F10, mit „Neu starten“ und allen
Feldern) und Menü während einer Mehrspieler-Runde. In Phase C fällt nur die erste Rolle weg:

- „Einzelspieler“ ruft `openFaction('ki')` statt `titlePage('single')`. „Partie starten“ ruft `startMatch(...)` mit den
  Optionen aus `faction.ts` und danach `closeTitle()`.
- `startDemo()` zeigt die Startkarte nicht mehr (`hud.showStart(MAPS)` entfällt dort und an den drei Stellen, die sie
  „hinter dem Titel bereitlegen“). Die Vorschau läuft weiter hinter dem Titel.
- Pause (F10) und Mehrspieler-Menü bleiben bis Phase E unverändert auf `#start-overlay`. Damit „Neu starten“ dort
  weiter funktioniert, bleiben `hud.showStart`/`hud.startOptions` und die Felder bestehen. „Runde aufgeben“ und Rundenende
  führen zum Titel (`leaveToTitle()`), nicht mehr zur Startkarte.

## 4. Mehrspieler auf demselben Bildschirm

`src/net` und das Protokoll bleiben unberührt; `LobbySettings` (Karte, Spielbeschleuniger, Seite, Fraktionen) passt
schon zu den Zeilen der Fraktionswahl. Schrittweise:

1. C1: Mehrspieler öffnet wie heute `#mp-overlay` (Raum erstellen / beitreten). Keine Änderung.
2. C2: Sobald ein Raum steht, zeigt die Fraktionswahl im Modus `host`/`gast` dieselben Plakate. Oben eine
   **Raumcode-Zeile** (Code, „Link kopieren“, Verbindungsstatus, Ping). Die Zeile „Gegner“ zeigt statt der KI den
   Mitspieler („wählt noch …“ bzw. seine Fraktion), „Schwierigkeit“ entfällt, „Spielbeschleuniger“ kommt dazu.
   Der Host stellt Karte und Seite ein, der Gast sieht sie nur. „Partie starten“ ist beim Gast durch „Warte auf den
   Host“ ersetzt. Eingaben laufen über die bestehenden `data-mp`-Handler (`bindLobbyInputs`), `renderLobby` wird durch
   ein Aktualisieren der Fraktionswahl ersetzt. `lobbyOpen` bleibt als Zustand bestehen.

## 5. Reihenfolge, Dateien, Umfang

1. `faction.ts` + `faction.css`: Plakate, Text links, Einstellungen rechts, statisch im Zustand `faction` (ca. 350
   Zeilen TS, 200 Zeilen CSS). Prüfung: Screenshot gegen `m4`–`m6`.
2. Übergang Titel ↔ Fraktionswahl, Logo-Flug, Tastatur und Gamepad (`game.ts`, `styles.css`, ca. 120 Zeilen).
3. Start gegen die KI verdrahten, Startkarte aus dem Startablauf nehmen, Tutorial/Test-Box als Textzeilen,
   Tafel-Seite `single` entfernen (`game.ts`, `index.html`, `hud.ts` minimal). `npm test` vollständig.
4. Kleine Bildschirme (Plakate hochkant untereinander bzw. als Reiter). Screenshots 390×844 und 844×390.
5. C2 Mehrspieler (eigener Auftrag, etwa so groß wie Schritte 1–3 zusammen).

Dateien: `src/ui/faction.ts` (neu), `src/faction.css` (neu), `src/ui/game.ts`, `index.html`, `src/styles.css`
(Menü-Teil), `src/ui/hud.ts` (nur Startablauf), in C2 zusätzlich `src/ui/lobby.ts`. Nicht: `src/sim`, `src/net`.

## 6. Risiken

- **Feste Bühne und Rand:** Die Plakate sind für 960×540 gezeichnet. In einem maximierten Browserfenster ohne
  Vollbild (z. B. 1920×950) rastet die Bühne auf Faktor 1 und füllt nur ein Viertel der Fläche (siehe
  `b-notizen.md`, offene Entscheidung 1). Das wiegt in der Fraktionswahl schwerer als im Titel.
- **Terra-Former:** Einheiten-Sprites fehlen im Repo, das Plakat zeigt vorerst HQ und Fabriken (wie im Mock-up).
- **Tests und Skripte**, die über die Startkarte eine Runde starten (Playwright-Skripte im Scratchpad, ggf.
  `auswertung/`), brauchen den neuen Weg. Die Simulation ist nicht betroffen.
- **Einladungslink** (`?raum=CODE`) überspringt heute den Titel und öffnet die Lobby; das muss in C2 direkt in der
  Fraktionswahl landen.
- **Stationen** hängen von der Karte ab (`fillStations`); bei „Zufällige Karte“ gibt es nur „Zufall“. Die Logik muss
  aus `hud.ts` mitgenommen, nicht neu erfunden werden.
- **Größe:** Bilder, die noch nicht im Bundle liegen (z. B. die Berge aus dem Mock-up), vergrößern die Einzeldatei.

## 7. Offene Entscheidungen

1. **Tutorial, Test-Box, Grundlagen:** Empfehlung wie vorgeschlagen: Tutorial und Test-Box als Textzeilen in der
   Fraktionswahl, Grundlagen nur über „Übersicht“.
2. **Fraktion der KI „Zufall“ als Vorgabe?** Empfehlung: ja (Mock-up); heute ist es die zuletzt gewählte Fraktion.
3. **Seite links/rechts:** Empfehlung: als kleine Zeile behalten. Alternative: streichen und immer links spielen.
4. **Stationen:** Empfehlung: hinter „Mehr Einstellungen“ einklappen, Vorgabe Zufall. Alternative: in die Optionen.
5. **Mehrspieler:** Empfehlung: in zwei Schritten (C1 unverändert über die Lobby-Karte, C2 gemeinsame Fraktionswahl
   mit Raumcode-Zeile als eigener Auftrag).
6. **Ende einer Runde / „Runde aufgeben“:** Empfehlung: zurück zum Titel statt zur alten Startkarte.
7. **Enter im Titel ohne Fokus:** Empfehlung: öffnet weiter „Einzelspieler“, also die Fraktionswahl; dort startet
   Enter erst, wenn eine Fraktion gewählt ist.
