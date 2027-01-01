# Vorschlag B2: Schlusssteine der Myriaden

Nur Vorschlag, kein Spielcode. Gelesen auf `feat/ausbau-umbau`. Zahlen mit „(Messung)" stammen aus neun eigenen KI-Partien (Normal), zusammen 55 min nach 10:00, fast alles davon aus vier Partien. Das reicht für Größenordnungen, nicht für Feinwerte.

## 1. Kurz
- **Katapult:** Jeder Wurf bringt zwei Verspotter, im normalen Nachladetakt. „Wie heute" geht nicht: Der heutige Stein **senkt** den Nachschub.
- **Drohnen:** Brechstange aus marschierenden Verbänden, eine je Lane, höchstens alle 30 s. Sie springt auf das nächste lohnende Ziel. „Trifft Gebäude voll" allein bliebe wirkungslos, weil sie heute fast nie neben einem Gebäude landet.
- **Sprengetopp:** lohnende Gruppe in Reichweite → volle Explosion in der Fläche. Sonst wird er zur sichtbaren Mine.
- **Hund:** Lebt einer auf der Lane, kämpfen dort alle in Todeswut (Feuer ×1,5, Tempo ×1,3). Die Lebensuhr läuft dadurch nicht schneller.
- **Myr-Kanone:** ein Paket aus drei Drohnen-Verbänden je Lane alle 30 s, egal wie viele Kanonen dort stehen.
- **Battlesphäre:** Regel bleibt, die Hälften werden mit 70 % Größe gezeichnet.
- Zwei Regeln teilen sich alle: **lohnend** heißt zwei Verbände, ein Schwerer oder (nur Brechstange) ein Gebäude. **Je Lane** heißt höchstens ein Ereignis alle 30 s.
- **Zu entscheiden:** sieben Punkte in Abschnitt 6. Die wichtigsten sind Sprung in die Basiszone, Ablauf des Sprengetopps und Umgang mit alten Minen.
- **Warnung zur Messung:** In der laufenden Nullmessung verlieren Myriaden gegen Technoclan bisher 5 : 54 (10 offen; Zwischenstand beim Schreiben). In dieser Paarung ist ein einzelner Stein nicht messbar, siehe Abschnitt 4.

## 2. Wann ist welcher Stein zu haben?
Das Tor öffnet um 10:00 (bei gehaltener Mitte ab 9:00), danach alle 2 min. Alle sechs hat man frühestens gegen 20:00. Wählbar ist jede Karte, auch ohne passende Fabrik.

| Stein | Fabrik | um 10:00 |
|---|---|---|
| Drohnen | Myr-Brut I | immer |
| Sprengetopp | Myr-Brut II | nach einer Stufe (70 E) |
| Hund | Myr-Brut III, einer je Gelege | nach zwei Stufen (180 E), oft noch keiner auf dem Feld |
| Myr-Kanone | Werkstatt I | meist |
| Katapult | Werkstatt II | nach einer Stufe |
| Battlesphäre | Schmelze I | meist |

(`src/data/factions.ts:408-416`)

## 3. Die sechs Steine

### 3.1 Katapult – „Doppelwurf"
**Kartentext:** Jeder Wurf schleudert zwei Verspotter statt einem.

**Heute:** Mit Stein fasst das Katapult nur noch 2 Ladungen, die zusammen alle 60 s kommen (`myr.ts:128-136`). Ohne Stein sind es 4 Ladungen und eine neue alle 18 s. Das sind 3,3 Verspotter je Minute ohne Stein gegen 2 mit Stein, plus höchstens 2 durch Bluff. Der zweite Wurf braucht ein sichtbares Ziel mit 4 Kacheln Abstand (`keystone.ts:241-261`), sonst fällt er aus.

**Neue Regel:** Ein Wurf kostet eine Ladung und wirft zwei Verspotter. Der zweite geht auf das nächste andere Ziel in Wurfweite. Gibt es keins, landet er 1,5 Kacheln neben dem ersten. Vorrat und Nachladen bleiben wie ohne Stein (4, alle 18 s). Die Wurfweite schließt den Kniff „Weitwurf" ein; heute ignoriert der zweite Wurf ihn.

