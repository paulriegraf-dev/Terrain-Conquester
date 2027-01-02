/**
 * Ladebildschirm zwischen „Freigegeben" und der Partie (Nutzer 02.01.): kein harter Schnitt ins Spiel. Zeigt beide Seiten mit
 * drei Truppen, die Karte und einen Balken. Die Truppen werden dabei „gezeichnet" (makeOf.ts): Umriss, grobe Blöcke, feiner,
 * fertig – dann laufen sie los. Der Balken folgt dem echten Stand (Partie angelegt, Bilder geladen, erste Bilder gezeichnet)
 * und dem Zeichnen; der Schirm bleibt, bis beides fertig ist. Solange er steht, ruht die Partie.
 */
import { FACTIONS } from '../data/factions';
import type { FactionId } from '../data/factions';
import type { UnitId } from '../data/units';
import { UNIT_SPRITES } from '../render/hd2d/sprites';
import { drawMaking } from './makeOf';
import { sheetImage } from './unitPortrait';

/** So lange dauert das Zeichnen einer Figur; die nächste beginnt jeweils `STAGGER_MS` später. Danach kurz marschieren. */
const MAKE_MS = 2200;
const STAGGER_MS = 260;
const WALK_MS = 700;
const MIN_MS = MAKE_MS + 2 * STAGGER_MS + WALK_MS;
const MAX_MS = 12000;
const FADE_MS = 420;
const W = 480;
const H = 118;
const TIPS = [
  'Die Haltung stellst du je Lane ein: unten im Pult auf „Oben“, „Mitte“ oder „Unten“.',
  'Wald verdeckt die Sicht und gibt Deckung – Fahrzeuge werden darin langsam.',
  'Über Schluchten läuft niemand außer Schwebern, aber man schießt darüber hinweg.',
  'Ein Erdwall stoppt direkte Schüsse. Artillerie wirft im Bogen darüber.',
  'Ab Minute zehn wählst du Schlusssteine: Taste K.',
  'Wer ab Minute acht die Kartenmitte hält, bekommt seinen Schlussstein früher.',
];

/** Drei Einheiten einer Fraktion, die man am Anfang zu sehen bekommt (erste Stufe je Fabrik). */
function troop(f: FactionId): UnitId[] {
  return Object.values(FACTIONS[f].buildings).flatMap((b) => (b ? [b.tiers[0]!] : [])).filter((u) => UNIT_SPRITES[u]).slice(0, 3);
}

export class LoadingScreen {
  private readonly el: HTMLElement;
  private readonly t0 = performance.now();
  private raf = 0;
  private shown = 0;
  private made = false;
  private frames = 0;
  /** Zeichen-Uhr in ms: läuft nur in gezeichneten Bildern weiter (stockt der Rechner beim Anlegen der Partie, springt nichts). */
  private clock = 0;
  private last = performance.now();
  private readonly still: boolean;
  private readonly units: { u: UnitId; x: number; dir: 1 | -1; k: number }[] = [];

