# Vorschlag B3: fünf Schlusssteine der Terra-Former

Stand 01.01.2027, Code = Branch `feat/ausbau-umbau`. Nur Vorschlag, nichts gebaut.

## 1. Kurz

- Fünf Karten, je **eine** Regel für Wächter und Gerufenen der Linie. Überall gültig, ohne Bodenbedingung, ohne Knopf. Deine Sätze bleiben alle fünf.
- Gemeinsame Größe ist der **Kampfkraft-Faktor** (Schaden × Haltbarkeit des Heeres). Ziel: **rund ×1,5** je Stein, gegen jede Gegnergruppe etwa ×1,2 oder mehr. Zum Vergleich: Ausrüstung I bringt ×1,2–1,8, Ausrüstung II ×1,8–2,4 (`docs/review/anhang-upgrades.md`).
- Im Labor mit den Startwerten: Wiese ×1,7 · Matsch ×1,6 · Geröll ×1,45 · Schnee ×1,4 · Wald ×1,3. Kein Stein ist gegen eine Fraktion wertlos, der schwächste Einzelwert ist ×1,17.
- **Wald geht nur, wenn die Wurzeln auch das Schießen sperren.** Hält der Griff nur die Bewegung an, bringt er gegen den Technoclan fast nichts (×1,0 bis ×1,1).
- **Geröll: „jeder Treffer" wird eine Dauereigenschaft der Waffe** (jeder Schuss hat Fläche), kein Ereignis je Schuss. Dein Satz bleibt.
- **Überraschung:** Die heutige Grafik (HD-2D) zeigt Verschlammung, Wurzeln, Frost und Schlussstein-Symbole überhaupt nicht. Alle fünf Effekte brauchen zuerst eine Zustands-Anzeige.
- Der Rückstand der Terra-Former (14–36 % Siege) wird **nicht** über stärkere Steine ausgeglichen.

Zu entscheiden: Wurzeln sperren Schießen (E1) · Wiese beliebig oft (E2) · Geröll trifft das HQ (E3) · Schlammmonster (E4) · Zielband (E5) · Grafikweg (E6).

## 2. Grundlagen für alle fünf

### Messung der Stärke

Labor mit der echten Simulation, die Steine von außen nachgebildet (`src/` unberührt): 5 Wächter + 2 Gerufene einer Linie + 4 Wächter der übrigen Linien, Lane Mitte, beide Seiten im Vorstoß. Gesucht ist, um wie viel mehr Leben der Gegner haben darf, bis der Kampf ausgeglichen ist. Dieses Verhältnis mit/ohne Stein ist der Faktor.

| Stein (Startwerte) | TC gemischt | TC schwer | TC klein | Myr gemischt | Myr Drohnen | Myr Sphären | Mittel |
|---|---|---|---|---|---|---|---|
| Wiese (50 %, 12 s) | 1,69 | 1,37 | 2,43 | 1,44 | 2,31 | 1,17 | **1,67** |
| Wald (2 s fest, 4 s frei, ohne Schießen) | 1,23 | 1,17 | 1,37 | 1,44 | 1,37 | 1,44 | **1,33** |
| Matsch (15 Leben/s) | 1,73 | 1,87 | 1,44 | 1,63 | 1,37 | 1,78 | **1,63** |
| Schnee (+60 %, 5 s) | 1,60 | 1,37 | 1,17 | 1,44 | 1,52 | 1,44 | **1,42** |
| Geröll (Fläche 1,6 / 2,0) | 1,44 | 1,30 | 1,37 | 1,37 | 2,19 | 1,23 | **1,45** |

TC gemischt = 3 Gunner, 1 Koloss, 2 Scharfschützen, 2 Plasma, 1 Batterie · TC schwer = 4 Gunner, 2 Koloss · TC klein = je 1 Gunner, Koloss, Scharfschütze, Plasma · Myr gemischt = 7 Drohnen, 2 Hunde, 1 Sphäre, 1 Kanone · Drohnen = 14 Verbände · Sphären = 3 Sphären, 3 Drohnen. Mittel = geometrisch.

