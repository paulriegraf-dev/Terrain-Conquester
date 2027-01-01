# Vorschlag A – Lane-Bonus der Terra-Former

Stand: 01.01.2027, Code b51746a. Nur Vorschlag, kein Spielcode. Zahlen mit „gemessen“ stammen aus eigenen Hilfsskripten (Ende von Abschnitt 10), alles andere ist gerechnet oder gelesen.

## 1. Kurz
- **Der Boden mit den meisten eigenen Kacheln (ab 45) gibt der ganzen Lane seinen Bonus**, für alle eigenen Truppen dort. Alle eigenen Kacheln zählen gleich, die Sonderregeln fallen weg.
- **Was du legst, breitet sich aus; was du vorgibst, wird gerufen.** Terraformer und Streifen legen den Boden, der in der Lane führt. Die Vorgabe bestimmt nur noch das gerufene Wesen. Ohne diese Trennung kippt das Wachstum den Bonus: Terraformer und Streifen legen zusammen 71 % aller Kacheln, Käufe nur 12 % (gemessen).
- **Beschwörungsflächen kehren nach dem Ödland als der Boden zurück, der vorher dort lag.** Das braucht kein neues Zustandsfeld.
- **Die Schwelle 45 ist billig und fällt von selbst:** 12 Käufe kosten 60 Energie. Die KI erreicht 45 ohne Zutun nach 5 Minuten in 2 von 3 Lanes, nach 12 Minuten in allen (gemessen). Ein Spieler kann ihn in der ersten Minute haben. Der Bonus ist also den größten Teil der Partie an und muss so bewertet werden.
- **Startwerte:** Schnee: Gegner 30 % langsamer · Matsch: Gegner 20 % weniger Schaden · Wiese: eigene 25 % schneller · Wald: eigene eine halbe Stufe schwerer zu treffen · Geröll: eigene +1 Durchschlag. Matsch, Wald und Geröll sind damit etwa gleich stark (13 bis 26 % besserer Tausch, gemessen).
- **Wiese geht auf natürlicher Wiese heute nicht:** In 10 von 18 Lanes lässt sie sich in der Vorbereitung gar nicht legen. Terra-Former sollen natürliche Wiese als eigene beanspruchen dürfen.
- **Die heutige Lane-Anzeige ist im Standard-HUD unsichtbar** und muss neu gebaut werden, nicht nur angepasst.
- Zu entscheiden: Streifen, Schwelle, Stärke der Boni, Wiese, Wetter, Anzeige, Gegenwehr (Abschnitt 9).

## 2. Die Regel
**Kartentext:** „Liegen in einer Lane 45 eigene Kacheln eines Bodens, hilft er dort allen deinen Truppen.“

### 2.1 Was zählt
| Kachel | heute | neu |
|---|---|---|
| gekauft, vorbereitet, geformt, Streifen | 1 | 1 |
| im Kampf geformt (Schlammbett, Weißer Tod) | erst nach 30 s (`synergy.ts:137–138`) | 1, sofort |
| Matsch aus Treffern der Schlammschleuder | 1, sofort (`terraform.ts:1236–1246`) | 1 |
| Ödland aus eigenem Ruf | zählt als alter Boden (`synergy.ts:131–135`) | bleibt so |
| unter einem Erdwall | 0 (Gelände ist „Wall“) | 0 |
| in der Basiszone | 1 | 1 |

Gewichte gibt es heute keine. `triple` (1,5) steht noch in `rules.ts:635`, wirkt aber nirgends.

### 2.2 Wer führt
1. Alle 5 s wird gezählt (wie heute, `synergy.ts:76`).
2. Der Boden mit den meisten Kacheln gewinnt, sobald er mindestens 45 hat.
3. **Gleichstand ohne Flackern:** Der amtierende Boden bleibt, bis ein anderer 4 Kacheln mehr hat (ein Kauf). Gibt es keinen amtierenden, gilt die feste Reihenfolge aus `SYNERGY_GROUNDS`. Die Sonderregel „Fabrik Stufe III setzt ihre Linie durch“ (`synergy.ts:179`, `194`) fällt weg.
4. Fällt der amtierende Boden unter 45 und ein anderer hat 45, wechselt der Bonus sofort. Sonst läuft er 30 s nach, wie heute.

