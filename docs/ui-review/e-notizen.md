# Phase E: Pausemenü (Übergabe)

Stand 02.12.2026, Branch `feat/menue-fraktionswahl`. Dateien: `src/ui/pauseMenu.ts`, `src/pause.css`, Verdrahtung in
`src/ui/game.ts`. Vorher: `menue-e-vorher.png` (die alte Startkarte als Pausemenü), nachher: `menue-e-nachher*.png`.

## Aufbau

- Das Spielfeld bleibt sichtbar: 35 % hell und 2 px unscharf über `backdrop-filter`. Ohne `backdrop-filter` liegt ein
  deckendes Dunkel (72 %) darüber.
- Panel mittig, 300 Logikpixel breit, je nach Seite 240 bis 330 hoch, mit demselben ganzzahligen Faktor wie Titel
  und Übersicht (`fitStage`). Rahmen `frame_thin.png` (18 px, Slice 6) zweifach. Holo-Look der Schlussstein-Karten:
  Akzent `#7fe3ff`, feine Scanlinien, Lichtsaum oben.
- Einträge sind Textzeilen. Hover und Fokus zeigen einen Pfeil-Marker und eine helle Bahn; der Tastaturfokus hat
  zusätzlich eine Linie links. Einfahren in 200 ms von 94 % Größe; `prefers-reduced-motion` schaltet das ab.
- Öffnen: Esc (erst wenn kein Werkzeug, kein Untermenü und keine Auswahl mehr offen ist, wie `back()`), F10 und der
  Menüknopf. Schließen: Esc, F10, „Weiter“. ↑/↓ und Tab bleiben im Panel, Gamepad wie in den anderen Menüs.

## Einträge

| Eintrag | Was er tut |
|---|---|
| Weiter | schließt das Menü |
| Partie als Datei sichern | lädt die laufende Partie als Datei herunter (Startwert, Befehle, Lagebilder alle 30 s) |
| Optionen | Unterseite: Musik an/aus, Lautstärke; gegen die KI zusätzlich „Neu starten“ und „Andere Einstellungen …“ |
| Übersicht (F1) | öffnet die Übersicht über dem Menü |
| Aufgeben | Rückfrage, dann Niederlage mit Auswertung |
| Zum Hauptmenü | Rückfrage, dann Titel |

**Partie speichern:** Es gibt im Spiel kein Laden von Spielständen. Vorhanden war nur das Herunterladen einer Partie
als Datei (nach dem Rundenende) und die Ablage beendeter Partien im Browser. Der Eintrag heißt deshalb „Partie als
Datei sichern“ und lädt dieselbe Art Datei für die laufende Partie; der Tooltip sagt, dass es kein Spielstand zum
Weiterspielen ist.

## Wohin die Funktionen der alten Karte gewandert sind

| Alte Startkarte als Pausemenü | Jetzt |
|---|---|
| Weiterspielen (Esc) | Weiter |
| Neu starten (mit den Feldern der Karte) | Optionen → Neu starten (gleiche Einstellungen) oder „Andere Einstellungen …“ (Fraktionswahl, vorbelegt) |
| Karte, Fraktionen, Stationen, Gegner, Seite | Fraktionswahl |
| Runde aufgeben | Aufgeben: zählt wie bisher als Niederlage, zeigt jetzt aber die Auswertung statt der Vorschau |
| Zurück zum Startbildschirm | Zum Hauptmenü |
| Übersicht (F1) | Übersicht |
| Musik, Lautstärke | Optionen |
| Mehrspieler: Aufgeben | Aufgeben |

## Mehrspieler

Das Menü hält die Runde nicht an; die Überschrift ist dann „Menü“ mit dem Hinweis „Das Spiel läuft weiter“. Aufgeben
und Zum Hauptmenü stehen beiden Seiten immer offen. Nur der Host hat „Für beide pausieren“ bzw. „Pause aufheben“
(die Leertaste wirkt wie bisher). Beim Gast öffnet sich das Panel von selbst, solange der Host pausiert, mit dem
Hinweis „Der Host hat pausiert. Nur er kann fortsetzen.“, und schließt sich mit dem Ende der Pause wieder. Das alte
Pause-Banner am Spielfeldrand bleibt darunter bestehen.

## Tutorial, Test-Box, Replay

Dort gibt es kein „Aufgeben“ und kein „Neu starten“; im Replay auch kein Sichern.

## Offen

- Die Auswertung nach dem Aufgeben bietet kein Replay an, weil die Runde nicht in der Simulation endet.
- Die Karte der Auswertung (`#end-overlay`) hat noch den alten Karten-Look; sie war nicht Teil des Auftrags.
- Das alte Pause-Banner und das Panel zeigen bei einer Host-Pause dieselbe Auskunft doppelt.