**Stärke:** höchstens 6,7 statt 3,3 je Minute und Katapult. In der Messung waren es 1,3–2,1 je Minute, also ein Drittel bis die Hälfte des Möglichen. Mit der neuen Regel erwarte ich etwa 3. Ein Verspotter lebte 13–31 s. Bei sechs Katapulten stünden damit 4–9 Verspotter auf dem Feld statt 2–6. Das ist viel, aber noch lesbar.

**Ist das überragend?** Ja, sofern Katapulte stehen: doppelte Ablenkung plus doppelter Aufprall (25 Schaden in 1,5 Kacheln).

**Darstellung:** Der zweite Verspotter startet 0,25 s später, damit man zwei Bögen sieht. Flugbild und Landestaub gibt es (`renderer3d.ts:2404-2440`). Keine Generierung.

**Entfällt:** 60-s-Ladung, 4-Kachel-Bedingung, Bluff samt Uhr (`keystone.ts:185-198`), `dwMax/dwRegen/dwMinDist/bluffCooldown` (`rules.ts:518`).
**Falsch eingestellt, wenn:** im Mittel mehr als 10 Verspotter leben. Dann Nachladen mit Stein auf 24 s.

### 3.2 Drohnen – „Brechstange"
**Kartentext:** Drohnen, die zusammen angreifen, verschmelzen zum Rammbock und springen mitten in den Gegner oder auf ein Gebäude.

**Warum sie heute so selten kommt:** Drei Verbände müssen 8 s völlig stillstehen und dann 6 s verschmelzen (`breaker.ts:50-72`, `rules.ts:525`). Auf dem Marsch geht das gar nicht, im Gefecht selten: In 45 min mit Stein begannen zehn Verschmelzungen, sieben wurden fertig. Erlaubt ist eine je Spieler. Sie verbraucht bis zu 24 Modelle, also drei volle Verbände.
**Warum sie heute nichts trifft:** Sie springt 4,5 Kacheln vor dem gegnerischen Drittel 5 Kacheln weit, landet also 0,5 Kacheln dahinter, egal was dort steht. In die Basiszone darf sie nicht (`breaker.ts:114-131`). Messung: in 45 min mit Stein **fünf Sprünge, zusammen 0 Schaden**.

**Neue Regel**
1. Auf Lanes mit Haltung „Front": Drei Drohnen-Verbände ohne Ziel in Reichweite, höchstens 3 Kacheln auseinander und zusammen mindestens 16 Modelle stark, verschmelzen im Laufen in 2 s.
2. Höchstens eine Brechstange je Lane. Die nächste beginnt frühestens 30 s nach Sprung oder Tod.
3. Tempo 1,4 statt 0,7. Sie bremst die Lane nicht mehr.
4. Sie springt, sobald im Umkreis von 5 Kacheln etwas Lohnendes liegt, und zwar auf die begehbare Kachel mit den meisten Treffern (ein Schwerer zählt 2, ein Gebäude 2, ein HQ 3).
5. Einschlag wie heute: je Modell 18 Schaden in 1,5 Kacheln, Gebäude **voll**. Danach kommen die Drohnen frei (mindestens 40 %).
6. Fällt sie vorher, kommen 40 % der Drohnen frei, ohne Explosion.

**Startwerte:** 24 × 18 = 432 Schaden. Das tötet jede gewöhnliche Einheit (Koloss 400, Frontbrecher 420), nicht aber Eliten und Helden, und nimmt einer Kaserne (1200) 36 %, dem HQ (4000) 11 %. Drei bis fünf Treffer fällen eine Fabrik. Der 30-s-Takt folgt der Messung: So oft standen genug Drohnen beisammen, dass 2,3 Brechstangen je Minute über alle Lanes entstanden wären, bei 60 s noch 1,3. Die Messung zählte auch kämpfende und wartende Drohnen, der echte Wert liegt also darunter. Material ist da: Eine Brut liefert alle 9,2 s einen Verband, drei Bruten also für sechs Brechstangen je Minute.

**Was der Gegner dagegen hat:** 600 Leben bei Widerstand 5 und Rüstung 5+, ohne eigenen Schuss. Konzentriertes Feuer hält sie auf, auseinandergezogene Truppen verlieren höchstens zwei Verbände. Der Landepunkt ist 1,2 s vorher zu sehen.

