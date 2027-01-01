/**
 * Spiel-UI der HD-2D-Ansicht: die Pult-Oberfläche (01.01.; davor Variante C „Mischform“, 05.11.). Die klassische
 * Oberfläche bleibt mit „Alte Version“ unverändert. Aufbau (Stil: src/pult.css, Entwurf „Ingame-UI“ im Projekt):
 * - Duell-Leiste oben: beide HQs mit Lebensbalken, dazwischen die Uhr.
 * - Pult unten, je Fraktion gezeichnet. Im Schlitz: Haltung je Lane (klappt auf), Reiter Markt / Späher / Schlusssteine /
 *   Lage, Tempo. In der Mulde: Energie, die Befehle des Spiels als Kacheln, Forschung, Ansicht (1–4, Lanes, Tab).
 * - Fenster im gezeichneten Rahmen über dem Pult, dahinter der Raum der Fraktion: die Tafeln des Spiels und die
 *   Fertigungshalle der angeklickten Fabrik (Inhalt aus ctxPanel.ts, Bild aus pultHalle.ts).
 * - Minimap und Auswahl-Info rechts über dem Pult, Kurzmeldungen links oben, Schild an der Kartenmitte.
 * Die Ebene ist 1920 Einheiten breit und wird als Ganzes auf die Fensterbreite skaliert.
 * Liest nur den Spielzustand; Befehle laufen wie gehabt über game.ts.
 */
import type { BuildingId } from '../data/buildings';
import type { UnitId } from '../data/units';
import { ICONS, cmdIcon, type IconName } from './icons';
import { BUILDINGS_SHEET } from '../render/hd2d/assets';
import { Halle } from './pultHalle';
import { PULT_ICON, PULT_IMG, PULT_KEY, type PultIcon, type PultKey } from './pultAssets';
import { PORTRAIT_FILES } from './unitPortrait';
import type { UiSound } from './music';
import { laneBonusViews } from './laneBonus';
import { terrainIconHtml } from './terrainIcons';
import { TERRAIN_LIST } from '../data/terrain';
import { BUILDING_INDEX, FACTION_COLOR, type Hd2dRenderer } from '../render/hd2d/renderer3d';
import { MIRROR_COLORS, type ZoomLevel } from '../render/hd2d/anim';
import type { ViewState } from './view';
import { zoneAt } from '../sim/map';
import { energyCap, incomePerSecond } from '../sim/systems/economy';
import { centerHolder, mapCenter } from '../sim/systems/keystone';
import { KEYSTONE_OF } from '../data/keystones';
import { UNITS } from '../data/units';
import type { PlayerId, Route } from '../sim/types';
import { ROUTES, ROUTE_NAMES } from '../sim/types';
import { STANCES, STANCE_NAMES, type Stance, type World } from '../sim/world';
import { STANCE_TIP, type CommandButton } from './commands';
import type { Tone } from './hud';
import { factoryCard } from './ctxPanel';
import type { Entity } from '../sim/entity';

/** Tasten der Ansichtsleiste (wie im Mock-up). */
export const VIEW_KEYS: ReadonlySet<string> = new Set(['1', '2', '3', '4']);
/** Früher fuhr WASD die Kamera; seit 02.01. fahren nur die Pfeiltasten (leer gelassen für alte Aufrufer). */
export const PAN_KEYS: ReadonlySet<string> = new Set<string>();
/**
 * Raster-Tasten (Nutzer 02.01.): die Kacheln der Mulde liegen wie die Tastatur – von links Q W E R T, dann A S D F G,
 * dann Y X C V B. Gilt in jedem Menü; Esc geht zurück. Die Kamera fährt mit den Pfeiltasten, 1–4 zoomen.
 */
export const GRID_KEYS = 'qwertasdfgyxcvb';
/** Welche Knöpfe eine Raster-Taste bekommen, in Reihenfolge: keine Infofelder, kein „Zurück“, nicht die im Pult versteckten Fronten. */
export function gridButtons(buttons: readonly CommandButton[]): CommandButton[] {
  return buttons.filter((b) => !b.spacer && b.key !== 'escape' && b.id !== 'front');
}

const LEVELS: readonly { id: ZoomLevel; name: string; key: string; zoom: number }[] = [
  // zoom = Wert für game.ts setZoom; die Kamera rechnet daraus ihre Stufe (zoomToCam).
  { id: 'map', name: 'Karte', key: '1', zoom: 0.6 },
  { id: 'lanes', name: 'Lanes', key: '2', zoom: 1 },
  { id: 'mid', name: 'Mittel', key: '3', zoom: 1.65 },
  { id: 'near', name: 'Nah', key: '4', zoom: 2.5 },
];
const LANE_SHORT: Record<Route, string> = { top: 'O', mid: 'M', bottom: 'U' };
const STANCE_ICON: Record<Stance, PultIcon> = { defend: 'defend', hold: 'hold', secure: 'secure', push: 'push' };
const LANE_NAME: Record<Route, string> = { top: 'Oben', mid: 'Mitte', bottom: 'Unten' };
export type Pop = 'market' | 'scout' | 'keystones' | 'log' | 'front';
const POPS: readonly { id: Pop; name: string; icon: PultIcon }[] = [
  { id: 'market', name: 'Markt', icon: 'market' },
  { id: 'scout', name: 'Späher', icon: 'scout' },
  { id: 'keystones', name: 'Schlusssteine', icon: 'keystone' },
  { id: 'log', name: 'Lage', icon: 'log' },
];
/** Befehle mit eigenem Pult-Symbol (id aus commands.ts). */
const CMD_PULT: Record<string, PultIcon> = { wall: 'wall', terrain: 'terrain', scout: 'scout', emergency: 'retreat', front: 'front', 'buy-watch': 'scout' };
/** Minimap: seit 06.11. auf Wunsch aus dem Bild (so wenig wie möglich); der Code bleibt zum Wiedereinschalten. */
const MINIMAP: boolean = false;
/** Breite der Ebene in ihren eigenen Einheiten. */
const STAGE = 1920;
/** Höhe des Pults je Fraktion (wie --ch in pult.css). */
const CON_H: Record<PultKey, number> = { tc: 192, myr: 198, tf: 232 };
/** Ansichtsleiste als Pixel-Icons (15.11.: weniger Text); Name steht im Tooltip. */
const LEVEL_ICON: Record<ZoomLevel, IconName> = { map: 'map', lanes: 'lanes', mid: 'zoom', near: 'zoomin' };
const LANE_ICON: Record<Route, IconName> = { top: 'up', mid: 'right', bottom: 'down' };