**Grenzen:** 4 Gefechte je Messpunkt, Unschärfe je Zelle grob ±10–15 %. Ohne Ausrüstung, Lane-Bonus, eigenen Boden, KI und die neuen Steine des Gegners. Die Zahlen taugen zum Vergleich der Steine, nicht als Siegquote.

### Verfügbarkeit

- Alle fünf Karten sind ab 10:00 wählbar (mit gehaltener Mitte frühestens 9:00). `checkKeystone` (`keystone.ts:458`) prüft nur das Guthaben, keine Fabrik.
- Wirkung hat ein Stein nur mit Verbänden der Linie. Wächter: Fabrik der Linie, Stufe I reicht. Gerufene: Terraformer plus 2×2-Block eigener Boden dieser Art.
- Damit gibt es keine Hürde wie beim Nano-Heiler (erst Kaserne III).

### Wo die Regeln einhaken

`onHit` (`terraform.ts:1219`) läuft beim **Abfeuern** und nur für das Hauptziel (`combat.ts:212`). Wald und Schnee gehören an den **Einschlag** in `landProjectiles` (`combat.ts:360`): Ziel, Nachrücker und Flächenopfer. Eine neue Funktion `keystoneHit(world, attacker, src, target)` reicht für beide.

### Rückstand der Terra-Former

- Nullmessung 11.11.2026: 14–36 % Siege, obwohl sie die meisten Verbände auf dem Feld hatten (26–37 zwischen 8 und 14 min). Seither geändert, eine neue Messung läuft.
- Jeder Stein bekommt dasselbe Ziel (×1,5) wie die Steine der anderen Fraktionen. Ein höheres Ziel wäre ein Sonder-Boost (Prüffrage 6).
- Ein Stein ab 10:00 repariert außerdem keine Schwäche, die vorher entsteht. Bleibt der Rückstand nach Lane-Bonus und Steinen, gehört er in die Grundwerte (eigenes GO).

## 3. Die fünf Steine

### 3.1 Wiese – „Verletzte ziehen sich hinter die Front zurück, heilen voll und greifen wieder an."

**Regel** (Halmläufer und Steppenjäger)
1. Unter **50 %** Leben zieht sich der Verband zurück, **jedes Mal**, mit ×1,6 Tempo.
2. Er läuft auf der eigenen Lane heim, bis er **6 Kacheln** hinter dem vordersten kämpfenden eigenen Verband der Lane ist und kein Gegner in 4 Kacheln steht. Findet er keinen sicheren Platz, läuft er weiter, äußerstenfalls bis ans HQ.
3. Dort heilt er in **12 s** auf voll. Danach gilt wieder die Haltung der Lane.
4. Auf dem Weg und beim Heilen schießt er nicht. Er ist nicht mehr markiert.

**Herleitung**
- Ein Gunner macht rund 15 Schaden/s an Halmläufern (80 Leben): etwa 2,7 s von 50 % bis zum Tod. Mit 2,4 Kacheln/s ist der Verband nach gut 1 s aus der Reichweite 2,5 heraus. Die Schwelle trägt also gegen ein bis zwei Schützen, nicht gegen Dauerfeuer von vieren.
- Ausfall je Rückzug: 2,5 s Weg + 12 s Heilung + 4 s zurück ≈ 18 s. Das ist die natürliche Bremse.
- Heildauer im Labor (Mittel gegen TC/Myr gemischt): 5 s ×2,1 · 8 s ×1,9 · 10 s ×1,9 · 12 s ×1,6. Mit heutigen 5 s wäre Wiese klar der stärkste Stein.

**Bricht die Front weg?** Im Labor nicht: Höchstens die Hälfte gleichzeitig zurückzulassen änderte nichts (×1,97/2,31 gegen ×1,96/2,35). Auf einer reinen Wiesen-Lane kann sie trotzdem für rund 15 s leer sein. Messen, erst dann begrenzen.