**Darstellung:** Verschmelzen: der vorhandene Ring (`renderer.ts:501-523`) wandert mit, 2 s. Sprung: die ungenutzte Angriffs-Zeile „leap" der Brechstange (17 Bilder, `sprites.ts:55`) statt des heutigen Standbilds. Landepunkt: pulsierender Ring am Boden, 1,2 s. Einschlag: `boom` in doppelter Größe plus Staub, 1,5 s. Gleichzeitig höchstens drei. Keine Generierung nötig.

**Prüffragen:** 2 ist erfüllt, weil nur vorhandene Drohnen verwandelt werden. 5 ist erfüllt, weil sie keine Waffe hat und nur Verbände ohne Ziel verschmelzen.
**Entfällt:** Stillstand, Anführen der Lane (`movement.ts:443-450`), eigene 90-s-Uhr, Explosion beim Tod, Verbot der Basiszone, Vorrang für Flächenwaffen (`targeting.ts:338`).
**Risiko:** zu stark gegen das HQ. Zeigt sich, wenn über 30 % des HQ-Schadens von der Brechstange kommt. Dann HQ-Anteil auf 0,5.

### 3.3 Sprengetopp – „Ganz oder gar nicht"
**Kartentext:** Lohnt es sich, sprengt er sich mit voller Wucht, sonst gräbt er sich als Mine ein.

**Heute:** Er wirft erst vier Ladungen (10 s), dann sprengt er sich mit 40 % Kraft an **einem** Ziel (`combat.ts:184-191`). Gegen einen Verband stirbt dabei genau ein Modell (`combat.ts:591-598`). Messung: Von 311 gefallenen Sprengetopps kam die Hälfte zur Explosion. Ein knappes Viertel (72) starb auf dem letzten Stück, nachdem alle Ladungen geworfen waren.

**Neue Regel**
1. Sieht er in 3,5 Kacheln eine lohnende Gruppe (zwei Verbände oder ein Schwerer in 2 Kacheln), rennt er sofort hinein, auch mit vollen Ladungen.
2. Explosion mit voller Kraft (540) gegen **jeden** Gegner in 2 Kacheln, auf die Modelle verteilt.
3. Ist nichts Lohnendes da, wirft er seine Ladungen wie heute. Nach der letzten gräbt er sich dort ein, wo er steht.
4. Mine: Betritt ein Gegner 1 Kachel Umkreis, blinkt sie 0,5 s und explodiert wie oben.
5. Gezielt beschießen können sie nur Flächenwaffen. Die entschärfen sie ohne Explosion (90 Leben).

**Herleitung der Schwelle:** Ein Sprengetopp kostet 16 s Brut und einen Platz. Zwei Verbände oder ein Schwerer (22–41 s Bauzeit) sind rund das Doppelte wert, ein einzelner Verband nur der Gegenwert. Im Radius 2 standen bei 64 von 156 Explosionen mindestens zwei Gegner, im Radius 1,5 nur bei 31. Deshalb Radius 2. Einzelne Schwere kommen hinzu; die habe ich nicht getrennt gezählt.
**Wirkung gerechnet:** Volle Kraft ergibt 375 gegen Infanterie und Leichte, 300 gegen Schwere. Das tötet alles außer Koloss, Frontbrecher, Battlesphäre, schweren Eliten und Helden.

**Fragen zu den Minen**
- *Wie viele?* Die KI baute 28 bis 163 Sprengetopps in Partien ab 22 min. Wird knapp die Hälfte zur Mine, wären das in der größten Partie grob 60, abzüglich der ausgelösten. Ein Spieler mit drei reinen Sprengetopp-Bruten baut 11 je Minute, also rund 45 Minen in zehn Minuten.
- *Einheitenlimit:* Ja, jede Mine zählt 1. So begrenzt sich die Zahl selbst, ohne Höchstzahl (Grenze 150, `rules.ts:535`).
- *Lebensuhr:* Nein, Sprengetopps haben keine.
- *Hinter der Front:* Liegt die eigene vorderste Einheit der Lane 8 Kacheln weiter vorn, gräbt er sich aus und rückt nach. So hilft der Stein beim Vorrücken (Prüffrage 3), und es bleiben keine vergessenen Minen.
- *Ausweichen:* Truppen weichen nicht von selbst aus, sonst wäre die Mine wertlos. Umlenken ist Sache des Spielers: andere Lane, Flächenwaffe voraus oder ein billiger Verband als Opfer. Technisch ginge Ausweichen nur mit Zusatzaufwand, denn die Lane-Wegfelder gelten für beide Spieler gemeinsam (`keys.ts:4-6`, `:14-16`).

