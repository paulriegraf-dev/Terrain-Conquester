# Vorschlag B1: Schlusssteine des Technoclans

Nur Vorschlag, kein Spielcode. Gelesen auf `feat/ausbau-umbau`. Zahlen mit „(Messung)" stammen aus acht eigenen KI-Partien (Normal), meist aus nur zwei davon: Felsenpass gegen Myriaden und gegen Terra-Former. Das reicht für Größenordnungen, nicht für Feinwerte. „(alte Nullmessung)" sind die 480 Partien in `auswertung/nullmessung`.

## 1. Kurz
- **Alle sieben Vorgaben sind baubar.** Fünf übernehme ich so, wie sie dastehen. Beim Nano-Heiler und bei der Batterie schlage ich einen Zusatz vor.
- **Nano-Heiler:** In keiner Probe stand ein Heiler auf dem Feld. Der Stein wäre heute wertlos, egal wie stark er ist. Vorschlag: Mit dem Stein schickt jede Kaserne selbst einen Heiler mit.
- **Batterie:** Nur der Grundwert verdoppelt sich (7,5 → 15), Bausteine und Elite kommen wie bisher dazu. Würde alles verdoppelt, schösse eine Elite auf den kleinen Karten aus der eigenen Hälfte aufs HQ.
- **Technogunner:** Die Sorge vor der unbesiegbaren Front ist unbegründet. Der Schild hält gegen Myriaden nur etwa ein Fünftel des Schadens ab. Er ist eher zu schwach.
- **Koloss:** Infanterie hält ihn nicht mehr auf. Er rollt weiter, wie es die Haltung der Lane vorgibt, und Überrollte verlieren ihr halbes Leben.
- **Messband:** Die Seite mit dem Stein soll im Spiegel Technoclan gegen Technoclan **60–70 %** gewinnen, wie im Myriaden-Vorschlag.
- **Warum man die Steine heute nicht spürt:** Die Standardgrafik (HD-2D) zeichnet für keinen Technoclan-Stein einen eigenen Effekt (Abschnitt 2).
- **Zu entscheiden:** neun Punkte in Abschnitt 7. Am wichtigsten sind 1 (Heiler), 2 (Orbitalschlag) und 3 (Koloss).

## 2. Ausgangslage
**Wählbar sind ab 10:00 alle sieben Karten, auch ohne passende Einheit.** `checkKeystone` prüft keine Fabrik (`keystone.ts:458-471`).

| Stein | Fabrik (`factions.ts:360-362`) | Ausbau bis dahin | lebende Verbände je Partie, Mittel (Messung) |
|---|---|---|---|
| Scharfschütze | Kaserne I | – | 3–7 |
| Hover Scout | Hangar I | – | 0–8 |
| Technogunner | Schwerwerk I | – | 0–6 |
| Plasmawerfer | Kaserne II | 90 E | 0–9 |
| Batterie | Hangar II | 90 E | 0–3 |
| Koloss | Schwerwerk II | 90 E | 0–3, meist 0 |
| Nano-Heiler | Kaserne III, jeder 3. Verband | 210 E | **0** |

Der Technoclan wählt im Mittel 4,2 Steine je Partie, die 10:00 erreicht. Nach dem ersten bleiben im Median 7 Minuten (alte Nullmessung).

**Was man heute nicht sieht**
- Das Ereignis `barrage` (Vorwarnung des Sperrfeuers) wird gesendet (`tricks.ts:451`), aber von keinem Renderer gezeichnet. Brennender Boden (`groundFields`) auch nicht.
- Der Strahl beim Wiederaufbau (`link`, `tricks.ts:382`) und das Stein-Symbol über dem Verband gibt es nur in der klassischen Grafik (`renderer.ts:1559`, `:1294`). Standard ist HD-2D (`graphics.ts:13`).

