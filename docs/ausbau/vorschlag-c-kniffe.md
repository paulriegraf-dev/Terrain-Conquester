# Vorschlag C: Kniffe der drei Fraktionen

Nur Vorschlag, kein Spielcode. Gelesen auf `feat/ausbau-umbau`. „(Messung)" heißt: vier eigene KI-Partien (Normal, 9–14 min, TC–Myr, TC–TF, Myr–TF, Myr–TC) plus kleine Testaufbauten. Das reicht für Größenordnungen, nicht für Feinwerte. „(gerechnet)" heißt: aus Spielwerten abgeleitet, nicht gespielt.

## 1. Kurz
- **37 Kniffe für 18 Einheiten:** je zwei, nur die Drohne hat drei. Neun heutige bleiben im Kern, sechs davon repariert oder geschärft. Neun fallen weg, sieben davon wirken heute kaum oder gar nicht.
- **Nano-Heiler: Der Kniff allein löst das Problem nicht.** Er heilt schon heute alle im Umkreis, nur die Anzeige zeigt einen. Er kommt zu spät, zu selten und läuft ohne Waffe an der eigenen Front vorbei in den Gegner. Nötig sind drei Dinge: hinter der Front bleiben, ab Kaserne II kommen, Heilwelle.
- **Lebensuhr: Sie greift heute kaum.** Nur 23 % der Drohnen-Kampfzeit liegt jenseits der 40 s, 2,5 % in der Todeswut. Deshalb Uhr 105 s statt 120 s, davon 30 s frisch statt 40 s (kostet 3–6 % Kampfkraft), und drei Kniffe, die das zurückholen.
- **Plasma-Abpraller überträgt den Brand nicht.** Der Brand wäre rund dreimal so viel wert wie der Überschlag selbst.
- **Die neue Grafik zeigt heute keinen einzigen Kniff und keinen Zustand.** Vor den Kniffen braucht es eine gemeinsame Zustands-Anzeige, am besten schon mit den Schlusssteinen.
- **Oberfläche:** Kniff-Zeile in der Fabrik-Karte klappt zu zwei oder drei Karten auf.
- **Zu entscheiden:** neun Punkte in Abschnitt 9. Zwei davon ändern Grundwerte: Lebensuhr und Heiler ab Kaserne II.

## 2. Was heute wirkt und was nicht
| Einheit | Kniff heute | Urteil | Beleg |
|---|---|---|---|
| Scharfschütze | Ruhige Hand | wirkt | Reichweite 4,5 → 5,5 nach 3 s (`verbund.ts:156-159`) |
| Plasmawerfer | Plasmabrand | fast wirkungslos | bremst nur das Hauptziel (`combat.ts:171`), und wer kämpft, steht ohnehin (`movement.ts:117-119`) |
| Nano-Heiler | Notruf | fast wirkungslos | Sprung nützt nur im Ring zwischen 3 und 4 Kacheln, näher heilt er schon (`front.ts:59-69`) |
| Hover Scout | Zielfunk | wirkt | Ziel dauerhaft markiert, Salve alle 0,65 s (`tricks.ts:195-208`) |
| Batterie | Abpraller | wirkt stark | voller zweiter Treffer bis 2 Kacheln dahinter (`combat.ts:397-402`) |
| Technogunner | Warmlaufen | wirkt | bis +40 % Feuerrate nach 4 s (`combat.ts:209`) |
| Koloss | Rammbock | **wirkungslos** | Wall fällt mit und ohne Kniff nach einer Salve (Messung) |
| Drohnen | Letzter Biss | **wirkungslos** | 1,55 Schaden (Messung), und von 733 gefallenen Drohnen-Verbänden erreichten unter 1 % das Ende ihrer Uhr |
| Sprengetopp | Anlauf | schwach | Aufprall 0,2 s früher (Messung), weil alle Tempo-Boni bei ×1,35 enden (`movement.ts:79`) |
| Hund | Witterung | schwach | nur Gegner in 3 Kacheln, die man ohnehin sieht (`tricks.ts:173`) |
| Myr-Kanone | Säuregeschoss | wirkt, **unsichtbar** | Säurefeld wird in keiner Grafik gezeichnet |
| Katapult | Weitwurf | wirkt | verlängert ungewollt auch die Steine (`factions.ts:430`) |
| Battlesphäre | Rollschild | schwach | nur auf den letzten Kacheln, sobald sie schießt steht sie (`tricks.ts:253`) |
| Halmläufer | Weidegang | fast wirkungslos | +4,6 % Weg (Messung), Tempo-Deckel |
| Borkenschützen | Harzborke | wirkt | nur auf eigenem Wald |
| Schlammwerfer | Zäher Schlamm | **wirkungslos** | Bremszeit mit und ohne Kniff gleich (Messung); die Regel sucht einen Wert, den er nicht hat (`terraform.ts:1224-1227`) |
| Frostwächter | Kältekern | schwach | bremst den Schützen, der beim Schießen steht (`tricks.ts:210-213`) |
| Steinwächter | Granitkern | halb | Rüstung 3+ → 2+ statt +2, auf Geröll gar nichts (Messung), Deckel bei 2+ (`hitmath.ts:95`) |

Die Regel „Einheiten stehen beim Schießen" gilt praktisch schon: Ein Ziel in Reichweite hält die Einheit an (`movement.ts:117-119`). Ausnahme sind Ziele einer anderen Lane. Die neue Regel verschiebt die Kniffe also kaum.

**Maßstab für alle Startwerte:** Ein Kniff soll etwa 12–15 % wert sein. So bewertet ihn die KI heute (`simpleAi.ts:1568`), und so viel bringt eine Ausrüstungsstufe grob. Terra-Former zahlen 140 je Kniff statt rund 100–117, dort sind 15–18 % richtig.

## 3. Technoclan
### Scharfschütze (100 Energie)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Eigenheit | Ruhige Hand | Steht er 3 s still, schießt er eine Kachel weiter. | bleibt; beste Wahl beim Halten |
| Schaden | Fangschuss | Ein fast zerstörter Gegner fällt beim nächsten Treffer. | beste Wahl gegen Schwere |

