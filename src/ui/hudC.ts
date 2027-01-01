/**
 * Spiel-UI Variante C „Mischform“ (Etappe 3, 05.11.) – nur in der HD-2D-Ansicht; die klassische Oberfläche bleibt mit
 * „Alte Version“ unverändert. Vorbild ist das Grafik-Mock-up (Leitfaden „Spiel-UI im Mock-up“):
 * - HUD oben in der Mitte: Energie, Schlussstein, Lanes (Frontlage + Haltung), Markt mit Prozenten, Zentrum.
 * - Kurzmeldungen links oben (die letzten drei, verblassen; Klick öffnet den ganzen Lagebericht).
 * - Ansichtsleiste über der Minimap: Karte / Lanes / Mittel / Nah (1–4), Oben / Mitte / Unten (Q/W/E), nächste Lane (Tab).
 * - Knöpfe Markt / Späher / Schlusssteine / Lage öffnen die bisherigen Panels als Fenster über der Leiste.
 * Liest nur den Spielzustand; Befehle laufen wie gehabt über game.ts.
 */
import type { UnitId } from '../data/units';
import { ICONS, type IconName } from './icons';
import { laneBonusViews } from './laneBonus';
import { terrainIconHtml } from './terrainIcons';
import { MARKET_LEVELS, PART_IDS, PARTS } from '../data/market';
import { TERRAIN_LIST } from '../data/terrain';
import { FACTION_COLOR, type Hd2dRenderer } from '../render/hd2d/renderer3d';
import { MIRROR_COLORS, type ZoomLevel } from '../render/hd2d/anim';
import type { ViewState } from './view';
import { zoneAt } from '../sim/map';
import { energyCap, incomePerSecond } from '../sim/systems/economy';
import { centerHolder } from '../sim/systems/keystone';
import { marketLevel, marketView } from '../sim/systems/market';
import type { PlayerId, Route } from '../sim/types';
import { ROUTES, ROUTE_NAMES } from '../sim/types';
import { STANCES, STANCE_NAMES, type Stance, type World } from '../sim/world';
import { STANCE_TIP, type CommandButton } from './commands';
import type { Tone } from './hud';
import { factoryCard } from './ctxPanel';
import type { Entity } from '../sim/entity';

/** Tasten der Ansichtsleiste (wie im Mock-up). */
export const VIEW_KEYS: ReadonlySet<string> = new Set(['1', '2', '3', '4']);
/** WASD navigiert (Nutzer, 05.11.); Befehle auf diesen Tasten gehen mit Shift. */
export const PAN_KEYS: ReadonlySet<string> = new Set(['w', 'a', 's', 'd']);

const LEVELS: readonly { id: ZoomLevel; name: string; key: string; zoom: number }[] = [
  // zoom = Wert für game.ts setZoom; die Kamera rechnet daraus ihre Stufe (zoomToCam).
  { id: 'map', name: 'Karte', key: '1', zoom: 0.6 },
  { id: 'lanes', name: 'Lanes', key: '2', zoom: 1 },
  { id: 'mid', name: 'Mittel', key: '3', zoom: 1.65 },
  { id: 'near', name: 'Nah', key: '4', zoom: 2.5 },
];
const LANE_SHORT: Record<Route, string> = { top: 'O', mid: 'M', bottom: 'U' };
const PART_SHORT: Record<string, string> = { arms: 'Waffen', wheels: 'Räder', plates: 'Platten' };
const STANCE_GLYPH: Record<Stance, string> = { defend: '⌂', hold: '▮', secure: '◎', push: '»' };
const STANCE_ICON: Record<Stance, IconName> = { defend: 'defend', hold: 'hold', secure: 'shield', push: 'push' };
const LANE_NAME: Record<Route, string> = { top: 'Oben', mid: 'Mitte', bottom: 'Unten' };
export type Pop = 'market' | 'scout' | 'keystones' | 'log' | 'front';
const POPS: readonly { id: Pop; name: string; icon: IconName }[] = [
  { id: 'market', name: 'Markt', icon: 'coin' },
  { id: 'scout', name: 'Späher', icon: 'eye' },
  { id: 'keystones', name: 'Schlusssteine', icon: 'star' },
  { id: 'log', name: 'Lage', icon: 'list' },
];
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

