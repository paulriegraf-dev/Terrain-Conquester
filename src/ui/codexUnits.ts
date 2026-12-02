import { FACTIONS, FACTION_IDS } from '../data/factions';
import type { FactionId } from '../data/factions';
import { UNITS } from '../data/units';
import type { UnitId } from '../data/units';
import { UNIT_SPRITES } from '../render/hd2d/sprites';
import { renderCodex } from './codex';
import type { CodexState } from './codex';
import { BAR_SEGMENTS, CODEX_FACTION_COLOR, unitGroups, unitOrder, unitSheet } from './codexUnitData';
import type { CounterList, UnitSheet } from './codexUnitData';
import { escapeHtml } from './format';
import { portraitCanvas, sheetImage, spriteBounds, whenLoaded } from './unitPortrait';

/**
 * Übersicht (F1), Fassung 02.12.: Bühne mit 960×540 Logikpixeln und die Einheiten-Ansicht nach dem Mock-up
 * (Liste je Fabrik, animierte Figur, Ausbau, Werte und Konter). Die übrigen Reiter zeigen weiter den Inhalt aus codex.ts.
 *
 * Aufbau: Das Gerüst entsteht EINMAL (beim ersten Öffnen) und bleibt stehen; ein Einheitenwechsel füllt nur die Felder
 * neu. Alle Listener hängen an #codex (Delegation) und werden nie neu vergeben. Die Animationsschleife läuft nur,
 * solange die Übersicht offen ist und die Einheiten-Ansicht zeigt.
 */

/** Logische Größe der Bühne. */
export const STAGE_W = 960;
export const STAGE_H = 540;
/** Die übrigen Reiter (nicht skalierter Altinhalt) werden mit diesem Anteil der Bühnen-Skalierung vergrößert, nie unter 1. */
const OLD_ZOOM_SHARE = 0.75;
/** Figur auf der Bühne: höchstens so hoch (Logikpixel), Bilddauer je Animation in ms. */
const FIGURE_MAX = 190;
const FRAME_MS = 100;
const ATTACK_FRAME_MS = 75;
/** Gleiten beim Einheitenwechsel: nach so vielen ms ist die alte Figur draußen. */
const SLIDE_MS = 180;
/** Porträtgrößen (Logikpixel, Kachel und Bild darin). */
const TILE = 50;
const MINI_HARD = 38;
const MINI_FAST = 28;
const PORT_INSET = 2;

const ANIMS = [
  { key: 'idle', label: 'Stand' },
  { key: 'walk', label: 'Laufen' },
  { key: 'attack', label: 'Angriff' },
] as const;

const FOCUSABLE = 'button:not(:disabled), [tabindex="0"]';

class CodexView {
  private readonly doc: Document;
  private readonly win: Window;
  private readonly root: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly units: HTMLElement;
  private readonly old: HTMLElement;
  private readonly body: HTMLElement;
  private readonly el: Record<'roster' | 'show' | 'figwrap' | 'name' | 'src' | 'tags' | 'role' | 'anims' | 'path' | 'steps' | 'gate' | 'stats' | 'tip', HTMLElement>;
  private readonly fig: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;

  private open = false;
  private tab: CodexState['tab'] = 'units';
  private faction: FactionId | null = null;
  private unit: UnitId | null = null;
  private bought: Readonly<Record<string, number>> = {};
  /** Wunsch-Einheit aus einem Konter-Porträt: gilt für den nächsten Fraktionswechsel. */
  private pending: UnitId | null = null;
  private returnFocus: HTMLElement | null = null;

  private row = 0;
  private frame = 0;
  private acc = 0;
  private last = 0;
  private raf = 0;
  private dirty = true;
  /** Einheit, die die Figur gerade zeigt (beim Gleiten kurz noch die vorige). */
  private figUnit: UnitId | null = null;
  private slide = 0;

  private readonly onResize = (): void => this.fit();
  private readonly tick = (t: number): void => this.loop(t);