- **Fangschuss:** Trifft er einen Verband unter 20 % Leben, fällt dieser. Nicht gegen Helden, Gebäude, HQ. *Herleitung:* Vier Schützen machen 18,5 Schaden/s gegen Schwere. 20 % eines Kolosses sind 80 Leben, also 4,3 s gespartes Feuer. 13–14 % der Schusszeit geht heute auf Ziele unter 20 % (Messung). Gegen kleine Verbände spart er unter 1 s. *Falsch, wenn* über 40 % aller Abschüsse an Schweren von Scharfschützen kommen. Dann 15 %.
### Plasmawerfer (100)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Schaden | Abpraller | Jede Salve springt auf den nächsten Gegner über. | beste Wahl gegen Masse |
| Nutzen | Qualm | Sein Ziel steht im Qualm und trifft schlechter. | beste Wahl gegen einzelne Schwere |

- **Abpraller:** ein Überschlag je Salve, mit einem Drittel der Wirkung, auf den nächsten Gegner, der 1,4 bis 2,5 Kacheln vom Hauptziel steht. Näher trifft ihn schon die Fläche. *Herleitung:* In 53–61 % der Kampfzeit steht dort jemand (Messung). Ein Drittel davon sind +19 % auf das Hauptziel, mit Fläche gerechnet rund +13 %. Mit halber Wirkung wären es rund +20 %, also ein Selbstläufer. *Falsch, wenn* Plasmawerfer damit über 30 % des Technoclan-Schadens machen.
- **Brand-Schlussstein:** Der Überschlag löst keinen Brand aus. Eine Salve macht 11 Schaden, der Überschlag 3,7. Brennt der Zweite zum Beispiel 4 s mit 3 Schaden/s, sind das 12 Schaden. Aus einem kleinen Kniff würde eine zweite Fassung des Schlusssteins.
- **Qualm:** Nur das Hauptziel trifft 2 s lang um 1 schlechter. Stapelt nicht. Ein Koloss verliert dadurch 25 % Schaden, ein Drohnenschwarm merkt nichts, weil nur ein Verband betroffen ist.
### Nano-Heiler (90)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Nutzen | Heilwelle | Alle 8 s heilt eine Welle alle eigenen Verbände im Umkreis. | beste Wahl bei vielen leicht Verletzten |
| Eigenheit | Notschild | Ein schwer angeschlagener Verband in seiner Nähe bekommt einen Schild. | beste Wahl für einzelne Schwere |

- **Heilwelle:** 24 Leben je Verband im Umkreis von 4 Kacheln, zusätzlich zu den 5 Leben/s im Umkreis von 3. Ein fester Wert, damit er Fußtruppen rettet (eine Scharfschützen-Figur hat 20) und keinen Koloss-Block unsterblich macht (6 %). *Herleitung:* 24 alle 8 s sind 3 Leben/s, also +60 % Heilung je Verband. Werden drei Verbände beschossen, gleicht ein Heiler 24 Schaden/s aus. Das ist die Feuerkraft von rund zwei Halmläufer-Verbänden gegen Infanterie.
- **Notschild:** Fällt ein Verband in 4 Kacheln unter 30 %, fängt ein Schild 40 Schaden ab, höchstens 6 s. Je Heiler alle 10 s. Er rettet vor dem Tod, der Schlussstein baut danach wieder auf. Beide Werte wachsen nicht mit der Ausrüstung.

**Löst der Kniff allein das Problem? Nein.**

| Engpass | Befund | Folge |
|---|---|---|
| Kommt zu spät | erst Kaserne III (`factions.ts:360`). In drei Technoclan-Partien einmal erreicht, um 12:06. Partien gegen Myriaden enden im Median nach 13,6 min | meist gar kein Heiler |
| Kommt zu selten | jeder dritte Verband (`production.ts:141-146`), also alle 66 s (Scharfschütze) oder 48 s (Plasma) | höchstens 8–11 je Kaserne III von 7:00 bis 16:00, real drei in 13,8 min |
| Stirbt zu früh | ohne Waffe hat er nie ein Ziel und hält nie an. In allen vier Testaufbauten mit Heiler überholte er die eigene Front, dreimal starb er nach 13–20 s | im Mittel 0,08 Heiler auf dem Feld, 0,37 Verbündete in seinem Umkreis |

**Was nötig ist, in dieser Reihenfolge** (*falsch, wenn* danach im Mittel über drei Heiler leben oder Partien über 2 min länger dauern; dann Welle alle 10 s):
1. **Hinter der Front bleiben** (Verhalten, kein Grundwert): Einheiten ohne Waffe halten an, sobald sie keinen eigenen Kämpfer ihrer Lane mehr 2 Kacheln vor sich haben, und rennen beim Halten nicht auf Eindringlinge zu (`movement.ts:357`). Gilt auch für den Hund, der denselben Fehler hat.
2. **Ab Kaserne II statt III** (Grundwert, braucht GO): Kaserne II stand in den Partien nach 2–7 min. Lebt ein Heiler dann wie ein Scharfschütze 60–130 s, stehen je Kaserne ein bis zwei zugleich.
3. **Heilwelle** macht ihn dann spürbar.
### Hover Scout (90)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Nutzen | Zielfunk | Sein Ziel ist markiert, alle eigenen Verbände treffen es leichter. | bleibt; beste Wahl im Verband |
| Nutzen | Letztes Signal | Wo er fällt, bleibt das Gelände 15 s aufgedeckt. | beste Wahl als Vorhut und für Batterien |