export class HudC {
  private readonly root: HTMLElement;
  private readonly el: {
    energy: HTMLElement; income: HTMLElement; units: HTMLElement; clock: HTMLElement; gate: HTMLElement;
    lanes: HTMLElement; grounds: HTMLElement; market: HTMLElement; center: HTMLElement; centerIco: HTMLElement | null; centerCell: HTMLElement | null; feed: HTMLElement; pops: HTMLElement;
    viewBar: HTMLElement; mini: HTMLCanvasElement; miniCap: HTMLElement;
  };
  private last = 0;
  private laneIdx = 1;
  private readonly miniBase = document.createElement('canvas');
  private feedTimer = 0;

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
    // HUD oben
    const hud = mk('div', 'c-hud', `
      <div class="c-cell c-energy" title="Energie"><span class="c-lbl">Energie</span><span class="c-ico">${ICONS.bolt}</span><b data-k="energy">0</b><small data-k="income"></small><small class="c-units" data-k="units"></small></div>
      <div class="c-cell c-clock" title="Spielzeit"><span class="c-lbl">Zeit</span><span class="c-ico">${ICONS.clock}</span><b data-k="clock">0:00</b></div>
      <button type="button" class="c-cell c-ks" data-action="c-keystones" title="Uhr und nächstes Schlussstein-Fenster – Klick zeigt deine Schlusssteine (Taste K wählt)"><span class="c-lbl">Schlussstein</span><small data-k="gate"></small></button>
      <button type="button" class="c-cell" data-action="c-fronts" title="Frontlage je Lane (Anteil am Gebiet) und Haltung – Klick öffnet die Fronten (⇧A)"><span class="c-lbl">Lanes</span><div class="c-lanes" data-k="lanes"></div><div class="c-grounds" data-k="grounds" hidden>${ROUTES.map(() => '<span class="c-gr"><span class="c-gi"></span><span class="c-gb"><i></i></span><small></small></span>').join('')}</div></button>
      <button type="button" class="c-cell" data-action="c-pop" data-pop="market" title="Markt (Lage von vor 5 s, Prozent = Änderung zu 20 s davor) – Klick öffnet den Markt"><span class="c-lbl">Markt</span><div class="c-mkt" data-k="market"></div></button>
      <div class="c-cell c-center" data-k="centerCell" title="Kartenmitte: Wer sie ununterbrochen hält, öffnet sofort das nächste Schlussstein-Tor."><span class="c-lbl">Mitte</span><span class="c-ico" data-k="centerIco">${ICONS.target}</span><b data-k="center">offen</b></div>`);
    // Kurzmeldungen
    const feed = mk('ol', 'c-feed');
    feed.title = 'Lagebericht – Klick öffnet alle Meldungen';
    feed.dataset.action = 'c-pop';
    feed.dataset.pop = 'log';
    // Fenster-Knöpfe (rechts an der Befehlsleiste)
    const pops = mk('div', 'c-pops', POPS.map((p) => `<button type="button" class="c-pop-btn" data-action="c-pop" data-pop="${p.id}" aria-pressed="false" title="${p.name}" aria-label="${p.name}">${ICONS[p.icon]}</button>`).join(''));
    // Ansichtsleiste + Minimap
    const view = mk('div', 'c-view', `
      <div class="c-viewbar" data-k="viewbar">
        ${LEVELS.map((l) => `<button type="button" data-action="c-level" data-level="${l.id}" title="${l.name} (Taste ${l.key})" aria-label="${l.name}">${ICONS[LEVEL_ICON[l.id]]}<small>${l.key}</small></button>`).join('')}
        ${ROUTES.map((r) => `<button type="button" data-action="c-lane" data-route="${r}" title="Lane ${ROUTE_NAMES[r]}" aria-label="Lane ${ROUTE_NAMES[r]}">${ICONS[LANE_ICON[r]]}<small>${LANE_SHORT[r]}</small></button>`).join('')}
        <button type="button" data-action="c-next" title="nächste Lane (Tab)" aria-label="nächste Lane">${ICONS.cycle}<small>Tab</small></button>
      </div>
      <canvas class="c-mini" width="240" height="160" title="Minimap – Klick springt dorthin"></canvas>
      <span class="c-mini-cap"></span>`);
    // Konsole C (Nutzer 06.11.): Auswahl-Info + Befehlsraster rechts unten als ein Block über der Ansichtsleiste;
    // ohne Auswahl bleibt nur die schmale Bauzeile unten Mitte.
    const dock = mk('div', 'c-dock');
    const info = doc.querySelector('.console-info');
    if (info) dock.append(info);
    dock.append(view);
    frame.append(hud, feed, dock);
    this.dock = dock;
    const gridWrap = doc.querySelector('.console-grid-wrap');
    this.gridWrap = gridWrap as HTMLElement | null;
    this.gridHome = gridWrap?.parentElement ?? null;
    (gridWrap ?? frame).append(pops);
    const q = (k: string): HTMLElement => (hud.querySelector(`[data-k="${k}"]`) ?? view.querySelector(`[data-k="${k}"]`)) as HTMLElement;
    this.el = {
      energy: q('energy'), income: q('income'), units: q('units'), clock: q('clock'), gate: q('gate'), lanes: q('lanes'), grounds: q('grounds'),
      market: q('market'), center: q('center'), centerIco: hud.querySelector('[data-k="centerIco"]'), centerCell: hud.querySelector('[data-k="centerCell"]'), feed, pops, viewBar: q('viewbar'),
      mini: view.querySelector('canvas')!, miniCap: view.querySelector('.c-mini-cap')!,
    };
    this.root = hud;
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
  private dock: HTMLElement;
  private gridWrap: HTMLElement | null;
  private gridHome: HTMLElement | null;
  private docked = false;
  private ctxSig = '';
  private ctxEl: HTMLElement | null = null;