| Fraktion | räumt mit | ab |
|---|---|---|
| Technoclan | Plasmawerfer, Batterie | Kaserne II, Hangar II |
| Terra-Former | Schlammwerfer; gerufen: Schlammschleuder, Lawinenrufer, Frontbrecher | Schlammgrube I |
| Myriaden | Kanone und Katapult mit Steinen | Werkstatt I |

Eine Mine kostet Plasmawerfer und Batterie je rund 5 s Feuer.

**Verlängern Minen die Partien?** Drei Läufe mit gleichen Startzahlen: ohne Stein, Stein ohne Mine (Regel 1 und 2), Stein komplett. Der Unterschied zwischen den letzten beiden ist die Wirkung der Mine. Grenze: Median mehr als 1,5 min länger oder mehr als 5 Prozentpunkte mehr Partien über 20 min. Dann bekommt die Mine eine Uhr von 90 s.

**Darstellung:** Eingraben 0,6 s, Mine liegt halb im Boden und blinkt langsam (alle 2 s), vor der Explosion schnell. Explosion `pboom_mag` groß, 2,4 s. Gleichzeitig: wenige Explosionen, bis zu einige Dutzend ruhige Minen, deshalb nur ein kleines Licht je Mine. Der Gegner sieht ihren Platz auch im Nebel, wie bei eingegrabenen Drohnen heute (`renderer.ts:600-620`); zum Beschießen braucht er Sicht. **PixelLab: 4–6 Generationen** (Eingraben, Mine mit Blinken; Ausgraben ist Eingraben rückwärts).
**Entfällt:** Nachzünder (`keystone.ts:199-218`), `afterShare/afterRadius`, mit Stein auch `kamikazeFactor`.

### 3.4 Hund – „Todeswut"
**Kartentext:** Lebt ein Hund auf einer Lane, kämpfen dort alle Myriaden in Todeswut.

**Todeswut heute:** Feuer ×1,5 und Tempo ×1,3, nur für Drohnen und erst ab 75 % ihrer Lebenszeit (`lifespan.ts:57-60`, `units.ts:430`). Da haben sie höchstens noch 37,5 % Leben. Sie altern dabei **nicht** schneller (`lifespan.ts:21-31`). Dauerhafte Todeswut macht also frische Drohnen mit vollem Leben wütend, ohne sie zu verbrauchen.

**Neue Regel:** Gilt für alle eigenen Einheiten der Lane, auch für Wurftakt (Kanone, Katapult) und Ladungstakt (Sprengetopp). Nachladen von Vorräten und das Paket der Kanone bleiben unverändert, sonst vervielfachen sich die Steine. Alte Drohnen bekommen nichts doppelt. Fällt der letzte Hund, hält die Wut 5 s an (wie heute das Rudel).

**Zu leicht erfüllt?** Nein. Man kann keinen einzelnen Hund verstecken, weil Einheiten nur der Haltung ihrer Lane folgen. Bleibt er hinten, bleibt die ganze Lane hinten.
**Zu leicht zu töten?** Er ist verwundbar (108 Leben), und das ist das Gegenspiel. Messung: Auf 25–45 % der genutzten Lanes lebte ein Hund.
**Tempo:** Alle Boni zusammen enden bei ×1,35 (`movement.ts:79`, `rules.ts:619`). Neben dem Hund (Marschaura +25 %) bringt Todeswut daher nur noch 8 % mehr Tempo. Der Stein lebt vom Feuer.