- **Dopplung geprüft:** Baustein „Zielmarkierung" gibt dem **Träger** +1 Treffen (`network.ts:171`), das ist etwas anderes und stapelt. Die **Elite-Fassung** dagegen setzt dieselbe Markierung wie Zielfunk (`combat.ts:177` und `tricks.ts:195-208`), nur 2 statt 3 s. Mit Zielfunk ist sie wertlos, und das Eliteprogramm des Hangars verschenkt ihn jedem vierten Scout.
- **Vorschlag:** Elite-Scouts decken ihr Ziel zusätzlich 5 s im Nebel auf (die Funktion gibt es, `tricks.ts:184`). Dann ergänzen sich beide. **Letztes Signal:** Umkreis 5, 15 s. In zwei Partien fiel alle 25–50 s ein Scout, eine Stelle ist also 30–60 % der Zeit offen. Der Schlussstein lebt vom lebenden Scout, dieser Kniff vom gefallenen.
### Batterie (110)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Schaden | Zweiter Schlag | Kurz nach dem Einschlag schlägt es an derselben Stelle noch einmal ein. | beste Wahl gegen Stehendes: Fronten, Gebäude |
| Nutzen | Leuchtmunition | Jeder Einschlag deckt die Umgebung auf. | beste Wahl ohne Scout und mit doppelter Reichweite |

- **Zweiter Schlag:** nach 1,5 s ein Drittel der Wirkung auf alles im Umkreis von 1 Kachel. Wer weiterläuft, entgeht ihm. Eine Salve macht rund 37 Schaden, der Nachschlag 12. Der heutige Abpraller gibt bis zu 100 % obendrauf, das ist zu viel für einen Kniff. Nutzt die freiwerdende Mechanik des Sperrfeuers (`world.barrages`). *Falsch, wenn* er mehr als 30 % Zusatzschaden bringt. Dann ein Viertel.
- **Leuchtmunition:** Umkreis 3, 4 s. Die Salve kommt alle 3 s, ein Ziel bleibt also durchgehend sichtbar. Die Batterie sieht 6 Kacheln und schießt 7,5, mit dem Schlussstein 15. Die Hälfte ihrer Reichweite wäre sonst blind. Den ersten Blick muss weiter jemand liefern.
### Technogunner (100)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Schaden | Warmlaufen | Je länger er auf dasselbe Ziel feuert, desto schneller schießt er. | bleibt; beste Wahl gegen Schwere |
| Nutzen | Nachsetzen | Fällt sein Ziel, rückt er mit Schub nach. | beste Wahl im Vorstoß gegen Masse |

- **Nachsetzen:** 3 s lang +35 % Tempo, mehr lässt der Deckel nicht zu. Weil Fernkämpfer auf ihren vordersten Tank warten (`rules.ts:604`), zieht er die ganze Lane mit. Gegen Masse fängt Warmlaufen bei jedem neuen Ziel von vorn an.
### Koloss (110)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Schaden | Volle Ladung | Nach einer Feuerpause trifft seine erste Salve doppelt. | beste Wahl beim Durchfahren: hinter der Front ankommen und zuschlagen |
| Eigenheit | Stampfer | Stehen Gegner direkt an ihm, stampft er sie nieder. | beste Wahl mitten im Gedränge |

- **Volle Ladung:** ab 3 s ohne Schuss. Ein Gefecht dauert grob 15 s, also sechs Salven. Eine doppelte erste sind +17 %.
- **Stampfer:** alle 6 s, 18 Schaden je Gegner im Umkreis von 1,8, Rüstung zählt nicht. Bei zwei Gegnern sind das 6 Schaden/s neben seinen 10–25. Kein Rückstoß, sonst schiebt er die Infanterie weg, durch die er mit dem Schlussstein fahren soll. *Risiko:* In meinen Partien stand kein Koloss, beide Werte sind nur gerechnet.

## 4. Myriaden
### Die Lebensuhr: Befund und Abschwächung
Drohnen sterben im Median nach 8–14 s, volle Verbände nach 23–35 s (Messung). Die Uhr kommt selten zum Zug:

| Alter im Kampf | 0–10 s | 10–20 | 20–30 | 30–40 | 40–60 | 60–90 | über 90 (Todeswut) |
|---|---|---|---|---|---|---|---|
| Anteil der Kampfzeit | 35 % | 20 % | 13 % | 10 % | 15 % | 5 % | 2,5 % |

**Abschwächung ohne Zutun (braucht GO).** Die Todeswut gleicht das Alter nicht aus: Bei 90 s leben noch 3 von 8 Figuren, mal 1,5 sind das 56 % des frischen Schadens. Ich habe mehrere gedachte Uhren auf echten Drohnen-Lebensläufen mitlaufen lassen. Rückwirkungen auf die Partie sind nicht enthalten. 1,00 = nie gealtert:

| Uhr (frisch / gesamt) | gegen Technoclan | gegen Terra-Former | gegenüber heute |
|---|---|---|---|
| heute 40 / 120 s | 0,97 | 0,92 | – |
| **30 / 105 s (Vorschlag)** | 0,94 | 0,86 | −3 % / −6 % |
| 20 / 90 s | 0,89 | 0,78 | −8 % / −15 % |
| 30 / 105 + Ruhemodus | 0,99 | 0,98 | +2 % / +7 % |
| 30 / 105 + Übertakten (+25 %) | rund 1,09 | rund 0,91 | +13 % / −1 % |
| 30 / 105 + Ausschlachten (−15 s) | 0,98 | 0,96 | +2 % / +5 % |
| 30 / 105 + Hund immer daneben | 0,99 | 0,98 | +3 % / +7 % |

Die Uhr ist der richtige Hebel: Sie trifft lange Gefechte gegen Terra-Former doppelt so stark wie kurze gegen den Technoclan. Das passt zum Zwischenstand der Nullmessung (Stufe Normal, 01.01. gegen 15:30, Lauf noch nicht fertig): Myriaden stehen gegen Technoclan **12 : 76**, gegen Terra-Former **37 : 12**. Weniger Leben oder Schaden träfe beide Paarungen gleich und wäre gegen den Technoclan nicht zu verantworten.
### Drohnen (120)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Nutzen | Ruhemodus | Außer Gefecht im eigenen Gebiet steht ihre Uhr still. | beste Wahl zum Sammeln und geballten Vorstoß |
| Schaden | Übertakten | Im Kampf feuern sie schneller, ihre Uhr läuft dafür doppelt so schnell. | beste Wahl für ständigen Druck |
| Eigenheit | Ausschlachten | Fällt ein Gegner neben ihnen, läuft ihre Uhr zurück. | beste Wahl, wenn man das Gefecht gewinnt |