**Gemeinsame Größe für die Stärke: Gegner-Leben je Minute.** Gezählt wird, was der Stein zusätzlich an gegnerischem Leben nimmt. Gerettetes eigenes Leben rechne ich mit dem Verhältnis von ausgeteiltem zu erlittenem Schaden um: 2,0 gegen Myriaden, 2,9 gegen Terra-Former (Messung). Zum Vergleich: Der ganze Technoclan teilt ab 9:00 rund 3300 je Minute aus. 900 je Minute sind etwa 7 Verbände oder 2,3 je Minute und Lane und damit ungefähr das Maß aus dem Myriaden-Vorschlag.

| Stein | Gegner-Leben/min | Grundlage |
|---|---|---|
| Hover Scout | 850–940 | Messung der Gruppen, 30 % Abzug für Fehlschläge |
| Scharfschütze | 540–960 | Messung mit 3 Verbänden |
| Batterie | 500–800 | Messung aus nur einer Partie, 1,4 Batterien |
| Nano-Heiler | 500 je Lane mit Heiler, heute 0 | Messung der Verluste, Heiler gedacht |
| Plasmawerfer | 200 (Myriaden) bis 1040 (Terra-Former) | Messung mit 4–5 Verbänden |
| Technogunner | 280 (Myriaden) bis 650 (Terra-Former) | Messung mit 3 Verbänden |
| Koloss | 300–600 | **Schätzung**, in den meisten Proben stand keiner |

## 3. Die sieben Steine
### 3.1 Scharfschütze – „Schienenschuss"
**Kartentext:** Jeder Schuss durchschlägt alles in seiner Linie, auch Wälle.

**Regel**
1. Die Linie beginnt beim Schützen, geht durch das Ziel und ist 9 Kacheln lang (oder so lang wie die Reichweite, wenn die größer ist). Getroffen wird, wer höchstens 0,3 Kacheln plus seinen Radius daneben steht.
2. Jeder gegnerische Verband darauf nimmt **vollen** Schaden, ohne Abfall.
3. Wälle werden durchschossen, aber nicht beschädigt. Wälle brechen bleibt Sache des Kolosses und der Artillerie.
4. Das Ziel selbst muss weiter sichtbar sein. Gebäude treffen die Schüsse nur als Ziel, nicht im Vorbeiflug.

- **Herleitung:** Bis zur heutigen Reichweite (4,5) liegen im Mittel nur 1,2 Gegner auf der Linie, der Stein brächte also +20 %. Bei 9 Kacheln sind es 1,7 (Myriaden) bis 2,1 (Terra-Former), also +70 bis +110 %. 12 Kacheln bringen kaum mehr (Messung). Deshalb endet die Linie nicht an der Reichweite.
- **„Jeder Schuss" trotz Prüffrage 1?** Ja. Es ist eine Dauereigenschaft der Waffe, es entsteht nichts Neues auf dem Feld. Gezeichnet wird ein Strahl je Salve.
- **Rechenlast:** ein Durchlauf über alle Einheiten je Einschlag. Bei zehn Verbänden sind das rund 13 je Sekunde; die Zielsuche läuft dagegen in jedem Tick.
- **Darstellung:** dünner cyanfarbener Strahl bis zum Linienende, verblasst in 0,25 s (Strahl-Geometrie gibt es in `spawnShot`, `renderer3d.ts:2192`), kleine Funken an jedem Getroffenen. Gleichzeitig meist ein bis drei Strahlen. Keine Generierung.
- **Entfällt:** `railShot` mit 8-s-Takt und Stillstand (`tricks.ts:408-438`, `:129`).
- **Falsch eingestellt, wenn:** im Lauf unter 1,5 Getroffene je Salve. Dann Breite auf 0,5.

### 3.2 Plasmawerfer – „Schmelzbrand"
**Kartentext:** Wen Plasma trifft, der brennt weiter, und selbst Schwere schmelzen weg.