  constructor(private readonly doc: Document, info: { mapName: string; left: FactionId; right: FactionId }) {
    this.still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.still) this.clock = MIN_MS;
    this.el = doc.createElement('div');
    this.el.className = 'ld';
    this.el.setAttribute('role', 'status');
    const tip = TIPS[Math.floor(Math.random() * TIPS.length)]!;
    this.el.innerHTML = `<div class="ld-in"><p class="ld-map"></p><div class="ld-vs"><b></b><i>gegen</i><b></b></div><canvas width="${W}" height="${H}" aria-hidden="true"></canvas><div class="ld-bar"><i></i></div><p class="ld-tip"></p></div>`;
    this.el.querySelector('.ld-map')!.textContent = info.mapName;
    const [a, b] = this.el.querySelectorAll('.ld-vs b');
    a!.textContent = FACTIONS[info.left].name;
    b!.textContent = FACTIONS[info.right].name;
    this.el.querySelector('.ld-tip')!.textContent = tip;
    troop(info.left).forEach((u, k) => this.units.push({ u, x: 196 - k * 66, dir: 1, k }));
    troop(info.right).forEach((u, k) => this.units.push({ u, x: W - 196 + k * 66, dir: -1, k }));
    doc.body.append(this.el);
    this.draw();
  }

  /** Erst wenn der Bildschirm wirklich steht, die schwere Arbeit beginnen. */
  async cover(): Promise<void> {
    await new Promise((r) => setTimeout(r, FADE_MS));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }

  /** Partie ist angelegt: auf Bilder und erste Bilder im Hintergrund warten, dann ausblenden. */
  async finish(): Promise<void> {
    this.made = true;
    await new Promise<void>((done) => {
      const wait = (): void => {
        const t = performance.now() - this.t0;
        this.frames++;
        if ((this.clock >= MIN_MS && this.share() >= 1) || t >= MAX_MS) done();
        else requestAnimationFrame(wait);
      };
      requestAnimationFrame(wait);
    });
    this.shown = 1;
    await new Promise((r) => setTimeout(r, 160));
    this.el.classList.add('out');
    setTimeout(() => this.remove(), FADE_MS);
  }

  remove(): void {
    cancelAnimationFrame(this.raf);
    this.el.remove();
  }

  /** Echter Stand 0 … 1. */
  private share(): number {
    const ready = this.units.filter((x) => { const im = sheetImage(x.u); return im?.complete && im.naturalWidth > 0; }).length / Math.max(1, this.units.length);
    return (this.made ? 0.4 : 0.1) + 0.3 * ready + 0.3 * Math.min(1, this.frames / 20);
  }

  private draw = (): void => {
    this.raf = requestAnimationFrame(this.draw);
    const now = performance.now();
    this.clock += Math.min(120, now - this.last);
    this.last = now;
    const time = Math.min(1, this.clock / MIN_MS);
    const goal = Math.min(this.share(), time);
    this.shown = Math.max(this.shown, this.shown + (goal - this.shown) * 0.12);
    (this.el.querySelector('.ld-bar i') as HTMLElement).style.transform = `scaleX(${this.shown.toFixed(3)})`;
    const c = this.el.querySelector('canvas')!;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, W, H);
    g.imageSmoothingEnabled = false;
    const floor = H - 10;
    g.fillStyle = 'rgba(169,191,207,0.5)';
    g.fillRect(20, floor, W - 40, 1);
    const marching = this.clock >= MIN_MS - WALK_MS;
    // Bodenstriche laufen unter den Marschierenden durch: links nach links, rechts nach rechts.
    const shift = this.still || !marching ? 0 : ((this.clock - (MIN_MS - WALK_MS)) / 28) % 24;
    g.fillStyle = 'rgba(169,191,207,0.28)';
    for (let x = 0; x < W / 2 - 40; x += 24) {
      g.fillRect(20 + ((x - shift + W) % (W / 2 - 40)), floor + 4, 9, 1);
      g.fillRect(W - 29 - ((x - shift + W) % (W / 2 - 40)), floor + 4, 9, 1);
    }
    for (const x of this.units) {
      const spr = UNIT_SPRITES[x.u]!;
      const im = sheetImage(x.u);
      if (!im?.complete || im.naturalWidth === 0) continue;
      const w = spr.cell;
      const flip = x.dir * (spr.flip ? -1 : 1) < 0;
      const q = (this.clock - x.k * STAGGER_MS) / MAKE_MS;
      if (q <= 0) continue;
      g.filter = 'brightness(1.35) saturate(1.1)';
      if (!marching && drawMaking(g, this.doc, x.u, q, x.x, floor + 3, flip)) continue;
      const k = this.still ? 0 : Math.floor((this.clock - (MIN_MS - WALK_MS)) / 110) % Math.max(1, spr.frames.walk);
      g.save();
      g.translate(x.x, floor + 3);
      if (flip) g.scale(-1, 1);
      g.drawImage(im, k * w, w, w, w, -Math.round(w / 2), -w, w, w);
      g.restore();
    }
    g.filter = 'none';
  };
}