export interface HudCDeps {
  doc: Document;
  renderer: Hd2dRenderer;
  getZoom(): number;
  setZoom(z: number): void;
  /** Schlussstein-Karten öffnen/schließen (Taste K); false = gerade keine Wahl offen. */
  toggleKeystones(): boolean;
  /** Befehl wie ein Knopf mit data-action (z. B. Fronten-Menü öffnen). */
  action(action: string, data: Record<string, string>): void;
  /** Aktuelle Befehlsknöpfe (commands.ts) – für die seltenen Befehle der Fabrik-Karte. */
  commands(): CommandButton[];
  /** Bedien-Ton (Fenster auf/zu, Auswahl, Haltung). */
  sound?(name: UiSound): void;
}

function clock(s: number): string {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, '0')}`;
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

/** Farbe einer Seite wie in der Szene (Fraktion; im Spiegel-Duell die rechte Seite in Teamfarbe). */
export function sideColor(world: World, p: PlayerId): string {
  const f = world.players[p].faction.id;
  const mirror = world.players[0].faction.id === world.players[1].faction.id;
  const right = world.map.hq[p].x > world.map.width / 2;
  return mirror && right ? MIRROR_COLORS[f] : FACTION_COLOR[f];
}

/** Ein Pult-Symbol; das Bild kommt je Fraktion aus einer CSS-Variable der Ebene (setFaction). */
function ic(name: PultIcon, cls = ''): string {
  return `<i class="pl-i${cls ? ` ${cls}` : ''}" style="background-image:var(--ic-${name})"></i>`;
}

export class HudC {
  private readonly root: HTMLElement;
  private readonly el: {
    top: HTMLElement; hq: [HTMLElement, HTMLElement]; bar: [HTMLElement, HTMLElement]; num: [HTMLElement, HTMLElement]; clock: HTMLElement; phase: HTMLElement;
    mid: HTMLElement; midText: HTMLElement; conImg: HTMLImageElement; lanes: HTMLElement; tabs: HTMLElement; prep: HTMLElement;
    en: HTMLElement; energy: HTMLElement; enbar: HTMLElement; income: HTMLElement;
    fw: HTMLElement; fr: HTMLImageElement; hall: HTMLElement; body: HTMLElement; sgIcon: HTMLElement; sgTitle: HTMLElement; sgLevel: HTMLElement; sgNote: HTMLElement;
    info: HTMLElement; feed: HTMLElement; viewBar: HTMLElement; mini: HTMLCanvasElement; miniCap: HTMLElement;
  };
  private last = 0;
  private laneIdx = 1;
  private readonly miniBase = document.createElement('canvas');
  private feedTimer = 0;
  private fKey: PultKey | null = null;
  private faction = 'technoclan';
  private readonly halle: Halle;
  private hallAt = 0;
  /** Lane, deren Haltungen gerade aufgeklappt sind. */
  private lanePop: Route | null = null;
  private laneSig = '';
  private unseen = 0;
  private popWas = '';
  private selKey = '';
  private winSig = '';

  constructor(private readonly d: HudCDeps) {
    const doc = d.doc;
    doc.body.classList.add('ui-c');
    const mk = (tag: string, cls: string, html = ''): HTMLElement => {
      const e = doc.createElement(tag);
      e.className = cls;
      e.innerHTML = html;
      return e;
    };
    const frame = doc.getElementById('board-frame') ?? doc.body;
    const pl = mk('div', 'pl', `
      <div class="pl-top" data-k="top">
        <i class="pl-hq l" data-k="hq0"></i><div class="pl-hb l"><i data-k="bar0"></i><b></b><span data-k="num0"></span></div>
        <div class="pl-clk"><span data-k="clock">0:00</span><small data-k="phase"></small></div>
        <div class="pl-hb r"><i data-k="bar1"></i><b></b><span data-k="num1"></span></div><i class="pl-hq r" data-k="hq1"></i>
      </div>
      <div class="pl-mid" data-k="mid" hidden>${ic('keystone')}<svg viewBox="0 0 34 34" aria-hidden="true"><g fill="#ffd23f" stroke="#0a0d14" stroke-width="3"><path d="M9 14v-5a8 8 0 0 1 16 0v5h-4v-5a4 4 0 0 0 -8 0v5z"/><rect x="5" y="13" width="24" height="18"/></g></svg><b data-k="midText"></b></div>
      <div class="pl-side"><div class="pl-info" data-k="info"></div><div class="pl-mini" hidden><canvas class="c-mini" width="240" height="160" title="Minimap – Klick springt dorthin"></canvas><span class="c-mini-cap"></span></div></div>
      <section class="pl-fw" data-k="fw" hidden>
        <div class="pl-bk"></div>
        <div class="pl-hl" data-k="hall" hidden><canvas width="528" height="130"></canvas></div>
        <div class="pl-in" data-k="body"></div>
        <img class="pl-fr" alt="" data-k="fr">
        <header class="pl-sg"><span data-k="sgIcon"></span><h2 data-k="sgTitle"></h2><span class="pl-lv" data-k="sgLevel"></span><span class="pl-mut" data-k="sgNote"></span></header>
        <button type="button" class="pl-cx" data-action="c-close" aria-label="Schließen" title="Schließen (Esc)">✕</button>
      </section>
      <div class="pl-con">
        <img alt="" data-k="conImg">
        <div class="pl-slot">
          <div class="pl-lanes" data-k="lanes">${ROUTES.map((r) => `<div class="pl-lk" data-route="${r}"><button type="button" class="pl-sk" data-action="c-fronts" data-route="${r}" aria-pressed="false"><span class="pl-st"></span><span>${LANE_NAME[r]}</span><span class="pl-cd"></span><span class="pl-gr c-gr"><span class="c-gi"></span><span class="c-gb"><i></i></span><small></small></span><span class="pl-wt" hidden></span></button></div>`).join('')}</div>
          <div class="pl-prep" data-k="prep"></div>
          <span class="pl-gap"></span>
          <div class="pl-tabs" data-k="tabs">${POPS.map((p) => `<button type="button" class="pl-sk" data-action="c-pop" data-pop="${p.id}" aria-pressed="false">${ic(p.icon, 's')}${p.name}<span class="pl-badge"></span></button>`).join('')}</div>
          <span class="pl-gap"></span>
          <div class="pl-speed" data-k="speed"></div>
        </div>
        <div class="pl-tray">
          <div class="pl-grp pl-en c-energy" data-k="en" title="Energie">${ic('energy')}<span class="pl-num" data-k="energy">0</span><u data-k="enbar"></u><small data-k="income"></small></div>
          <div class="pl-grp pl-cmds" data-k="cmds"></div>
          <div class="pl-grp pl-rs"><div class="pl-rsi" data-k="rs"><b>Forschung</b></div></div>
          <div class="pl-grp"><div class="pl-vw" data-k="viewbar">
            ${LEVELS.map((l) => `<button type="button" data-action="c-level" data-level="${l.id}" title="${l.name} (Taste ${l.key})" aria-label="${l.name}">${ICONS[LEVEL_ICON[l.id]]}<small>${l.key}</small></button>`).join('')}
            ${ROUTES.map((r) => `<button type="button" data-action="c-lane" data-route="${r}" title="Lane ${ROUTE_NAMES[r]}" aria-label="Lane ${ROUTE_NAMES[r]}">${ICONS[LANE_ICON[r]]}<small>${LANE_SHORT[r]}</small></button>`).join('')}
            <button type="button" data-action="c-next" title="nächste Lane (Tab)" aria-label="nächste Lane">${ICONS.cycle}<small>Tab</small></button>
          </div></div>
        </div>
      </div>`);
    // Kurzmeldungen
    const feed = mk('ol', 'c-feed');
    feed.title = 'Lagebericht – Klick öffnet alle Meldungen';
    feed.dataset.action = 'c-pop';
    feed.dataset.pop = 'log';
    frame.append(feed, pl);
    const q = <T extends HTMLElement = HTMLElement>(k: string): T => pl.querySelector(`[data-k="${k}"]`) as T;
    // Was das Spiel schon zeichnet, zieht ins Pult um: Befehlsraster, Forschungs-Kurzwahl, Tempo, Tafeln, Auswahl-Info.
    const move = (sel: string, to: HTMLElement): void => {
      const e = doc.querySelector(sel);
      if (e) to.append(e);
    };
    move('#command-grid', q('cmds'));
    move('#research-row', q('rs'));
    move('#speed-group', q('speed'));
    move('.side', q('body'));
    move('.console-info', q('info'));
    this.el = {
      top: q('top'), hq: [q('hq0'), q('hq1')], bar: [q('bar0'), q('bar1')], num: [q('num0'), q('num1')], clock: q('clock'), phase: q('phase'),
      mid: q('mid'), midText: q('midText'), conImg: q<HTMLImageElement>('conImg'), lanes: q('lanes'), tabs: q('tabs'), prep: q('prep'),
      en: q('en'), energy: q('energy'), enbar: q('enbar'), income: q('income'),
      fw: q('fw'), fr: q<HTMLImageElement>('fr'), hall: q('hall'), body: q('body'), sgIcon: q('sgIcon'), sgTitle: q('sgTitle'), sgLevel: q('sgLevel'), sgNote: q('sgNote'),
      info: q('info'), feed, viewBar: q('viewbar'), mini: pl.querySelector('canvas.c-mini')!, miniCap: pl.querySelector('.c-mini-cap')!,
    };
    this.root = pl;
    this.halle = new Halle(this.el.hall.querySelector('canvas')!);
    // Haltungen: schon beim Drücken auslösen (die Zeile zeichnet sich neu) und den allgemeinen Klick-Verteiler auslassen.
    this.el.lanes.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-action="stance"]');
      if (!t || (t as HTMLButtonElement).disabled) return;
      ev.preventDefault();
      this.d.action('stance', { route: t.dataset.route!, stance: t.dataset.stance! });
      this.d.sound?.('befehl');
      this.laneSig = '';
    });
    this.el.lanes.addEventListener('click', (ev) => {
      if ((ev.target as HTMLElement).closest('[data-action="stance"]')) ev.stopPropagation();
    });
    // Fenster und Pult fangen Klicks und Mausrad ab, damit darunter nichts ausgewählt oder gezoomt wird.
    for (const e of [this.el.fw, pl.querySelector('.pl-con')!, pl.querySelector('.pl-side')!]) {
      for (const t of ['wheel', 'contextmenu']) e.addEventListener(t, (ev) => ev.stopPropagation());
    }
    window.addEventListener('resize', () => this.fit());
    this.setFaction('tc');
    // Minimap: Klick/Ziehen springt dorthin
    let down = false;
    const jump = (ev: PointerEvent): void => {
      const r = this.el.mini.getBoundingClientRect();
      const w = this.worldRef;
      if (!w || r.width <= 0) return;
      this.d.renderer.focus(((ev.clientX - r.left) / r.width) * w.map.width, ((ev.clientY - r.top) / r.height) * w.map.height);
    };
    this.el.mini.addEventListener('pointerdown', (ev) => {
      down = true;
      this.el.mini.setPointerCapture(ev.pointerId);
      jump(ev);
    });
    this.el.mini.addEventListener('pointermove', (ev) => down && jump(ev));
    this.el.mini.addEventListener('pointerup', () => (down = false));
  }

  private worldRef: World | null = null;
  private ctxSig = '';
  private ctxEl: HTMLElement | null = null;
  private scale = 1;

  private cardAll = false;
  /** Einheit, deren Kniff-Karten in der Fabrik-Karte aufgeklappt sind. */
  private openTrick: UnitId | null = null;
  private cardFor = -1;

  /** Pult, Rahmen, Raum und Symbole der Fraktion einsetzen. */
  private setFaction(key: PultKey): void {
    this.fKey = key;
    const img = PULT_IMG[key];
    this.root.dataset.f = key;
    this.root.classList.toggle('tf', key === 'tf');
    this.el.conImg.src = img.pult;
    this.root.style.setProperty('--rm', `url(${img.raum})`);
    for (const [name, url] of Object.entries(PULT_ICON[key])) this.root.style.setProperty(`--ic-${name}`, `url(${url})`);
    this.winSig = '';
    this.fit();
  }

  /** Ebene auf die Fensterbreite skalieren; sehr breite Fenster begrenzt die Höhe, dann steht das Pult mittig. */
  private fit(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const s = Math.max(0.3, Math.min(vw / STAGE, vh / 820));
    this.scale = s;
    const st = this.d.doc.body.style;
    st.setProperty('--pl-s', String(s));
    st.setProperty('--pl-h', `${vh / s}px`);
    st.setProperty('--pl-x', `${Math.max(0, (vw - STAGE * s) / 2)}px`);
    st.setProperty('--pl-ch', `${Math.round(CON_H[this.fKey ?? 'tc'] * s)}px`);
  }

  /** Symbol eines Befehlsknopfs (für hud.ts): Gebäude als Bild, Held als Porträt, sonst das Pult- oder Pixel-Symbol. */
  cmdIcon(id: string): string | null {
    if (id.startsWith('build-')) {
      const idx = BUILDING_INDEX[`${this.faction}:${id.slice(6)}`];
      if (idx !== undefined) return `<span class="pl-bd" style="background-image:url(${BUILDINGS_SHEET});background-position:${(idx / 13) * 100}% 0"></span>`;
    }
    if (id === 'hero') {
      const hero = this.worldRef?.players.find((p) => p.faction.id === this.faction)?.faction.hero;
      const file = hero ? PORTRAIT_FILES[hero.unit] : undefined;
      if (file) return `<span class="pl-po" style="background-image:url(${file})"></span>`;
    }
    if (id.startsWith('unit-')) {
      const file = PORTRAIT_FILES[id.slice(5) as UnitId];
      if (file) return `<span class="pl-po" style="background-image:url(${file})"></span>`;
    }
    const p = CMD_PULT[id];
    return p ? ic(p) : cmdIcon(id);
  }

  /**
   * Fertigungshalle: das Fenster der angeklickten eigenen Fabrik. Der Inhalt kommt aus ctxPanel.ts (Einheiten, Lanes,
   * Verbessern, Aufgebot …), hier nur im Rahmen angeordnet. Untermenüs (Umwidmen, Tarnen) laufen über die Mulde.
   */
  private updateCtx(world: World, view: ViewState): Entity | null {
    if (!this.ctxEl) {
      const el = this.d.doc.createElement('div');
      el.className = 'fc';
      // Schon beim Drücken auslösen (die Karte zeichnet sich neu) und den allgemeinen Klick-Verteiler auslassen.
      el.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        if (ev.button !== 0) return;
        const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-action]');
        if (!t || (t as HTMLButtonElement).disabled) return;
        ev.preventDefault();
        const data: Record<string, string> = {};
        for (const [k, v] of Object.entries(t.dataset)) if (v !== undefined && k !== 'action') data[k] = v;
        this.d.action(t.dataset.action!, data);
        this.ctxSig = '';
      });
      el.addEventListener('click', (ev) => ev.stopPropagation());
      this.el.body.append(el);
      this.ctxEl = el;
    }
    const e = this.cardEntity(world, view);
    this.d.doc.body.classList.toggle('fc-on', !!e);
    if (!e) {
      this.ctxSig = '';
      this.cardFor = -1;
      return null;
    }
    if (this.cardFor !== e.id) {
      this.cardFor = e.id;
      this.cardAll = false;
      this.openTrick = null;
    }
    // Forschungs-Kurzwahl (Nutzer 18.11.): dieselbe Karte, nur mit den Upgrades.
    const research = view.menu === 'research' ? (view.researchFocus ?? { full: true }) : null;
    const html = factoryCard(world, e, this.d.commands(), this.cardAll, !world.result, research, this.openTrick);
    if (html !== this.ctxSig) {
      this.ctxSig = html;
      this.ctxEl.innerHTML = html;
    }
    return e;
  }

  /** Eigene, ausgewählte Fabrik – solange kein Untermenü (Umwidmen, Tarnen) offen ist; Forschung zeigt die Karte im Forschungsmodus. */
  private cardEntity(world: World, view: ViewState): Entity | null {
    const sel = view.selected;
    const e = sel?.kind === 'entity' ? world.get(sel.id) : undefined;
    if (!e?.alive || !e.producer || e.kind === 'hq' || view.human === null || e.owner !== view.human) return null;
    if (view.menu === 'convert' || view.menu === 'disguise') return null;
    return e;
  }

  /** Bild der Halle: was die Fabrik baut, so weit sie ist; daneben die nächste Stufe als Silhouette. */
  private paintHall(world: World, now: number): void {
    if (this.el.hall.hidden || now - this.hallAt < 100 || !this.fKey) return;
    this.hallAt = now;
    const e = world.get(this.cardFor);
    const pr = e?.producer;
    if (!e || !pr) return;
    const fb = world.players[e.owner].faction.buildings[e.defId as keyof typeof world.players[0]['faction']['buildings']];
    const job = pr.job;
    const share = job ? 0 : Math.min(1, pr.progress / Math.max(1, pr.intervalTicks));
    const next = fb && pr.level < fb.tiers.length ? fb.tiers[pr.level]! : null;
    this.halle.paint({ key: this.fKey, unit: pr.unit, next, share, building: !job }, now);
  }

  /** Schild an der Kartenmitte: verschlossen bis zur Startzeit, dann „Halten!“, dann wer hält und wie lange noch. */
  private placeMid(world: World, me: PlayerId): void {
    const kg = world.rules.keystoneGate;
    const el = this.el.mid;
    if (!kg.center || world.result) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    const mc = mapCenter(world);
    const c = this.d.renderer.clientOf(mc.x, mc.y, world);
    const r = this.root.getBoundingClientRect();
    el.style.left = `${Math.round((c.x - r.left) / this.scale)}px`;
    el.style.top = `${Math.round((c.y - r.top) / this.scale)}px`;
    const tNow = world.tick / world.tps;
    const holder = centerHolder(world);
    const m = tNow < kg.centerFrom ? 0 : holder === null ? 1 : 2;
    const left = Math.max(0, Math.ceil(kg.centerHold - world.players[me].gate.hold));
    const text = m === 0 ? clock(kg.centerFrom) : holder === null ? 'Halten!' : holder === me ? `${left} s` : 'Gegner hält';
    if (this.el.midText.textContent !== text) this.el.midText.textContent = text;
    const cls = `pl-mid m${m}`;
    if (el.className !== cls) el.className = cls;
    el.style.setProperty('--c', m === 0 ? '#a9b5c9' : holder === null ? '#ffd23f' : sideColor(world, holder));
  }

  /**
   * Kniff-Karten per Taste (Ausnahme von „keine Kürzel für Fabriken“, Ausbau-Umbau C6): K klappt an der gewählten Fabrik die nächste
   * offene Wahl auf, 1–3 wählen, Esc klappt zu. true = Taste verbraucht.
   */
  trickKey(key: string): boolean {
    const card = this.ctxEl;
    if (!card || card.hidden) return false;
    if (key === 'k') {
      const units = [...card.querySelectorAll<HTMLElement>('.fc-pick')].map((b) => b.dataset.unit as UnitId);
      if (units.length === 0) return false;
      const at = this.openTrick ? units.indexOf(this.openTrick) : -1;
      this.openTrick = units[at + 1] ?? null;
      return true;
    }
    if (!this.openTrick) return false;
    if (key === 'escape') {
      this.openTrick = null;
      return true;
    }
    const pick = card.querySelectorAll<HTMLButtonElement>('.fc-trick')[Number(key) - 1];
    if (!pick) return false;
    if (!pick.disabled) this.d.action('research', { upgrade: pick.dataset.upgrade! });
    return true;
  }

  /** Aktionen der neuen Oberfläche (aus dem gemeinsamen Klick-Verteiler). true = erledigt. */
  handle(action: string, data: Record<string, string | undefined>): boolean {
    switch (action) {
      case 'c-level':
        this.setLevel(data.level as ZoomLevel);
        return true;
      case 'c-lane':
        this.focusLane(data.route as Route);
        return true;
      case 'fc-all':
        this.cardAll = !this.cardAll;
        this.ctxSig = '';
        return true;
      case 'c-next':
        this.nextLane(1);
        return true;
      case 'c-pop':
        this.togglePop(data.pop as Pop);
        return true;
      case 'c-close':
        // Fenster zu: erst die Tafel, sonst die Auswahl (Fabrik) aufheben.
        if (!this.closePop()) this.d.action('back', {});
        return true;
      case 'c-keystones':
        if (!this.d.toggleKeystones()) this.togglePop('keystones');
        return true;
      case 'trick-open':
        this.openTrick = this.openTrick === data.unit ? null : (data.unit as UnitId);
        return true;
      case 'c-fronts':
        this.toggleLane((data.route as Route | undefined) ?? ROUTES[this.laneIdx]!);
        return true;
      case 'menu':
        // „Fronten“ (Taste A) klappt die Haltungen der Lane auf, auf die man gerade schaut.
        if (data.menu === 'front') {
          this.toggleLane(ROUTES[this.laneIdx]!);
          return true;
        }
        return false;
    }
    return false;
  }

  /** Haltungen einer Lane aufgeklappt? */
  frontOpen(): boolean {
    return this.d.doc.body.dataset.pop === 'front';
  }

  private toggleLane(route: Route): void {
    const open = this.frontOpen() && this.lanePop === route;
    this.lanePop = open ? null : route;
    this.setPop(open ? '' : 'front');
  }

  /** Tasten der Ansicht (1–4, Q/W/E, Tab). true = erledigt. */
  key(key: string, shift: boolean): boolean {
    if (key === 'tab') {
      this.nextLane(shift ? -1 : 1);
      return true;
    }
    const level = LEVELS.find((l) => l.key === key);
    if (level) {
      this.setLevel(level.id);
      return true;
    }
    return false;
  }

  /** Esc: offenes Fenster schließen. true = es war eines offen. */
  closePop(): boolean {
    if (!this.d.doc.body.dataset.pop) return false;
    this.setPop('');
    return true;
  }

  private togglePop(p: Pop | null): void {
    this.setPop(p && this.d.doc.body.dataset.pop !== p ? p : '');
  }

  private setPop(next: Pop | ''): void {
    const body = this.d.doc.body;
    if (next) body.dataset.pop = next;
    else delete body.dataset.pop;
    if (next !== 'front') this.lanePop = null;
    if ((body.dataset.pop ?? '') !== this.popWas) this.d.sound?.(next ? (next === 'front' ? 'reiter' : 'auf') : 'zu');
    this.popWas = next;
    if (next === 'log') this.unseen = 0;
    this.laneSig = '';
    this.last = 0; // gleich neu zeichnen
    for (const b of this.el.tabs.querySelectorAll<HTMLElement>('[data-pop]')) b.setAttribute('aria-pressed', String(b.dataset.pop === next));
  }

  setLevel(level: ZoomLevel): void {
    const l = LEVELS.find((x) => x.id === level);
    if (l) this.d.setZoom(l.zoom);
  }

  focusLane(route: Route): void {
    const w = this.worldRef;
    if (!w) return;
    this.laneIdx = ROUTES.indexOf(route);
    const y = w.map.waypoints[route].y;
    const f = this.d.renderer.focusPoint();
    // In der Kartenansicht erst auf die Lane-Stufe gehen, sonst bleibt der Sprung unsichtbar.
    if (this.d.renderer.level() === 'map') this.setLevel('lanes');
    this.d.renderer.focus(f.x, y);
  }

  private nextLane(dir: 1 | -1): void {
    this.laneIdx = (this.laneIdx + dir + ROUTES.length) % ROUTES.length;
    this.focusLane(ROUTES[this.laneIdx]!);
  }

  /** Neue Meldung (Hud.onLog): oben links einblenden, ältere fallen heraus und verblassen. */
  log(time: string, text: string, tone: Tone): void {
    const li = this.d.doc.createElement('li');
    li.dataset.tone = tone;
    li.innerHTML = `<time>${time}</time><span>${esc(text)}</span>`;
    this.el.feed.prepend(li);
    while (this.el.feed.children.length > 3) this.el.feed.lastElementChild!.remove();
    this.el.feed.classList.remove('faded');
    clearTimeout(this.feedTimer);
    this.feedTimer = window.setTimeout(() => this.el.feed.classList.add('faded'), 9000);
    if (this.d.doc.body.dataset.pop !== 'log') this.unseen++;
  }

  clearLog(): void {
    this.el.feed.innerHTML = '';
    this.unseen = 0;
  }

  update(world: World, view: ViewState, now: number): void {
    this.worldRef = world;
    const me: PlayerId = view.human ?? 0;
    const p = world.players[me];
    this.faction = p.faction.id;
    const key = PULT_KEY[p.faction.id];
    if (key !== this.fKey) this.setFaction(key);
    this.d.doc.body.classList.toggle('c-sel', !!view.selected);
    if (MINIMAP) this.drawMiniFrame(world);
    this.placeMid(world, me);
    this.paintHall(world, now);
    if (now - this.last < 200) return;
    this.last = now;
    const set = (e: HTMLElement, v: string, html = false): void => {
      if (html ? e.innerHTML !== v : e.textContent !== v) {
        if (html) e.innerHTML = v;
        else e.textContent = v;
      }
    };
    // Neue Auswahl schließt eine offene Tafel, damit die Fertigungshalle bzw. die Auswahl-Info zu sehen ist.
    const sel = view.selected;
    const selKey = !sel ? '' : sel.kind === 'entity' ? `e${sel.id}` : `p${sel.padId}`;
    if (selKey !== this.selKey) {
      this.selKey = selKey;
      if (selKey && this.d.doc.body.dataset.pop) this.setPop('');
      if (selKey) this.d.sound?.('auswahl');
    }
    const fab = this.updateCtx(world, view);
    this.updateWindow(world, view, fab, me);

    // Duell-Leiste: links die Seite, deren HQ links steht
    const order: [PlayerId, PlayerId] = world.map.hq[0].x <= world.map.hq[1].x ? [0, 1] : [1, 0];
    order.forEach((pid, k) => {
      const hq = world.entities.find((e) => e.kind === 'hq' && e.owner === pid);
      const hp = hq?.alive ? Math.max(0, hq.hp) : 0;
      const max = hq?.maxHp ?? 1;
      this.el.bar[k]!.style.setProperty('--w', `${Math.round((hp / max) * 1000) / 10}%`);
      this.el.bar[k]!.style.setProperty('--fc', sideColor(world, pid));
      set(this.el.num[k]!, Math.ceil(hp).toLocaleString('de-DE'));
      const idx = BUILDING_INDEX[`hq:${world.players[pid].faction.id}`] ?? 0;
      const bg = `url(${BUILDINGS_SHEET})`;
      const e = this.el.hq[k]!;
      if (e.dataset.i !== String(idx)) {
        e.dataset.i = String(idx);
        e.style.backgroundImage = bg;
        e.style.backgroundPosition = `${(idx / 13) * 100}% 0`;
      }
    });
    set(this.el.clock, clock(world.seconds));
    set(this.el.phase, view.prep ? 'Aufbau' : world.overtime ? 'Verlängerung' : '');

    // Energie. Lager voll: das Einkommen verfällt – sichtbar machen, damit der Spieler ausgibt.
    const cap = energyCap(world, me);
    const full = p.energy >= cap - 0.5;
    set(this.el.energy, String(Math.floor(p.energy)));
    this.el.enbar.style.setProperty('--w', `${Math.min(100, (p.energy / cap) * 100).toFixed(1)}%`);
    set(this.el.income, `+${incomePerSecond(world, me).toFixed(1)}/s`);
    if (this.el.en.classList.contains('full') !== full) this.el.en.classList.toggle('full', full);
    const tip = `${full ? 'Energie – Lager voll: weiteres Einkommen verfällt. Jetzt ausgeben!' : 'Energie'} · höchstens ${cap} · ${Math.ceil(world.unitCount(me))} Einheiten`;
    if (this.el.en.title !== tip) this.el.en.title = tip;

    this.updateLanes(world, me, view);
    this.updatePrep(world, me, view);

    // Reiter: Schlussstein frei, ungelesene Meldungen
    const g = p.gate;
    const badge = (pop: Pop, n: number, title: string): void => {
      const b = this.el.tabs.querySelector<HTMLElement>(`[data-pop="${pop}"]`)!;
      set(b.querySelector<HTMLElement>('.pl-badge')!, n > 0 ? String(n) : '');
      if (b.title !== title) b.title = title;
    };
    badge('keystones', g.credits, g.credits > 0 ? 'Schlussstein frei – Taste K wählt' : `Schlusssteine – nächstes Fenster ${clock(g.next / world.tps)}`);
    badge('log', this.unseen, 'Lagebericht');

    // Ansicht: aktive Stufe/Lane
    const lvl = this.d.renderer.level();
    const fy = this.d.renderer.focusPoint().y;
    const lane = zoneAt(world.map.height, Math.max(0, Math.min(world.map.height - 1, fy)));
    for (const b of this.el.viewBar.querySelectorAll<HTMLElement>('button')) {
      const on = b.dataset.level ? b.dataset.level === lvl : b.dataset.route ? lvl !== 'map' && b.dataset.route === lane : false;
      b.classList.toggle('on', on);
    }
    if (MINIMAP) this.drawMiniBase(world, view);
  }

  /** Welches Fenster steht über dem Pult? Tafel (Markt, Späher …) vor Fertigungshalle; sonst keins. */
  private updateWindow(world: World, view: ViewState, fab: Entity | null, me: PlayerId): void {
    const doc = this.d.doc;
    const pop = doc.body.dataset.pop as Pop | undefined;
    const selE = view.selected?.kind === 'entity' ? world.get(view.selected.id) : undefined;
    const hq = selE?.alive && selE.kind === 'hq' && selE.owner === me ? selE : null;
    const kind: 'pop' | 'fab' | 'hq' | '' = pop && pop !== 'front' ? 'pop' : fab ? 'fab' : hq ? 'hq' : '';
    this.fillExtra(world, me, kind === 'pop' && pop === 'keystones', hq);
    const fw = this.el.fw;
    fw.hidden = !kind;
    this.el.info.hidden = !view.selected || !!fab || !!hq;
    if (kind) doc.body.dataset.win = kind;
    else delete doc.body.dataset.win;
    if (!kind || !this.fKey) {
      this.winSig = '';
      return;
    }
    const big = kind === 'fab';
    let title = '';
    let note = '';
    let icon = '';
    let level = '';
    if (kind === 'pop') {
      const def = POPS.find((x) => x.id === pop)!;
      title = def.name;
      icon = ic(def.icon, 's');
      const g = world.players[me].gate;
      note = pop === 'market' ? 'Lage von vor 5 s'
        : pop === 'scout' ? (doc.getElementById('scout-meta')?.textContent ?? '')
        : pop === 'keystones' ? (g.credits > 0 ? 'Fenster offen – Taste K wählt' : `nächstes Fenster ${clock(g.next / world.tps)}, bei gehaltener Mitte früher`)
        : '';
    } else if (kind === 'hq') {
      title = 'Hauptquartier';
      note = 'Fällt es, ist die Partie verloren';
    } else if (fab) {
      const pr = fab.producer!;
      const fb = world.players[fab.owner].faction.buildings[fab.defId as BuildingId]!;
      const max = fb.levels ?? fb.tiers.length;
      title = view.menu === 'research' ? `Forschung · ${fb.name}` : fb.name;
      level = Array.from({ length: max }, (_, i) => `<i class="${i < pr.level ? 'on' : ''}"></i>`).join('');
      note = `${world.players[me].labs.length}/${world.rules.researchSlots} Forschungen laufen`;
    }
    const sig = `${this.fKey}|${kind}|${pop}|${title}|${note}|${level}`;
    if (sig === this.winSig) return;
    this.winSig = sig;
    fw.className = `pl-fw ${kind}${big ? ' big' : ''}`;
    this.el.hall.hidden = !big;
    const src = big ? PULT_IMG[this.fKey].gross : PULT_IMG[this.fKey].klein;
    if (this.el.fr.dataset.src !== (big ? 'g' : 'k') + this.fKey) {
      this.el.fr.dataset.src = (big ? 'g' : 'k') + this.fKey;
      this.el.fr.src = src;
    }
    this.el.sgIcon.innerHTML = icon;
    this.el.sgIcon.hidden = !icon;
    this.el.sgTitle.textContent = title;
    this.el.sgLevel.innerHTML = level;
    this.el.sgNote.textContent = note;
  }

  private extraSig = '';
  /** Eigene Inhalte im Fenster: alle Schlusssteine der Fraktion als Kacheln, und das HQ mit Lebensbalken. */
  private fillExtra(world: World, me: PlayerId, keys: boolean, hq: Entity | null): void {
    let box = this.el.body.querySelector<HTMLElement>('.pl-x');
    if (!box) {
      box = this.d.doc.createElement('div');
      box.className = 'pl-x';
      this.el.body.prepend(box);
    }
    let html = '';
    const p = world.players[me];
    if (keys) {
      const seen = new Set<string>();
      html = `<div class="pl-ks">${p.faction.upgrades.filter((u) => u.keystone).map((u) => {
        const def = KEYSTONE_OF[u.unit];
        if (!def || seen.has(def.name)) return '';
        seen.add(def.name);
        const on = p.research.includes(u.id);
        const file = PORTRAIT_FILES[def.unit];
        return `<div class="pl-kd${on ? ' on' : ''}" title="${esc(def.rule)}"><i${file ? ` style="background-image:url(${file})"` : ''}></i><b>${esc(def.name)}</b><small>${esc(UNITS[def.unit]?.name ?? '')}${on ? ' · gesetzt' : ''}</small><span>${esc(def.rule)}</span></div>`;
      }).join('')}</div>`;
    } else if (hq) {
      const idx = BUILDING_INDEX[`hq:${p.faction.id}`] ?? 0;
      const share = Math.max(0, hq.hp) / Math.max(1, hq.maxHp);
      html = `<div class="pl-hqc"><i style="background-image:url(${BUILDINGS_SHEET});background-position:${(idx / 13) * 100}% 0"></i><div><b>${Math.ceil(Math.max(0, hq.hp)).toLocaleString('de-DE')} / ${hq.maxHp.toLocaleString('de-DE')}</b><u style="--w:${(share * 100).toFixed(1)}%"></u>` +
        `<p>Wehrt sich nicht selbst – halte Truppen in der Nähe. Die Befehle des HQ stehen unten im Pult.</p></div></div>`;
    }
    if (html !== this.extraSig) {
      this.extraSig = html;
      box.innerHTML = html;
    }
  }

  /** Schlitz: je Lane die Haltung (mit Umstellung), bei den Terra-Formern der Boden mit Balken bis zum Lane-Bonus. */
  private updateLanes(world: World, me: PlayerId, view: ViewState): void {
    const p = world.players[me];
    const canAct = view.human !== null && !world.result;
    const open = this.frontOpen() ? this.lanePop : null;
    const bonus = p.faction.id === 'terraformer' ? laneBonusViews(world, me) : null;
    const total = world.rules.front.stanceChangeSeconds;
    ROUTES.forEach((r, k) => {
      const box = this.el.lanes.children[k] as HTMLElement;
      const btn = box.firstElementChild as HTMLElement;
      const [stEl, , cdEl, grEl, wtEl] = [...btn.children] as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
      const st = p.stance[r];
      const pend = p.pendingStance[r];
      const left = pend ? Math.max(0, Math.ceil((pend.tick - world.tick) / world.tps)) : 0;
      const shown = pend ? pend.stance : st;
      if (stEl.dataset.st !== shown) {
        stEl.dataset.st = shown;
        stEl.innerHTML = ic(STANCE_ICON[shown], 'm');
      }
      const cd = pend ? `${left} s` : '';
      if (cdEl.textContent !== cd) cdEl.textContent = cd;
      wtEl.hidden = !pend;
      if (pend) wtEl.style.setProperty('--w', String(Math.max(0, Math.min(1, 1 - left / Math.max(1, total)))));
      const tip = `${LANE_NAME[r]}: ${STANCE_NAMES[st]}${pend ? ` → ${STANCE_NAMES[pend.stance]} in ${left} s` : ''} – Klick zeigt die Haltungen`;
      if (btn.title !== tip) btn.title = tip;
      btn.setAttribute('aria-pressed', String(open === r));
      // Terra-Former: Boden und Fortschritt zum Lane-Bonus
      const v = bonus?.[k];
      if (v) {
        const [icon, bar, text] = [...grEl.children] as [HTMLElement, HTMLElement, HTMLElement];
        const ground = v.ground ?? '';
        const active = v.state === 'on' || v.state === 'fade' ? ground : '';
        if (grEl.dataset.active !== active) {
          grEl.dataset.active = active;
          grEl.classList.remove('lit');
          void grEl.offsetWidth; // Animation neu starten
          grEl.classList.toggle('lit', active !== '');
        }
        if (grEl.dataset.ground !== ground) {
          grEl.dataset.ground = ground;
          icon.innerHTML = v.ground ? terrainIconHtml(v.ground) : '';
        }
        grEl.dataset.state = v.state;
        (bar.firstElementChild as HTMLElement).style.width = `${Math.round(v.share * 100)}%`;
        if (text.textContent !== v.text) text.textContent = v.text;
        if (grEl.title !== v.tip) grEl.title = v.tip;
      }
      // Aufgeklappte Haltungen
      let pop = box.querySelector<HTMLElement>('.pl-pop');
      if (open !== r) {
        pop?.remove();
        return;
      }
      const html = STANCES.map((s) => {
        const on = st === s;
        const pd = pend?.stance === s;
        return `<button type="button" class="pl-sl${on ? ' on' : ''}${pd ? ' pend' : ''}" data-action="stance" data-route="${r}" data-stance="${s}" ${canAct ? '' : 'disabled'} title="${esc(`${STANCE_NAMES[s]}: ${STANCE_TIP[s]}${on && pend ? ' – Klick bricht die laufende Umstellung ab' : ''}`)}">${ic(STANCE_ICON[s])}<span class="pl-nm">${STANCE_NAMES[s]}</span>${pd ? `<span class="pl-k">${left} s</span>` : ''}</button>`;
      }).join('');
      if (!pop) {
        pop = this.d.doc.createElement('div');
        pop.className = 'pl-pop';
        box.append(pop);
        this.laneSig = '';
      }
      if (html !== this.laneSig) {
        this.laneSig = html;
        pop.innerHTML = html;
      }
    });
  }

  /** Vorbereitung: statt Lanes und Reitern stehen die freien Flächen im Schlitz. */
  private updatePrep(world: World, me: PlayerId, view: ViewState): void {
    const on = !!view.prep;
    if (this.root.classList.contains('prep') !== on) this.root.classList.toggle('prep', on);
    if (!on) return;
    const p = world.players[me];
    const total = p.faction.prepPlacements + world.rules.shaping.prepExtra;
    const used = Math.max(0, total - p.prepLeft);
    const html = `<b>Deine Flächen</b>${Array.from({ length: total }, (_, i) => `<i class="pl-sq${i < used ? ' on' : ''}"></i>`).join('')}<span>${p.prepLeft > 0 ? `noch ${p.prepLeft} frei – Boden wählen, dann in deine Hälfte klicken` : 'alle gesetzt – weiter mit „Bereit“'}</span>`;
    if (this.el.prep.innerHTML !== html) this.el.prep.innerHTML = html;
  }

  /** Minimap-Grund: Gelände, Gebiet, Gebäude und sichtbare Einheiten (5× je Sekunde). */
  private drawMiniBase(world: World, view: ViewState): void {
    const W = world.map.width;
    const H = world.map.height;
    const c = this.miniBase;
    if (c.width !== W * 4) {
      c.width = W * 4;
      c.height = H * 4;
    }
    const g = c.getContext('2d')!;
    const terrain = world.grid.terrain;
    {
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          g.fillStyle = TERRAIN_LIST[terrain[y * W + x]!]?.color ?? '#333';
          g.fillRect(x * 4, y * 4, 4, 4);
        }
      }
    }
    // Gebiet als Schleier
    const t = world.rules.influence.threshold;
    const col = [sideColor(world, 0), sideColor(world, 1)];
    g.globalAlpha = 0.28;
    for (let i = 0; i < world.influence.length; i++) {
      const v = world.influence[i]!;
      if (world.contested[i] || Math.abs(v) < t) continue;
      g.fillStyle = col[v > 0 ? 0 : 1]!;
      g.fillRect((i % W) * 4, Math.floor(i / W) * 4, 4, 4);
    }
    g.globalAlpha = 1;
    const me = view.human;
    for (const e of world.entities) {
      if (!e.alive) continue;
      if (view.fog && me !== null && e.owner !== me && !world.isVisibleTo(me, e)) continue;
      g.fillStyle = col[e.owner]!;
      if (e.rect) {
        g.fillRect(e.rect.x * 4, e.rect.y * 4, e.rect.w * 4, e.rect.h * 4);
        g.strokeStyle = '#0b0f16';
        g.lineWidth = 1;
        g.strokeRect(e.rect.x * 4 + 0.5, e.rect.y * 4 + 0.5, e.rect.w * 4 - 1, e.rect.h * 4 - 1);
      } else if (e.kind === 'unit') g.fillRect(e.pos.x * 4 - 2, e.pos.y * 4 - 2, 4, 4);
    }
    // Nebel abdunkeln
    if (view.fog && me !== null) {
      const vis = world.players[me].vision;
      {
        g.fillStyle = 'rgba(6,8,14,0.55)';
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!vis.isVisible(x, y)) g.fillRect(x * 4, y * 4, 4, 4);
      }
    }
    this.el.miniCap.textContent = `Minimap · ${W} × ${H} Kacheln`;
  }

  /** Jedes Bild: Grund + Kamera-Ausschnitt. */
  private drawMiniFrame(world: World): void {
    const m = this.el.mini;
    const g = m.getContext('2d')!;
    const sx = m.width / world.map.width;
    const sy = m.height / world.map.height;
    g.imageSmoothingEnabled = false;
    if (this.miniBase.width) g.drawImage(this.miniBase, 0, 0, m.width, m.height);
    const q = this.d.renderer.viewQuad();
    if (!q) return;
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 1.5;
    g.beginPath();
    q.forEach((p, i) => (i ? g.lineTo(p.x * sx, p.y * sy) : g.moveTo(p.x * sx, p.y * sy)));
    g.closePath();
    g.stroke();
  }
}

/** Gebietsanteile [eigen, Gegner] (0–1 der Kacheln im Band) je Lane – für die Lane-Balken im HUD. */
export function laneShares(world: World, me: PlayerId): Record<Route, [number, number]> {
  const W = world.map.width;
  const H = world.map.height;
  const t = world.rules.influence.threshold;
  const own: Record<Route, number> = { top: 0, mid: 0, bottom: 0 };
  const foe: Record<Route, number> = { top: 0, mid: 0, bottom: 0 };
  const all: Record<Route, number> = { top: 0, mid: 0, bottom: 0 };
  for (let y = 0; y < H; y++) {
    const r = zoneAt(H, y);
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (world.grid.terrain[i] === 4) continue; // Gebirge zählt nicht
      all[r]++;
      const v = world.influence[i]!;
      if (world.contested[i] || Math.abs(v) < t) continue;
      if ((v > 0 ? 0 : 1) === me) own[r]++;
      else foe[r]++;
    }
  }
  const out = {} as Record<Route, [number, number]>;
  for (const r of ROUTES) out[r] = all[r] ? [own[r] / all[r], foe[r] / all[r]] : [0, 0];
  return out;
}