**Darstellung:** rot flackerndes Augenlicht, **eines je Verband**, dauerhaft, im Renderer gezeichnet nach Vorbild von `eliteFx.ts` (Bewegung „flicker"). Setzt die Wut ein, heult der Hund einmal: vorhandene Angriffs-Zeile (17 Bilder, `sprites.ts:49`) plus `heal_mag`-Welle, 2,2 s, höchstens eine je Lane. Keine Generierung.
**Entfällt:** Rudel ab drei Hunden, Gelege-Bonus (`keystone.ts:264-282`, `production.ts:68`), `packSpeed/packClutch`.
**Falsch eingestellt, wenn:** der Stein über dem Band liegt, obwohl Hunde selten leben. Dann Feuer ×1,35.

### 3.5 Myr-Kanone – „Luftpost"
**Kartentext:** Steht eine Kanone an der Front, fliegt regelmäßig ein Drohnen-Paket hinter die gegnerische Linie.

**Heute:** „Hochdruck" wirft 20 s lang jede Sekunde drei Drohnen, rund 60 Modelle für 6 bezahlte (`keystone.ts:307-323`). Die Landung prüft das Einheitenlimit nicht (`myr.ts:226-254`). Das verletzt Prüffrage 2. Auch ohne Stein wirft die Kanone viel: 36–150 Würfe bis 10:00 (Messung), und leer nimmt sie Drohnen aus der eigenen Linie (`myr.ts:171-178`).

**Neue Regel**
1. Je Lane alle 30 s ein Paket, sobald dort eine Kanone lebt und einen Gegner in 10 Kacheln sieht. Mehrere Kanonen werfen nicht mehr.
2. Inhalt: drei frische Drohnen-Verbände (24 Modelle), kostenlos. Ist das Einheitenlimit voll, fliegt keins.
3. Ziel: der hinterste sichtbare Gegner der Lane, der nicht schwer ist, sonst 3 Kacheln hinter dem vordersten. Sind nur Gebäude in Sicht, landet es neben dem nächsten.
4. Landung auf der nächsten begehbaren Kachel im Umkreis von 3 (`nearestPassable`, `myr.ts:273`). Wälle, Gebäude und Schluchten scheiden damit aus, Ödland ist erlaubt (`movement.ts:29` in `src/data`). Gibt es keine, wartet das Paket. Alles ohne Zufall.
5. Es öffnet sich nach 1,5 s, dann greifen die Drohnen an.
6. Kleine Würfe entfallen mit Stein. Die Kanone schießt Steine und zieht keine eigenen Drohnen mehr ein.

**Startwerte:** drei Verbände je 30 s sind 0,9 Bruten je Lane geschenkt (eine Brut: ein Verband je 9,2 s). Ein großes Paket ist ruhiger als viele kleine. Leben die Drohnen dort etwa 20–25 s (geschätzt), stehen zusätzlich rund 2 Verbände je Lane auf dem Feld, höchstens 9.

**Darstellung:** Kapsel fliegt 1,5 s im Bogen, schlägt mit Staub ein, klappt auf (0,8 s), Drohnen schwärmen aus. Landepunkt blinkt ab Abschuss. Höchstens drei Pakete gleichzeitig. **PixelLab: 3–5 Generationen** (Kapsel, Aufklappen).
**Entfällt:** Hochdruck (`keystone.ts:307-328`, `combat.ts:88-89`, `pressure*`).
**Falsch eingestellt, wenn:** über 25 % des eigenen Schadens aus Paketen kommt. Dann zwei Verbände.

### 3.6 Battlesphäre – „Teilung"
**Kartentext:** Bei halbem Leben zerfällt sie in zwei kleinere Sphären, die weiterkämpfen.

**Regel wie heute** (`keystone.ts:285-304`): bei 50 % Leben zwei Hälften mit je 40 % (384 → 2 × 154), volle Waffe, je 8 Drohnen beim Tod, einmal je Leben. Ein Schlag von über 50 % direkt auf 0 teilt nicht; dann kommen wie immer 16 Drohnen.
**Eine Bremse weg:** der halbierte Masse-Bonus der Hälften (`combat.ts:121`).
**Stärke:** 30 % mehr Leben und zeitweise doppeltes Feuer, zusammen rund 1,7-fache Kampfleistung je Sphäre.

**Darstellung:** Faktor 0,7 für `e.ks?.half` in `renderer3d.ts:1634` und `:1936` (dort wird Abstand gerechnet), klassisch in `drawUnit` (`renderer.ts:1287`). Teilung: `pboom_mag` klein, die Hälften gleiten 0,5 s auseinander. Selten mehr als zwei gleichzeitig. Keine Generierung.
**Falsch eingestellt, wenn:** der Stein unter dem Band liegt. Dann Hälften mit je 50 % Leben (rund 2,0-fach).

## 4. Stärkevergleich und Messband
Gemeinsames Maß: **Versorgungspunkte je Minute und Lane**, die der Stein zusätzlich ausschaltet oder einbringt. Zum Vergleich: Technoclan schickt rund 3,6 Verbände je Minute und Lane, Terra-Former rund 7 (Nullmessung bisher). Alles **Schätzung**, mit etwa ±50 %.

| Stein | Punkte | Annahme |
|---|---|---|
| Drohnen | 1,6 (+ Gebäude) | 0,8 Sprünge, je 2 Verbände |
| Myr-Kanone | 1,8 | 3 Punkte, 60 % der Zeit Feindkontakt |
| Hund | 0,6–1,8 | +50 % Abschüsse, 25–80 % der Zeit ein Hund |
| Katapult | 1,5 | sechs Katapulte auf drei Lanes |
| Battlesphäre | 1,2 | etwa 2,5 Schmelzen |
| Sprengetopp | 1,7 bis 3 | KI-Mischung bis eine reine Brut je Lane |

**Band:** Im Spiegel Myriaden gegen Myriaden, eine Seite ab 10:00 mit genau einem Stein, soll diese Seite **60–70 %** gewinnen. Unter 58 % nachbessern, über 72 % bremsen. Bei 100 Partien je Stein liegt der Zufallsfehler bei rund 5 Punkten.
**Warum Spiegel:** Gegen Technoclan enden Partien im Median nach 13,8 min und fast immer mit Niederlage, der Stein wirkt dort kaum. Gegen Terra-Former steht es 22 : 7 für Myriaden. Beide Paarungen danach nur zur Kontrolle, dazu Median der Rundenlänge (Ziel 13–20 min).

## 5. Abweichungen von der Vorgabe
1. **Katapult nicht „wie heute":** Der Name bleibt, die Zahlen kehren sich sonst gegen den Spieler.
2. **Brechstange:** zusätzlich neues Sprungziel und Sprung in die Basiszone. Ohne beides trifft sie keine Gebäude.
3. **Sprengetopp:** Mine gräbt sich aus, wenn die Front weiterzieht. Nicht verlangt, löst aber Prüffrage 3.
4. **Mine und Flächenschaden:** „Fläche räumt sie" genügt nicht, weil Fläche nur rund um ein Ziel entsteht (`combat.ts:747-761`). Flächenwaffen müssen Minen als Ziel wählen dürfen.
5. **Myr-Kanone:** kleine Würfe entfallen mit Stein. Sonst dünnt sie die Linie weiter aus.

## 6. Entscheidungen für den Nutzer
1. **Darf die Brechstange in die Basis springen und das HQ treffen?** A: ja, voll *(Empfehlung: sie soll Partien beenden)*. B: ja, HQ halb. C: nein, nur Vorfeld.
2. **Sprengetopp bei lohnender Gruppe:** A: rennt sofort *(Empfehlung: sonst steht er 10 s im Feuer, bevor er zündet)*. B: wirft erst alle Ladungen.
3. **Minen hinter der Front:** A: graben sich aus und rücken nach *(Empfehlung)*. B: bleiben liegen. C: verfallen nach 90 s.
4. **Takt je Lane für Brechstange und Paket:** A: 30 s *(Empfehlung)*. B: 45 s, ruhiger. C: 20 s, druckvoller.
5. **Aussehen der Todeswut:** A: rotes Augenflackern je Verband *(Empfehlung)*. B: roter Dunst am Boden der Lane. C: beides, nur nah herangezoomt.
6. **Paket der Kanone:** A: Kapsel, die aufklappt *(Empfehlung, 3–5 Generationen)*. B: Drohnen-Knäuel aus vorhandenen Bildern, ohne Generierung.
7. **Namen:** „Ganz oder gar nicht", „Todeswut" und „Luftpost" sind Arbeitstitel. Gut so oder eigene?

Kein Punkt ändert Grundwerte von Einheiten; alles hängt am Stein.

## 7. Bauplan
**Neue Zustände:** `EntityKind 'mine'` (wie `'wall'` eine eigene Art, damit die vielen `kind === 'unit'`-Prüfungen sie nicht erfassen); je Spieler und Lane `rage` (ersetzt `pack`), `nextBreaker`, `nextParcel`. Keine neuen Zufallszüge. Minen stehen in `world.entities` und sind damit in der Prüfsumme (`hash.ts:55-66`). Die Lane-Uhren wie bisher `pack` nicht; ich empfehle, sie aufzunehmen.

1. **Daten:** `rules.ts` (`keystone`, `breaker`), `keystones.ts` (Texte, Kurztexte), `lexikonView.ts:267`.
2. **Gemeinsamer Helfer** „lohnendes Ziel": beste Kachel im Umkreis. Genutzt von Brechstange und Sprengetopp, taugt auch für den Orbitalschlag des Hover Scout.
3. **Battlesphäre und Katapult:** `combat.ts:121`, `myr.ts` (`regenerate`, `tryLaunch`), `keystone.ts` (`secondThrow`, `keystoneDeath`). Klein.
4. **Hund:** `updatePack` → `updateRage`; `combat.ts:82-92` und `:207`, `movement.ts:63` und `:78`, `production.ts:68`. Klein.
5. **Kanone:** `tryPressure` → `sendParcel` je Lane, `landFlights` mit Limit. Mittel.
6. **Brechstange:** `tryFuse`, `checkLeap`, `leapTarget`, `breakerDeath`, `movement.ts:427-475`. Mittel.
7. **Sprengetopp und Mine:** `combat.ts:78-92` und `:184-191`, `targeting.ts` (`PRIORITY`, `canAttack`), `splashHits`, `landCharge`, `burst`, `unitCount`. Der größte Teil.
8. **Darstellung:** `renderer3d.ts`, `renderer.ts`, `pfx.ts`, Töne in `sfx.ts`, Meldungen `game.ts:678`.
9. **KI:** siehe unten.

**KI-Wahl:** der Stein mit den meisten Punkten. Katapult und Sphäre: 1 je lebender Einheit. Drohnen: 1 je drei Verbände. Sprengetopp: 0,7 je Stück. Hund und Kanone: 3 je Lane, auf der einer lebt. Gleichstand: Reihenfolge der Daten. Heute steht das Katapult immer vorn (`simpleAi.ts:1457-1459`).
**KI sonst:** `decideBreaker` und `breakerLane` entfallen; die KI hält keine Lane mehr zum Sammeln fest. `decideBreakerDefense` entfällt, weil die Schlucht am Drittel gegen das neue Sprungziel nichts bringt. Gesehene Minen zählen je Lane als halber Gegner in `seenByRoute`, so meidet die KI verminte Lanes. Gegen Pakete braucht sie nichts Neues.

**Tests**
- Neu: zwei Verspotter bei einem und bei zwei Zielen; Brechstange entsteht im Marsch, eine je Lane, trifft Gebäude; Explosion bei zwei Verbänden, Mine bei einem; Mine nur durch Fläche, zählt aufs Limit, gräbt sich aus; Todeswut für alle auf der Lane, Lebensuhr unverändert; ein Paket je Lane, keins bei vollem Limit; gleiche Prüfsumme bei Wiederholung.
- Ändern: `schlusssteine.test.ts:95` (Rudel), `kiSchlussstein.test.ts:33` (Katapult zuerst), `brechstange.test.ts:32`, `:48`, `:59`, `:72`, `:104`.
- Löschen: `brechstange.test.ts:121` (Uhr) und `:131` (führt Lane an).

**Grobaufwand:** sechs Bauschritte, Mine und Brechstange zusammen etwa die Hälfte. PixelLab insgesamt 7–11 Generationen.

## 8. Überschneidungen
- **Kniffe:** Der Drohnen-Kniff darf nicht „frühere Todeswut" heißen, das nimmt ihm dieser Stein. Frei ist „altert langsamer". „Anlauf" passt zum Sprint des Sprengetopps. „Säuregeschoss" wirkt mit Stein nur noch über Steine, und das Säurefeld wird heute in keiner Grafik gezeichnet.
- **Andere Fraktionen:** Orbitalschlag, Sperrfeuer-Ersatz und Geröll-Erschütterung sollten Minen räumen. Überfährt der Koloss eine Mine, geht sie hoch. Gegen den Energieschild des Technogunners wirken Explosion (Fläche) und Paket (Rücken).
- **Lane-Bonus:** Er gehört den Terra-Formern. „Schnee" und „Matsch" bremsen und schwächen auch wütende Myriaden, das ist ein gewolltes Gegenspiel.