Als Gedächtnis dient das vorhandene `world.synergy[p].lanes`. Kein neues Feld, kein Zufallszug.

**Umschwenken** bleibt möglich: Eine überkaufte Kachel zählt doppelt (einer weniger, einer mehr). Führt ein Boden mit 96 (KI-Mittel nach 12 Minuten), reichen 50 Kacheln, also 13 Käufe für 65 Energie.

### 2.3 Vorgabe, Terraformer, Ödland
**Kartentext im Menü „Boden“:** „Wähle, welches Wesen die Terraformer dieser Lane rufen. Dein Boden bleibt liegen.“

- **Ruf:** `specialFor` (`terraform.ts:331`) nimmt zuerst die Vorgabe, erst ohne Vorgabe den Boden des Blocks. Heute entscheidet immer der Block.
- **Formen:** `formerGround` (`terraform.ts:318`) nimmt den führenden eigenen Boden der Lane (auch unter 45), dann die Vorgabe, dann den Boden der Fabrik. Heute steht die Vorgabe vorn. Der führende Boden wird beim Zählen mitberechnet, nicht gespeichert.
- **Kein Umformen mehr:** `rechoose` (`terraform.ts:367`) entfällt. Eigene Blöcke jeder Linie tragen seit `anyLineBlock` ohnehin jeden Ruf (`terraform.ts:387–393`).
- **Rückkehr:** Läuft das Ödland ab, setzt `expireWaste` (`terraform.ts:203–214`) den Boden aus `wasteGround` und `formed = Besitzer`. Heute setzt es den natürlichen Boden der Karte, die Kachel gehört dann niemandem.

| Sonderfall | Ergebnis |
|---|---|
| Kein eigener Boden lag dort | Kommt nicht vor: Ein Block besteht immer aus vier eigenen Kacheln. Auf neutralem Grund formt der Terraformer sie zuerst. |
| Gegner will die Fläche umformen | Im Ödland gesperrt (`abilities.ts:335`). Danach gelten die normalen Regeln, überformt er sie, ist sie seine. |
| Zweite Beschwörung darüber | Erst nach dem Ödland möglich, dann wieder mit demselben Boden. |
| Erdwall auf Ödland | Heute löscht `expireWaste` den Merker, obwohl der Wall noch steht, und `removeWall` (`abilities.ts:304–306`) holt den natürlichen Boden. Neu: Merker bleiben, bis der Wall fällt. |

**Mehrspieler und Wiederholungen:** `wasteUntil`, `wasteOwner` und `wasteGround` gibt es schon (`world.ts:478–485`), die Vorgabe ist schon ein Befehl. Die Prüfsumme enthält das Gelände, aber weder `formed` noch `wasteGround` (`hash.ts:86–89`). Eine Abweichung dort fiele erst nach bis zu 150 s auf. Empfehlung: beide Felder in den Bereich „gelaende“ aufnehmen. Alte Wiederholungen laufen mit den neuen Regeln anders, wie bei jeder Regeländerung.

**Abnahme-Beispiel durchgespielt:** 48 Schnee liegen, Vorgabe „Wiese“. Der Terraformer ruft auf einem Schnee-Block einen Steppenjäger. Die vier Kacheln zählen im Ödland als Schnee und kehren als Schnee zurück. Neue Kacheln werden Schnee. Der Bonus steht durchgehend.

**Risiko:** Zurückgekehrte Kacheln sind eigene, also keine „Arbeit“ mehr. Heute liegen 52 von 230 selbst geformten Kacheln je Partie auf altem Ödland (23 %, gemessen). Im schlimmsten Fall sinken die Rufe um denselben Anteil, von rund 70 auf 54 je 12 Minuten. Fallen sie im Messlauf um mehr als 10 %, zählt das Auffrischen einer zurückgekehrten Kachel als Arbeit.

