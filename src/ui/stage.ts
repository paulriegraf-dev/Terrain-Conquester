/**
 * Bühne des Titelmenüs: mindestens 960×540 Logikpixel, als Ganzes skaliert. Die Skalierung rastet auf ganze
 * Gerätepixel ein (ein Logikpixel = ganze Zahl Bildschirmpunkte), damit die Pixel-Kacheln scharf bleiben. Was dabei
 * übrig bleibt, wird nicht Rand: Die Bühne wächst in Logikpixeln bis an die Fensterränder, ihr Inhalt ist an den
 * Ecken verankert. TitleFx und TitleHero liegen in der Bühne und zeichnen auf deren Logikgröße (sie lesen
 * `clientWidth`/`clientHeight`, die eine CSS-Skalierung nicht verändert).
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
 * - Skalierung: größte Stufe k / dpr (k ganzzahlig), mit der 960×540 ins Fenster passt. Bei dpr 1 also 1, 2, 3 …, bei
 *   dpr 2 Schritte von 0,5. Nie unter 1: In kleinen Fenstern (Handy) und bei gebrochener Systemskalierung, wenn die
 *   einzige ganzzahlige Stufe unter 1 läge, gilt 1 (dort leicht weiche Kacheln statt eines verkleinerten Menüs).
 * - Logikgröße: Fenster geteilt durch die Skalierung. 1920×950 ergibt Faktor 1 und 1920×950 Logikpixel, 2560×1440
 *   Faktor 2 und 1280×720. Kein Rand; unter 960×540 rückt das Layout per Media Query zusammen.
 */
export function fitStage(viewW: number, viewH: number, dpr: number): StageFit {
  const fit = Math.min(viewW / STAGE_W, viewH / STAGE_H);
  // Kleiner Zuschlag: Fenstermaße sind ganze CSS-Pixel, bei 175 % (1097×617) käme sonst 1,9995 statt 2 heraus.
  const snapped = Math.floor(fit * dpr + 0.01) / dpr;
  const scale = snapped >= 1 ? snapped : 1;
  const size = (view: number, min: number): number => (fit >= 1 ? Math.max(min, Math.floor(view / scale + 0.01)) : Math.floor(view));
  return { scale, width: size(viewW, STAGE_W), height: size(viewH, STAGE_H) };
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
    stage.style.width = `${f.width}px`;
    stage.style.height = `${f.height}px`;
    stage.style.transform = `scale(${f.scale})`;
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