**Regel**
1. Jeder getroffene Verband brennt 5 s, auch wer nur in der Fläche stand. Gebäude und HQ brennen nicht.
2. Brand **stapelt nicht**. Ein neuer Treffer setzt nur die 5 s zurück.
3. Schaden je Sekunde: 3 % des vollen Lebens, mindestens 4. Rüstung zählt nicht.
4. Löschen kann man ihn nicht. Wer 5 s keinen Treffer bekommt, hört auf zu brennen. Rückzug hilft also.

**Herleitung:** Ein Anteil am Leben trifft Große hart und lässt Kleine nicht doppelt sterben.

| Ziel | Leben | Plasma allein | mit Brand |
|---|---|---|---|
| Koloss | 400 | 143 s | 27 s |
| Battlesphäre | 384 | 137 s | 27 s |
| Frontbrecher | 420 | 150 s | 27 s |
| Myr-Drohnen | 72 | 5,1 s | 4,0 s |

Im Mittel brennen ein bis drei Gegner, in der Spitze elf (Messung).
- **Darstellung:** eine Flamme **je Verband**, nicht je Figur. Schleife von 0,8 s, bei Schweren größer, beim Erlöschen 0,4 s Ausblenden. PixelLab: 2–3 Generationen (kleine und große Flamme).
- **Entfällt:** Glutfeld (`verbund.ts:161`, `tricks.ts:243-247`, `combat.ts:172-176`). `groundFields` bleibt für das Säuregeschoss.
- **Risiko:** Fraktionsgefälle. Gegen Myriaden war Plasma nur 12 % der Zeit in Reichweite, gegen Terra-Former 36 %. Liegt der Stein gegen Myriaden unter dem Band, Mindestschaden auf 6.

### 3.3 Hover Scout – „Orbitalschlag"
**Kartentext:** Solange ein Scout auf einer Lane lebt, schlägt dort regelmäßig ein Orbitalschlag in die dichteste Gegnergruppe.

**Regel**
1. Je Lane eine Uhr, 20 s. Mehrere Scouts beschleunigen sie nicht. Der erste Schlag kommt 5 s nach der Wahl.
2. Ziel: Unter allen **sichtbaren** Gegnern der Lane gewinnt der, um den im Umkreis von 2 Kacheln die meisten Verbände stehen. Bei Gleichstand zählt das höhere Gesamtleben, dann die kleinere Kennnummer. Kein Zufall.
3. Vorwarnung 1 s am Boden. Der Punkt bewegt sich danach nicht mehr.
4. Schaden: 90 je Verband, ohne Rüstungswurf. Nur Truppen, keine Gebäude, keine Wälle, keine eigenen.
5. Ist niemand sichtbar, wartet der Schlag geladen. Stirbt der letzte Scout, hält die Uhr an. Ein schon angekündigter Schlag fällt trotzdem.

- **Herleitung:** Im Umkreis von 2 Kacheln standen 3,2–4,6 Verbände. 90 Schaden je Verband bringen dort 312–343, 60 bringen 170–266, 120 bringen 329–390 (Messung). Mehr als 90 verpufft also meist. Auch ein Sprengetopp (Tempo 2,1) kommt in 1 s kaum aus dem Kreis.
- **Gegenspiel:** auseinanderziehen oder die Scouts abschießen (105 Leben).
- **Darstellung:** Ring am Boden, der sich in 1 s zusammenzieht, dann Lichtsäule 0,3 s und `pboom_cyan` in doppelter Größe (2,4 s). Höchstens drei gleichzeitig. PixelLab: 2–4 Generationen (Lichtsäule).
- **Entfällt:** Peilsender (`tricks.ts:197-208`). `revealedTo` bleibt für die Witterung des Hundes.
- **Risiko:** Gegen Myriaden sterben in einer Gruppe im Schnitt 4,0 von 4,5 Verbänden. Steht dort die Siegquote über 75 %, Schaden auf 70.

### 3.4 Batterie – „Ferngeschütz"
**Kartentext:** Die Batterie schießt doppelt so weit.