## 3. Schwelle, Kosten, Fläche
### 3.1 Kacheln je Lane (gezählt)
| Karte | Lane gesamt | eigene Hälfte | davon Basiszone |
|---|---|---|---|
| Felsenpass | 354–390 | 177–195 | 23–38 |
| Schluchttal | 374–408 | 187–204 | 23–38 |
| Felsenpass groß | 574–696 | 287–348 | 36–60 |
| Schluchttal groß | 668–728 | 334–364 | 36–60 |
| Steilküste | 390–402 | 207–212 | 23–46 |
| Schluchtenland | 394–400 | 187–188 | 23–42 |

45 Kacheln sind rund ein Viertel der eigenen Hälfte einer kleinen Karte und ein Siebtel auf einer großen.

### 3.2 Was die KI heute besitzt (10 Partien auf allen 6 Karten, je Lane)
| Minute | führender Boden, Mittel (Spanne) | alle eigenen | Lanes ab 45 |
|---|---|---|---|
| 0 | 14 (6–27) | 29 | 0 |
| 2 | 21 (13–35) | 37 | 0 |
| 5 | 51 (25–81) | 85 | 2,0 von 3 |
| 8 | 76 (26–125) | 132 | 2,4 von 3 |
| 12 | 96 (20–146) | 168 | 2,9 von 3 |

Herkunft je 12 Minuten: Streifen 318 (41 %), Terraformer 230 (30 %), Käufe 95 (12 %), Vorbereitung 82 (11 %), Übriges 47. Der Bonus wäre 58 % der Lane-Zeit an, mit der heutigen Schwelle 12 sind es 96 %. Der Gegner hat in allen zehn Partien **keine einzige** Kachel weggenommen.

Zwei engere Zählweisen habe ich in drei Partien mitgezählt: ohne Basiszone und ohne Kacheln, über die der Gegner gerade das Gebiet hält. Der Bonus wäre praktisch gleich lange an (59 % statt 59 %). Die einfache Regel „jede eigene Kachel zählt“ genügt also.

### 3.3 Was 45 Kacheln kosten
- Ein Kauf (2×2) kostet in der eigenen Hälfte 5 Energie statt 7 (`rules.ts:637`) und dauert 2 s, vier laufen gleichzeitig.
- 45 Kacheln = 12 Käufe = **60 Energie**, etwa 6 s Bauzeit. Das ist der Preis einer Fabrik oder 17 s Einkommen zu Beginn (3,5 je Sekunde).
- **Vorbereitung:** 11 Flächen zu 3×3 sind höchstens 99 Kacheln. Fünf Flächen ergeben genau 45. Zwei Lanes gehen also auf jeder Karte (außer mit Wiese, siehe 3.5), mit einer Fläche Reserve, aber ohne Spielraum: Liegt eine Fläche halb auf Fels oder auf gleichem Boden, fehlen Kacheln. Mit sechs Flächen sind es 54.
- **Drei Lanes:** Nach der Vorbereitung fehlen der dritten 36 Kacheln = 9 Käufe = 45 Energie. Bei 150 Startenergie geht das in der ersten halben Minute. Das darf so sein, es kostet dann fast eine Fabrik. Man kann drei Lanes also halten; die Boni müssen deshalb schwach genug für Dauerbetrieb sein.

### 3.4 Kauf-Fläche: 2×2 behalten
| Fläche | Preis für 45 Kacheln | Folge |
|---|---|---|
| 2×2 (heute) | 60 | passt genau auf einen Ruf-Block |
| 3×3 zum selben Preis | 25 | Schwelle praktisch geschenkt, Rufe billiger |
| 3×3 zum 2,25-fachen Preis | 55 | gleicher Preis je Kachel, aber gröber und für einen Ruf zu groß |

Ziehen mit gedrückter Maustaste malt schon heute fortlaufend (`game.ts:845`, `1899–1917`). Zwölf Klicks braucht es also nicht. Es bremst nur die Grenze von vier Flächen gleichzeitig (`abilities.ts:394`): Was darüber liegt, wird beim Ziehen still verworfen. Empfehlung: Fläche und Preis lassen, die Grenze nur für Terra-Former auf 8 heben. Technoclan und Myriaden bleiben unberührt.