**Haltung und „Einheiten stehen beim Schießen":** Der Rückzug geht vor die Haltung. Ohne Ziel (`targeting.ts:230`) greift die Steh-Regel nicht, der Verband läuft frei ab.

**Heutiger Fehler, der mit weg muss:** `m.goal` fällt bei verstellter Linie auf `flowDirection` zurück (`movement.ts:143–146`). Im Vorstoß läuft ein Rückzügler dann nach **vorn**. Neu: `flowStep` über `homeField` (`movement.ts:280`), nie über die Haltung.

**Animation**
- Rückzug: Figur dreht um und läuft (vorhanden), dazu alle 0,3 s ein Halmbüschel in der Spur, 0,6 s lang.
- Heilung: Graskreis wächst in 0,5 s auf, Halme wiegen sich, grüne Funken steigen 12 s lang; am Ende ein Aufleuchten von 0,4 s.
- Gleichzeitig: geschätzt 3–6, höchstens 10. Quelle: im Renderer gezeichnet.

**Fällt weg:** Heimkehr (`keystone.ts:78–140`), Grasnarbe (`targeting.ts:124–128, 313`), Fernkampf-Vorzug (`targeting.ts:336`), KI-Wiesenkauf (`simpleAi.ts:2130–2141`, `meadowBehind` 2278).

**Risiko:** Partien werden länger, weil niemand stirbt. Falsch, wenn die Rundenlänge mit Wiese über 20 min steigt oder Wiese mehr als 10 Punkte über den anderen Steinen liegt → Heildauer auf 15 s.

### 3.2 Wald – „Wen sie treffen, den halten Wurzeln kurz fest."

**Regel** (Borkenschützen und Hainhüter)
1. Ein Treffer hält den Verband **2 s** fest: kein Laufen, **kein Schießen**.
2. Danach ist er **4 s** frei und kann nicht erneut gepackt werden. Die Sperre gilt je Ziel über alle Schützen: höchstens ein Drittel der Zeit fest.
3. Gilt für alle Verbände, auch Koloss und Sphäre. Gebäude, HQ und Wälle nicht.
4. Festgehaltene sind wie heute 1 leichter zu treffen (`hitmath.ts:102`).

**Herleitung**
- Nur Bewegung sperren: ×1,00 (TC gemischt), ×1,11 (TC klein), ×1,28 (Myr gemischt). Grund: Im Gefecht stehen Kurzstrecken-Schützen schon in Reichweite, und mit „Einheiten stehen beim Schießen" stehen künftig alle.
- Mit Schießsperre: ein Drittel weniger Gegenfeuer der Gepackten. Ein Gunner fällt von rund 15 auf 10 Schaden/s.
- Länger halten half nicht: 2,5 s fest / 3,5 s frei ergab ×1,11 (TC) und ×1,52 (Myr), im Rahmen der Unschärfe gleich.

**Fernkämpfer:** Ohne Schießsperre wäre der Stein gegen Batterie und Scharfschützen wirkungslos. Mit ihr ist das gelöst.

**Animation**
- Wurzeln brechen in 0,25 s aus dem Boden, umschlingen die Figuren, zittern 1,5 s, ziehen sich in 0,25 s zurück.
- Gleichzeitig: geschätzt 4–8 (ein Ziel je Schütze, ein Drittel der Zeit). Quelle: PixelLab, 1 Motiv, 3 Phasen, rund 4 Generationen.

**Fällt weg:** Wurzelgriff (`keystone.ts:158`, `terraform.ts:1170`), Wipfelschuss (`targeting.ts:74, 117–121`, `terraform.ts:120–121`). Die Grundfähigkeit des Hainhüters (10 s Beschuss → 4 s fest, `combat.ts:180, 505`) bleibt ohne Stein; mit Stein ersetzt ihn die neue Regel. Beide teilen sich `e.root` und damit die Sperre.

**Risiko:** schwächster Stein, und Festhalten kann sich für den Gegner zäh anfühlen. Falsch, wenn er unter +10 Punkten bleibt → zuerst die freie Zeit auf 3 s, nicht die Haltezeit verlängern.

