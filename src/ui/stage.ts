/**
 * Bühne des Titelmenüs (Menü-Umbau Phase B): 960×540 Logikpixel, als Ganzes skaliert und mittig gesetzt.
 * Die Skalierung rastet auf ganze Gerätepixel ein (ein Logikpixel = ganze Zahl Bildschirmpunkte), damit die
 * Pixel-Kacheln scharf bleiben; was übrig ist, bleibt dunkler Rand. TitleFx und TitleHero liegen in der Bühne und
 * zeichnen auf deren Logikgröße (sie lesen `clientWidth`/`clientHeight`, die eine CSS-Skalierung nicht verändert).
 */
export const STAGE_W = 960;
export const STAGE_H = 540;

export interface StageFit {
  /** CSS-Skalierung der Bühne */
  scale: number;
  /** Logikgröße der Bühne */
  width: number;
  height: number;
}

/**
 * Regel:
 * - Fenster kleiner als 960×540 CSS-Pixel (Handy, schmales Fenster): Die Bühne nimmt die Fenstergröße an, Skalierung 1.
 *   Das Layout ist an den Rändern verankert und rückt per Media Query zusammen; verkleinert wird nichts.
 * - Sonst: größte Skalierung k / dpr (k ganzzahlig), die ins Fenster passt. Bei dpr 1 also 1, 2, 3 …, bei dpr 2
 *   Schritte von 0,5.
 * - Ausnahme gebrochene Systemskalierung (125 %, 150 %) in einem Fenster, in das die Bühne nur knapp passt: Der
 *   einzige ganzzahlige Schritt läge unter 1 und würde das Menü verkleinern. Dann Skalierung 1 (leicht weiche Kacheln).
 */
export function fitStage(viewW: number, viewH: number, dpr: number): StageFit {
  if (viewW < STAGE_W || viewH < STAGE_H) return { scale: 1, width: Math.floor(viewW), height: Math.floor(viewH) };
  const fit = Math.min(viewW / STAGE_W, viewH / STAGE_H);
  // Kleiner Zuschlag: Fenstermaße sind ganze CSS-Pixel, bei 175 % (1097×617) käme sonst 1,9995 statt 2 heraus.
  // Die Bühne ragt dann um weniger als einen CSS-Pixel über den Rand.
  const snapped = Math.floor(fit * dpr + 0.01) / dpr;
  return { scale: snapped >= 1 ? snapped : 1, width: STAGE_W, height: STAGE_H };
}

/**
 * Hält die Bühne passend zum Fenster und das Logo unten rechts (36 px vom rechten, 30 px vom unteren Rand):
 * Position aus der gemessenen Breite, damit der Schriftzug mit keiner Schrift abgeschnitten wird.
 */
export function mountStage(screen: HTMLElement, stage: HTMLElement, logo: HTMLElement | null): void {
  const win = screen.ownerDocument.defaultView!;
  const layout = (): void => {
    const vw = screen.clientWidth;
    const vh = screen.clientHeight;
    if (vw === 0 || vh === 0) return; // Titel gerade nicht sichtbar
    const dpr = win.devicePixelRatio || 1;
    const f = fitStage(vw, vh, dpr);
    // Auch der Versatz liegt auf ganzen Gerätepixeln.
    const snap = (v: number): number => Math.round(v * dpr) / dpr;
    stage.style.width = `${f.width}px`;
    stage.style.height = `${f.height}px`;
    stage.style.transform = `translate(${snap((vw - f.width * f.scale) / 2)}px, ${snap((vh - f.height * f.scale) / 2)}px) scale(${f.scale})`;
    if (logo) {
      stage.style.setProperty('--lx', `${Math.max(8, f.width - 36 - logo.offsetWidth)}px`);
      stage.style.setProperty('--ly', `${f.height - 30 - logo.offsetHeight}px`);
    }
  };
  new ResizeObserver(layout).observe(screen);
  win.addEventListener('resize', layout); // auch Browser-Zoom (ändert devicePixelRatio)
  void screen.ownerDocument.fonts?.ready.then(layout);
  layout();
}