### 3.5 Wiese auf Wiese
`prep.ts:48` überspringt Kacheln, die schon diesen Boden haben, `abilities.ts:332` lehnt den Kauf ab. Natürliche Wiese wird so nie eigene. In der Vorbereitung ist ein Wiesen-Bonus deshalb in 10 von 18 Lanes unmöglich (ganz Steilküste und Schluchtenland, sonst je eine Lane). Terraformer dürfen es dagegen schon heute. Neu: Terra-Former dürfen natürlichen Boden derselben Art als eigenen kaufen oder vorbereiten, zum normalen Preis.

## 4. Fabrik-Streifen
Ein Streifen legt alle 6 s eine Kachel, also 10 je Minute und Fabrik (`terraform.ts:238–255`).

| Variante | Folge |
|---|---|
| **A: führender Boden der Lane (Empfehlung)** | Dein Boden wächst mit. Erst wenn in der Lane nichts liegt, der Boden der Fabrik. |
| B: immer der Boden der Fabrik (deine Idee) | Eine fremde Fabrik holt 45 Kacheln in 4½ Minuten ein. Danach entscheidet der Fabrikbau über den Bonus, nicht das Gelände. |
| C: wie heute, folgt der Vorgabe | Bricht das Abnahme-Beispiel: Vorgabe „Wiese“ würde den Schnee überholen. |

Preis von A: Wächter stehen seltener auf ihrem eigenen Linien-Boden (zum Beispiel Halmläufer ohne ihre 30 % Tempo auf Wiese), wenn Fabrik und Lane nicht zusammenpassen. Wer beides will, baut die passende Fabrik.

## 5. Die fünf Boni
| Boden | Kartentext | Startwert | Eingriff |
|---|---|---|---|
| Schnee | „Gegner kommen in dieser Lane nur langsam voran.“ | Tempo −30 % | `synergySpeedFactor`, `synergy.ts:233` |
| Matsch | „Gegner richten in dieser Lane weniger Schaden an.“ | Schaden −20 % | `damagePerWound`, `combat.ts:606`, und geworfene Ladungen (`480`) |
| Wiese | „Deine Truppen sind in dieser Lane schneller.“ | Tempo +25 % | außerhalb des Deckels, `movement.ts:79` |
| Wald | „Deine Truppen sind in dieser Lane schwerer zu treffen.“ | Ausweichen +0,5 | `defenseOf`, `hitmath.ts:100` |
| Geröll | „Deine Truppen durchschlagen in dieser Lane Panzerung besser.“ | Durchschlag +1 | `synergyApBonus`, `combat.ts:140` |

Der Bonus gilt auf der ganzen Länge der Lane, auch in der gegnerischen Hälfte, für alle Einheiten (wie heute nach Zeile, `synergy.ts:207`). Eine halbe Stufe Ausweichen geht, weil der Kampf mit Erwartungswerten rechnet (`hitmath.ts:39`).

**Gemeinsames Maß:** Tauschwert, also vernichteter Gegnerwert je verlorenem eigenen Wert, gegen denselben Kampf ohne Bonus. Der Bonus wurde im Hilfsskript nachgestellt, nicht ins Spiel gebaut. Ladungen der Sprengetöpfe waren dabei vom Matsch-Abzug nicht erfasst.

| Bonus | stehendes Gefecht: Tausch (Technoclan / Myriaden) | laufende Front: Geländegewinn | laufende Front: Tausch |
|---|---|---|---|
| Matsch −20 % | +13 % / +16 % | +1,9 / +1,8 Kacheln | +25 % / +16 % |
| Wald +0,5 | +17 % / +19 % | nicht gemessen | nicht gemessen |
| Wald +1 | **+34 % / +35 %** | nicht gemessen | nicht gemessen |
| Geröll +1 | +14 % / +26 % | nicht gemessen | nicht gemessen |
| Geröll +2 | +20 % / +36 % | nicht gemessen | nicht gemessen |
| Schnee | bei −25 %: +3 % / 0 % | bei −30 %: +4,5 / +1,7 Kacheln | bei −30 %: +29 % / −10 % |
| Wiese | bei +25 %: +1 % / −1 % | bei +35 %: **+6,9 / +4,2 Kacheln** | bei +35 %: +41 % / +5 % |