  constructor(root: HTMLElement) {
    this.root = root;
    this.doc = root.ownerDocument;
    this.win = this.doc.defaultView!;
    this.stage = root.querySelector<HTMLElement>('#codex-stage')!;
    this.units = root.querySelector<HTMLElement>('#codex-units')!;
    this.old = root.querySelector<HTMLElement>('#codex-old')!;
    this.body = root.querySelector<HTMLElement>('#codex-body')!;

    root.querySelector('#codex-factions')!.innerHTML = FACTION_IDS.map((f) =>
      `<button type="button" class="cxu-ftab" role="tab" data-action="codex-faction" data-faction="${f}" style="--c:${CODEX_FACTION_COLOR[f]}" aria-selected="false">${escapeHtml(FACTIONS[f].name)}</button>`).join('');

    this.units.innerHTML = `
      <section class="cxu-pnl cxu-roster" aria-label="Einheiten"><div class="cxu-in" data-el="roster"></div></section>
      <section class="cxu-pnl cxu-show"><div class="cxu-in" data-el="show">
        <div class="cxu-glow"></div><div class="cxu-floor"></div>
        <div class="cxu-figwrap" data-el="figwrap"><div class="cxu-shadow"></div><canvas class="cxu-fig" width="2" height="2" aria-hidden="true"></canvas></div>
        <div class="cxu-uhead"><h3 class="cxu-uname" data-el="name"></h3><div class="cxu-usrc" data-el="src"></div><div class="cxu-tags" data-el="tags"></div><p class="cxu-role" data-el="role"></p></div>
        <button type="button" class="cxu-arrow l" data-cx-step="-1" aria-label="Vorherige Einheit" data-tip="Vorherige Einheit (Pfeil links)">◀</button>
        <div class="cxu-anims" data-el="anims" role="group" aria-label="Animation">${ANIMS.map((a, i) =>
          `<button type="button" class="cxu-an" data-cx-anim="${i}" aria-pressed="${i === 0}">${a.label}</button>`).join('')}</div>
        <button type="button" class="cxu-arrow r" data-cx-step="1" aria-label="Nächste Einheit" data-tip="Nächste Einheit (Pfeil rechts)">▶</button>
      </div></section>
      <section class="cxu-pnl cxu-path" data-el="path"><div class="cxu-in"><div class="cxu-phrow"><h4 class="cxu-ph">Ausbau</h4><span class="cxu-gate" data-el="gate"></span></div><div class="cxu-steps" data-el="steps"></div></div></section>
      <section class="cxu-pnl cxu-stats"><div class="cxu-in" data-el="stats"></div></section>
      <div class="cxu-tip" data-el="tip" role="tooltip"></div>`;
    const pick = (name: string): HTMLElement => this.units.querySelector<HTMLElement>(`[data-el="${name}"]`)!;
    this.el = {
      roster: pick('roster'), show: pick('show'), figwrap: pick('figwrap'), name: pick('name'), src: pick('src'), tags: pick('tags'),
      role: pick('role'), anims: pick('anims'), path: pick('path'), steps: pick('steps'), gate: pick('gate'), stats: pick('stats'), tip: pick('tip'),
    };
    this.fig = this.units.querySelector<HTMLCanvasElement>('.cxu-fig')!;
    this.g = this.fig.getContext('2d')!;

    // Ein Satz Listener für die ganze Übersicht – die Felder darunter dürfen beliebig neu gefüllt werden.
    root.addEventListener('click', (ev) => this.onClick(ev));
    root.addEventListener('keydown', (ev) => this.onTabKey(ev));
    root.addEventListener('mouseover', (ev) => this.showTip(ev.target));
    root.addEventListener('mouseout', () => this.hideTip());
    root.addEventListener('focusin', (ev) => this.showTip(ev.target));
    root.addEventListener('focusout', () => this.hideTip());
  }