- **So beeinflusst der Spieler die Uhr:** über die Haltung der Lane (Halten sammelt, Front verbraucht), über Dauerdruck oder über Abschüsse. Werte in der Tabelle oben: Jeder Kniff holt die Abschwächung etwa zurück, Übertakten gegen den Technoclan mehr, gegen Terra-Former weniger.
- **Regeln:** Ruhemodus ab 5 s ohne Schuss oder Treffer. Übertakten +25 % Feuerrate (gegen den Technoclan aus dem Lauf mit +35 % umgerechnet, der mit 1,18 zu stark war). Ausschlachten: 15 s zurück je gefallenem Gegner in 3 Kacheln.
- **Mit dem Hund:** Er halbiert das Altern. Mit Übertakten hebt er den Preis fast auf: Das ist das gewollte Paar.
- **Mit dem Hunde-Schlussstein** (ganze Lane ×1,5 Feuer): Übertakten darf nicht voll multiplizieren, sonst ×1,88. Obergrenze ×1,6. Ruhemodus plus Schlussstein ist das stärkste saubere Paar: frisch sammeln, wütend losschicken.
- **Abstimmung mit B2:** „Frühere Todeswut" ist bewusst nicht dabei. Übertakten braucht ein eigenes Zeichen (Funken), weil B2 rotes Flackern für die Wut nutzt.
- **Falsch, wenn** ein Kniff in über 70 % der Partien der beste ist oder sich im Ruhemodus mehr als 25 Verbände stauen. Dann Ruhe nur halb so schnell statt still.
### Hund (100)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Nutzen | Witterung | Was er gesehen hat, bleibt 8 s im Nebel sichtbar. | bleibt, geschärft; beste Wahl mit Kanone und Katapult |
| Eigenheit | Weiter Kreis | Seine Heilung und Wartung reichen deutlich weiter. | beste Wahl mit vielen Drohnen |

- **Witterung:** jetzt seine ganze Sicht (6 Kacheln) statt 3, 8 s statt 5. Vorher sah man die Gegner ohnehin. **Weiter Kreis:** Umkreis 5 statt 3. Er erreichte damit 9,2 statt 6,1 Verbände (Messung, nur 107 s Hund).
- **Verworfen: „In seiner Nähe steht die Uhr still."** Halbes Altern reicht schon fast ganz (0,98–0,99), Stillstand brächte 1–2 %.
- **Engpass wie beim Heiler:** zwei Hunde in 13,7 min, im Mittel 0,13 auf dem Feld. „Hinter der Front bleiben" hilft ihm genauso.
### Sprengetopp (100)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Eigenheit | Anlauf | Auf den letzten Kacheln rast er ins Ziel. | bleibt, repariert; beste Wahl gegen Fernkämpfer |
| Schaden | Bündelwurf | Er wirft alle vier Ladungen auf einmal. | beste Wahl gegen einen Schweren |

- **Anlauf:** ×1,8 auf den letzten 4 Kacheln, ohne Tempo-Deckel. Er braucht dafür 1,1 s, heute mit Kniff 1,5 s, ohne 1,9 s (gerechnet).
- **Bündelwurf:** Ein knappes Drittel (15 von 46) fiel mit Ladungen an Bord (Messung), jede davon verloren. Gegen kleine Ziele verpufft der Überschuss. Mit dem Schlussstein kommt er so schneller zur Mine.
### Myr-Kanone (120)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Eigenheit | Säuregeschoss | Ihr Einschlag hinterlässt Säure, die Rüstung zerfrisst. | bleibt; beste Wahl gegen Schwere |
| Schaden | Nahabwehr | Kommt ihr ein Gegner zu nah, feuert sie doppelt so schnell. | beste Wahl gegen Durchbrüche |

- **Säuregeschoss:** Werte bleiben (3 s, Umkreis 1, 1 Rüstung), neu sichtbar und erst beim Einschlag statt beim Abwurf (`combat.ts:93`). Mit „Luftpost" (B2) wirft sie nur noch Steine, die Säure haftet dann daran.
- **Nahabwehr:** halbe Ladezeit, solange ein Gegner näher als 3 Kacheln ist. Gilt für Würfe und Steine, bleibt also mit Schlussstein nützlich.
### Katapult (130)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Nutzen | Weitwurf | Verspotter fliegen weiter und schlagen hart auf. | bleibt; beste Wahl gegen Artillerie |
| Eigenheit | Bollwerk | Ein gelandeter Verspotter ist 3 s unverwundbar. | beste Wahl gegen geballtes Feuer |

- **Weitwurf:** nur noch für Verspotter, Steine fliegen wieder 7,5. **Bollwerk:** Gegen den Technoclan lebte ein Verspotter im Median 5 s, gegen Terra-Former 22 s (Messung). 3 s mehr sind dort +60 %, hier +14 %. Mit „Doppelwurf" gilt es für beide.
### Battlesphäre (130)
| Art | Name | Kartentext | Warum |
|---|---|---|---|
| Nutzen | Rollschild | Solange sie rollt, prallt ein Drittel des Schadens ab. | bleibt, geschärft; beste Wahl gegen Batterien |
| Eigenheit | Ersatzteile | Beschädigt baut sie alternde Drohnen in sich ein. | beste Wahl mit Drohnen |

- **Rollschild:** 33 statt 20 %. Aus Batterie-Reichweite (7,5) bis zur eigenen (3,8) rollt sie 4 s.
- **Ersatzteile:** Unter 80 % Leben nimmt sie alle 5 s einen Drohnen-Verband in 2 Kacheln auf, der seine frische Zeit hinter sich hat, und heilt sich um dessen Leben (meist 30–60). Dieselben Leben sind hinter Widerstand 8 ein Mehrfaches wert. Verschiebt, aber verhindert die Teilung nicht.