Streuung: stehendes Gefecht ±7 Prozentpunkte (48 Kämpfe je Wert), Front ±1,4 Kacheln und ±7 bis 12 Punkte (24 Kämpfe). Kleine Unterschiede bedeuten also nichts.

- **Wald +1, der heutige Wert, wäre für die ganze Lane doppelt so stark wie Matsch.** Deshalb die halbe Stufe.
- **Schnee und Wiese helfen im stehenden Gefecht gar nicht.** Ihr Wert ist Gelände und Nachschub: 18 Kacheln vom Basisrand zur Mitte dauern für einen Frostwächter mit Wiese 16 statt 20 s, für einen Scharfschützen im Schnee 20 statt 14 s.
- **Wiese +35 % war der stärkste Wert an der Front**, darum der Start bei +25 %. Dieser Wert ist an der Front nicht gemessen.
- **Schnee gegen Myriaden** ist der schwächste Fall. Die Lebensuhr der Drohnen (120 s) läuft auf dem Weg zwar weiter, im Tausch kam davon nichts an.
- **Geröll** lässt nach, wo die Rüstung schon durchbrochen ist: Frontbrecher gewinnen gegen Technoclan 7 %, Schlammwerfer 30 % (gerechnet). Naturkraft II gibt Gerufenen schon +1, der Bonus hilft danach vor allem Wächtern.

### Doppelungen
- **Matsch:** gleicher Gedanke wie die Schwächung der Schlammschleuder (−25 % Schaden, 3 s, `units.ts:572`). Beides zusammen ergibt −40 %. Vertretbar, weil die Schwächung nur Getroffene betrifft.
- **Schnee:** kommt zu den Treffern der Frostwächter und zum Gelände dazu. Die Untergrenze von 40 % Tempo für Bremsen gilt schon (`terraform.ts:165`), das Gelände kommt extra dazu.
- **Wiese:** Alle Tempo-Boni sind zusammen auf 35 % gedeckelt (`movement.ts:79`). Steppenjäger und Halmläufer auf Wiese nutzen davon schon 30 %, es blieben nur 4 % Gewinn. Der Lane-Bonus muss deshalb außerhalb des Deckels wirken, wie der Rückzugs-Bonus in derselben Datei.
- **Wald:** Die Deckung auf Waldkacheln (+1 Rüstung, `hitmath.ts:89`) bleibt als Gelände-Eigenschaft. Das heutige +1 Ausweichen auf eigenem Wald geht im Lane-Bonus auf.
- **Schlusssteine Teil B:** Wald (Wurzeln) und Matsch (Versinken) halten ebenfalls Gegner auf, Schnee macht verwundbar. Kein Schlussstein wiederholt einen Lane-Bonus. Zusammen mit Schnee-Bonus und Wurzeln droht aber Dauerkontrolle; das gehört in den Messlauf von Teil B.

**Woran man falsche Werte erkennt:** Siegquote „mit“ minus „ohne“ über 8 Punkte: alle Werte um ein Viertel senken. Unterschied zwischen dem besten und schlechtesten Boden über 10 Punkte: nur diesen Boden anpassen.

## 6. Darstellung
### 6.1 Wetter über der Lane
Heute gibt es kein Wetter. Passende Teilchen sind schon gezeichnet, aber nur an den fünf Fabriken (`buildingFx.ts:40–104`): Schnee, Blätter, Pollen, Staub, Blasen. Daraus entsteht alles, PixelLab ist nicht nötig (0 Generationen).

| Boden | Was sich bewegt | Dauer je Teilchen |
|---|---|---|
| Schnee | Flocken treiben schräg, am Boden zieht feiner Schneestaub | 3 s |
| Matsch | dünner Regen, kleine Spritzer am Boden | 0,6 s |
| Wiese | Pollen und Halme wehen in Marschrichtung | 3,5 s |
| Wald | Blätter trudeln herab | 4 s |
| Geröll | flache Staubböen ziehen quer | 2 s |