**Regel:** Der Grundwert steigt von 7,5 auf 15. „Weitsicht" und Elite addieren sich unverändert (`network.ts:160-176`, `verbund.ts:173-176`). Mindestreichweite: keine, sie wäre Kleingedrucktes. Sicht: keine zusätzliche. Die Batterie sieht selbst 6 Kacheln, weiter nur mit anderen Truppen. Das macht den Scout zum Partner.

| Bausteine „Weitsicht" | heute / Elite | alles ×2 | **Vorschlag** |
|---|---|---|---|
| 1 (ihr eigener) | 7,5 / 9,5 | 15 / 19 | **15 / 17** |
| 2 | 8 / 10,5 | 16 / 21 | **15,5 / 18** |
| 4 | 8,5 / 12 | 17 / 24 | **16 / 19,5** |

**Ab wo trifft sie das gegnerische HQ?** Standort gemessen ab Kartenmitte; plus heißt jenseits der Mitte:

| Karten | Mitte bis HQ | heute 7,5 | 15 | 19,5 (Maximum) | 24 (alles ×2) |
|---|---|---|---|---|---|
| Felsenpass, Schluchttal, Steilküste, Schluchtenland | 20 | +12,5 | +5 | +0,5 | **−4** |
| Felsenpass groß, Schluchttal groß | 27 | +19,5 | +12 | +7,5 | +3 |

Mit dem Vorschlag muss sie also auf jeder Karte über die Mitte. Das ist wichtig: Drei Batterien brauchen ohne Ausrüstung nur 54 s für ein HQ (4000 Leben).
- **Bremse, die bleibt:** Einheiten in Reichweite gehen vor Bauwerken (`targeting.ts:278`). Wer noch Truppen im Feld hat, schützt damit sein HQ.
- **Herleitung:** Heute hat eine Batterie 36 % der Zeit einen sichtbaren Gegner in Reichweite, bei 15 Kacheln wären es 90 % (Messung, eine Partie).
- **Darstellung:** höherer Bogen, 0,6 s Flug, neu eine Rauchspur, die in 0,5 s verweht. Einschlag `boom` wie heute. Anzahl wie heute. Keine Generierung.
- **Entfällt:** Sperrfeuer (`tricks.ts:441-470`), Ereignis `barrage`.
- **Falle beim Bauen:** Die Waffe wird nur neu berechnet, wenn sich `sig` ändert (`verbund.ts:199`). Der Stein muss dort hinein, sonst wirkt er nie.
- **Falsch eingestellt, wenn:** über 30 % des HQ-Schadens von Batterien kommt. Dann Obergrenze 16.

### 3.5 Technogunner – „Energieschild"
**Kartentext:** Beschuss von vorn prallt ab; nur Fläche, Artillerie und Angriffe von hinten wirken.

**Was ist „vorn"?** Die Simulation kennt eine Blickrichtung: `mover.heading` zeigt zum Ziel, sonst in Laufrichtung (`movement.ts:119`, `:220`). Sie ist deterministisch, gilt im Code aber als „nur für die Darstellung" (`entity.ts:60`). Das muss sich ändern. Eine Flanke nach Winkel gibt es heute nicht; `flank.ts` meint nur das Überqueren einer Schlucht.

**Regel:** Gezielte Schüsse aus der vorderen Hälfte (90° nach jeder Seite) machen **keinen** Schaden. Waffen mit Fläche, Artillerie, Ladungen, Brand und Orbitalschlag wirken voll. Gegen eine Schienenschuss-Linie schützt der Schild den Gunner, hält die Linie aber nicht auf.

**Herleitung (Messung):**

| Gegner | gezielter Schaden auf Gunner je min | davon vorn 60° | vorn 90° |
|---|---|---|---|
| Myriaden | 139 von 706 erlitten | 135 | 139 |
| Terra-Former | 265 (dazu 261 aus Fläche) | 196 | 225 |

60° oder 90° macht wenig aus. 90° ist leichter zu lesen: vor ihm oder hinter ihm. Dass er auch die Truppe hinter sich deckt, habe ich geprüft: Das brächte nur 30–60 je Minute, lohnt also nicht.