## 5. Terra-Former: nur noch die Wächter (je 140)
**Budget:** Die Gerufenen haben keine eigenen Kniff-Kosten. Der Test zählt `5 × 140 = 700` am Wächter (`upgradesV2.test.ts:34-46`). Fällt ihr Teil weg, bleibt das Budget gleich, aber der Spieler bekommt für 140 nur noch die halbe Wirkung. Deshalb sind die Wächter-Kniffe hier bewusst stärker angesetzt als beim Technoclan (700 auf 7 Einheiten = 100). Günstiger machen hieße, das Budget der Fraktion zu senken. Keine Option braucht eigenen Boden, damit doppelt nichts den neuen Lane-Bonus.

| Einheit | Art | Name | Kartentext | Beste Wahl |
|---|---|---|---|---|
| Halmläufer | Schaden | Wurfklinge | Seine Klinge fliegt weiter und trifft auch den Gegner dahinter. | gegen dichte Linien |
| | Eigenheit | Meute | Jagen drei Halmläufer dasselbe Ziel, greifen sie schneller an. | mit Halmläufern als Hauptmacht |
| Borkenschützen | Schaden | Hinterhalt | Nach kurzer Ruhe trifft die erste Salve dreifach. | beim Halten |
| | Nutzen | Harzborke | Schüsse aus der Ferne prallen zu einem Drittel ab. | gegen Artillerie und Scharfschützen |
| Schlammwerfer | Schaden | Großer Klumpen | Jeder dritte Wurf ist riesig und trifft ringsum. | gegen Masse |
| | Nutzen | Schlammkruste | Bleibt er unbehelligt, trocknet eine Kruste, die den nächsten Treffer abfängt. | gegen vereinzelten Beschuss |
| Frostwächter | Schaden | Eissplitter | Fällt ein gebremster Gegner, zersplittert er und trifft seine Nachbarn. | gegen Masse |
| | Nutzen | Weiter Schirm | Sein Schirm deckt auch die zweite Reihe. | für große Verbände |
| Steinwächter | Eigenheit | Granitkern | Steht er fest, steckt er deutlich mehr ein. | beim Halten |
| | Nutzen | Fels in der Brandung | Truppen hinter ihm nehmen weniger Schaden. | im Vorstoß mit Fernkämpfern |

- **Wurfklinge** (ersetzt Weidegang): halbe Wirkung bis 2 Kacheln dahinter, vorhandene Mechanik (`nextBehind`, `combat.ts:530`). In 63–68 % der Kampfzeit steht ein zweiter Gegner in 2,5 Kacheln, etwa die Hälfte davon dahinter (geschätzt): rund +16 %.
- **Meute:** +25 % Feuerrate ab drei Verbänden am selben Ziel. Im Mittel standen 3,2 Halmläufer auf dem ganzen Feld, ohne gezieltes Massen löst es also kaum aus.
- **Hinterhalt:** nach 5 s ohne Schuss. Die Salve macht 12 Schaden, also 24 extra je Gefecht. Der Code liegt ungenutzt bereit (`terraform.ts:1209`).
- **Harzborke** (neue Regel, alter Name): −33 % von Schützen, die mehr als 4 Kacheln entfernt sind. Das trifft Scharfschütze, Batterie, Kanone, Katapult, Schlammwerfer. Drohnen, Plasma und Panzer merken nichts.
- **Großer Klumpen:** Fläche 2,0 statt 1,2. Achtung bei „Versinken": Er verschlammt mehr Gegner zugleich. Erst nach dem Schlussstein einstellen.
- **Schlammkruste:** nach 6 s ohne Treffer 20 Leben Schutz, 22 % seines Lebens. **Eissplitter:** 12 Schaden in 1,5 Kacheln. Keine Kettenreaktion.
- **Weiter Schirm:** Umkreis 4 statt 2,5, Schutz bleibt 15 %. 2,5-mal so viel Fläche. **Granitkern:** nach 5 s Stillstand −20 % Schaden statt Rüstung. Wirkt so auch auf Geröll.
- **Fels in der Brandung:** −15 % für Verbände bis 2 Kacheln hinter ihm. Hinter einem Technogunner standen im Mittel 1,4–2,1 (Messung). Zusammen mit dem Frostschirm −28 %. Name und Idee stammen aus dem alten Schlussstein, der wegfällt. *Falsch, wenn* Wächter im Mittel über 30 % länger leben als heute (62–139 s im Median). Dann werden die Partien zäh.

## 6. Darstellung und Animation
**Befund:** Die neue Grafik ist Standard (`graphics.ts:13`) und zeichnet nur Schuss, Heilung und Tod (`renderer3d.ts:2170-2190`). Markierung, Zersetzung, Schwächung, Verschlammung, Säure und Frostwelle sind dort unsichtbar. Einen Teil davon zeigt nur die klassische Grafik (`renderer.ts:1331`, `:1363`). Nötig ist **eine Zustands-Anzeige für alle Teile** (`render/hd2d/stateFx.ts`, nach dem Muster von `placeEliteFx`, `renderer3d.ts:2106`): ein Zeichen je Verband, nie je Figur, höchstens eins zugleich nach Rang. Sie gehört in den ersten Bauschritt der Schlusssteine.

