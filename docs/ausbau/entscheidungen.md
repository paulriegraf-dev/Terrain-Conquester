# Entscheidungen Ausbau-Umbau

Stand 01.01.2027. Fünf Vorschläge, untereinander abgeglichen. Jede Zeile nennt meine Empfehlung zuerst. Herleitungen stehen in den Vorschlägen: [Lane-Bonus](vorschlag-a-lanebonus.md) · [Technoclan](vorschlag-b1-technoclan.md) · [Myriaden](vorschlag-b2-myriaden.md) · [Terra-Former](vorschlag-b3-terraformer.md) · [Kniffe](vorschlag-c-kniffe.md).

**Fett** = weicht von deiner Vorgabe ab oder braucht ausdrücklich dein GO.

## Zuerst: Lane-Bonus (Teil A)

| Nr. | Frage | Empfehlung | Alternativen |
|---|---|---|---|
| A1 | Welchen Boden legen Fabrik-Streifen und Terraformer? | **Den führenden Boden der Lane.** Die Vorgabe bestimmt nur, welches Wesen gerufen wird. | Boden der Fabrik (deine Idee) · Vorgabe wie heute |
| A2 | Schwelle | 45 | 40 · 60 |
| A3 | Stärke | Schnee: Gegner −30 % Tempo · Matsch: Gegner −20 % Schaden · Wiese: +25 % Tempo · Wald: eine halbe Stufe schwerer zu treffen · Geröll: +1 Durchschlag | alles drei Viertel davon · kräftiger |
| A4 | Kann der Gegner den Bonus brechen? | Vorerst nein, erst messen | im umkämpften Gebiet überformen · zerstörter Terraformer nimmt vier Kacheln mit |
| A5 | Natürliche Wiese zählt erst, wenn man sie beansprucht | **Ja, zum normalen Kaufpreis.** Sonst ist ein Wiesen-Bonus in 10 von 18 Lanes in der Vorbereitung unmöglich. | so lassen |
| A6 | Kauf-Fläche | 2×2 behalten, acht statt vier gleichzeitig | alles lassen · 3×3 |
| A7 | Wetter | Mittlere Stärke, für beide Spieler sichtbar, im Renderer gezeichnet | nur ein Hauch · Sturm |
| A8 | Lane-Anzeige | In der Lanes-Zelle oben, dazu im Menü „Boden“ | Schild auf der Karte · nur im Menü |
| A9 | Sprung des Hainhüters | Fällt erst mit den Schlusssteinen weg, weil zwei bezahlte Dinge noch daran hängen | sofort |

Fällt mit Teil A weg: anwachsender Schneesturm, Geröllhagel, schnellere Schlammmonster samt längerer Leine, Heilung der Blühenden Wiese, längere Schwächung durch die Schlammschleuder, größere Frostwelle. Dazu rund zehn Regeln, die heute schon nie auslösen.

## Danach: Schlusssteine (Teil B)

### Vorarbeiten für alle drei Fraktionen
| Nr. | Was | Warum |
|---|---|---|
| B0a | Gemeinsame, animierte Zustands-Anzeige in der Standardgrafik | Dort werden heute weder Brand noch Schlamm, Wurzeln oder Frost gezeichnet. |
| B0b | **Heiler und Hund bleiben hinter der Front** (Verhalten, kein Grundwert) | Sie haben keine Waffe und laufen deshalb an der eigenen Linie vorbei. Zwei Schlusssteine hängen daran. |
| B0c | Neue Zustände in die Mehrspieler-Prüfsumme, Zeile „Zügel“ aus den Karten, Taste K im Standard-HUD reparieren | Die Anzeige verspricht „Taste K wählt“, der Code lässt sie dort nicht zu. |

### Technoclan
| Nr. | Frage | Empfehlung | Alternativen |
|---|---|---|---|
| B1 | Woher kommen die Heiler? | **Mit dem Stein schickt jede Kaserne einen mit** | Beimischung ab Kaserne I · nichts ändern |
| B2 | Orbitalschlag | alle 20 s, 90 Schaden, Umkreis 2, 1 s Vorwarnung | 15 s / 60 · 30 s / 120 |
| B3 | Koloss beim Rollen | **Schießt weiter**, als einzige Ausnahme von „stehen beim Schießen“ | rollt stumm |
| B4 | Batterie | **Nur der Grundwert doppelt** (7,5 → 15), Weitsicht und Elite kommen dazu | alles doppelt, dann HQ-Beschuss aus der eigenen Hälfte |
| B5 | Energieschild | Vordere Hälfte, gezielte Schüsse prallen ganz ab | schmaler · zusätzlich Rückprall |
| B6 | Scharfschütze | **Linie 9 Kacheln lang**, also weiter als die Waffe. Bis zur Reichweite brächte sie nur rund 20 %. Wälle bleiben heil. | – |
| B7 | Plasma | 5 s Brand, 3 % des vollen Lebens je Sekunde, mindestens 4, stapelt nicht | – |

