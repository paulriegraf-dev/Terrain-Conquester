# Porträts Einheiten-Übersicht (Finalsatz)

29 Dateien `<unitId>.png`, Namen exakt wie die `UnitId` im Code. Je Datei **64×64 px, PNG, RGB ohne Alphakanal** (deckend, keine halbtransparenten Pixel), flacher Grund je Fraktion, gemeinsame Palette je Fraktion. Für die Übersicht bei 50 px und 38 px hart (nearest / `image-rendering: pixelated`) skalieren.

`breaker` (Myriaden, in `UNIT_SPRITES`, nicht in der Übersicht) hat **kein** Porträt.

## Grundfarbe und Palette je Fraktion

### Technoclan
- Grund: `#1e4056`
- Palette (32 Farben inkl. Grund): `#1e4056` `#000006` `#07070e` `#050209` `#1f1432` `#01000a` `#000000` `#24243b` `#61636c` `#36313a` `#484956` `#110f22` `#41314f` `#161417` `#381e50` `#654f76` `#f0eaf4` `#807e8f` `#7f4f91` `#b0b4c5` `#502d68` `#2df5f4` `#3d4c77` `#5f3f88` `#496a8a` `#969aab` `#4ad0db` `#815129` `#d39c73` `#3e8ea4` `#c5f6f9` `#f65de3`

### Myriaden
- Grund: `#361e0e`
- Palette (32 Farben inkl. Grund): `#361e0e` `#060100` `#080502` `#6c3c20` `#844d26` `#915f29` `#542916` `#010000` `#a6712f` `#260e05` `#a5623a` `#b6813d` `#452620` `#d19f4f` `#e2b45e` `#c48f43` `#5c392b` `#080205` `#be7b4a` `#ecc179` `#ab0f9f` `#020106` `#d420ca` `#fcd775` `#811471` `#ce9e78` `#bb06d5` `#f055ed` `#6c6b60` `#979ba1` `#f5e3df` `#f285e8`

### Terra-Former
- Grund: `#1e2c14`
- Palette (48 Farben inkl. Grund): `#1e2c14` `#0c0807` `#3b2218` `#231611` `#fafcfe` `#4f3121` `#040502` `#734f34` `#623e26` `#8a623f` `#363c3c` `#ad6839` `#122109` `#767158` `#070202` `#4e5854` `#2c4821` `#5d4c39` `#57773c` `#1a242e` `#91856b` `#030207` `#888d89` `#485e30` `#7b9eb8` `#965130` `#ab7c49` `#c57e4c` `#7b3d26` `#dee9ed` `#d59b60` `#646c66` `#e6b75b` `#aadcf1` `#668198` `#e5b680` `#c99638` `#010000` `#b0a381` `#cbf0fb` `#b4c0c3` `#8ebed7` `#3a8f41` `#7e9e56` `#306330` `#ede9bd` `#9dd79a` `#f3db7b`

## Gewählte Variante je Einheit

| Fraktion | unitId | Name | Variante | Nacharbeit |
|---|---|---|---|---|
| Technoclan | `sniper` | Railgun-Scharfschützen | a |  |
| Technoclan | `plasma` | Plasmawerfer | b | Violett um die Hälfte entsättigt (Richtung Sprite-Grau) |
| Technoclan | `nanomedic` | Nano-Heiler | a |  |
| Technoclan | `hoverscout` | Hover Scout | b | ganzes Fahrzeug statt Brustbild |
| Technoclan | `battery` | Railgun-Batterie | a |  |
| Technoclan | `gunner` | Technogunner | a |  |
| Technoclan | `colossus` | Koloss | a |  |
| Technoclan | `commander` | Commander | a |  |
| Myriaden | `drone` | Myr-Drohnen | a |  |
| Myriaden | `bomber` | Myr-Sprengetopp | a |  |
| Myriaden | `hound` | Myriaden-Hund | b |  |
| Myriaden | `myrcannon` | Myr-Kanone | b |  |
| Myriaden | `catapult` | Myr-Katapult | a |  |
| Myriaden | `sphere` | Myriaden-Battlesphäre | a |  |
| Myriaden | `taunter` | Myr-Verspotter | a |  |
| Myriaden | `swarmmind` | Schwarmgeist | a |  |
| Terra-Former | `wardMeadow` | Halmläufer | a |  |
| Terra-Former | `specialMeadow` | Steppenjäger | b |  |
| Terra-Former | `wardForest` | Borkenschützen | b |  |
| Terra-Former | `specialForest` | Hainhüter | a |  |
| Terra-Former | `wardMud` | Schlammwerfer | b |  |
| Terra-Former | `specialMud` | Schlammschleuder | a |  |
| Terra-Former | `wardSnow` | Frostwächter | a |  |
| Terra-Former | `specialSnow` | Lawinenrufer | a | Blau entsättigt, Lichter neutral weiß, kühle Schatten |
| Terra-Former | `wardRubble` | Steinwächter | a |  |
| Terra-Former | `specialRubble` | Frontbrecher | a |  |
| Terra-Former | `terraformer` | Terraformer | b |  |
| Terra-Former | `mudling` | Schlammmonster | b |  |
| Terra-Former | `landformer` | Landformer | a |  |

Technoclan: Grund gegenüber Runde 1 aufgehellt (`#122834` → `#1e4056`), Grundmaske nachgeschärft (Kontur zurückgeholt, Einschlüsse und Saum in alter Grundfarbe entfernt). Erzeugung: PixelLab `image_to_pixelart` aus dem Stand-Bild 0, Details in `../notizen.md`.