| Effekt | Was sich bewegt | Dauer | zugleich | Woraus |
|---|---|---|---|---|
| Abpraller | violetter Funkenbogen von Ziel zu Ziel | 0,25 s | im Mittel unter 1, bei 15 Verbänden rund 1, schlimmstenfalls 5 | Renderer + `spark_cyan` |
| Ruhige Hand, Granitkern | Lichtpunkt senkt sich, Staub setzt sich | 0,5 s beim Eintritt | 1–3 | Renderer |
| Qualm | graue Schwaden über dem Ziel | 2 s, läuft weiter | 2–4 | vorhandener Rauch (`renderer3d.ts:1421`) |
| Heilwelle | Ring breitet sich aus, kurzes Licht je Geheiltem | 0,8 s | 1 | Renderer + `heal_cyan` |
| Notschild, Bollwerk, Schlammkruste | Hülle spannt sich auf, zerspringt | bis 6 s | 2–5 | PixelLab, 3 (eine Hülle, drei Farben) |
| Zielfunk | Ring dreht sich um das Ziel | dauerhaft | 2–4 | Renderer |
| Letztes Signal | Sender blinkt am Boden, Kreis pulsiert | 15 s | 0–2 | PixelLab, 2 |
| Zweiter Schlag | Glutpunkt glimmt, kleiner Einschlag | 1,5 + 0,8 s | 1–3 | `boom` klein |
| Leuchtmunition | Leuchtkugel sinkt | 4 s | 1–3 | PixelLab, 1 |
| Warmlaufen, Übertakten, Nahabwehr | Mündung glüht, Funken | dauerhaft | 2–6 | Renderer (flicker) |
| Nachsetzen, Anlauf | Staubfahne | 1–3 s | 1–2 | `dust` |
| Volle Ladung, Stampfer | Rohr lädt auf, großer Einschlag; Staubring | 0,5–0,7 s | 1 | `pboom_cyan`; PixelLab, 1 |
| Ruhemodus | Licht atmet langsam blau | dauerhaft | je Verband 1, ruhig | Renderer |
| Witterung | Umriss im Nebel verblasst | 8 s | 2–6 | Renderer |
| Weiter Kreis, Weiter Schirm | Ring am Boden, sehr blass | dauerhaft | 1–3 | Renderer |
| Wurfklinge, Bündelwurf | Klinge fliegt weiter und kehrt zurück; vier Bögen zugleich | 0,4 / 0,8 s | 1–3 | vorhandene Geschosse |
| Ausschlachten, Ersatzteile | Teile fliegen zum Verband | 0,5 s | 1–2 | Renderer |
| Säure | Lache blubbert, verdampft | 3 s | 2–5 | PixelLab, 2 |
| Weitwurf, Rollschild | Staub beim Aufprall, Funken beim Abprallen | 0,5 s | 1–2 | `dirt`, `spark_mag` |
| Fangschuss, Meute, Hinterhalt | greller Strahl mit Blitz; Augen leuchten auf, grüner Blitz | 0,3 s | 1–2 | Renderer, `spark_green` |
| Harzborke, Fels in der Brandung | Splitter springen ab | 0,3 s, höchstens 1 je s | 1–3 | Renderer |
| Großer Klumpen, Eissplitter | breiter Spritzer; Verband zerspringt | 0,8 s | 1–2 | PixelLab, je 1 |

**PixelLab zusammen rund 11 Generationen**, dazu 2–4 für Kartensymbole, falls die Schriftzeichen der Schlusssteine nicht reichen.

## 7. Oberfläche: Wahl in der Fabrik-Karte
Heute wäre jeder Kniff eine eigene Zeile (`ctxPanel.ts:115-121`). Mit Optionen wären es an der Brut sieben statt drei. Drei Varianten:

**A – Zeile klappt auf (Empfehlung)**
```
Spezialisierung
[Bild] Scharfschütze   Kniff wählen   100 ⚡  ▾
   [ ◎ Ruhige Hand            ]  [ ✕ Fangschuss              ]
   [ Steht er 3 s still, …    ]  [ Ein fast zerstörter …     ]
[Bild] Plasmawerfer    ✓ Abpraller
```
Karten sehen aus wie Schlussstein-Karten (`.ks-card`). Je Einheit eine Zeile, nur eine ist offen. Zwei Klicks: öffnen, wählen.

**B – Kartenreihe in der Hinweiszone.** Die Zeile öffnet die Karten dort, wo die Schlusssteine erscheinen. Gleichste Bedienung, aber der Blick springt weg, und beide Fenster streiten sich um den Platz. **C – Knöpfe direkt in der Zeile.** `Scharfschütze [Ruhige Hand] [Fangschuss]`. Ein Klick, aber der Satz steht nur im Tooltip, und Fehlklicks sind leicht.

**Fehlwahl:** Solange die Forschung läuft (11–18 s), bricht ✕ mit voller Erstattung ab und gibt die andere Karte wieder frei. Danach gilt die Wahl für die Partie, die andere Karte verschwindet.

| | Maus | Tastatur | Gamepad |
|---|---|---|---|
| öffnen | Klick auf die Zeile | K bei gewählter Fabrik | Steuerkreuz, A |
| wählen | Klick auf die Karte | 1–3, solange offen (sonst Zoom) | A |
| schließen | Klick daneben | Esc | B |

Die Tasten sind eine Ausnahme von der Regel vom 06.11. „keine Kürzel für Fabriken" (`game.ts:1040`). Schlusssteine gehen bei K vor.

**Zwei Lücken, die auch die Schlusssteine betreffen:** Im Standard-HUD ist die Taste K tot (`game.ts:1014` verlangt das alte HUD), obwohl die Anzeige „Taste K wählt" verspricht (`hudC.ts:113`). Und das Gamepad greift nur in Menüs, nicht während der Partie (`game.ts:878-883`). Für offene Karten lässt sich das mit wenigen Zeilen ergänzen. Eine Fabrik mit dem Gamepad **anwählen** geht weiterhin nicht, das wäre ein eigener Auftrag.

## 8. Befehl, Synchronität, KI
**Befehl:** Es gibt ihn schon: `{ type: 'research', upgrade }` (`commands.ts:40`), derselbe wie bei den Schlusssteinen. Die Exklusivität liefert das vorhandene Feld `fork`: Ist eine Seite gewählt oder in Arbeit, lehnt `checkResearch` die andere ab (`factory.ts:128-131`), und `visibleUpgrades` blendet sie aus. Kein neuer Befehl, kein neues Feld für die Wahl, `p.research` steht in der Prüfsumme (`hash.ts`).