  // ------------------------------------------------------------------ Öffnen, Schließen, Zustand

  /** Zustand aus dem Spiel übernehmen (bei jedem Öffnen, Reiter- und Fraktionswechsel). */
  sync(state: CodexState): void {
    const opening = !this.open;
    if (opening) {
      this.open = true;
      this.returnFocus = this.doc.activeElement instanceof HTMLElement ? this.doc.activeElement : null;
      this.win.addEventListener('resize', this.onResize);
    }
    this.tab = state.tab;
    this.bought = state.bought?.[state.faction] ?? {};
    for (const b of this.root.querySelectorAll<HTMLElement>('.cxu-tab')) b.setAttribute('aria-selected', String(b.dataset.tab === state.tab));
    for (const b of this.root.querySelectorAll<HTMLElement>('.cxu-ftab')) b.setAttribute('aria-selected', String(b.dataset.faction === state.faction));
    this.root.querySelector<HTMLElement>('#codex-factions')!.dataset.off = String(state.tab !== 'units');
    this.stage.style.setProperty('--cx-fc', state.tab === 'units' ? CODEX_FACTION_COLOR[state.faction] : '');

    const units = state.tab === 'units';
    this.units.hidden = !units;
    this.old.hidden = units;
    this.fit();
    if (units) {
      this.body.innerHTML = '';
      const wish = this.pending;
      this.pending = null;
      if (this.faction !== state.faction) {
        this.faction = state.faction;
        this.buildRoster();
        const order = unitOrder(state.faction);
        this.select(wish && order.includes(wish) ? wish : order[0]!, 0);
      } else if (wish && unitOrder(state.faction).includes(wish)) {
        this.select(wish, 1);
      } else if (this.unit) {
        this.fill(unitSheet(state.faction, this.unit, this.bought)); // Schlusssteine der laufenden Partie können neu sein
      }
      this.startLoop();
    } else {
      this.stopLoop();
      this.hideTip();
      this.body.innerHTML = renderCodex(state);
      this.old.scrollTop = 0;
    }
    if (opening) this.focusStart();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.stopLoop();
    this.endSlide();
    this.win.removeEventListener('resize', this.onResize);
    this.hideTip();
    if (this.returnFocus?.isConnected) this.returnFocus.focus({ preventScroll: true });
    this.returnFocus = null;
  }

  /** Pfeiltasten links/rechts: vorige/nächste Einheit der Fraktion. */
  key(key: string): boolean {
    if (!this.open || this.tab !== 'units') return false;
    if (key !== 'arrowleft' && key !== 'arrowright') return false;
    this.step(key === 'arrowright' ? 1 : -1);
    return true;
  }

  // ------------------------------------------------------------------ Skalierung

  /**
   * Bühne einpassen (gleiche Regel und Stufen wie die Titel-Bühne, `fitStage` in stage.ts des Menü-Umbaus; nach dem
   * Zusammenführen lassen sich beide Stellen auf eine Funktion legen):
   * - Fenster ab 960×540 CSS-Pixel: größte Skalierung k / dpr (k ganzzahlig), die hineinpasst – ein Logikpixel ist
   *   eine ganze Zahl Gerätepixel, der Rest bleibt dunkler Rand. Nie stufenlos.
   * - Gebrochene Systemskalierung (125 %, 150 %) in einem Fenster, in das nur eine Stufe unter 1 passt: Skalierung 1
   *   (leicht weiche Kacheln) statt zu verkleinern.
   * - Fenster kleiner als 960×540: Rückfall, die Bühne wird stufenlos verkleinert, damit alles sichtbar bleibt.
   */
  private fit(): void {
    const dpr = this.win.devicePixelRatio || 1;
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    if (w === 0 || h === 0) return;
    let s = Math.min(w / STAGE_W, h / STAGE_H);
    // Kleiner Zuschlag wie in fitStage: Fenstermaße sind ganze CSS-Pixel (bei 175 % käme sonst 1,9995 statt 2 heraus).
    if (s >= 1) s = Math.max(1, Math.floor(s * dpr + 0.01) / dpr);
    const snap = (v: number): number => Math.round(v * dpr) / dpr;
    const st = this.root.style;
    st.setProperty('--cx-s', String(s));
    st.setProperty('--cx-x', `${snap((w - STAGE_W * s) / 2)}px`);
    st.setProperty('--cx-y', `${snap((h - STAGE_H * s) / 2)}px`);
    st.setProperty('--cx-z', String(Math.max(1, s * OLD_ZOOM_SHARE)));
  }