**Hat jede Fraktion Antworten?** Ja, alle ab den ersten Fabriken. Um 8:00 standen in den Proben schon fünf Kanonen und sieben Sprengetopps beziehungsweise sechs Schlammwerfer.

| Fraktion | Fläche und Artillerie | ab | von hinten |
|---|---|---|---|
| Technoclan | Plasmawerfer, Batterie | Kaserne II, Hangar II (je 90 E) | Hover Scout |
| Myriaden | Myr-Kanone; Sprengetopp, Katapult | Werkstatt I; Brut II, Werkstatt II | geworfene Drohnen |
| Terra-Former | Schlammwerfer; gerufen Schlammschleuder, Lawinenrufer, Frontbrecher | Schlammgrube I | Steppenjäger |

Von vorn wirkungslos sind alle gezielten Waffen, zum Beispiel Scharfschütze, Koloss, Drohnen, Battlesphäre, Halmläufer und Steinwächter. Das ist gewollt.
- **Darstellung:** durchscheinende Halbkuppel vor dem Verband, dreht sich mit `heading` (nicht mit der Links-rechts-Blickrichtung der Figur), pulsiert ruhig in 2 s. Abgewehrte Schüsse blitzen 0,2 s auf und fliegen 0,3 s schräg weg, höchstens einer je Verband alle 0,3 s. Gleichzeitig drei bis sechs Kuppeln, zwei bis vier Abpraller. PixelLab: 1–2 Generationen (Wabentextur).
- **Entfällt:** Feldstellung (`tricks.ts:473-497`, Ablauf `:106-112`, `world.fieldWalls`).
- **Risiko:** zu schwach gegen Myriaden. Dann Ausbaustufe: Abgepralltes trifft den Schützen mit halber Kraft.

### 3.6 Koloss – „Walze"
**Kartentext:** Fährt durch Infanterie und Wälle; Überrollte verlieren ihr halbes Leben.

**Warum es eine neue Fahrregel braucht:** Heute bleibt er stehen, sobald ein Ziel in 2,8 Kacheln steht (`movement.ts:117-120`). Er erreicht die Infanterie also nie.

**Regel**
1. Infanterie hält ihn nicht auf. Er fährt weiter, wie die Haltung der Lane es vorgibt, und schießt dabei. Vor Leichten, Schweren und Gebäuden bleibt er stehen wie jeder andere.
2. Wer unter ihm ist, während er fährt, verliert 50 % seines **vollen** Lebens. Danach ist er 3 s geschützt, auch vor einem zweiten Koloss. Volle Verbände überleben also immer die erste Überfahrt.
3. Gegnerische Wälle brechen bei Berührung, und sein Weg führt geradeaus hindurch. Eigene Wälle überfährt er, ohne sie zu zerstören.

- **Haltung:** „Front" und „Sichern": Er rollt den Weg der Lane. „Halten" und „Verteidigen": Er bleibt an der Linie; steht er, überrollt er niemanden. Dafür braucht es keine eigene Bedingung, weil er nur dem normalen Lane-Weg folgt.
- **„Einheiten stehen beim Schießen":** Er wird die eine Ausnahme. Variante ohne Ausnahme in Abschnitt 7.
- **Herleitung:** 50 % sind 36 bei Drohnen, 40 bei Halmläufern, 60 bei Frostwächtern. Nah an schweren Technoclan-Einheiten standen im Mittel 0,3–0,5 Infanterie-Verbände (Messung). Ich rechne mit 2–4 Überfahrten je Minute und Koloss. Der größere Gewinn ist, dass er nicht stecken bleibt.
- **Darstellung:** Staub an den Ketten beim Rollen (`dirt` klein, alle 0,5 s), Überrollte werden 0,5 s flach gedrückt, Wälle zerfallen mit drei `dirt`-Wolken in 0,8 s. Höchstens drei Kolosse. Keine Generierung.
- **Entfällt:** `roller` mit Sekundentakt und Wegschieben (`tricks.ts:500-523`).
- **Falsch eingestellt, wenn:** er unter 1,5 Überfahrten je Minute schafft. Dann feuern Überrollte zusätzlich 2 s nicht.