- **Beginn und Wechsel:** eine Welle läuft in 1,5 s vom HQ zur Front und lässt das Wetter zurück. **Nachlauf:** In 30 s werden die Teilchen weniger. **Ende:** aus.
- **Gleichzeitig:** höchstens 3 Wetter (6 bei Terra-Former gegen Terra-Former, dann jedes nur in der Hälfte seines Besitzers).
- **Technik:** ein Netz je Lane nach dem Muster der Bäume (`renderer3d.ts:1134`), ein Zeichenaufruf, Bewegung im Shader. Die Sprites der Fabriken sind dafür zu teuer, weil jedes ein eigenes Objekt ist.
- **Lesbarkeit bei 54 bis 79 Verbänden:** Teilchen liegen hinter den Einheiten und Lebensbalken, höchstens 2 Bildpunkte groß, nie weiß über Figuren. In der Kartenansicht kein Wetter, nur das Boden-Symbol.
- **Für beide Spieler sichtbar**, sonst versteht der Gegner nicht, warum er langsam ist.
- **Nebenfund:** Frostwelle, Wurzeln und Ruf zeichnet nur der klassische Renderer (`renderer.ts:195`). In der Standard-Ansicht verarbeitet `renderer3d.ts:2170–2190` nur Schuss, Heilung und Tod. Das betrifft vor allem Teil B.

| Variante | Teilchen je Lane | Wirkung |
|---|---|---|
| A: Hauch | 40 | nur an der Luft zu sehen, Boden unverändert |
| **B: Wetter (Empfehlung)** | 120 nah, 60 fern | auf einen Blick zu erkennen, dazu ein leichter Farbton am Boden |
| C: Sturm | 300 und Schleier | eindrucksvoll, verdeckt aber Kämpfe |

### 6.2 Lane-Anzeige
Die heutige Zeile „Oben · 7/12 Wald“ (`hud.ts:725`) erscheint nur, wenn nichts ausgewählt ist. Das Feld, in dem sie steht, ist im Standard-HUD aber nur sichtbar, wenn etwas ausgewählt ist (`styles.css:1318–1321`, `hudC.ts:413`). Man sieht sie also nie. Im Code geprüft, nicht im laufenden Spiel.

```
A (Empfehlung) – in der Lanes-Zelle oben        B – Schild am Lane-Anfang auf der Karte
O  ▶ Front    ❄ ███████░░ 38                    ┌──────────────┐
M  ■ Halten   ❄ 61 ✓                            │ ❄ 38/45      │
U  ▶ Front    ♣ 47 ✓ (noch 12 s)                └──────────────┘

C – nur im Menü „Boden“
Oben   liegt: Schnee 38/45    ruft: Wiese
```
A zeigt immer alles auf einen Blick, C kommt als Ergänzung dazu, weil dort die Vorgabe gewählt wird. Über der Schwelle steht ein Haken, im Nachlauf die Restzeit.

## 7. Was von den heutigen Synergien wegfällt
| Wirkung heute | Stärke | Stelle | Urteil |
|---|---|---|---|
| Wurzelnetz: Hainhüter springt zwischen Waldflächen | alle 20 s, Chance 30 % | `terraform.ts:1115–1171` | fällt mit Teil B weg |
| Wald: Fernschützen treffen 1 schwerer, nur auf eigenem Wald | +1 | `synergy.ts:260`, `hitmath.ts:100` | wandert in den Wald-Bonus |
| Schneesturm: Gegner langsamer | −10 %, auf Schnee bis −46 % | `synergy.ts:236–239`, `297` | wandert, ohne Anwachsen |
| Schnee: Frostwelle weiter | +1 Radius | `terraform.ts:1079` | fällt weg |
| Matsch: Gelege doppelt so schnell | ×2 | `synergy.ts:270`, `terraform.ts:1008` | fällt weg |
| Matsch: längere Leine | +3 Kacheln | `synergy.ts:275`, `terraform.ts:1053` | fällt weg |
| Matsch: Schwächung hält länger | +1 s | `terraform.ts:1231` | fällt weg |
| Geröllhagel | 3 Schaden/s auf Geröll | `synergy.ts:300` | fällt weg |
| Geröll: Frontbrecher Durchschlag | +1 | `synergy.ts:250` | wandert, gilt für alle |
| Blühende Wiese: Heilung | 2 %/s außer Kampf | `synergy.ts:303–305` | fällt weg (Heilung kommt mit dem Wiesen-Schlussstein) |
| Wiese: Steppenjäger schneller | +10 % | `synergy.ts:240` | wandert, gilt für alle |

