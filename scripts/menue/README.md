# Daten für das Bauplan-Menü

`scripts/menueDaten.ts` schreibt `src/ui/menu/bauplan/daten.json`: Karten, Gelände, Einheiten, Konter, Ausbau und
Eigenheiten kommen aus den Spieldaten (immer aktuell), die Bilder aus den zwei Dateien hier:

- `spr.json` – Figuren für den Lageplan (Koloss, Myr-Kanone, Hainhüter), die drei HQs und die Fraktionsbanner.
- `idle.json` – je Einheit der zugeschnittene Stand-Streifen für die Blätter der Übersicht.

Beide sind einmal aus den Sprite-Blättern geschnitten (01.01.2027). Kommt eine Einheit dazu, hier ergänzen.
Aufruf: `npm run menue-daten` (läuft auch bei jedem `npm run build`).