### 3.7 Nano-Heiler – „Wiederaufbau"
**Kartentext:** Kasernen schicken Heiler mit, und was neben ihnen fällt, bauen sie wieder auf.

**Regel**
1. Fällt ein eigener Verband höchstens 4 Kacheln neben einem Heiler, bleibt dort ein Bauplatz. Bei mehreren Heilern übernimmt der nächste. Ist die Stelle später blockiert, zählt die nächste freie Kachel.
2. Je Heiler ein Aufbau zur Zeit, 8 s, der Reihe nach. Der Verband kehrt mit 50 % Leben zurück, samt Bausteinen und Elite-Stufe.
3. Jeder Verband nur **einmal**: Der neue trägt ein Merkmal und hinterlässt beim Tod keinen Bauplatz.
4. Stirbt der Heiler, verfallen seine Bauplätze. Das ist das Gegenspiel.
5. Als Verband zählt jede Einheit, auch Koloss und andere Heiler. Ausgenommen sind der Commander und Gebäude.
6. **Zusatz:** Lebt von einer Kaserne kein Heiler, bringt ihr nächster Verband einen mit, zusätzlich und ab Stufe I. Das Muster gibt es schon bei den Terraformern (`production.ts:144`, Obergrenze `:84-90`).

- **Was heißt „fast nie auf dem Feld" für den Stein?** Ohne Zusatz: nichts wert. Die KI wählt ihn heute fast nur als fünften bis siebten Stein (92 von 102 Wahlen, alte Nullmessung), also wenn kaum noch etwas anderes übrig ist. Ein starker Kniff allein ändert das nicht, denn ihm fehlen dieselben Heiler.
- **Herleitung:** Der Technoclan verliert rund 11,5 Verbände je Minute, 73–82 % davon nah an eigenen Fernkämpfern (Messung). Das sind knapp drei je Lane und Minute. Bei 8 s schafft ein Heiler 7,5, auch wenn mehrere auf einmal fallen.
- **Darstellung:** Der Verband wächst 8 s lang als cyanfarbenes Hologramm von unten nach oben, dazu ein Nanostrahl vom Heiler und am Ende `heal_cyan`. Eins je Heiler, höchstens drei bis sechs. PixelLab: 2–3 Generationen (Nano-Schwarm); die Figur selbst ist das vorhandene Bild.
- **Entfällt:** 40-s-Pause, „ein Modell und 30 %", Ausschluss des Kolosses (`tricks.ts:371-394`).
- **Risiko:** zähe Partien. Steigt der Median um mehr als 1,5 min, Aufbau auf 12 s.

## 4. Messen
- **Aufbau:** Spiegel Technoclan gegen Technoclan, Seiten getauscht. Eine Seite bekommt ab 10:00 genau einen Stein, die andere keinen. `ksLauf.ts` schaltet heute beide Seiten zugleich ab; die Wahl muss im Skript je KI gesetzt werden.
- **Band 60–70 %, unter 58 % nachbessern, über 72 % bremsen.** Bei rund vier Steinen je Partie sind 15 Punkte je Stein viel, ohne dass einer allein entscheidet.
- **Wie viele Partien?** Um 65 % sicher von 50 % zu trennen, braucht es 88 gewertete Partien, für 60 % schon 197. Vorschlag: erst 96 je Stein (Fehler ±10 Punkte), dann 200 für alle am Rand. Zwei Steine, die 10 Punkte auseinanderliegen, lassen sich mit 96 Partien **nicht** sicher unterscheiden.
- **Kosten:** 7 × 96 Partien zu 25 s sind knapp 5 Stunden in einem Prozess, rund 50 Minuten in sechs.
- **Nicht gewertet** werden Partien, die vor 10:00 enden (3–18 % je Karte, alte Nullmessung).
- **Träger mitzählen:** Ohne lebende Träger misst man nichts. Der Lauf muss Träger-Minuten ausgeben. Für Koloss, Batterie und Heiler braucht die KI-Seite eine feste Fabrikvorgabe.
- **Gegenprobe** gegen die anderen Fraktionen nur für Plasma, Scout und Gunner (Fraktionsgefälle). In der laufenden Nullmessung gewinnt der Technoclan gegen Myriaden auch ohne neue Steine deutlich (Zwischenstand 69 : 9, 10 offen).