**Alte Wiederholungen:** Exakt nachrechnen geht ohnehin nur mit derselben Spielversion (`replays.ts:12`), und die ändert sich mit jeder Regel (`version.ts`). Bleibende Kniffe behalten ihre Kennung (`sniper-calmHand` usw.). Ein Befehl mit weggefallener Kennung wird als „Unbekanntes Upgrade" abgelehnt, die Partie läuft weiter. Lagebilder bleiben lesbar. Drei Werkzeuge lesen alte Partien (`fromReplays.ts`, `replayLernen.ts`, `fraktionslauf.ts`). Keins nennt einen Kniff beim Namen, ausgeführt habe ich sie nicht.

**Neue Zustände (kein Zufall):** je Einheit `hull` (Schutzhülle mit Rest und Ende), `haze` (Qualm bis), Uhren für Welle, Stampfer, Ersatzteile in `trk`, Besitzer an `slow`; in der Welt `flares` (aufgedeckte Stellen). Ich empfehle, `hull` und `flares` in die Prüfsumme aufzunehmen.

**KI-Wahl:** eine Funktion `pickTrick`, eine Frage je Einheit. Sie ersetzt den Filter auf Endungen „a"/„b" (`simpleAi.ts:1560-1563`), der bei Kniff-Kennungen nichts Sinnvolles auswählt. Wann die KI forscht, bleibt wie heute (12 % Nutzen). „Schwer" heißt: mindestens 40 % der gesehenen Gegner sind schwer.

| Einheit | Wenn … | dann | sonst |
|---|---|---|---|
| Scharfschütze | schwer | Fangschuss | Ruhige Hand |
| Plasmawerfer | schwer | Qualm | Abpraller |
| Nano-Heiler | zwei oder mehr eigene Schwere | Notschild | Heilwelle |
| Hover Scout | eigene Batterie lebt | Letztes Signal | Zielfunk |
| Batterie | kein Scout lebt | Leuchtmunition | Zweiter Schlag |
| Technogunner | schwer | Warmlaufen | Nachsetzen |
| Koloss | Gegner sind Myriaden | Stampfer | Volle Ladung |
| Drohnen | Hund lebt oder Gegner ist Technoclan | Übertakten | Ruhemodus bei Halten, sonst Ausschlachten |
| Hund | Kanone oder Katapult lebt | Witterung | Weiter Kreis |
| Sprengetopp | schwer | Bündelwurf | Anlauf |
| Myr-Kanone | schwer | Säuregeschoss | Nahabwehr |
| Katapult | Gegner ist Technoclan | Bollwerk | Weitwurf |
| Battlesphäre | gegnerische Batterie gesehen | Rollschild | Ersatzteile |
| Halmläufer | drei oder mehr leben | Meute | Wurfklinge |
| Borkenschützen | Scharfschütze oder Artillerie gesehen | Harzborke | Hinterhalt |
| Schlammwerfer | schwer | Schlammkruste | Großer Klumpen |
| Frostwächter | sechs oder mehr eigene Verbände je Lane | Weiter Schirm | Eissplitter |
| Steinwächter | Lane steht auf Front | Fels in der Brandung | Granitkern |

## 9. Entscheidungen für den Nutzer
1. **Lebensuhr kürzen (Grundwert, GO nötig)?** A: 30/105 s *(Empfehlung, −3 bis −6 %)*. B: 20/90 s, −8 bis −15 %. C: erst die Kniffe messen, dann entscheiden. Bei 12 : 76 gegen den Technoclan ist auch C gut vertretbar.
2. **Heiler ab Kaserne II (Grundwert, GO nötig)?** A: ja, jeder dritte Verband *(Empfehlung)*. B: ab III, dafür jeder zweite. C: nur das Verhalten ändern.
3. **Unterstützer bleiben hinter der Front?** A: ja, Heiler und Hund, vor den Kniffen *(Empfehlung, ohne das sind vier Kniffe und zwei Schlusssteine kaum zu spüren)*. B: nur der Heiler.
4. **Überträgt der Abpraller den Brand?** A: nein *(Empfehlung)*. B: ja, halb so lang. C: ja, voll, dann Abpraller auf ein Fünftel.
5. **Drohne mit drei Kniffen?** A: alle drei *(Empfehlung)*. B: nur Ruhemodus und Übertakten, einfacher.
6. **Elite-Scout entdoppeln?** A: deckt sein Ziel auf *(Empfehlung)*. B: lassen, wie es ist. C: Zielfunk streichen.
7. **Oberfläche:** A: Zeile klappt auf *(Empfehlung)*. B: Hinweiszone. C: Knöpfe in der Zeile. Dazu: K und 1–3 als Ausnahme von der Klick-Regel, ja *(Empfehlung)* oder nein?
8. **Terra-Former-Preis:** A: 140 bleibt, Kniffe entsprechend stärker *(Empfehlung, Budget gleich)*. B: 100, Budget der Fraktion sinkt auf 500.
9. **Namen:** „Nachsetzen", „Weiter Kreis", „Großer Klumpen", „Ersatzteile" sind Arbeitstitel. Gut so oder eigene?

## 10. Abweichungen von der Vorgabe
1. **Heiler:** Die Annahme „heilt nur den am schwersten Verletzten" stimmt nicht (`front.ts:59-74`). Die Welle ist trotzdem richtig, weil man sie sieht.
2. **Nicht jede Einheit hat eine Schadens-Option.** Heiler, Hund, Scout, Katapult, Battlesphäre und Steinwächter bekommen keine: Entweder fehlt die Waffe, oder es wäre ein stilles Plus.
3. **Witterung, Anlauf, Rollschild, Weitwurf bleiben, aber mit anderen Werten.** Unverändert wären drei davon kaum zu spüren.
4. **Keine dritte Option** außer bei der Drohne. Die dritten wirkten in denselben Lagen wie die zweiten. Beim Scout sind beide Nutzen, aber für verschiedene Lagen: im Verband und voraus.