  private get scale(): number {
    return Number(this.root.style.getPropertyValue('--cx-s')) || 1;
  }

  // ------------------------------------------------------------------ Eingaben

  private onClick(ev: MouseEvent): void {
    const t = ev.target instanceof Element ? ev.target : null;
    if (!t) return;
    const tile = t.closest<HTMLElement>('[data-cx-unit]');
    if (tile) {
      const order = unitOrder(this.faction!);
      const id = tile.dataset.cxUnit as UnitId;
      this.select(id, order.indexOf(id) > order.indexOf(this.unit!) ? 1 : -1);
      return;
    }
    const step = t.closest<HTMLElement>('[data-cx-step]');
    if (step) return this.step(Number(step.dataset.cxStep) as 1 | -1);
    const anim = t.closest<HTMLElement>('[data-cx-anim]');
    if (anim) return this.setAnim(Number(anim.dataset.cxAnim));
    // Konter-Porträt: Die Fraktion wechselt das Spiel (data-action="codex-faction", Klick-Verteiler am Dokument, also
    // nach diesem Listener) – hier nur die Einheit vormerken.
    const mini = t.closest<HTMLElement>('.cxu-mini');
    if (mini) {
      this.pending = mini.dataset.unit as UnitId;
      this.focusAfterJump = true;
    }
  }

  private focusAfterJump = false;
  /** Fokus, den die Übersicht selbst setzt (Öffnen, Einheitenwechsel), zeigt keinen Tooltip. */
  private quiet = false;

  private focusQuiet(el: HTMLElement): void {
    this.quiet = true;
    el.focus({ preventScroll: true });
    this.quiet = false;
  }

  /** Tab bleibt in der Übersicht (sie liegt als Dialog über allem). */
  private onTabKey(ev: KeyboardEvent): void {
    if (ev.key !== 'Tab') return;
    const list = [...this.root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.getClientRects().length > 0);
    if (list.length === 0) return;
    const first = list[0]!;
    const lastEl = list[list.length - 1]!;
    const at = this.doc.activeElement;
    if (!this.root.contains(at)) {
      ev.preventDefault();
      first.focus();
    } else if (ev.shiftKey && at === first) {
      ev.preventDefault();
      lastEl.focus();
    } else if (!ev.shiftKey && at === lastEl) {
      ev.preventDefault();
      first.focus();
    }
  }

  private focusStart(): void {
    const target = (this.tab === 'units' ? this.el.roster.querySelector<HTMLElement>('[aria-current="true"]') : null)
      ?? this.root.querySelector<HTMLElement>('.cxu-tab[aria-selected="true"]');
    if (target) this.focusQuiet(target);
  }

  private step(d: 1 | -1): void {
    if (!this.faction || !this.unit) return;
    const order = unitOrder(this.faction);
    this.select(order[(order.indexOf(this.unit) + d + order.length) % order.length]!, d);
  }

  private setAnim(row: number): void {
    this.row = row;
    this.frame = 0;
    this.acc = 0;
    this.dirty = true;
    for (const b of this.el.anims.querySelectorAll<HTMLElement>('.cxu-an')) b.setAttribute('aria-pressed', String(Number(b.dataset.cxAnim) === row));
  }

  // ------------------------------------------------------------------ Liste