### 3.3 Matsch – „Voll verschlammte Gegner versinken: Sie verlieren schnell Leben, bis der Schlamm abfällt."

**Heute** (`mud.ts`, `rules.ts:502`): höchstens 6 Stufen, je Stufe 1 Leben/s, ohne Rüstung und Widerstand, Tempo ×0,7. Schlammwerfer legen rund 4 Stufen je Salve (1,8 s) → voll nach der zweiten Salve. Schlammschleuder legt 2 Stufen auf alle in 1,6 Kacheln alle 2,5 s → voll nach dem dritten Einschlag, rund 5 s. Abbau ab 3 s nach dem letzten Treffer, 1 Stufe/s → nach 9 s sauber.

**Regel**
1. Ab 6 Stufen **versinkt** der Verband und verliert **15 Leben/s** (statt 6).
2. Das gilt, **bis der letzte Schlamm abgefallen ist** (rund 9 s nach dem letzten Treffer), nicht nur bei vollen Stufen.
3. Stapelt nicht. Rüstung und Widerstand zählen weiter nicht.

**Herleitung**
- Gunner (300) rund 20 s, Sphäre (384) 26 s, Koloss (400) 27 s, allein durch den Schlamm. Wer flieht, verliert noch rund 135 Leben.
- Drohnen: Schaden ist je Sekunde auf ein Modell begrenzt (`mud.ts:72`), also höchstens 9 Leben/s. Darum dort nur ×1,37; gegen Masse hilft die Fläche der Schleuder.
- 12 Leben/s ergab nur ×1,44/1,37.

**Doppelung mit dem Lane-Bonus:** keine. Der Bonus schwächt den Schaden der Gegner (Schutz), der Stein tötet (Angriff). Doppelt ist nur die Schwächung der Schlammschleuder (`hitWeaken`, Schaden ×0,75, `units.ts:572`). Teil A muss festlegen: stärkster Wert gilt, kein Multiplizieren.

**Muss beim Bauen mit:**
- Schlammschaden fehlt in der Statistik (`mud.ts:70–77` schreibt kein `damageBy`). Ohne Nachtrag ist der Stein in jeder Messung unsichtbar.
- Er umgeht die Teilung der Sphäre: `trySplit` läuft nur in `applyHits` (`combat.ts:462`). Eine Sphäre kann an Schlamm sterben, ohne sich zu teilen. Mit 15/s passiert das oft → `trySplit` auch hier rufen.

**Animation**
- Schlammlache unter dem Verband wächst in 0,5 s, Blasen steigen auf und platzen (Schleife 1,2 s), Figuren sinken um ein Fünftel ihrer Höhe ein und heben sich am Ende in 0,5 s.
- Gleichzeitig: geschätzt 4–8, höchstens 12. Quelle: im Renderer gezeichnet; Lache wahlweise PixelLab, rund 3 Generationen.

**Fällt weg:** Schlammgrund (`terraform.ts:129–150`), Schlammbett (`terraform.ts:1251–1260`).

**Risiko:** stärkster Stein gegen Schwere und damit Konter zum Koloss. Falsch, wenn er gegen den Technoclan mehr als 10 Punkte über den anderen Steinen liegt → 12 Leben/s.

### 3.4 Schnee – „Wen sie treffen, der vereist und nimmt von allen deutlich mehr Schaden."

**Regel** (Frostwächter und Lawinenrufer)
1. Ein Treffer vereist den Verband **5 s**: **+60 % Schaden von allen**. Neue Treffer erneuern die Zeit, nichts stapelt.
2. „Von allen" heißt auch Schlamm und brennender Boden. Beides rechnet heute an `frail` vorbei (`mud.ts:70`, `verbund.ts:215`). Gebäude, HQ und Wälle vereisen nicht.