## 5. KI-Wahl
Heute nimmt sie die Art mit den meisten lebenden Verbänden (`simpleAi.ts:1442-1463`). Neu, einfach gehalten:
1. Nur Steine, deren Einheit lebt oder gebaut werden kann. Der Heiler-Stein braucht eine Kaserne.
2. Punkte = lebende Verbände. Scout und Heiler zählen doppelt, weil einer je Lane genügt.
3. Mal 1,5, wenn es passt: Plasma bei mindestens 40 % Schweren, Koloss bei mindestens 40 % Infanterie, Gunner gegen Technoclan oder Terra-Former. Gunner gegen Myriaden mal 0,5.
4. Bei Gleichstand die Reihenfolge der Karten.

## 6. Abweichungen von der Vorgabe
1. **Nano-Heiler:** Kasernen schicken Heiler mit. Ohne das bleibt der Stein leer.
2. **Scharfschütze:** Die Linie reicht weiter als die Waffe. Sonst bringt der Stein nur +20 %.
3. **Batterie:** „Doppelt so weit" gilt für den Grundwert, nicht für Bausteine und Elite.
4. **Koloss:** Er schießt beim Rollen und wird damit zur Ausnahme von der geplanten Kampfregel.

## 7. Entscheidungen für den Nutzer
1. **Woher kommen die Heiler?** A: Jede Kaserne hält mit dem Stein einen im Feld *(Empfehlung)*. B: Beimischung wie heute, aber ab Kaserne I; dann fehlt jeder dritte Kämpfer. C: nichts ändern, der Stein bleibt eine Nische.
2. **Takt des Orbitalschlags:** A: alle 20 s, 90 Schaden *(Empfehlung)*. B: alle 15 s, 60, gleichmäßiger Druck. C: alle 30 s, 120, selten und gewaltig.
3. **Koloss beim Rollen:** A: schießt weiter *(Empfehlung: eine sichtbare Ausnahme)*. B: rollt stumm und schießt erst, wenn er steht.
4. **Batterie:** A: nur Grundwert doppelt *(Empfehlung)*. B: alles doppelt, HQ-Beschuss aus der eigenen Hälfte möglich. C: wie A, höchstens 16.
5. **Schild:** A: vordere Hälfte, alles prallt ab *(Empfehlung)*. B: nur 60° nach jeder Seite. C: wie A, Abgepralltes trifft zusätzlich den Schützen mit halber Kraft.
6. **Aussehen des Schilds:** A: Halbkuppel mit Waben *(Empfehlung)*. B: leuchtender Bogen am Boden. C: unsichtbar, blitzt nur bei Treffern.
7. **Aussehen des Brands:** A: eine Flamme je Verband *(Empfehlung)*. B: orange Glut mit Schmelztropfen. C: Glut immer, Flamme nur nah herangezoomt.
8. **Band 60–70 %** für alle drei Fraktionen? *(Empfehlung: ja)*
9. **Namen:** Schmelzbrand, Orbitalschlag, Ferngeschütz und Energieschild sind Arbeitstitel. Schienenschuss, Walze und Wiederaufbau bleiben.

Kein Punkt ändert Grundwerte. Alles hängt am Stein.

## 8. Bauplan
**Neue Zustände:** je Einheit `burn {until, owner}`, `rolledAt`, `rebuilt`. Je Spieler drei Lane-Uhren für den Orbitalschlag. In der Welt `strikes` (ersetzt `barrages`) und `rebuilds` mit Heiler und Startzeit. `heading` wird Spielzustand. Keine neuen Zufallszüge. Nichts davon steht heute in der Prüfsumme (`hash.ts:55-66`); ich empfehle, alles aufzunehmen.