**Bleibt:** der Zeitschaden `e.dot` in derselben Schleife (`synergy.ts:294`), der Granitkern braucht ihn (`tricks.ts:313`).

**Schon heute tot, kann mit weg:** `hasSynergy` mit zwei Böden ist immer falsch, deshalb feuern Raureif (`terraform.ts:1083`), Felswurzeln (`1160–1167`), Schlammlawine (`1233`) und die Bremse der Schlammmonster (`1249`) nie. Ohne Wirkung sind auch `synergyPower`, `synergyDamageFactor`, `synergySaveBonus`, `synergyCamouflage`, `synergyProduction` und `triple`.

## 8. Abweichungen von der Vorgabe
- **Streifen** folgen nicht der Fabrik, sondern der Lane. Grund: Streifen legen 41 % aller Kacheln, mehr als alles, was der Spieler selbst legt.
- **Terraformer formen nicht die Vorgabe**, sie rufen sie nur. Grund: Sonst kippt das eigene Wachstum den Bonus und das Abnahme-Beispiel scheitert.
- **Sprung des Hainhüters bleibt bis Teil B.** Kniff „Harzborke“ (`tricks.ts:257`) und Schlussstein „Wurzelgriff“ (`terraform.ts:1170`) wirken nur nach einem Sprung. Fällt er vorher weg, sind beide bezahlt und wirkungslos.

## 9. Entscheidungen für den Nutzer
1. **Streifen und Terraformer legen den führenden Boden der Lane?** Empfehlung ja (4 A). Varianten: Fabrik-Boden (B), wie heute (C).
2. **Schwelle.** Empfehlung 45 als Start. Varianten: 40 (fünf Flächen reichen auch mit etwas Verschnitt), 60 (aus der Vorbereitung nur eine Lane, alle drei kosten 105 statt 45 Energie).
3. **Stärke der Boni.** Empfehlung: Tabelle in Abschnitt 5. Varianten: vorsichtig (alle Werte drei Viertel, wenn dir ein Dauerbonus zu viel ist) oder kräftig (Wald +1, Matsch −35 %, Geröll +2, Schnee −40 %, Wiese +35 %; dann müssten Grundwerte der Terra-Former sinken, das braucht dein GO).
4. **Darf der Gegner den Bonus brechen?** Heute passiert das nie: In gegnerischem Gebiet darf niemand formen (`abilities.ts:30–46`), und gegen Terra-Former formt die KI kaum (`simpleAi.ts:2979`). Empfehlung: erst einmal so lassen und messen. Varianten: Gegner dürfen im umkämpften Gebiet überformen und die KI tut es auch; oder ein zerstörter Terraformer nimmt seine letzten vier Kacheln mit.
5. **Natürliche Wiese beanspruchen** (3.5)? Empfehlung ja, zum normalen Preis.
6. **Kauf-Fläche.** Empfehlung 2×2 behalten, acht statt vier Flächen gleichzeitig. Variante: alles lassen.
7. **Wetter** A, B oder C? Empfehlung B, für beide Spieler sichtbar.
8. **Anzeige** A, B oder C? Empfehlung A, dazu C im Menü.
9. **Hainhüter-Sprung schon in Teil A entfernen?** Empfehlung: erst zusammen mit Teil B (Abschnitt 8).