**Herleitung**
- Dauer länger als der Takt des Lawinenrufers (3 s), sonst taut das Ziel zwischen zwei Lawinen.
- Die Linie macht selbst wenig Schaden: Frostwächter an Gunnern rund 1,5/s. Der Stein lebt von den Nachbarn. +30 % war zu wenig (×1,13/1,28), +50 % ergab ×1,52/1,37, +60 % und 5 s ×1,60/1,44.
- Gegen Drohnen besser als erwartet: Viele Waffen machen 8 Schaden, ein Modell hat 9 Leben. Vereist reicht ein Treffer statt zwei.

**Doppelung mit dem Lane-Bonus:** keine in der Wirkung (langsamer gegen mehr Schaden). Die Bremse der Frostwächter (`hitSlow`) doppelt sich aber mit dem Schnee-Bonus. `slowDown` (`terraform.ts:154`) nimmt den stärksten Wert, der Bonus muss dort hinein.

**Animation**
- Eiskruste wächst in 0,3 s von unten über die Figuren, glitzert alle 1,5 s, zerspringt am Ende in 0,4 s in Splitter. Figuren bläulich getönt.
- Gleichzeitig: geschätzt 6–10, höchstens 15. Quelle: Tönung im Renderer; Kruste und Splitter PixelLab, rund 4 Generationen.

**Fällt weg:** Weißer Tod (`terraform.ts:1084, 1097, 1101–1109`), Eispanzer (`combat.ts:433–439, 660–662`). Die Frostwelle auf Schnee bleibt. `e.frail` wird wiederverwendet.

**Risiko:** wächst mit dem ganzen Heer, in großen Gefechten stärker als im Labor. Falsch, wenn Partien mit Schnee im Mittel unter 13 min enden → +45 %.

### 3.5 Geröll – „Jeder Treffer erschüttert die Umgebung, auch Wälle und Gebäude."

**Prüffrage 1:** Wörtlich als Ereignis je Schuss verstößt der Satz dagegen. Als **Eigenschaft der Waffe** nicht: Die Fläche gehört zum Schuss, es entsteht kein neues Objekt und kein neuer Zustand.

**Regel** (Steinwächter und Frontbrecher)
1. Jeder Treffer trifft auch alles im Umkreis: **1,6 Kacheln** (Steinwächter), **2,0** (Frontbrecher, heute 0,8), mit dem üblichen halben Flächenschaden.
2. Die Fläche trifft auch gegnerische **Wälle, Gebäude und das HQ**. Eigene nie, Bauschutz gilt.

**Herleitung**
- Eigene Verbände stehen 1,1 bis 1,6 Kacheln auseinander. Radius 1,2 erreicht bei Schweren kaum den Nachbarn (×1,36/1,28), 1,6/2,0 ergab ×1,44/1,37, noch größer (2,0/2,5) brachte nichts mehr.
- Steinwächter machen 30 Schaden je Wunde, eine Drohne hat 9 Leben: Heute verpufft der Rest. Mit Fläche fallen in mehreren Verbänden zugleich Drohnen (×2,19).
- Am Koloss nebenan: 2 Schüsse × 0,5 treffen × 0,67 verwunden × 0,83 ungerettet × halb × 30 alle 1,8 s ≈ 4,6 Leben/s je Steinwächter.
- Erdwall: 80 Leben. Ein Frontbrecher (80 Schaden) bricht ihn nebenbei in wenigen Treffern. Gerechnet, nicht im Labor gemessen.

**Darstellung ohne Unruhe**
- Ring aus Staub und hüpfenden Steinen, 0,5 s, dazu Risse im Boden, die in 1,5 s verblassen. **Höchstens ein Ring je Ort und Sekunde**, auch wenn fünf Steinwächter auf dasselbe Ziel schießen. Kein Kamerawackeln. Gebäude und Wälle im Umkreis zittern 0,2 s um ein Pixel.
- Gleichzeitig: geschätzt 3–6 Ringe. Quelle: `dirt` vorhanden, Risse gezeichnet.

**Zusammen mit dem Lane-Bonus** (mehr Durchschlag): verstärkt sich, aber begrenzt. Steinwächter haben schon Durchschlag 3, gegen Rüstung 3+ bleibt nur ein Sechstel zu holen.