## 11. Bauplan
Nach Lane-Bonus und Schlusssteinen. Die Zustands-Anzeige (Schritt 1) und das Verhalten der Unterstützer (Schritt 2) möglichst schon vorher.
1. **Zustands-Anzeige:** `render/hd2d/stateFx.ts`, `renderer3d.ts` (`drawUnits`, `processEvents`), `pfx.ts`. Mittel, einmal für alle Teile.
2. **Unterstützer hinter der Front:** `movement.ts` (`tankWait`, `flowDirection`), eigener Messlauf. Klein.
3. **Grundlage:** `factions.ts` (`trick()` mit `fork` und Art), `tricks.ts` (`TRICK`), `factory.ts` unverändert. Alle Stellen, die nur einen Kniff erwarten: `ctxPanel.ts:117`, `codex.ts:99`, `codexUnitData.ts:229`, `lexikonData.ts:116` und `:256`, `lexikonView.ts:270-291` und `:536`. Klein bis mittel.
4. **Oberfläche:** `ctxPanel.ts` (Variante A), `hudC.ts`, `game.ts` (K, 1–3, Gamepad-Bereich). Mittel.
5. **Technoclan:** `combat.ts` (Überschlag, Fangschuss, erste Salve), `hitmath.ts` (Qualm), `tricks.ts` (Welle, Schild, Stampfer, Zweiter Schlag), `visibility.ts` (`flares`), `verbund.ts` und `network.ts` (Elite-Scout). Groß.
6. **Myriaden:** `lifespan.ts`, `tricks.ts`, `movement.ts:79` (Ausnahme Anlauf), `combat.ts`, `myr.ts`. Dann **Terra-Former:** `combat.ts`, `terraform.ts:1209-1230`, `tricks.ts`. Je mittel.
7. **KI:** `simpleAi.ts` (`pickTrick`, zwei Filterstellen). Klein. **Texte:** Übersicht F1, `DESIGN.md` (hat heute keinen Abschnitt zu den Kniffen).

**Entfällt:** `plasmaBurn`, `callOut`, `ricochet` samt `pierce`-Effekt, `ram`, `lastBite` (`lifespan.ts:29-30`), `meadowWay`, `toughMud`, `coldCore`, dazu alle Teile für Gerufene (`tricks.ts:210-213`, `:256-259`, `:293-320`, `terraform.ts:1079`).

**Tests (`upgradesV2.test.ts`).** *Ändern:* Budget (`:34-46`) zählt je Einheit einmal und prüft, dass alle Optionen einer Einheit gleich viel kosten. Rollschild und Granitkern mit neuen Werten. *Löschen:* Abpraller der Batterie. *Neu:* je Kniff ein Test „mit gegen ohne"; zweite Option gesperrt, auch solange die erste läuft; Abbruch gibt sie frei; Unterstützer überholt die Front nicht; Abpraller setzt keinen Brand; gleiche Prüfsumme bei Wiederholung; die KI wählt für jede Einheit eine gültige Option.

**Messen:** Spiegelpaarung, eine Seite hat den Kniff ab Beginn. Ziel 50–58 % Siege, über 62 % bremsen, unter 48 % nachbessern. 40 Partien je Kniff ergeben rund ±8 Punkte, das trennt nur grob. 37 × 40 × 25 s sind rund 10 Stunden auf einem Kern, bei vier Prozessen knapp 3. Dazu je Kniff zählen, wie oft er auslöst und wie oft die KI ihn nimmt.

## Anhang: Doppelungen
„–" heißt keine. Ausrüstung gibt nur Zahlen (Stärke, Durchschlag, Schaden, Widerstand, Rüstung, Leben). Der Lane-Bonus betrifft nur Terra-Former.

| Einheit | Baustein / Elite | Schlussstein (neu) | Befund |
|---|---|---|---|
| Scharfschütze | Panzerjagd / erster Treffer doppelt | durchschlägt die Linie | Fangschuss wirkt am Ende, Elite am Anfang. Ruhige Hand verlängert auch die Linie: bewusst |
| Plasmawerfer | Fläche / Fläche 1,5 voll | Brand | Abpraller beginnt außerhalb der Fläche. Elite-Fläche 1,5 überlappt um 0,1 Kacheln: Abstand an die echte Fläche binden |
| Hover Scout | Zielmarkierung / markiert für alle | Orbitalschlag | **Zielfunk = Elite-Fassung**, siehe Entscheidung 6 |
| Batterie | Weitsicht / Sicht +3 | doppelte Reichweite | Leuchtmunition ergänzt beides |
| Drohnen | – | Brechstange | Ruhemodus hält Material dafür frisch: gewollt |
| Hund | – | Lane in Todeswut | Weiter Kreis vergrößert Heilung und Altersschutz, nicht die Wut |
| Sprengetopp | – | Explosion oder Mine | Anlauf passt zum Sprint des Steins |
| Myr-Kanone | – | Drohnen-Paket | Säure und Nahabwehr müssen auch mit Steinen wirken |
| Halmläufer | Lane: schneller | Rückzug, Wiederkehr | – (Weidegang doppelte sich, entfällt) |
| Borkenschützen | Lane: schwerer zu treffen | verwurzelt | Harzborke senkt Schaden, der Bonus die Trefferchance: beides zusammen prüfen |
| Schlammwerfer | Lane: Gegner schwächer | Versinken | Großer Klumpen verschlammt mehr Ziele: beschleunigt den Stein |
| Frostwächter | Lane: Gegner langsamer | vereist, mehr Schaden | Der Lane-Bonus darf für Eissplitter nicht als „gebremst" zählen, nur der eigene Treffer |
| Nano-Heiler | Selbstreparatur / heilt Nachbarn 2/s | baut Gefallene auf | – |
| Technogunner; Koloss | Durchschlag / senkt Rüstung; Panzerung / −20 % Schaden | Schild von vorn; fährt durch | – |
| Katapult; Battlesphäre; Steinwächter | –; –; Lane: mehr Durchschlag | Doppelwurf; Teilung; Erschütterung | – (beide Würfe müssen den Weitwurf erben, heute tut es der zweite nicht) |