| Schritt | Dateien | Aufwand |
|---|---|---|
| 1. Daten und Texte: `KEYSTONES`, `KEYSTONE_SHORT`, `TRICK` | `keystones.ts`, `tricks.ts:45-52` | klein |
| 2. Scharfschütze: Linie statt `nextBehind`, Wallsperre aus | `combat.ts:397-403`, `targeting.ts:89` | klein |
| 3. Batterie: Grundwert und `sig` | `verbund.ts:196-210` | klein |
| 4. Plasma: `burn` setzen und je Sekunde abrechnen | `landProjectiles` in `combat.ts:360`, `tricks.ts` | klein |
| 5. Scout: Uhr, Zielwahl, Einschlag | `tricks.ts`, `world.ts:510-516` | mittel |
| 6. Gunner: Abwehr beim Einschlag, Schützenort im Geschoss | `combat.ts:279-407` | mittel |
| 7. Koloss: Wegprofil „Walze", Fahrregel, kein Gedränge mit Infanterie | `data/movement.ts`, `movement.ts:98`, `:168` | mittel |
| 8. Heiler: Bauplätze, Merkmal, Nachschub | `tricks.ts:371-394`, `production.ts:77-98`, `:144` | mittel |
| 9. KI-Wahl, Prüfsumme | `simpleAi.ts:1442`, `hash.ts` | klein |
| 10. Darstellung: neue Ereignisse `strike`, `deflect`, `rolled`, `rebuild`; Töne | `events.ts`, `renderer3d.ts:2170-2190`, `pfx.ts`, `sfx.ts`, klassische Grafik nur einfach | groß |
| 11. Messskript „eine Seite, ein Stein" | `scripts/` | klein |

**Gemeinsam mit den anderen Teilen:** „Zügel" (`rein`) ist heute Pflichtfeld und steht in jedem Tooltip (`keystones.ts:17`, `keystoneZone.ts:62-65`). Die neuen Steine haben keinen. Das Feld sollte für alle drei Fraktionen einmal entfallen.

**Tests**
- Neu (`tests/schlusssteineTechnoclan.test.ts`): je Stein Wirkung und Grenze. Linie trifft hinter dem Wall, der Wall bleibt heil. Brand stapelt nicht. Zwei Scouts ergeben einen Schlag. Batterie 15, Elite 17. Schild vorn null, hinten voll, Fläche voll. Koloss trifft je Überfahrt einmal und steht bei „Halten". Wiederaufbau genau einmal, endet mit dem Heiler. Dazu: gleiche Prüfsumme in zwei Läufen.
- Ändern: `upgradesV2.test.ts:160-196` (Schienenschuss, Walze), `kiSchlussstein.test.ts` um den Technoclan ergänzen.
- Löschen: Feldstellung in `upgradesV2.test.ts`.

**PixelLab zusammen:** 7–12 Generationen (Flammen 2–3, Lichtsäule 2–4, Waben 1–2, Nano-Schwarm 2–3).

**Für die Kniffe (Auftrag 2)**
- Der Nano-Heiler heilt heute schon **alle** im Umkreis mit je 5 Leben je Sekunde (`front.ts:59-67`). Nur die Anzeige zeigt den am schwersten Verletzten. Die Annahme im Auftrag stimmt also nicht.
- „Abpraller" des Plasmawerfers zündet mit Schmelzbrand einen Gegner mehr an. Das ist gewollt, aber erst mit Stein messen.
- Der neue Kniff der Batterie sollte keine Reichweite geben, der des Kolosses weder Wälle noch Infanterie betreffen.

**Nicht geprüft:** alte Kennungen wie `gunner-keystone-a` in `fromReplays.ts:118`; ob gespeicherte Wiederholungen die neue Prüfsumme vertragen; wie gut Spieler (statt KI) den Schild ausnutzen.