**Fällt weg:** Fels in der Brandung (`keystone.ts:143–155`, `hitmath.ts:93`, `movement.ts:198–202`), Spalt (`terraform.ts:1261–1273`, `movement.ts:82–83`, `combat.ts:628–629`).

**Risiko:** HQ-Schaden nebenbei. Falsch, wenn der Anteil des Flächenschadens am HQ-Schaden über 20 % steigt → HQ ausnehmen.

## 4. Abweichungen von der Vorgabe

1. **Wald sperrt auch das Schießen.** „Festhalten" allein ist gegen den Technoclan wertlos und wird mit der Steh-Regel noch schwächer.
2. **Geröll ist eine Waffeneigenschaft**, kein Ereignis je Treffer. Auf dem Feld sieht es gleich aus.
3. Sonst keine. „Alte Bremsen entfallen" ist umgesetzt. Es bleiben nur die Sperre beim Wald (sonst Dauerfessel) und die Heildauer bei der Wiese.

## 5. Entscheidungen für den Nutzer

1. **E1 Wald:** a) **fest und ohne Schießen, 2 s (Empfehlung)** · b) nur fest, dafür 3 s und 2 leichter zu treffen (×1,05/1,37) · c) nur fest, wie wörtlich (×1,00/1,28).
2. **E2 Wiese, wie oft:** a) **jedes Mal, 12 s Heilung (Empfehlung)** · b) einmal je Leben, 5 s (×1,78/1,69, aber Kleingedrucktes) · c) jedes Mal, höchstens die halbe Lane zugleich.
3. **E3 Geröll und HQ:** a) **HQ zählt wie ein Gebäude (Empfehlung: der Stein soll Partien beenden)** · b) nur Gebäude und Wälle.
4. **E4 Schlammmonster:** Sie legen heute keine Stufen. a) **so lassen (Empfehlung; bis zu 15 davon würden alles versinken lassen)** · b) je Treffer 1 Stufe.
5. **E5 Zielband:** Ein Stein nur auf einer Seite hebt die Siegquote um **+15 bis +25 Punkte**; die fünf liegen höchstens 10 Punkte auseinander; Rundenlänge bleibt bei 13–20 min. Das Band ist gesetzt, nicht gemessen, und sollte für alle drei Fraktionen gleich gelten.
6. **E6 Grafik:** a) **Mischung: PixelLab für Wurzeln und Eis, Rest gezeichnet (Empfehlung, rund 10–15 Generationen)** · b) alles gezeichnet, 0 Generationen · c) alles PixelLab, rund 20–25.

## 6. Bauplan

Nach dem Lane-Bonus (Teil A), weil dort die Synergien und der Sprung des Hainhüters wegfallen.

1. **Zustands-Anzeige** in `src/render/hd2d/` (neue Datei neben `eliteFx.ts`), gespeist aus `e.mud`, `e.root`, `e.frail`, `e.ks.retreat`. `renderer3d.ts:2170–2190` kennt nur Schuss, Heilung und Tod; der alte Renderer zeichnet Zustände nur außerhalb des Overlay-Modus (`renderer.ts:185–195`). Einmal für alle drei Fraktionen bauen. Auf der Kartenansicht aus.
2. **Daten:** `keystones.ts:36–45` auf fünf Linien-Einträge, `KEYSTONE_SHORT` (82–92), `rules.keystone` (`rules.ts:223–233, 507–517`): alte TF-Werte raus, neu `meadow`, `forest`, `mud`, `snow`, `rubble`.
3. **Sim, je Stein ein Commit:** Schnee (`frail` am Einschlag, auch in `mud.ts` und `burnFields`) → Geröll (Flächenschleifen `combat.ts:386–396` und `splashHits` 747 auf Bauwerke, Abstand über `distToRect`) → Matsch (`mud.sink`, Statistik, `trySplit`) → Wald (`root` am Einschlag, Feuersperre bei `combat.ts:61`) → Wiese (`homecoming` neu, Heimweg in `movement.ts:143`).
4. **Aufräumen:** `stairs`, `coverIds`, `immovable`, `rootGrip`. `combatGround`/`laneDelay` nur, wenn Teil A sie nicht mehr braucht. `movedTick` **bleibt** (Brechstange, `breaker.ts:47`).
5. **Karten und F1:** `keystoneCardText` (`keystoneZone.ts:57`) zeigt Linie + einen Satz; „Zügel" entfällt. Codex und Lexikon ziehen aus den Daten, Sichtprüfung nötig.
6. **Zählfehler in `keystoneChoices`** (`keystone.ts:440`): Jeder Terraformer zählt für Wiese, jedes Schlammmonster für Matsch (über `lineUnit`, `units.ts:659`). Beide ausnehmen.
7. **KI** (`simpleAi.ts:1442`): Linie mit den meisten lebenden Wächtern und Gerufenen. Bei Gleichstand Matsch, wenn mehr Schwere als Masse gesehen wurde, sonst Geröll. Steht nichts auf dem Feld: Linie mit Fabrik.