### Myriaden
| Nr. | Frage | Empfehlung | Alternativen |
|---|---|---|---|
| B8 | Katapult | **Zwei Verspotter je Wurf bei normalem Nachladen.** „Wie heute“ senkt den Nachschub. | – |
| B9 | Brechstange | **Darf in die Basis springen und trifft das HQ voll**, höchstens eine je Lane alle 30 s | HQ halb · nur Vorfeld |
| B10 | Sprengetopp bei lohnender Gruppe | Rennt sofort hinein (ab zwei Verbänden oder einem Schweren) | wirft erst alle Ladungen |
| B11 | Minen hinter der Front | **Graben sich aus und rücken nach.** Minen zählen aufs Einheitenlimit. | bleiben liegen · verfallen nach 90 s |
| B12 | Myr-Kanone | Je Lane alle 30 s drei Drohnen-Verbände, kostenlos. Die kleinen Würfe entfallen. | 45 s · 20 s |
| B13 | Todeswut | Feuer ×1,5, Tempo ×1,3, die Lebensuhr läuft nicht schneller | – |

### Terra-Former
| Nr. | Frage | Empfehlung | Alternativen |
|---|---|---|---|
| B14 | Wald | **Wurzeln sperren 2 s auch das Schießen**, danach 4 s Ruhe. Nur festhalten bringt gegen Technoclan fast nichts. | 3 s fest und leichter zu treffen · nur fest |
| B15 | Wiese | Unter 50 % Leben zurück, 12 s Heilung, jedes Mal | einmal je Leben, 5 s · höchstens die halbe Lane |
| B16 | Geröll | Fläche als Eigenschaft der Waffe, trifft auch das HQ | nur Gebäude und Wälle |
| B17 | Matsch | Voll verschlammt: 15 Leben/s, bis der Schlamm ab ist | – |
| B18 | Schnee | +60 % Schaden von allen, 5 s, stapelt nicht | – |

### Für alle Fraktionen
| Nr. | Frage | Empfehlung |
|---|---|---|
| B19 | Messband je Stein | 60–70 % Siege im Spiegel derselben Fraktion. Unter 58 % nachbessern, über 72 % bremsen. Die drei Vorschläge nannten leicht verschiedene Bänder, dieses gilt für alle. |

### Abgleich, den ich selbst entschieden habe
- **Abgeprallt heißt nicht getroffen.** Schüsse, die der Energieschild abwehrt, wurzeln, vereisen und verbrennen nicht.
- **Keine Ausnahmen für Große.** Wurzeln und Schlamm halten auch Koloss, Sphäre und Brechstange auf.
- **Minen räumt alles mit Fläche**, auch Orbitalschlag und Geröll. Ein rollender Koloss löst sie aus.
- **„Lohnendes Ziel“** wird einmal gebaut und von Brechstange, Sprengetopp und Orbitalschlag genutzt.
- **Bremsen multiplizieren sich wie heute**, zusammen höchstens 60 %. Ob Schnee-Bonus plus Wurzeln zu viel wird, zeigt der Messlauf.
- **HQ-Schaden:** Brechstange, Batterie und Geröll treffen alle das HQ. Ich zähle den Anteil je Quelle mit.

## Zuletzt: Kniffe (Teil C)
37 Kniffe für 18 Einheiten, je zwei, nur die Drohne hat drei. Entscheiden musst du das erst, wenn die Schlusssteine stehen und gemessen sind.

| Nr. | Frage | Empfehlung |
|---|---|---|
| C1 | **Lebensuhr der Drohnen kürzen (Grundwert)** | Noch nicht. Erst die Kniffe messen, denn Myriaden verlieren gegen Technoclan schon heute klar. |
| C2 | **Heiler ab Kaserne II (Grundwert)** | Erst nach B0b und B1 entscheiden, vielleicht reicht das. |
| C3 | Plasma-Abpraller überträgt den Brand | Nein |
| C4 | Drohne mit drei Kniffen | Ja |
| C5 | Elite-Scout deckt sein Ziel zusätzlich auf | Ja, sonst ist er mit Zielfunk doppelt |
| C6 | Wahl in der Fabrik-Karte | Die Zeile klappt zu Karten auf |
| C7 | Preis der Terra-Former-Kniffe | 140 bleibt, die Kniffe werden dafür stärker |

## PixelLab
Lane-Bonus 0, Technoclan 7–12, Myriaden 7–11, Terra-Former 10–15, Kniffe rund 11 bis 15. Zusammen grob 35 bis 53 Generationen, verteilt über alle Teile.