## 10. Bauplan
| Schritt | Dateien | Größe |
|---|---|---|
| 1. Zählen, Führen, Gleichstand | `synergy.ts` (`laneCounts`, `computeSynergy`, `withHysteresis`), `rules.ts` | klein |
| 2. Ödland, Vorgabe, Streifen | `terraform.ts` (`expireWaste`, `specialFor`, `formerGround`, `convertible`, `updateStripes`), `abilities.ts` (`removeWall`), `hash.ts` | mittel |
| 3. Fünf Boni, alte Wirkungen raus | `synergy.ts`, `combat.ts:606`, `480`, `140` und `202` (Durchschuss rechnet heute ohne Bonus), `hitmath.ts:100`, `movement.ts:79`, `terraform.ts` | mittel |
| 4. Wiese beanspruchen, acht Flächen | `prep.ts:48`, `abilities.ts:332` und `394` | klein |
| 5. Anzeige, Menü, Übersicht | `hudC.ts`, `hud.ts`, `commands.ts:170` und `276–301`, `codex.ts:544`, `lexikonView.ts:607–635` | mittel |
| 6. Wetter | `renderer3d.ts`, neue Datei `weather.ts` | groß |
| 7. KI | `simpleAi.ts` | mittel |
| 8. Messen | `scripts/lanelauf.ts` | klein |

**Tests neu:** Abnahme-Beispiel; jeder Boden zählt gleich; Vorsprung von 4 Kacheln; Rückkehr nach dem Ödland, auch unter einem Wall; Streifen und Terraformer legen den führenden Boden; je Bonus ein Test mit und ohne; Wiese auf Wiese; gleicher Lauf, gleiche Prüfsumme.
**Tests ändern:** `tfSynergy`, `laneNachlauf`, `nachpatch28` (Zeile 63: Umformen entfällt), `terraformer` (Ödland-Test: heute kehrt der natürliche Boden zurück), `wall:55`, `schlusssteine:65`, `terraUmbau:25`, `naturspeicher:71`, `kiPlaene:23` und `45`, `ai:59`. **Löschen:** die Testfälle zu Geröllhagel, anwachsendem Schneesturm und Heilung. Das Gelege selbst bleibt, nur die Verdopplung fällt weg.

**KI:**
- Sie kauft heute nur, wenn höchstens 8 Kacheln fehlen (`simpleAi.ts:2230`). Bei Schwelle 45 würde sie nie anfangen. Neu: ab der dritten Fabrik eine Lane nach der anderen auf 45 kaufen, Obergrenze 12 Käufe je Lane.
- Vorbereitung: je fünf Flächen Plan-Boden in zwei Lanes. Ein ähnlicher Versuch (`tfPrep`) war mit 8 zu 16 Siegen schlechter als 14 zu 9 ohne ihn (`DESIGN.md:1237`), gehört also einzeln gemessen.
- Sie setzt die Vorgabe nie. Neu: Bonus-Boden nach Plan, Ruf nach Konter (`COUNTER_LINE`, `plans.ts:56`).
- Nebenbei: Der Schutz der Fabrik, die die Lane-Farbe trägt (`simpleAi.ts:2718`), greift nie, weil er das tote Feld `syn.base` abfragt.

**Messlauf:** `lanelauf.ts` misst heute `synergy.base` (`:39`) und meldet deshalb immer 0 % aktiv. Neu: gleiche Startwerte einmal mit allen Boni, einmal mit Boni auf null, sonst gleiche Regeln; 6 Karten × 2 Gegner × 2 Seiten × 2 Startwerte = 48 Partien je Lauf. Dazu fünf kurze Läufe, in denen nur ein Boden wirkt. Ausgabe: Siegquote, Rundenlänge, Anteil der Zeit mit Bonus, Bodenwechsel je Partie, Rufe, Kacheln nach Herkunft.

**Hilfsskripte** (nicht im Repo): – `karten.ts` (Kacheln), `kacheln.mts` und `kacheln2.mts` (Partien), `boni.mts` (Rechnung), `gefecht2.mts` (stehendes Gefecht), `front.mts` (laufende Front). Ein erster Ansatz (`gefecht.mts`) streute zu stark, seine Werte sind verworfen.
