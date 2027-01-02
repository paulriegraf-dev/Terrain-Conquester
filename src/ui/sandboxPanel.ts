import { FACTIONS, FACTION_IDS } from '../data/factions';
import type { FactionId, UpgradeDef } from '../data/factions';
import { KEYSTONE_OF } from '../data/keystones';
import { PLAYABLE_MAPS as MAPS } from '../data/maps';
import { UNITS } from '../data/units';
import type { UnitId } from '../data/units';
import type { Command } from '../sim/commands';
import type { PlayerId } from '../sim/types';
import type { World } from '../sim/world';
import { PORTRAIT_FILES } from './unitPortrait';

/**
 * Sandbox (neu 01.01., Nutzer: „Truppen platzieren, kämpfen lassen, Upgrades zuschalten, sehen wie es wirkt“).
 * Links deine Seite, rechts der Gegner: Fraktion wählen, Einheiten anklicken – jeder Klick stellt einen Verband an die
 * Mittellinie (Rechtsklick nimmt einen weg). Darunter Ausbau, Kniff und Schlussstein der aufgestellten Einheiten.
 * Oben „Kämpfen“, „Neu aufstellen“ und die Bilanz: Verbände, Leben, Schaden je Einheit, Dauer.
 * Gebaut wird weiter über das Pult – überall, ohne Limit und sofort.
 */

export interface SandboxSetup {
  map: string;
  /** [links, rechts] – links bist du. */
  factions: [FactionId, FactionId];
}

export interface SandboxHost {
  issue: (cmd: Command) => void;
  restart: (setup: SandboxSetup) => void;
  world: () => World;
  /** Kamera auf die Aufstellung richten. */
  focus: (x: number, y: number) => void;
}

/** Alle Einheiten einer Fraktion, gruppiert nach Gebäude (Stufe 1–3), dazu Gerufene und Held. */
export function factionUnits(f: FactionId): { group: string; units: UnitId[] }[] {
  const def = FACTIONS[f];
  const out: { group: string; units: UnitId[] }[] = [];
  const seen = new Set<UnitId>();
  for (const b of Object.values(def.buildings)) {
    if (!b) continue;
    const units = b.tiers.filter((u) => !seen.has(u));
    units.forEach((u) => seen.add(u));
    if (units.length) out.push({ group: b.name, units });
  }
  const extra: UnitId[] = [];
  for (const u of [...seen]) {
    const sp = UNITS[u].former?.special;
    if (sp && !seen.has(sp)) {
      seen.add(sp);
      extra.push(sp);
    }
  }
  if (extra.length) out.push({ group: 'Gerufen', units: extra });
  if (def.hero && !seen.has(def.hero.unit)) out.push({ group: 'Held', units: [def.hero.unit] });
  return out;
}

const ROMAN = ['0', 'I', 'II', 'III'];
const SIDE_NAME = ['Links · du', 'Rechts · Gegner'] as const;
/** Höchstens so viele Verbände je Seite (die Aufstellung bleibt übersichtlich). */
const MAX_SQUADS = 24;
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

interface Side {
  /** Aufstellung in der Reihenfolge des Anklickens. */
  squads: UnitId[];
  /** Stufe der Kampfwert-Ketten (Ausrüstung, Wächterkraft, Naturkraft): 0–3. */
  gear: number;
  /** Gewählter Kniff je Einheit (Upgrade-Id). */
  trick: Partial<Record<UnitId, string>>;
  /** Gewählter Schlussstein je Einheit (Upgrade-Id). */
  key: Partial<Record<UnitId, string>>;
}

export class SandboxPanel {
  readonly el: HTMLElement;
  /** Früher: Einheit per Kartenklick setzen. Die Sandbox stellt jetzt selbst auf; bleibt für game.ts bestehen. */
  armed: UnitId | null = null;
  private readonly sides: [Side, Side] = [{ squads: [], gear: 0, trick: {}, key: {} }, { squads: [], gear: 0, trick: {}, key: {} }];
  private state: 'setup' | 'fight' | 'done' = 'setup';
  private startTick = 0;
  private startHp: [number, number] = [0, 0];
  private startDmg: [Record<string, number>, Record<string, number>] = [{}, {}];
  private result = '';
  private readonly timer: number;
  private statSig = '';