**Determinismus:** keine Zufallszüge. Neue Felder: `mud.sink`, `root.grip`, `ks.retreat` als Zustand statt Punkt. Zustände sind nicht im Lockstep-Hash (`hash.ts:15` mischt nur Ort, Leben, Ziel, Waffe, Netz); Abweichungen fallen erst über Leben und Ort auf. Empfehlung: `mud.n`, `root.until`, `frail.until` aufnehmen.

**Tests** in `schlusssteine.test.ts`
- Löschen: „Heimkehr" (32), „Eispanzer" (53). „Im Kampf geformter Boden" (64) je nach Teil A. Die Fenster-Tests bleiben.
- Neu: Wiese läuft im Vorstoß bei verstellter Linie heim, nicht vor; heilt voll; zweimal möglich · Wald hält 2 s, 4 s Sperre auch bei zwei Schützen, kein Schuss · Matsch versinkt bis Stufe 0, Sphäre teilt sich, Statistik zählt · Schnee stapelt nicht, gilt auch für fremde Waffen und Schlamm · Geröll trifft Wall, Gebäude, HQ, nie Eigenes.
- `kiSchlussstein.test.ts`: TF-Fall, in dem Terraformer und Schlammmonster nicht mitzählen.

**Messen:** je Stein „mit gegen ohne" gegen beide Fraktionen (`scripts/schlusssteinlauf.ts`), dazu Rundenlänge, Anteil am HQ-Schaden, gleichzeitige Zustände.

**Aufwand grob:** Anzeige groß (einmal für alle) · Wiese mittel · Matsch, Geröll, Wald je klein bis mittel · Schnee klein · Aufräumen, KI, Karten, Tests mittel.

## 7. Hinweise an die anderen Teile

- **Lane-Bonus:** Bremsen und Schwächungen nicht multiplizieren, stärkster Wert gilt (Schnee mit `hitSlow`, Matsch mit `hitWeaken`).
- **Kniffe:** keine zweite Fläche für Steinwächter, kein Festhalten für Borkenschützen, kein „nimmt mehr Schaden" für Frostwächter, kein schnellerer Schlamm für Schlammwerfer, keine Selbstheilung für Halmläufer. Der „Granitkern"-Splitter des Frontbrechers (`tricks.ts:308–315`) ist dasselbe wie der Geröll-Stein und fällt mit den Gerufenen-Kniffen weg.
- **Kniff-Vorschlag „Großer Klumpen"** (Schlammwerfer, Fläche 2,0): Schlammwerfer verschlammen heute nur ihr Hauptziel (`mud.ts:40–43`), nicht die Fläche. So lassen, sonst versinken ganze Gruppen auf einmal.
- **Kniff-Vorschlag „Fels in der Brandung"** (Steinwächter) übernimmt Namen und Idee des alten Steins. Die alte Regel (`coverIds`) trotzdem löschen, der Kniff rechnet anders.
- **Technoclan und Myriaden:** Festhalten und Versinken treffen auch den Koloss im Wall und die Brechstange im Marsch. Empfehlung: keine Ausnahmen, aber im Gegenlauf messen.