  private buildRoster(): void {
    const f = this.faction!;
    const box = this.el.roster;
    box.textContent = '';
    for (const g of unitGroups(f)) {
      const grp = this.doc.createElement('div');
      grp.className = 'cxu-grp';
      grp.setAttribute('role', 'group');
      grp.setAttribute('aria-label', g.name);
      grp.innerHTML = `<div class="cxu-gname">${escapeHtml(g.name)}</div><div class="cxu-tiles"></div>`;
      const tiles = grp.lastElementChild!;
      for (const u of g.units) {
        const b = this.doc.createElement('button');
        b.type = 'button';
        b.className = 'cxu-tile';
        b.dataset.cxUnit = u;
        b.dataset.tip = UNITS[u].name;
        b.setAttribute('aria-label', UNITS[u].name);
        b.append(portraitCanvas(u, TILE - 2 * PORT_INSET));
        tiles.append(b);
      }
      box.append(grp);
    }
    box.scrollTop = 0;
  }

  // ------------------------------------------------------------------ Auswahl

  private get calm(): boolean {
    return this.win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Einheit wählen. `dir`: 1 = nach rechts weiter (Figur gleitet nach links raus), −1 umgekehrt, 0 = ohne Gleiten. */
  private select(id: UnitId, dir: 1 | -1 | 0): void {
    const f = this.faction!;
    const first = this.unit === null;
    const same = this.unit === id;
    this.unit = id;
    for (const t of this.el.roster.querySelectorAll<HTMLElement>('.cxu-tile')) {
      const on = t.dataset.cxUnit === id;
      t.setAttribute('aria-current', String(on));
      if (on) {
        t.scrollIntoView({ block: 'nearest' });
        // Tastatur und Gamepad: Der Fokus wandert mit, wenn er in der Liste stand oder ein Konter-Porträt hierher führte.
        if (this.focusAfterJump || (this.el.roster.contains(this.doc.activeElement) && this.doc.activeElement !== t)) this.focusQuiet(t);
      }
    }
    this.focusAfterJump = false;

    const wrap = this.el.figwrap;
    this.endSlide();
    if (!first && !same && dir !== 0 && !this.calm) {
      // Alte Figur gleitet raus, die neue kommt von der anderen Seite herein.
      wrap.classList.add(dir > 0 ? 'out-l' : 'out-r');
      this.slide = this.win.setTimeout(() => {
        this.slide = 0;
        wrap.classList.add('snap');
        wrap.classList.remove('out-l', 'out-r');
        wrap.classList.add(dir > 0 ? 'out-r' : 'out-l');
        this.setFigure(id);
        void wrap.offsetWidth;
        wrap.classList.remove('snap', 'out-l', 'out-r');
      }, SLIDE_MS);
    } else {
      this.setFigure(id);
    }

    this.fill(unitSheet(f, id, this.bought));
    if (!same) {
      // Einblenden (Buchstaben, Felder) neu anstoßen; bei „weniger Bewegung“ schaltet das CSS die Animationen ab.
      for (const box of [this.el.show, this.el.path]) {
        box.classList.remove('run');
        void box.offsetWidth;
        box.classList.add('run');
      }
    }
  }

  /** Laufendes Gleiten abbrechen: Die Figur steht wieder sichtbar in der Mitte. */
  private endSlide(): void {
    this.win.clearTimeout(this.slide);
    this.slide = 0;
    this.el.figwrap.classList.remove('out-l', 'out-r', 'snap');
  }

  /** Alle Textfelder zur Einheit neu füllen (Figur und Liste bleiben). */
  private fill(s: UnitSheet): void {
    // Buchstaben einzeln (bauen sich nacheinander auf), aber wortweise gebündelt: Umbruch nur nach Leerzeichen oder Bindestrich.
    let i = 0;
    this.el.name.innerHTML = s.name.split(/(?<=[ -])/).map((word) =>
      `<span class="w">${[...word].map((c) => `<span style="--i:${i++}">${escapeHtml(c)}</span>`).join('')}</span>`).join('');
    this.el.name.setAttribute('aria-label', s.name);
    this.el.src.textContent = s.source;
    this.el.tags.innerHTML = s.tags.map((t) => `<span class="cxu-tag${t.armor ? ' a' : ''}"${t.tip ? ` data-tip="${escapeHtml(t.tip)}"` : ''}>${escapeHtml(t.text)}</span>`).join('');
    this.el.role.textContent = s.role;
    // Vier Zeilen reichen nicht immer: Der ganze Satz steht dann im Tooltip.
    if (this.el.role.scrollHeight > this.el.role.clientHeight + 1) this.el.role.dataset.tip = s.role;
    else delete this.el.role.dataset.tip;
    this.fillSteps(s);
    this.fillStats(s);
  }

  private fillSteps(s: UnitSheet): void {
    const gear = s.gear.items.map((g) =>
      `<div class="cxu-g" data-tip="${escapeHtml(g.tip)}">${escapeHtml(g.name)}${g.steps.length ? `<span class="cxu-pips">${g.steps.map((x) => `<i>${x}</i>`).join('')}</span>` : ''}</div>`).join('');
    const k = s.keystone;
    this.el.gate.textContent = s.gateHint;
    this.el.steps.innerHTML = `
      <div class="cxu-step" style="--i:0"><span class="cxu-k">Spezialisierung</span>${s.trick
        ? `<b data-tip="Forschung: ${s.trick.cost} Energie">${escapeHtml(s.trick.name)}</b><p>${escapeHtml(s.trick.description)}</p>`
        : '<p>Kein eigener Kniff.</p>'}</div>
      <div class="cxu-step" style="--i:1"><span class="cxu-k">${escapeHtml(s.gear.title)}</span>${gear ? `<div class="cxu-gear">${gear}</div>` : '<p>Kein Ausbau – kommt nicht aus einer Fabrik.</p>'}</div>
      <div class="cxu-step ks${k?.boughtAt !== undefined ? ' got' : ''}" style="--i:2"><span class="cxu-k">Schlussstein${k?.boughtAt !== undefined ? ` · gewählt, Tor ${k.boughtAt}` : ''}</span>${k
        ? `<span class="cxu-ico" aria-hidden="true">${escapeHtml(k.icon)}</span><b>${escapeHtml(k.name)}</b><p>${escapeHtml(k.short ?? k.rule)}</p><span class="cxu-sr" id="cxu-ks-full">${escapeHtml(`${k.rule} Zügel: ${k.rein}`)}</span>`
        : '<p>Kein Schlussstein.</p>'}</div>`;
    // Im Feld steht der Kurztext. Die volle Regel samt Zügel zeigt der Tooltip – beim Überfahren und, weil das Feld
    // fokussierbar ist, auch mit Tastatur und Gamepad; Vorleseprogramme bekommen sie über aria-describedby.
    const ks = this.el.steps.querySelector<HTMLElement>('.cxu-step.ks');
    if (k && ks) {
      ks.dataset.tip = `${k.rule}\nZügel: ${k.rein}`;
      ks.tabIndex = 0;
      ks.setAttribute('role', 'group');
      ks.setAttribute('aria-label', `Schlussstein ${k.name}: ${k.short ?? k.rule}`);
      ks.setAttribute('aria-describedby', 'cxu-ks-full');
    }
  }

  private fillStats(s: UnitSheet): void {
    const segs = (n: number): string => `<span class="cxu-segs">${Array.from({ length: BAR_SEGMENTS }, (_, i) => `<i class="${i < n ? 'on' : ''}" style="--i:${i}"></i>`).join('')}</span>`;
    const chips = (xs: string[]): string => (xs.length ? xs.map((x) => `<span class="cxu-chip">${escapeHtml(x)}</span>`).join('') : '<span class="cxu-chip none">–</span>');
    const more = (names: string[]): string => (names.length ? `<span class="cxu-more" data-tip="${escapeHtml(`Außerdem: ${names.join(', ')}`)}">+${names.length}</span>` : '');
    const row = (cls: string, label: string, c: CounterList, none: string): string => `
      <div class="cxu-crow"><div class="cxu-clabel ${cls}">${label}</div>
        ${c.hard.length ? `<div class="cxu-minis" data-tier="hard">${c.hard.map(() => '<i data-slot></i>').join('')}${more(c.moreHard)}</div>` : ''}
        ${c.fast.length ? `<div class="cxu-minis" data-tier="fast">${c.fast.map(() => '<i data-slot></i>').join('')}${more(c.moreFast)}</div>` : ''}
        ${c.hard.length + c.fast.length === 0 ? `<div class="cxu-hint">${none}</div>` : ''}</div>`;
    this.el.stats.innerHTML = `
      <div><h4 class="cxu-ph">Werte</h4><div class="cxu-bars">${s.bars.map((b) =>
        `<div class="cxu-bar"><span class="n">${escapeHtml(b.label)}</span>${segs(b.filled)}<span class="v">${escapeHtml(b.text)}</span></div>`).join('')}</div></div>
      <div class="cxu-sep"></div>
      <div><h4 class="cxu-ph">Wirkung</h4>
        <div class="cxu-vs"><span class="cxu-lb g">stark gegen</span>${chips(s.strong)}</div>
        <div class="cxu-vs"><span class="cxu-lb b">schwach gegen</span>${chips(s.weak)}</div>
        ${s.protocol ? `<div class="cxu-proto">Protokoll: <b>${escapeHtml(s.protocol)}</b></div>` : ''}</div>
      <div class="cxu-sep"></div>
      <div class="cxu-ctr"><h4 class="cxu-ph">Konter</h4>
        ${row('g', 'kontert', s.beats, 'keine klaren Opfer')}
        ${row('b', 'Gefahr durch', s.fears, 'nichts schaltet diese Einheit schnell aus')}</div>`;
    // Porträts als Canvas in die Platzhalter setzen (harte Konter groß, schnelle klein und gedimmt).
    const slots = [...this.el.stats.querySelectorAll<HTMLElement>('[data-slot]')];
    const picks = [...s.beats.hard, ...s.beats.fast, ...s.fears.hard, ...s.fears.fast];
    slots.forEach((slot, i) => {
      const p = picks[i]!;
      const size = p.level === 3 ? MINI_HARD : MINI_FAST;
      const b = this.doc.createElement('button');
      b.type = 'button';
      b.className = `cxu-mini${p.level === 3 ? '' : ' fast'}`;
      b.dataset.action = 'codex-faction';
      b.dataset.faction = p.faction;
      b.dataset.unit = p.unit;
      b.dataset.tip = p.tip;
      b.setAttribute('aria-label', p.tip);
      b.style.setProperty('--mc', CODEX_FACTION_COLOR[p.faction]);
      b.append(portraitCanvas(p.unit, size - 2 * PORT_INSET));
      slot.replaceWith(b);
    });
  }

  // ------------------------------------------------------------------ Figur und Animation

  private setFigure(id: UnitId): void {
    this.figUnit = id;
    this.frame = 0;
    this.acc = 0;
    this.dirty = true;
    const spr = UNIT_SPRITES[id];
    const im = sheetImage(id);
    this.fig.hidden = !spr || !im;
    if (!spr || !im) return;
    // Ganzzahlig: Maßstab der Figur im Spiel × 4, mindestens 2×, höchstens FIGURE_MAX hoch.
    let k = Math.max(2, Math.round(4 * spr.scale * (spr.cell <= 48 ? 1.1 : 1)));
    while (k > 2 && spr.cell * k > FIGURE_MAX) k--;
    this.fig.width = this.fig.height = spr.cell * k;
    this.fig.style.width = this.fig.style.height = `${spr.cell * k}px`;
    this.g.imageSmoothingEnabled = false;
    // Füße auf den Boden: leere Zeilen unter der Figur (Stand-Bild 0) ausgleichen.
    whenLoaded(im, () => {
      if (this.figUnit !== id) return;
      const b = spriteBounds(id);
      if (b) this.fig.style.bottom = `${44 - (spr.cell - (b.y0 + b.h)) * k}px`;
      this.dirty = true;
    });
  }

  private startLoop(): void {
    if (this.raf) return;
    this.last = 0;
    this.dirty = true;
    this.raf = this.win.requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.raf) this.win.cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private loop(t: number): void {
    this.raf = this.win.requestAnimationFrame(this.tick);
    const dt = this.last ? Math.min(250, t - this.last) : 0;
    this.last = t;
    const id = this.figUnit;
    const spr = id ? UNIT_SPRITES[id] : undefined;
    const im = id ? sheetImage(id) : undefined;
    if (!spr || !im || !im.complete || im.naturalWidth === 0) return;
    const count = spr.frames[ANIMS[this.row]!.key];
    const every = this.row === 2 ? ATTACK_FRAME_MS : FRAME_MS;
    this.acc += dt;
    if (this.acc >= every) {
      // Nach Zeit, nicht nach Bildschirmbildern: Bei ruckelndem Bild werden Animationsbilder übersprungen.
      const steps = Math.floor(this.acc / every);
      this.acc -= steps * every;
      this.frame = (this.frame + steps) % count;
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.dirty = false;
    const g = this.g;
    const size = this.fig.width;
    g.clearRect(0, 0, size, size);
    g.save();
    if (spr.flip) {
      g.translate(size, 0);
      g.scale(-1, 1);
    }
    g.drawImage(im, (this.frame % count) * spr.cell, this.row * spr.cell, spr.cell, spr.cell, 0, 0, size, size);
    g.restore();
  }

  // ------------------------------------------------------------------ Tooltip

  private showTip(target: EventTarget | null): void {
    const el = target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null;
    // Fokus zeigt den Tooltip nur bei Tastatur oder Gamepad, nicht nach einem Mausklick oder beim Öffnen.
    if (this.quiet) return;
    if (el && this.doc.activeElement === el && !el.matches(':hover') && !el.matches(':focus-visible') && !this.doc.documentElement.classList.contains('gp-nav')) return this.hideTip();
    const tip = this.el.tip;
    if (!el || !this.units.contains(el)) return this.hideTip();
    tip.textContent = el.dataset.tip ?? '';
    const k = this.scale;
    const r = el.getBoundingClientRect();
    const s = this.stage.getBoundingClientRect();
    const x = (r.left - s.left) / k;
    const below = (r.bottom - s.top) / k + 4;
    // Erst frei messen (links oben), dann setzen – sonst staucht der rechte Bühnenrand den Text.
    tip.style.left = '0px';
    tip.style.top = '0px';
    tip.classList.add('on');
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    tip.style.left = `${Math.round(Math.max(4, Math.min(STAGE_W - tw - 4, x)))}px`;
    tip.style.top = `${Math.round(below + th > STAGE_H - 4 ? (r.top - s.top) / k - th - 4 : below)}px`;
  }

  private hideTip(): void {
    this.el.tip.classList.remove('on');
  }
}

let view: CodexView | null = null;

/** Übersicht zeigen bzw. auf den Zustand bringen (ersetzt das frühere innerHTML = renderCodex(…) in game.ts). */
export function showCodex(doc: Document, state: CodexState): void {
  view ??= new CodexView(doc.getElementById('codex')!);
  view.sync(state);
}

/** Übersicht schließt: Animationsschleife und Fenster-Listener enden. */
export function hideCodex(): void {
  view?.close();
}

/** Tasten der Übersicht (kleingeschrieben wie in game.ts): true = verbraucht. */
export function codexKey(key: string): boolean {
  return view?.key(key) ?? false;
}