  constructor(
    private readonly doc: Document,
    private readonly host: SandboxHost,
    private setup: SandboxSetup,
  ) {
    this.el = doc.createElement('div');
    this.el.className = 'sb';
    this.el.addEventListener('click', (ev) => this.onClick(ev, false));
    this.el.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.onClick(ev, true);
    });
    this.el.addEventListener('change', (ev) => {
      const t = ev.target as HTMLSelectElement;
      if (t.dataset.sb === 'map') this.host.restart({ ...this.setup, map: t.value });
    });
    for (const t of ['wheel', 'pointerdown']) this.el.addEventListener(t, (ev) => ev.stopPropagation());
    (doc.querySelector('.pl') ?? doc.body).appendChild(this.el);
    doc.body.classList.add('sandbox-mode');
    this.render();
    this.timer = window.setInterval(() => this.tick(), 250);
    this.aim();
  }

  /** Neue Box mit anderem Aufbau (Fraktion/Karte): die Aufstellung der geänderten Seite beginnt leer. */
  reset(setup: SandboxSetup): void {
    setup.factions.forEach((f, k) => {
      if (f !== this.setup.factions[k]) this.sides[k as PlayerId] = { squads: [], gear: 0, trick: {}, key: {} };
    });
    this.setup = setup;
    this.state = 'setup';
    this.result = '';
    this.render();
    // Die neue Welt steht erst nach diesem Aufruf: einen Moment später aufstellen.
    window.setTimeout(() => {
      this.deploy();
      this.aim();
    }, 0);
  }

  disarm(): boolean {
    return false;
  }

  place(_x: number, _y: number): boolean {
    return false;
  }

  end(): void {
    window.clearInterval(this.timer);
    this.el.remove();
    this.doc.body.classList.remove('sandbox-mode');
  }

  // ------------------------------------------------------------------ Aufstellung

  /** Mitte der mittleren Lane: dort stehen sich die Seiten gegenüber. */
  private center(): { x: number; y: number } {
    const w = this.host.world();
    return { x: w.map.width / 2, y: w.map.waypoints.mid.y };
  }

  private aim(): void {
    const c = this.center();
    this.host.focus(c.x, c.y);
  }

  /** Platz des k-ten Verbands einer Seite: Spalten zu je fünf, die erste vorn an der Mittellinie. */
  private spot(side: PlayerId, k: number): { x: number; y: number } {
    const c = this.center();
    const col = Math.floor(k / 5);
    const row = k % 5;
    const dir = side === 0 ? -1 : 1;
    return { x: c.x + dir * (5 + col * 2.4), y: c.y + (row - 2) * 1.7 };
  }

  /** Alle Upgrade-Ids einer Seite: Kampfwert-Ketten bis zur gewählten Stufe, Kniffe und Schlusssteine der Aufstellung. */
  private research(side: PlayerId): string[] {
    const s = this.sides[side];
    const def = FACTIONS[this.setup.factions[side]];
    const ids: string[] = [];
    const chains = new Map<string, string[]>();
    for (const u of def.buildingUpgrades) {
      if (u.kind !== 'gear' && u.kind !== 'warden' && u.kind !== 'nature') continue;
      const key = `${u.anyBuilding ? '*' : u.building}:${u.kind}`;
      chains.set(key, [...(chains.get(key) ?? []), u.id]);
    }
    for (const chain of chains.values()) ids.push(...chain.slice(0, s.gear));
    const present = new Set(s.squads);
    for (const u of present) {
      const t = s.trick[u];
      if (t) ids.push(t);
      const k = s.key[u];
      if (k) ids.push(k);
    }
    return ids;
  }

  /** Feld räumen und beide Aufstellungen neu hinstellen (gehalten), mit den gewählten Upgrades. */
  private deploy(): void {
    this.host.issue({ type: 'sandboxClear' });
    for (const side of [0, 1] as const) {
      this.host.issue({ type: 'sandboxResearch', owner: side, upgrades: this.research(side) });
      this.sides[side].squads.forEach((unit, k) => {
        const p = this.spot(side, k);
        this.host.issue({ type: 'sandboxSpawn', unit, owner: side, x: p.x, y: p.y, count: 1, hold: true });
      });
    }
    this.state = 'setup';
    this.result = '';
    this.statSig = '';
  }

  private fight(): void {
    if (this.sides[0].squads.length + this.sides[1].squads.length === 0) return;
    // Wer schon gekämpft hat, stellt sich vorher neu auf – so beginnt jeder Kampf gleich.
    if (this.state !== 'setup') this.deploy();
    const w = this.host.world();
    // Die Befehle greifen im nächsten Schritt; Ausgangswerte daher aus der Aufstellung selbst.
    this.startHp = [0, 0];
    this.startDmg = [{ ...w.players[0].stats.damageBy }, { ...w.players[1].stats.damageBy }];
    this.startTick = w.tick;
    this.host.issue({ type: 'sandboxGo' });
    this.state = 'fight';
    this.result = '';
  }

  // ------------------------------------------------------------------ Bedienung

  private onClick(ev: MouseEvent, right: boolean): void {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-sb]');
    if (!b || b.tagName === 'SELECT') return;
    const side = Number(b.dataset.side ?? 0) as PlayerId;
    const s = this.sides[side];
    const v = b.dataset.v ?? '';
    switch (b.dataset.sb) {
      case 'fac': {
        if (right) return;
        const f: [FactionId, FactionId] = [...this.setup.factions];
        if (f[side] === v) return;
        f[side] = v as FactionId;
        this.host.restart({ ...this.setup, factions: f });
        return;
      }
      case 'unit': {
        const u = v as UnitId;
        if (right) {
          const at = s.squads.lastIndexOf(u);
          if (at >= 0) s.squads.splice(at, 1);
        } else if (s.squads.length < MAX_SQUADS) s.squads.push(u);
        this.deploy();
        break;
      }
      case 'gear':
        if (right) return;
        s.gear = Number(v);
        this.deploy();
        break;
      case 'trick':
      case 'key': {
        if (right) return;
        const u = b.dataset.unit as UnitId;
        const map = b.dataset.sb === 'trick' ? s.trick : s.key;
        if (map[u] === v) delete map[u];
        else map[u] = v;
        this.deploy();
        break;
      }
      case 'fight':
        if (right) return;
        this.fight();
        break;
      case 'redo':
        if (right) return;
        this.deploy();
        this.aim();
        break;
      case 'clear':
        if (right) return;
        this.sides[0].squads = [];
        this.sides[1].squads = [];
        this.deploy();
        break;
      case 'mirror': {
        if (right) return;
        // Gleiche Aufstellung auf der anderen Seite – nur bei gleicher Fraktion sinnvoll.
        this.sides[1].squads = [...this.sides[0].squads];
        this.sides[1].gear = this.sides[0].gear;
        this.sides[1].trick = { ...this.sides[0].trick };
        this.sides[1].key = { ...this.sides[0].key };
        this.deploy();
        break;
      }
      default:
        return;
    }
    this.render();
  }

  /** Vier Mal je Sekunde: Bilanz auffrischen, Ende des Kampfs erkennen. */
  private tick(): void {
    const w = this.host.world();
    const alive: [number, number] = [0, 0];
    const hp: [number, number] = [0, 0];
    for (const e of w.entities) {
      if (!e.alive || e.kind !== 'unit') continue;
      alive[e.owner]++;
      hp[e.owner] += Math.max(0, e.hp);
    }
    const secs = this.state === 'setup' ? 0 : Math.max(0, (w.tick - this.startTick) / w.tps);
    // Ausgangsleben: der höchste Stand zu Beginn (Upgrades heben das Leben über den Grundwert).
    if (this.state === 'fight' && secs < 2) this.startHp = [Math.max(this.startHp[0], hp[0]), Math.max(this.startHp[1], hp[1])];
    const duel = this.sides[0].squads.length > 0 && this.sides[1].squads.length > 0;
    if (this.state === 'fight' && duel && secs > 1 && (alive[0] === 0 || alive[1] === 0)) {
      this.state = 'done';
      const both = alive[0] === 0 && alive[1] === 0;
      const win: PlayerId = alive[0] > 0 ? 0 : 1;
      this.result = both ? `Beide Seiten gefallen nach ${secs.toFixed(0)} s`
        : `${win === 0 ? 'Links' : 'Rechts'} gewinnt nach ${secs.toFixed(0)} s – ${Math.round((hp[win] / Math.max(1, this.startHp[win])) * 100)} % Leben übrig`;
      this.doneSecs = secs;
    }
    const shown = this.state === 'done' ? this.doneSecs : secs;
    const col = (side: PlayerId): string => {
      const total = this.sides[side].squads.length;
      const share = this.state === 'setup' ? 1 : Math.min(1, hp[side] / Math.max(1, this.startHp[side]));
      const dmg = w.players[side].stats.damageBy;
      const base = this.state === 'setup' ? dmg : this.startDmg[side];
      const rows = Object.entries(dmg).map(([k, val]) => [k, val - (base[k] ?? 0)] as const).filter(([, val]) => val > 0.5).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = rows.reduce((a, [, val]) => a + val, 0);
      return `<div class="sb-col" data-side="${side}"><b>${side === 0 ? 'Links' : 'Rechts'}</b><span>${this.state === 'setup' ? total : alive[side]} ${this.state === 'setup' ? (total === 1 ? 'Verband' : 'Verbände') : 'stehen'}</span>` +
        `<u style="--w:${Math.round(share * 100)}%"></u><span class="sb-pct">${Math.round(share * 100)} % Leben</span>` +
        `<ul>${rows.map(([k, val]) => `<li><span>${esc(UNITS[k as UnitId]?.name ?? k)}</span><b>${Math.round(val).toLocaleString('de-DE')}</b></li>`).join('')}</ul>` +
        (sum > 0 ? `<small>Schaden ${Math.round(sum).toLocaleString('de-DE')}${shown > 0 ? ` · ${Math.round(sum / Math.max(1, shown))} je Sekunde` : ''}</small>` : '<small>noch kein Schaden</small>') + '</div>';
    };
    const head = this.state === 'setup' ? 'Aufstellung' : this.state === 'fight' ? `Kampf läuft · ${shown.toFixed(0)} s` : this.result;
    const html = `<p class="sb-state${this.state === 'done' ? ' done' : ''}">${esc(head)}</p><div class="sb-cols">${col(0)}${col(1)}</div>`;
    if (html === this.statSig) return;
    this.statSig = html;
    const box = this.el.querySelector('.sb-stats');
    if (box) box.innerHTML = html;
    const go = this.el.querySelector<HTMLElement>('[data-sb="fight"]');
    if (go) go.textContent = this.state === 'setup' ? 'Kämpfen' : 'Nochmal kämpfen';
  }

  private doneSecs = 0;

  private render(): void {
    const s = this.setup;
    const sidePanel = (side: PlayerId): string => {
      const f = s.factions[side];
      const st = this.sides[side];
      const count = new Map<UnitId, number>();
      for (const u of st.squads) count.set(u, (count.get(u) ?? 0) + 1);
      const facs = FACTION_IDS.map((id) => `<button type="button" data-sb="fac" data-side="${side}" data-v="${id}" class="${id === f ? 'on' : ''}">${esc(FACTIONS[id].name)}</button>`).join('');
      const units = factionUnits(f).map((g) => `<div class="sb-group"><span>${esc(g.group)}</span><div>${g.units.map((u) => {
        const n = count.get(u) ?? 0;
        const file = PORTRAIT_FILES[u];
        return `<button type="button" class="sb-unit${n ? ' on' : ''}" data-sb="unit" data-side="${side}" data-v="${u}" title="${esc(`${UNITS[u].name}: ${UNITS[u].role} – Klick stellt einen Verband auf, Rechtsklick nimmt einen weg`)}">` +
          `<i${file ? ` style="background-image:url(${file})"` : ''}></i><span>${esc(UNITS[u].name)}</span>${n ? `<b>${n}</b>` : ''}</button>`;
      }).join('')}</div></div>`).join('');
      // Ausbau: Kampfwerte für alle, Kniff und Schlussstein nur für das, was aufgestellt ist.
      const def = FACTIONS[f];
      const present = [...count.keys()];
      const rows = present.map((u) => {
        const tricks = def.upgrades.filter((x) => x.trick && x.unit === u);
        const ksUnit = KEYSTONE_OF[u]?.unit ?? u;
        const keys = def.upgrades.filter((x) => x.keystone && x.unit === ksUnit);
        if (!tricks.length && !keys.length) return '';
        const opt = (kind: 'trick' | 'key', x: UpgradeDef, cur: string | undefined): string =>
          `<button type="button" data-sb="${kind}" data-side="${side}" data-unit="${u}" data-v="${esc(x.id)}" class="${kind === 'key' ? 'sb-key ' : ''}${cur === x.id ? 'on' : ''}" title="${esc(x.description)}">${kind === 'key' ? '◆ ' : ''}${esc(x.name.replace(/^Schlussstein:? ?/, ''))}</button>`;
        return `<div class="sb-up"><span>${esc(UNITS[u].name)}</span><div>${tricks.map((x) => opt('trick', x, st.trick[u])).join('')}${keys.map((x) => opt('key', x, st.key[u])).join('')}</div></div>`;
      }).join('');
      return `<section class="sb-side" data-side="${side}">
        <h3>${SIDE_NAME[side]}</h3>
        <div class="sb-seg">${facs}</div>
        <div class="sb-units">${units}</div>
        <div class="sb-line"><span>Kampfwerte</span><div class="sb-seg">${[0, 1, 2, 3].map((n) => `<button type="button" data-sb="gear" data-side="${side}" data-v="${n}" class="${st.gear === n ? 'on' : ''}" title="Ausrüstung, Wächterkraft und Naturkraft auf Stufe ${ROMAN[n]}">${ROMAN[n]}</button>`).join('')}</div></div>
        ${rows ? `<div class="sb-ups"><span class="sb-cap">Kniff und Schlussstein</span>${rows}</div>` : '<p class="sb-hint">Einheit anklicken: ein Verband tritt an. Rechtsklick nimmt einen weg.</p>'}
      </section>`;
    };
    this.el.innerHTML = `
      ${sidePanel(0)}
      <section class="sb-mid">
        <div class="sb-bar">
          <button type="button" class="sb-go" data-sb="fight">Kämpfen</button>
          <button type="button" data-sb="redo" title="Beide Seiten stehen wieder wie aufgestellt">Neu aufstellen</button>
          <button type="button" data-sb="mirror" title="Rechts dieselbe Aufstellung wie links (bei gleicher Fraktion)" ${s.factions[0] === s.factions[1] ? '' : 'disabled'}>Spiegeln</button>
          <button type="button" data-sb="clear">Leeren</button>
          <label>Karte <select data-sb="map">${MAPS.map((m) => `<option value="${m.id}"${m.id === s.map ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
        </div>
        <div class="sb-stats"></div>
      </section>
      ${sidePanel(1)}`;
    this.statSig = '';
    this.tick();
  }
}