  private cardAll = false;
  /** Einheit, deren Kniff-Karten in der Fabrik-Karte aufgeklappt sind. */
  private openTrick: UnitId | null = null;
  private cardFor = -1;

  /**
   * Fabrik-Karte (Nutzer 16.11., Variante A): schwebt neben der angeklickten eigenen Fabrik, ersetzt Kontext-Panel und
   * Befehlsleiste für Fabriken. Untermenüs (Umwidmen, Tarnen, Forschung) laufen weiter über die Leiste unten.
   */
  private updateCtx(world: World, view: ViewState): void {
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
      for (const t of ['click', 'wheel', 'contextmenu']) el.addEventListener(t, (ev) => ev.stopPropagation());
      (this.d.doc.getElementById('board-frame') ?? this.d.doc.body).append(el);
      this.ctxEl = el;
    }
    const e = this.cardEntity(world, view);
    this.d.doc.body.classList.toggle('fc-on', !!e);
    if (!e) {
      if (!this.ctxEl.hidden) this.ctxEl.hidden = true;
      this.ctxSig = '';
      this.cardFor = -1;
      return;
    }
    if (this.cardFor !== e.id) {
      this.cardFor = e.id;
      this.cardAll = false;
      this.openTrick = null;
    }
    // Forschungs-Kurzwahl (Nutzer 18.11.): statt des Knopfrasters dieselbe Karte, nur mit den Upgrades.
    const research = view.menu === 'research' ? (view.researchFocus ?? { full: true }) : null;
    const html = factoryCard(world, e, this.d.commands(), this.cardAll, !world.result, research, this.openTrick);
    this.ctxEl.hidden = false;
    if (html === this.ctxSig) return;
    this.ctxSig = html;
    this.ctxEl.innerHTML = html;
    this.placeCard(world);
  }

  /** Eigene, ausgewählte Fabrik – solange kein Untermenü (Umwidmen, Tarnen) offen ist; Forschung zeigt die Karte im Forschungsmodus. */
  private cardEntity(world: World, view: ViewState): Entity | null {
    const sel = view.selected;
    const e = sel?.kind === 'entity' ? world.get(sel.id) : undefined;
    if (!e?.alive || !e.producer || e.kind === 'hq' || view.human === null || e.owner !== view.human) return null;
    if (view.menu === 'convert' || view.menu === 'disguise') return null;
    return e;
  }

  /** Karte rechts neben die Fabrik (zu wenig Platz: links davon), im Spielfeld gehalten. Jedes Bild neu. */
  private placeCard(world: World): void {
    const el = this.ctxEl;
    if (!el || el.hidden) return;
    const e = world.get(this.cardFor);
    if (!e?.rect) return;
    const frame = el.parentElement!.getBoundingClientRect();
    const r = e.rect;
    const right = this.d.renderer.clientOf(r.x + r.w + 0.1, r.y + r.h * 0.5, world);
    const leftP = this.d.renderer.clientOf(r.x - 0.1, r.y + r.h * 0.5, world);
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let x = right.x - frame.left + 14;
    if (x + w > frame.width - 10) x = leftP.x - frame.left - 14 - w;
    x = Math.max(10, Math.min(frame.width - w - 10, x));
    const y = Math.max(10, Math.min(frame.height - h - 10, right.y - frame.top - h * 0.45));
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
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
      case 'c-keystones':
        if (!this.d.toggleKeystones()) this.togglePop('keystones');
        return true;
      case 'trick-open':
        this.openTrick = this.openTrick === data.unit ? null : (data.unit as UnitId);
        return true;
      case 'c-fronts':
        this.togglePop('front');
        return true;
      case 'menu':
        // Variante C: „Fronten“ (Knopf/Taste A) öffnet das Fronten-Fenster wie im Mock-up statt des Untermenüs.
        if (data.menu === 'front') {
          this.togglePop('front');
          return true;
        }
        return false;
    }
    return false;
  }

  /** Fronten-Fenster offen? */
  frontOpen(): boolean {
    return this.d.doc.body.dataset.pop === 'front';
  }

  private frontEl: HTMLElement | null = null;
  private frontSig = '';

  /** Fronten-Fenster (Mock-up „Mischform“): je Lane Verteidigen / Halten / Sichern / Front, Umstellung mit Countdown. */
  private updateFront(world: World, view: ViewState): void {
    if (!this.frontEl) {
      const el = this.d.doc.createElement('div');
      el.className = 'c-front';
      el.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0) return;
        const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-action]');
        if (!t || (t as HTMLButtonElement).disabled) return;
        ev.preventDefault();
        const data: Record<string, string> = {};
        for (const [k, v] of Object.entries(t.dataset)) if (v !== undefined && k !== 'action') data[k] = v;
        this.d.action(t.dataset.action!, data);
      });
      el.addEventListener('click', (ev) => ev.stopPropagation());
      (this.d.doc.getElementById('board-frame') ?? this.d.doc.body).append(el);
      this.frontEl = el;
    }
    if (!this.frontOpen()) return;
    const me: PlayerId = view.human ?? 0;
    const p = world.players[me];
    const canAct = view.human !== null && !world.result;
    const secs = (tick: number): number => Math.max(0, Math.ceil((tick - world.tick) / world.tps));
    const home: Record<Route, number> = { top: 0, mid: 0, bottom: 0 };
    const away: Record<Route, number> = { top: 0, mid: 0, bottom: 0 };
    for (const e of world.entities) {
      if (!e.alive || e.kind !== 'unit' || e.owner !== me || !e.mover) continue;
      if (e.mover.committed) away[e.mover.route]++;
      else home[e.mover.route]++;
    }
    let html = `<div class="cf-title"><b>Fronten</b> · Haltung je Lane, Wechsel greift nach ${world.rules.front.stanceChangeSeconds} s<button type="button" class="cf-close" data-action="c-pop" data-pop="front" title="Schließen (Esc)">✕</button></div>`;
    ROUTES.forEach((r) => {
      const pend = p.pendingStance[r];
      html += `<span class="cf-lane">${ROUTE_NAMES[r][0]!.toUpperCase()}${ROUTE_NAMES[r].slice(1)}<small>${home[r]} hier${away[r] ? ` · ${away[r]} im Angriff` : ''}</small></span>`;
      STANCES.forEach((st) => {
        const on = p.stance[r] === st;
        const pd = pend?.stance === st;
        html += `<button type="button" class="cf-btn${on ? ' on' : ''}${pd ? ' pend' : ''}" data-action="stance" data-route="${r}" data-stance="${st}" ${canAct ? '' : 'disabled'} title="${esc(`${STANCE_NAMES[st]}: ${STANCE_TIP[st]}${on && pend ? ' – Klick bricht die laufende Umstellung ab' : ''}`)}"><span class="cf-g">${STANCE_GLYPH[st]}</span> ${STANCE_NAMES[st]}</button>`;
      });
      html += `<span class="cf-cd">${pend ? `→ ${STANCE_GLYPH[pend.stance]} ${secs(pend.tick)} s` : ''}</span>`;
    });
    if (html === this.frontSig) return;
    this.frontSig = html;
    this.frontEl.innerHTML = html;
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
    this.togglePop(null);
    return true;
  }

  private togglePop(p: Pop | null): void {
    const body = this.d.doc.body;
    const next = p && body.dataset.pop !== p ? p : '';
    if (next) body.dataset.pop = next;
    else delete body.dataset.pop;
    this.frontSig = '';
    for (const b of this.el.pops.querySelectorAll<HTMLElement>('[data-pop]')) b.setAttribute('aria-pressed', String(b.dataset.pop === next));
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
  }

  clearLog(): void {
    this.el.feed.innerHTML = '';
  }

  update(world: World, view: ViewState, now: number): void {
    this.worldRef = world;
    this.d.doc.body.classList.toggle('c-sel', !!view.selected);
    if (this.docked !== !!view.selected && this.gridWrap && this.gridHome) {
      this.docked = !!view.selected;
      if (this.docked) this.dock.insertBefore(this.gridWrap, this.dock.querySelector('.c-view'));
      else this.gridHome.append(this.gridWrap);
    }
    this.drawMiniFrame(world);
    this.placeCard(world);
    if (now - this.last < 200) return;
    this.updateCtx(world, view);
    this.updateFront(world, view);
    this.last = now;
    const me: PlayerId = view.human ?? 0;
    const foe: PlayerId = me === 0 ? 1 : 0;
    const p = world.players[me];
    const set = (e: HTMLElement, v: string, html = false): void => {
      if (html ? e.innerHTML !== v : e.textContent !== v) {
        if (html) e.innerHTML = v;
        else e.textContent = v;
      }
    };
    set(this.el.energy, String(Math.floor(p.energy)));
    // Lager voll: das Einkommen verfällt – sichtbar machen, damit der Spieler ausgibt (Upgrade, Gelände, Aufgebot).
    const full = p.energy >= energyCap(world, me) - 0.5;
    const cell = this.el.energy.parentElement!;
    if (cell.classList.contains('full') !== full) {
      cell.classList.toggle('full', full);
      cell.title = full ? 'Energie – Lager voll: weiteres Einkommen verfällt. Jetzt ausgeben!' : 'Energie';
    }
    set(this.el.income, `+${incomePerSecond(world, me).toFixed(1)}/s`);
    set(this.el.units, `${Math.ceil(world.unitCount(me))}/${world.rules.unitCap} Einheiten`);
    set(this.el.clock, clock(world.seconds));
    const g = p.gate;
    set(this.el.gate, g.credits > 0 ? `${g.credits === 1 ? '1 Stein' : `${g.credits} Steine`} · K` : `nächstes ${clock(g.next / world.tps)}`);
    this.el.gate.parentElement!.classList.toggle('open', g.credits > 0); // nur dann steht die Zelle im Bild
    this.root.querySelector('.c-ks')!.classList.toggle('open', g.credits > 0);
    // Lanes: Gebietsanteil im Band der Lane (eigene Farbe von der eigenen Seite her), Haltung, Umstellung
    const share = laneShares(world, me);
    const lanes = ROUTES.map((r) => {
      const st = p.stance[r];
      const pend = p.pendingStance[r];
      const left = pend ? Math.max(0, Math.ceil((pend.tick - world.tick) / world.tps)) : 0;
      // Nur Lane + Haltung (Nutzer 06.11.: der Gebietsanteil je Lane braucht man nicht – die Zelle ist der Shortcut zu den Fronten).
      void share;
      void foe;
      const shown = pend ? pend.stance : st;
      return `<span class="c-ln">${LANE_SHORT[r]}</span><span class="c-sg${pend ? ' pend' : ''}" data-stance="${shown}" title="${LANE_NAME[r]}: ${STANCE_NAMES[st]}${pend ? ` → ${STANCE_NAMES[pend.stance]} in ${left} s` : ''}">${ICONS[STANCE_ICON[shown]]}</span><span class="c-sn">${STANCE_NAMES[pend ? pend.stance : st]}${pend ? ` ${left} s` : ''}</span>`;
    }).join('');
    set(this.el.lanes, lanes, true);
    this.updateGrounds(world, me);
    // Markt
    const mv = marketView(world, me);
    const mkt = PART_IDS.map((id) => {
      const price = mv ? mv.prices[id] : 1;
      const trend = mv ? mv.trend[id] : 0;
      const ch = mv ? Math.round(mv.change[id] * 100) : 0;
      const lvl = marketLevel(price);
      return `<span class="c-mrow" title="${PARTS[id].name}: ${MARKET_LEVELS[lvl]}"><i class="dot" data-level="${lvl}"></i>${PART_SHORT[id] ?? PARTS[id].name}<span class="pct" data-trend="${trend}">${trend > 0 ? '↑' : trend < 0 ? '↓' : '→'} ${ch === 0 ? '±0' : `${ch > 0 ? '+' : '−'}${Math.abs(ch)}`} %</span></span>`;
    }).join('');
    set(this.el.market, mkt, true);
    // Zentrum
    const holder = centerHolder(world);
    const hold = Math.floor(g.hold);
    // Nutzer 16.11.: deutlicher – was die Anzeige bedeutet (Tor öffnen), ab wann sie zählt, und Fortschritt für beide Seiten.
    const kg = world.rules.keystoneGate;
    const tNow = world.tick / world.tps;
    const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    const cTxt = !kg.center ? '–'
      : tNow < kg.centerFrom ? `ab ${mmss(kg.centerFrom)}`
      : holder === null ? 'offen'
      : holder === me ? `deins ${hold}/${kg.centerHold} s` : 'Gegner hält';
    set(this.el.center, cTxt);
    const col = holder === null ? '' : sideColor(world, holder);
    this.el.center.style.color = col;
    if (this.el.centerIco) this.el.centerIco.style.color = col || (tNow < kg.centerFrom ? '' : 'var(--px-gold)');
    if (this.el.centerCell) {
      this.el.centerCell.title = tNow < kg.centerFrom
        ? `Kartenmitte (${kg.centerSize}×${kg.centerSize}): ab ${mmss(kg.centerFrom)} zählt sie. Wer sie dann ${kg.centerHold} s ununterbrochen hält, öffnet sofort das nächste Schlussstein-Tor.`
        : `Kartenmitte (${kg.centerSize}×${kg.centerSize}): Wer sie ${kg.centerHold} s ununterbrochen hält, öffnet sofort das nächste Schlussstein-Tor. Ohne Kontrolle sinkt der Fortschritt wieder.`;
    }
    // Ansichtsleiste: aktive Stufe/Lane
    const lvl = this.d.renderer.level();
    const fy = this.d.renderer.focusPoint().y;
    const lane = zoneAt(world.map.height, Math.max(0, Math.min(world.map.height - 1, fy)));
    for (const b of this.el.viewBar.querySelectorAll<HTMLElement>('button')) {
      const on = b.dataset.level ? b.dataset.level === lvl : b.dataset.route ? lvl !== 'map' && b.dataset.route === lane : false;
      b.classList.toggle('on', on);
    }
    this.drawMiniBase(world, view);
  }

  /**
   * Lane-Bonus der Terra-Former (01.01.) neben den Haltungen: je Lane Boden, Balken bis zur Schwelle und Zahl, darüber ein
   * Haken, im Nachlauf die Restzeit. Die Zeilen bleiben stehen und werden nur geändert, sonst risse das Aufleuchten ab.
   */
  private updateGrounds(world: World, me: PlayerId): void {
    const on = world.players[me].faction.id === 'terraformer';
    this.root.classList.toggle('tf', on);
    this.el.grounds.hidden = !on;
    if (!on) return;
    laneBonusViews(world, me).forEach((v, k) => {
      const row = this.el.grounds.children[k] as HTMLElement;
      const [icon, bar, text] = [...row.children] as [HTMLElement, HTMLElement, HTMLElement];
      const ground = v.ground ?? '';
      // Aufleuchten, wenn ein Bonus einsetzt oder der Boden wechselt – nicht beim Zurückkehren aus dem Nachlauf.
      const active = v.state === 'on' || v.state === 'fade' ? ground : '';
      if (row.dataset.active !== active) {
        row.dataset.active = active;
        row.classList.remove('lit');
        void row.offsetWidth; // Animation neu starten
        row.classList.toggle('lit', active !== '');
      }
      if (row.dataset.ground !== ground) {
        row.dataset.ground = ground;
        icon.innerHTML = v.ground ? terrainIconHtml(v.ground) : '';
      }
      row.dataset.state = v.state;
      (bar.firstElementChild as HTMLElement).style.width = `${Math.round(v.share * 100)}%`;
      if (text.textContent !== v.text) text.textContent = v.text;
      if (row.title !== v.tip) row.title = v.tip;
    });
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
