import { OLD_TC_KEY, oldTechnoclan } from '../render/hd2d/sprites';
import { Sfx } from './sfx';
import { AI_STRATEGIES } from '../ai/simpleAi';
import type { AiLevel } from '../ai/simpleAi';
import { BUILDINGS } from '../data/buildings';
import type { BuildingId } from '../data/buildings';
import { PARTS } from '../data/market';
import type { PartId } from '../data/market';
import { MAPS, PLAYABLE_MAPS } from '../data/maps';
import type { MoveProfileId } from '../data/movement';
import { MOVE_PROFILES, MOVE_PROFILE_IDS } from '../data/movement';
import type { UnitId } from '../data/units';
import { PROTOCOLS } from '../data/units';
import type { TimedCommand } from '../sim/commands';
import type { Entity } from '../sim/entity';
import { hashWorld } from '../sim/hash';
import type { HashPart } from '../sim/hash';
import { dist, rectContains } from '../sim/math';
import { checkSwapArea, checkWall } from '../sim/systems/abilities';
import { checkRally } from '../sim/systems/rally';
import { SWAP } from '../data/abilities';
import { checkBuild, siteUnderCursor } from '../sim/placement';
import { BUILD_ZONE } from '../sim/map';
import type { TerrainId } from '../data/terrain';
import { controllerAt } from '../sim/systems/influence';
import type { PlayerId, Route } from '../sim/types';
import { ROUTE_NAMES, otherPlayer } from '../sim/types';
import type { Stance, World } from '../sim/world';
import { FACTIONS, FACTION_IDS } from '../data/factions';
import { SandboxPanel } from './sandboxPanel';
import { startMenuGamepad } from './gamepad';
import type { SandboxSetup } from './sandboxPanel';
import type { FactionId } from '../data/factions';
import type { OvertimeVariant } from '../data/rules';
import { Music } from './music';
import { aliveModels } from '../sim/systems/combat';
import { checkPrep, inOwnHalf } from '../sim/systems/prep';
import { checkEmergency } from '../sim/systems/emergency';
import { counterLine } from '../sim/counters';
import { SITE_NAMES, siteActiveText } from '../sim/systems/sites';
import { STATIONS } from '../data/stations';
import { STANCE_NAMES } from '../sim/world';
import { Renderer } from '../render/renderer';
import { Hd2dRenderer } from '../render/hd2d/renderer3d';
import { graphicsMode, switchGraphics } from './graphics';
import { GRID_KEYS, HudC, VIEW_KEYS, gridButtons } from './hudC';
import { PALETTE } from '../render/palette';
import { clock, percent } from './format';
import { Hud } from './hud';
import { commandsFor } from './commands';
import { Session } from './session';
import { createView } from './view';
import { counterMatrix } from './codex';
import { codexKey, hideCodex, showCodex } from './lexikon/lexikon';
import { weaponRoleOf } from './weaponRole';
const ARMOR_LABEL: Partial<Record<string, string>> = { infantry: 'Infanterie', light: 'Leicht', heavy: 'Schwer' };
import type { CodexState } from './codex';
import type { ViewState } from './view';
import { Lockstep } from '../net/lockstep';
import type { NetMsg, OnlineMatch, RejoinPayload } from '../net/protocol';
import { LocalRoom, PeerRoom, newRoomCode, normalizeCode } from '../net/room';
import type { Room, RoomStatus } from '../net/room';
import { gameVersion } from '../net/version';
import { defaultLobbySettings } from './lobby';
import type { LobbyView } from './lobby';
import { FactionScreen } from './faction';
import { LoadingScreen } from './loading';
import { mountMenu } from './menu/menu';
import type { MenuApi, MenuStart } from './menu/menu';
import { PauseMenu } from './pauseMenu';
import { mountStage } from './stage';
import { TitleFx } from './titleFx';
import { TitleHero } from './titleHero';
import type { TitleVariant } from './titleHero';
import { Tutorial } from './tutorial';
import { KeystoneZone, keystoneUpgradeName } from './keystoneZone';
import { lineUnit } from '../data/units';
import { unlockedUnits } from '../sim/systems/factory';
import { allMatches, downloadJson, saveMatch, snapshotOf } from './replays';
import type { SavedMatch, Snapshot } from './replays';
import type { StationMode } from '../data/stations';

interface FinishedMatch {
  mapId: string;
  seed: number;
  level: AiLevel;
  factions: [FactionId, FactionId];
  overtime: OvertimeVariant;
  stations: StationMode;
  /** Deine Seite (0 = links, 1 = rechts). */
  human: PlayerId;
  log: TimedCommand[];
  hash: string;
  ticks: number;
}

const FLOW_CYCLE: (MoveProfileId | null)[] = [null, 'foot', 'wheels', 'tracks', 'hover'];

/**
 * Verbindet alles: Spielschleife (feste Ticks, flüssige Darstellung),
 * Eingabe, HUD und Lagebericht. Die Simulation selbst steckt in src/sim.
 */

/** Online: So lange (s) wird auf einen Mitspieler ohne Verbindung gewartet, dann endet die Runde als Abbruch. */
const ONLINE_GIVE_UP_SECONDS = 60;

/** Bereiche des Fingerabdrucks in Worten (Desync-Meldung). */
const HASH_PART_NAMES: Record<HashPart, string> = {
  spieler: 'Energie/Forschung',
  einheiten: 'Einheiten',
  fabriken: 'Fabriken',
  stationen: 'Stationen',
  einfluss: 'Gebiet',
  gelaende: 'Gelände',
  zufall: 'Zufall',
};

export class Game {
  private session!: Session;
  private view: ViewState = createView('demo');
  /** Klassische Formen-Ansicht oder HD-2D (05.11.) – gleiche Schnittstelle. */
  private readonly renderer: Renderer | Hd2dRenderer;
  /** Spiel-UI Variante C (nur HD-2D). */
  private readonly hudC: HudC | null = null;
  private readonly hud: Hud;
  private speed = 1;
  private paused = false;
  private lastTime = 0;
  /** Letztes Bild (requestAnimationFrame) – bleibt es aus, rechnet der Multiplayer ohne Bilder weiter. */
  private lastFrameAt = 0;
  private acc = 0;
  private lastSeq = 0;
  private endHandled = false;
  private demoRestartAt = 0;
  private lastMatch: FinishedMatch | null = null;
  private replayOf: FinishedMatch | null = null;
  private readonly seenEnemies = new Set<number>();
  private nextSightingCheck = 0;
  private lastHqHp = 0;
  private lastHqWarning = -1e9;
  private wallWasReady = true;
  private emergencyWasReady = false;
  private wallVertical = true;
  private pointer: { x: number; y: number } | null = null;
  /** Pausemenü offen → eine eigene Runde steht (im Mehrspieler läuft sie weiter). */
  private menuOpen = false;
  private pauseMenu: PauseMenu | null = null;
  /** Mehrspieler, Gast: Das Menü ging von selbst auf, weil der Host pausiert hat – es schließt sich mit der Pause wieder. */
  private menuAuto = false;
  /** Runde gegen die KI aufgegeben: Sie steht, die Auswertung ist offen (das Ergebnis liegt nicht in der Simulation). */
  private localEnded = false;
  private readonly music: Music;
  /** Titel-Bühne sichtbar: Startmenü oder Fraktionswahl (`titleScreen`). */
  private titleOpen = true;
  /** Zustand der Titel-Bühne: Startmenü mit Tafel oder Fraktionswahl (gespiegelt als data-screen auf #title-stage). */
  private titleScreen: 'start' | 'faction' = 'start';
  private faction: FactionScreen | null = null;
  /** Hauptmenü als Pixel-Leinwand (10.12.): Titelbild, Einstellungen, Fraktionswahl gegen die KI. */
  private menu: MenuApi | null = null;
  private menuLayer: HTMLElement | null = null;
  /** Mehrspieler-Gast hat in dieser Lobby selbst gewählt oder gelöst – dann gilt seine Wahl, nicht die Rückmeldung des Hosts. */
  private lobbyPickedSelf = false;
  /** Letzte Partie gegen die KI – „Neue Runde“ beginnt wieder an der Konsole. */
  private lastStart: MenuStart | null = null;
  private titleFxTimer = 0;
  private titleMoveTimer = 0;
  /** Laufendes Tutorial (oder null). */
  private tutorial: Tutorial | null = null;
  /** Test-Box (15.11.): Seitenleiste, solange die Box läuft. */
  private sandbox: SandboxPanel | null = null;
  private readonly keystones: KeystoneZone;
  /** Übersicht (Einheiten, Konter, Gelände) offen – über Titelbild und Menü. */
  private codexOpen = false;
  private codex: CodexState = { tab: 'units', faction: 'technoclan', enemy: 'myriaden' };

  // ---------------------------------------------------------------- Multiplayer (24.10.)
  private room: Room | null = null;
  private lobby: LobbyView = { role: null, status: 'idle', detail: '', code: '', link: '', local: false, settings: defaultLobbySettings(), ping: 0, joinCode: '', copied: false };
  private lobbyOpen = false;
  /** In einer Multiplayer-Runde: bin ich Host? */
  private mp: { host: boolean } | null = null;
  private netRtt = 0;
  private netRemoteRtt = 0;
  private lastPing = 0;
  private stalledSince = 0;
  private desyncShown = false;
  /** Online-Abweichung (22.11.): Diagnose-Datei und wann sie entstand (Hinweis mit Knopf für 30 s). */
  private desyncReport: SavedMatch | null = null;
  private desyncAtMs = 0;
  /** Multiplayer-Runde außerhalb der Simulation beendet (Aufgabe, Verbindungsabbruch). */
  private onlineEnded = false;
  private shownWorld: World | null = null;
  /** Laufende Multiplayer-Runde (für den Wiedereinstieg). */
  private mpMatch: OnlineMatch | null = null;
  /** Verbindung während der Runde abgebrochen – seit wann (0 = verbunden). */
  private reconnectSince = 0;
  /** Wiedereinstieg: Stücke des Stands. */
  private rjParts: string[] = [];
  private readonly titleFx: TitleFx | null;
  private readonly titleHero: TitleHero | null;
  /** Gespeicherte Partien: Lagebilder der laufenden Runde und die zuletzt gespeicherte Partie. */
  private snapshots: Snapshot[] = [];
  private nextSnapshot = 0;
  private lastSaved: SavedMatch | null = null;
  /** Konter-Tafel auf dem Spielfeld (optional, Wunsch 24.10.): an/aus und Richtung, gemerkt im Browser. */
  private counterBoard: { on: boolean; flip: boolean; x?: number; y?: number } = { on: false, flip: false };
  private counterBoardKey = '';

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly frameEl: HTMLElement,
    private readonly doc: Document,
  ) {
    // Grafik-Modus (05.11.): klassische Ansicht oder HD-2D – gewählt im Hauptmenü, gilt ab dem Neustart der Seite.
    this.renderer = graphicsMode() === 'hd2d' ? new Hd2dRenderer(canvas) : new Renderer(canvas);
    this.music = new Music(doc);
    // Kampfgeräusche (15.11.): folgen Musik an/aus und Lautstärke; Freigabe nach der ersten Nutzeraktion.
    const sfx = new Sfx(() => ({ enabled: this.music.enabled, volume: this.music.volume }));
    doc.addEventListener('pointerdown', () => sfx.unlock());
    doc.addEventListener('keydown', () => sfx.unlock());
    if (this.renderer instanceof Hd2dRenderer) this.renderer.onSound = (k, pan, gain) => {
      // keine Kampfgeräusche aus der Vorschau-Partie hinter dem Menü (Nutzer 16.11.)
      if (this.session.mode !== 'demo') sfx.play(k, pan, gain);
    };
    this.hud = new Hud(doc, (action, data) => this.onAction(action, data));
    if (this.renderer instanceof Hd2dRenderer) {
      this.hudC = new HudC({
        doc,
        renderer: this.renderer,
        getZoom: () => this.zoom,
        setZoom: (z) => this.setZoom(z),
        toggleKeystones: () => this.session.mode === 'play' && this.keystones.toggle(),
        action: (a, d) => this.onAction(a, { ...d }),
        commands: () => commandsFor({ world: this.session.world, view: this.view, canAct: this.session.mode === 'play' && !this.session.world.result, sellArmed: this.hudSellArmed }).buttons,
      });
      const hudC = this.hudC;
      this.hud.onLog = (time, text, tone) => (text ? hudC.log(time, text, tone) : hudC.clearLog());
      this.hud.icon = (id) => hudC.cmdIcon(id);
      this.hud.gridKey = (b, all) => GRID_KEYS[gridButtons(all).indexOf(b)] ?? '';
    }
    // Schlussstein-Fenster (28.10. abends): Soldat und Karten in der Hinweiszone.
    this.keystones = new KeystoneZone({
      doc,
      choose: (upgrade) => this.session.issue({ type: 'research', upgrade }),
      locate: (unit) => {
        const world = this.session.world;
        const me = this.view.human;
        if (me === null) return null;
        const own = world.entities.filter((e) => e.alive && e.owner === me);
        const hit = own.find((e) => e.kind === 'unit' && lineUnit(e.defId as never) === unit) ?? own.find((e) => e.producer?.unit !== undefined && lineUnit(e.producer.unit) === unit);
        return hit ? this.renderer.clientOf(hit.pos.x, hit.pos.y, world) : null;
      },
    });
    // Klick-Geräusch für Knöpfe (Menü und Befehle)
    doc.addEventListener('pointerdown', (ev) => {
      const b = (ev.target as HTMLElement | null)?.closest?.('button, .tp-btn, .seg-radio, .chip');
      if (b && !(b as HTMLButtonElement).disabled) this.music.click();
    }, true);
    const fx = doc.getElementById('title-fx') as HTMLCanvasElement | null;
    this.titleFx = fx ? new TitleFx(fx) : null;
    const hero = doc.getElementById('title-hero') as HTMLCanvasElement | null;
    this.titleHero = hero ? new TitleHero(hero) : null;
    // Nutzer 16.11.: Startbild F (Brakk als Feldherr vor dem Gefecht) fest, keine Auswahl mehr.
    this.setTitleVariant('f');
    try {
      const cb = JSON.parse(localStorage.getItem('tc-counter-board') ?? 'null') as { on?: boolean; flip?: boolean } | null;
      if (cb) this.counterBoard = { on: !!cb.on, flip: !!cb.flip, x: (cb as { x?: number }).x, y: (cb as { y?: number }).y };
    } catch {
      /* ohne Speicher: aus */
    }
    this.bindInput();
    this.bindLobbyInputs();
    this.bindCounterBoardDrag();
    new ResizeObserver(() => this.resize()).observe(frameEl);
    this.scrollEl.addEventListener('wheel', (ev) => {
      if (this.doc.body.classList.contains('start-mode')) return;
      ev.preventDefault();
      this.setZoom(this.zoom * (ev.deltaY < 0 ? 1.15 : 1 / 1.15), { x: ev.clientX, y: ev.clientY });
    }, { passive: false });
    // Verschieben beim Hineinzoomen: mittlere Maustaste ziehen (oder die Bildlaufleisten).
    let drag: { x: number; y: number; sl: number; st: number } | null = null;
    this.scrollEl.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 1 || this.zoom <= 1) return;
      ev.preventDefault();
      drag = { x: ev.clientX, y: ev.clientY, sl: this.scrollEl.scrollLeft, st: this.scrollEl.scrollTop };
    });
    window.addEventListener('pointermove', (ev) => {
      if (!drag) return;
      this.scrollEl.scrollLeft = drag.sl - (ev.clientX - drag.x);
      this.scrollEl.scrollTop = drag.st - (ev.clientY - drag.y);
    });
    window.addEventListener('pointerup', () => (drag = null));
    // Netz: Laufzeit messen – und weiterrechnen, wenn der Tab im Hintergrund liegt (dort ruht requestAnimationFrame).
    window.setInterval(() => this.netTick(performance.now()), 250);
    // Seite wird geschlossen oder neu geladen: Verbindung sauber trennen (der andere wartet dann auf die Rückkehr).
    window.addEventListener('pagehide', () => this.room?.close());
  }

  start(): void {
    this.bindTitle();
    this.startDemo();
    // Einladungslink (…?raum=CODE): gleich in die Lobby und beitreten.
    const params = new URLSearchParams(location.search);
    const code = normalizeCode(params.get('raum') ?? '');
    if (code) {
      this.lobby.local = params.get('lokal') === '1';
      this.openLobby(true);
      // h=1: Diese Seite war der Host (neu geladen) – denselben Raum wieder öffnen.
      if (params.get('h') === '1') this.hostRoom(code);
      else this.joinRoom(code);
    }
    // Kleiner Diagnose-Zugang (Multiplayer-Tests, Fehlersuche): Tick und Fingerabdruck der Welt.
    (window as unknown as { __tc?: unknown }).__tc = { tick: () => this.session.world.tick, hash: () => hashWorld(this.session.world), mode: () => this.session.mode, online: () => !!this.session.lockstep, delay: () => this.session.lockstep?.delay ?? null,
      // Womit läuft die Partie? (Prüfung der Fraktionswahl)
      setup: () => ({ map: this.session.mapId, level: this.session.level, factions: this.session.factions, human: this.session.human, stations: this.session.stations, overtime: this.session.overtime, paused: this.paused || this.menuOpen }),
      // Das Spiel selbst, für automatische Prüfungen im Browser.
      game: this, music: this.music };
    requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------------ Partien

  private startDemo(): void {
    this.endSandbox();
    this.endTutorial();
    this.music.play('menu');
    this.mp = null;
    this.doc.body.classList.add('start-mode');
    this.session = new Session('demo', pick(PLAYABLE_MAPS).id, randomSeed(), 'easy', undefined, undefined, 'off', 0, null, 'random');
    // Etwas vorspulen, damit beim Öffnen schon etwas los ist.
    for (let i = 0; i < 100 * this.session.world.tps && !this.session.world.result; i++) this.session.step();
    this.resetView('demo');
    this.hud.clearLog();
    this.hud.log(this.session.world.seconds, 'Vorschau: Die KI spielt gegen sich selbst. Starte eine eigene Runde.', 'info');
    this.hud.hideOverlays(); // eine offene Auswertung gehört zur alten Runde
    if (this.lobbyOpen) this.renderLobbyCard();
  }

  /** `factions` = [deine Fraktion, Fraktion der KI]; `side` = deine Seite (0 links, 1 rechts). */
  private startMatch(mapId: string, level: AiLevel, factions: [FactionId, FactionId], overtime: OvertimeVariant = 'off', side: PlayerId = 0, stations: StationMode = 'random'): void {
    this.endTutorial();
    this.endSandbox();
    const id = mapId === 'random' ? pick(PLAYABLE_MAPS).id : mapId;
    this.closeMenu();
    this.doc.body.classList.remove('start-mode');
    this.music.play('game');
    const bySide: [FactionId, FactionId] = side === 0 ? factions : [factions[1], factions[0]];
    this.session = new Session('play', id, randomSeed(), level, bySide, undefined, overtime, side, null, stations);
    this.resetView('play');
    this.hud.hideOverlays();
    this.hud.clearLog();
    const where = side === 0 ? 'links' : 'rechts';
    this.hud.log(0, `Runde auf ${this.session.world.map.def.name}, du spielst ${where}. Vorbereitung: Forme bis zu ${this.session.world.players[side].prepLeft} Flächen in deiner Hälfte – der Gegner sieht sie nicht. Enter = Bereit.`, 'info');
    this.view.prep = this.session.prepActive;
    if (this.view.prep) this.view.swap = { terrain: 'forest' };
  }

  /** Tutorial (25.10. abends): echte Runde Technoclan gegen Myriaden auf Felsenpass, die KI wartet; die Leitstelle führt. */
  private startTutorial(): void {
    this.closeTitle();
    this.startMatch('felsenpass', 'easy', ['technoclan', 'myriaden'], 'off', 0, 'main');
    this.hud.clearLog();
    this.tutorial = new Tutorial({
      doc: this.doc,
      session: () => this.session,
      view: () => this.view,
      clientOf: (x, y) => this.renderer.clientOf(x, y, this.session.world),
      tilePx: () => this.renderer.tileOnScreen(),
    });
  }

  /** Test-Box (15.11., Nutzer): Einheiten und Animationen ansehen, ohne Partie – freie Bauregeln, KI wartet. */
  private startSandbox(setup: SandboxSetup = { map: 'furt', factions: ['technoclan', 'myriaden'] }): void {
    this.closeTitle();
    this.endTutorial();
    this.closeMenu();
    this.doc.body.classList.remove('start-mode');
    this.music.play('game');
    this.session = new Session('play', setup.map, randomSeed(), 'easy', setup.factions, undefined, 'off', 0, null, 'main', true);
    this.resetView('play');
    this.view.prep = false;
    this.view.fog = false; // Test-Box: alles sehen – auch gegnerische Einheiten
    this.hud.hideOverlays();
    this.hud.clearLog();
    this.hud.log(0, `Sandbox auf ${this.session.world.map.def.name}: Einheiten anklicken, dann „Kämpfen“.`, 'info');
    if (this.sandbox) this.sandbox.reset(setup);
    else
      this.sandbox = new SandboxPanel(this.doc, {
        issue: (cmd) => this.session.issue(cmd),
        restart: (st) => this.startSandbox(st),
        world: () => this.session.world,
        focus: (x, y) => {
          this.hudC?.setLevel('mid');
          if (this.renderer instanceof Hd2dRenderer) this.renderer.focus(x, y);
        },
      }, setup);
  }

  private endSandbox(): void {
    this.sandbox?.end();
    this.sandbox = null;
  }

  private endTutorial(): void {
    this.tutorial?.end();
    this.tutorial = null;
  }

  private startReplay(): void {
    this.endTutorial();
    if (!this.lastMatch) return;
    this.replayOf = this.lastMatch;
    const m = this.lastMatch;
    this.doc.body.classList.remove('start-mode');
    this.music.play('game');
    this.session = new Session('replay', m.mapId, m.seed, m.level, m.factions, m.log, m.overtime, m.human, null, m.stations);
    this.resetView('replay');
    this.speed = 2;
    this.hud.hideOverlays();
    this.hud.clearLog();
    this.hud.log(0, `Replay: nur aus Seed ${m.seed} und ${m.log.length} Befehlen nachgerechnet.`, 'info');
  }

  private resetView(mode: ViewState['mode']): void {
    const keep = this.view;
    this.view = createView(mode, this.session.human);
    this.view.grid = keep.grid;
    this.view.visionRings = keep.visionRings;
    this.view.influence = keep.influence;
    this.view.flow = keep.flow;
    this.speed = 1;
    this.paused = false;
    this.acc = 0;
    this.lastSeq = 0;
    this.endHandled = false;
    this.localEnded = false;
    this.demoRestartAt = 0;
    this.seenEnemies.clear();
    this.snapshots = [];
    this.nextSnapshot = 0;
    this.shownWorld = this.session.world;
    this.renderer.invalidate();
    this.lastHqHp = this.session.world.hq(this.session.human)?.hp ?? 0;
    this.wallWasReady = true;
    this.resize();
  }

  private resize(): void {
    const map = this.session?.world.map;
    if (!map) return;
    // Großer Bildschirm: Spielfeld füllt den freien Platz. Kleiner: nur nach Breite (Seite scrollt).
    const stacked = !this.hudC && !this.doc.body.classList.contains('start-mode') && window.matchMedia('(max-width: 1100px), (max-height: 640px)').matches;
    this.renderer.resize(this.frameEl.clientWidth, stacked ? Infinity : this.frameEl.clientHeight, this.session.world, this.zoom);
    this.scrollEl.classList.toggle('zoomed', this.zoom > 1);
    const z = this.doc.getElementById('zoom-level');
    if (z) z.textContent = `${Math.round(this.zoom * 100)} %`;
  }

  /** Zoom (25.10., Wunsch des Nutzers): Mausrad über dem Feld, Tasten + / − / 0, Knöpfe unter „Ansicht“. */
  private zoom = 1;
  private get scrollEl(): HTMLElement {
    return (this.doc.getElementById('board-scroll') as HTMLElement | null) ?? this.frameEl;
  }
  private setZoom(next: number, at?: { x: number; y: number }): void {
    const z = Math.max(0.6, Math.min(3, Math.round(next * 100) / 100));
    if (z === this.zoom) return;
    const f = this.scrollEl;
    const canvas = this.doc.getElementById('board') as HTMLCanvasElement | null;
    // Punkt unter dem Mauszeiger (bzw. der Mitte) merken – er soll nach dem Zoomen an derselben Stelle bleiben.
    const r = canvas?.getBoundingClientRect();
    const fr = f.getBoundingClientRect();
    const px = at ? at.x : fr.left + fr.width / 2;
    const py = at ? at.y : fr.top + fr.height / 2;
    const rx = r ? (px - r.left) / r.width : 0.5;
    const ry = r ? (py - r.top) / r.height : 0.5;
    this.zoom = z;
    this.resize();
    if (canvas) {
      const r2 = canvas.getBoundingClientRect();
      f.scrollLeft += r2.left + rx * r2.width - px;
      f.scrollTop += r2.top + ry * r2.height - py;
    }
  }

  // ------------------------------------------------------------------ Schleife

  private readonly frame = (now: number): void => {
    // Fehler dürfen die Schleife nicht anhalten (sonst „friert“ das Spiel ein): melden und weiterlaufen.
    try {
      this.frameBody(now);
    } catch (e) {
      this.reportError(e);
    }
    requestAnimationFrame(this.frame);
  };

  private readonly reportedErrors = new Set<string>();
  private reportError(e: unknown): void {
    const err = e instanceof Error ? e : new Error(String(e));
    const where = (err.stack ?? '').split('\n').slice(1, 3).map((l) => l.trim()).join(' · ');
    const key = `${err.message}|${where}`;
    console.error(err);
    if (this.reportedErrors.has(key)) return;
    this.reportedErrors.add(key);
    this.hud.log(this.session.world.seconds, `Programmfehler (bitte melden, am besten mit Screenshot): ${err.message} – ${where}`, 'bad');
  }

  private frameBody(now: number): void {
    const dt = Math.min(250, now - (this.lastTime || now));
    this.lastTime = now;
    this.lastFrameAt = now;
    const tickMs = 1000 / this.session.world.tps;
    // Vorschau hinter der Startkarte: normale Geschwindigkeit (Nutzer 16.11., vorher Zeitraffer ×4).
    const speed = this.session.mode === 'demo' ? 1 : this.speed;
    if (this.session.catchUp) {
      this.session.catchUpStep(14);
      if (!this.session.catchUp) this.onCatchUpDone();
    } else if (this.session.lockstep) {
      if (!this.doc.hidden) this.advanceOnline(dt, now);
    } else if (!this.loading && !this.paused && !this.menuOpen && !this.localEnded && !this.session.prepActive && !this.session.world.result) {
      this.acc += dt * speed;
      let steps = 0;
      while (this.acc >= tickMs && steps < 60 && !this.session.world.result) {
        this.session.step();
        this.acc -= tickMs;
        steps++;
      }
      if (steps >= 60) this.acc = 0;
    }
    const world = this.session.world;
    if (world !== this.shownWorld) this.onWorldSwapped();
    // Lagebild alle 30 s (für gespeicherte Partien).
    if (this.session.mode === 'play' && !this.session.prepActive && !this.session.catchUp && world.tick >= this.nextSnapshot) {
      this.snapshots.push(snapshotOf(world));
      this.nextSnapshot = world.tick + 30 * world.tps;
    }
    if (!this.session.catchUp) this.processEvents(world);
    this.followSelection(world);
    const sharedPause = !!this.session.lockstep?.paused;
    const alpha = this.paused || sharedPause || world.result ? 1 : Math.min(1, this.acc / tickMs);
    // Notfallverlegung: Öffnet sich ein Rückraum, wird die Karte breiter.
    if (this.renderer.needsLayout(world)) this.resize();
    this.renderer.draw(world, alpha, this.view);
    this.hud.update({ session: this.session, view: this.view, speed: this.speed, paused: this.paused || sharedPause, sellArmed: this.hudSellArmed, online: this.session.lockstep ? { host: !!this.mp?.host } : null }, now);
    this.hudC?.update(this.session.world, this.view, now);
    this.keystones.update(world, this.view.human, this.session.mode === 'play' && !this.session.prepActive, now);
    if (this.tutorial && !this.menuOpen) this.tutorial.update(now);
    this.updateStatusLine(world);
    this.updateNetUi(now);
    this.syncPauseMenu();
    this.updateCounterBoard();
    if (world.result && !this.endHandled) this.onEnd(now);
    if (this.demoRestartAt && now >= this.demoRestartAt) {
      this.demoRestartAt = 0;
      this.startDemo();
    }
  }

  // ------------------------------------------------------------------ Lagebericht

  private processEvents(world: World): void {
    const human = this.view.human;
    const names = this.hud.sideNames(this.session);
    for (const ev of world.events) {
      if (ev.seq <= this.lastSeq) continue;
      this.lastSeq = ev.seq;
      const s = ev.tick / world.tps;
      switch (ev.type) {
        case 'phase':
          this.hud.log(s, `Phase ${ev.name}: ${ev.hint}`, 'warn');
          break;
        case 'built':
          if (ev.owner === human) {
            this.hud.log(s, `${ev.name} gebaut (Zone ${ROUTE_NAMES[ev.zone]}${ev.outpost ? ', Außenposten' : ''})`, 'good');
          }
          break;
        case 'sold':
          if (ev.owner === human) this.hud.log(s, `${ev.name} verkauft`, 'info');
          break;
        case 'death':
          if (ev.kind !== 'building') break;
          if (human === null) this.hud.log(s, `${names[ev.owner]} verliert eine ${ev.name}`, 'info');
          else if (ev.owner === human) this.hud.log(s, `Gebäude verloren: ${ev.name}`, 'bad');
          else this.hud.log(s, `Gegnerisches Gebäude zerstört: ${ev.name}`, 'good');
          break;
        case 'wall':
          if (ev.owner === human) this.hud.log(s, 'Erdwall errichtet', 'info');
          else if (human !== null && ev.cells.some((c) => world.players[human].vision.visible[c])) {
            this.hud.log(s, 'Der Gegner hebt einen Erdwall', 'warn');
          }
          break;
        case 'wallEnd':
          if (ev.owner === human) this.hud.log(s, 'Dein Erdwall ist eingesunken', 'info');
          break;
        case 'factory':
          if (ev.owner === human) {
            const what = ev.kind === 'retool' ? 'umgerüstet' : ev.kind === 'level' ? 'hochgestuft' : ev.kind === 'convert' ? 'umgewidmet' : ev.kind === 'merge' ? 'verschmolzen – doppelte Produktion, größeres Gelege' : 'Forschung abgeschlossen';
            this.hud.log(s, `${ev.name}: ${what}`, 'good');
          }
          break;
        case 'hero':
          if (ev.owner === human) {
            const what =
              ev.what === 'arrived' ? 'ist da' :
              ev.what === 'returned' ? 'ist am HQ zurück' :
              ev.what === 'gather' ? 'sammelt die Truppen' :
              ev.what === 'strike' ? `schlägt los – mit ${ev.count ?? 0} Einheiten` :
              'ist gefallen – kehrt zurück';
            this.hud.log(s, `${ev.name} ${what}`, ev.what === 'fell' ? 'bad' : 'good');
          } else if (human !== null && ev.what === 'fell') {
            this.hud.log(s, `Gegnerischer ${ev.name} gefallen`, 'good');
          } else if (human !== null && ev.what === 'gather') {
            // Sammel-Signal: Wo der gegnerische Commander sammelt, ist für alle sichtbar markiert.
            const h = world.players[ev.owner].hero;
            this.hud.log(s, `Der Gegner sammelt Truppen beim ${ev.name}${h ? ` (${ROUTE_NAMES[h.route]})` : ''} – Markierung auf der Karte`, 'warn');
          }
          break;
        case 'flank':
          if (ev.tick - this.lastFlankLog < 8 * world.tps) break;
          if (ev.owner === human) {
            this.lastFlankLog = ev.tick;
            this.hud.log(s, `Flankenangriff: ${ev.name} hat eine gegnerische Schlucht überquert – +${Math.round((world.rules.flank.damage - 1) * 100)} % Schaden für ${world.rules.flank.seconds} s`, 'good');
          } else if (human !== null && world.players[human].vision.isVisible(Math.floor(ev.pos.x), Math.floor(ev.pos.y))) {
            this.lastFlankLog = ev.tick;
            this.hud.log(s, `Der Gegner kommt über deine Schlucht (${ev.name}) – Flankenangriff!`, 'warn');
          }
          break;
        case 'bounty':
          if (ev.owner === human) this.hud.log(s, `Beute: ${ev.name} zerstört, +${ev.amount} Energie`, 'good');
          break;
        case 'stance':
          if (ev.owner === human) this.hud.log(s, `${ROUTE_NAMES[ev.route]}: ${STANCE_NAMES[ev.stance]}`, 'info');
          break;
        case 'order':
          if (ev.owner === human) this.hud.log(s, `Scheinbestellung: ${PARTS[ev.part].name} – Preis steigt für 30 s`, 'info');
          break;
        case 'rush':
          if (ev.owner === human) this.hud.log(s, `Eilauftrag: ${ev.unit} aus ${ev.name} sofort (−${ev.cost} Energie)`, 'info');
          break;
        case 'scout':
          if (ev.owner === human) this.hud.log(s, 'Spähbericht ist da (rechts)', 'info');
          break;
        case 'summon':
          if (ev.owner === human) this.hud.log(s, `${ev.name} gerufen`, 'good');
          else if (human !== null && world.players[human].vision.isVisible(Math.floor(ev.pos.x), Math.floor(ev.pos.y))) this.hud.log(s, `Der Gegner ruft: ${ev.name}`, 'warn');
          break;
        case 'landform':
          if (ev.owner === human) this.hud.log(s, ev.what === 'merge' ? 'Landformer verschmilzt Gelände: jeder Boden zählt hier als eigener' : 'Landformer kopiert eine Einheit', 'good');
          break;
        case 'site': {
          const name = SITE_NAMES[ev.kind];
          if (ev.what === 'captured') this.hud.log(s, ev.owner === human ? `${name} eingenommen` : `Der Gegner hat die ${name} eingenommen`, ev.owner === human ? 'good' : 'warn');
          else if (ev.what === 'neutral') this.hud.log(s, ev.owner === human ? `${name} verloren (neutral)` : `${name} des Gegners neutralisiert`, ev.owner === human ? 'bad' : 'good');
          else if (ev.owner === human) this.hud.log(s, `${name} befestigt`, 'good');
          break;
        }
        case 'emergency':
          if (human === null || ev.owner === human || world.players[human].vision.isVisible(Math.floor(ev.pos.x), Math.floor(ev.pos.y))) this.music.ui('verlegen');
          if (ev.owner === human) this.hud.log(s, `Notfallverlegung: ${ev.moved} Fabrik(en) im Rückraum, ${ev.stunned} Gegner betäubt`, 'good');
          else this.hud.log(s, `Der Gegner verlegt seine Basis – ${ev.stunned} eigene Verbände betäubt`, 'warn');
          break;
        case 'hq':
          if (ev.owner === human) this.hud.log(s, `HQ: ${ev.name} (Stufe ${ev.tier})`, 'good');
          break;
        case 'research':
          if (ev.owner === human) {
            this.hud.log(s, `Erforscht: ${ev.name}`, 'good');
          }
          break;
        case 'gate':
          if (ev.owner === human) this.hud.log(s, ev.early ? 'Kartenmitte gehalten: das nächste Schlussstein-Fenster ist sofort offen' : 'Schlussstein-Fenster offen – Karte wählen (K)', 'good');
          else if (ev.early && human !== null) this.hud.log(s, 'Der Gegner hält die Kartenmitte – sein Schlussstein-Fenster öffnet vorzeitig', 'warn');
          break;
        case 'keystone':
          if (ev.owner === human) {
            this.hud.log(s, `Schlussstein gesetzt: ${keystoneUpgradeName(world, ev.owner, ev.upgrade)}`, 'good');
          }
          break;
        case 'breaker': {
          if (human === null) break;
          const mine = ev.owner === human;
          const vis = mine || world.players[human].vision.isVisible(Math.floor(ev.pos.x), Math.floor(ev.pos.y));
          if (!vis) break;
          const text =
            ev.what === 'fuse' ? (mine ? 'Drohnen verschmelzen zur Brechstange' : 'Gegnerische Drohnen verschmelzen zur Brechstange') :
            ev.what === 'formed' ? (mine ? `Brechstange steht (${ev.models} Modelle)` : `Gegnerische Brechstange (${ev.models} Modelle)`) :
            ev.what === 'abort' ? (mine ? 'Verschmelzung abgebrochen' : 'Gegnerische Verschmelzung abgebrochen') :
            ev.what === 'leap' ? (mine ? 'Die Brechstange springt!' : 'Die gegnerische Brechstange springt!') :
            ev.what === 'land' ? (mine ? `Einschlag: ${ev.models} Drohnen greifen an` : `Brechstange schlägt ein – ${ev.models} Drohnen`) :
            mine ? `Brechstange gefallen – ${ev.models} Drohnen frei` : 'Gegnerische Brechstange zerstört';
          this.hud.log(s, text, mine === (ev.what !== 'abort' && ev.what !== 'burst') ? 'good' : 'warn');
          break;
        }
        case 'wallBroken':
          if (ev.owner === human) this.hud.log(s, 'Ein Erdwall ist gebrochen', 'bad');
          else if (human !== null) this.hud.log(s, 'Gegnerischer Erdwall gebrochen', 'good');
          break;
        case 'protocol':
          if (ev.ascend && ev.owner === human) this.hud.log(s, `Netz: Ein Verband erbt ${PROTOCOLS[ev.protocol].name} und steigt auf`, 'good');
          else if (ev.ascend && human !== null && world.players[human].vision.isVisible(Math.floor(ev.to.x), Math.floor(ev.to.y))) this.hud.log(s, 'Ein gegnerischer Netz-Verband steigt auf', 'warn');
          break;
        case 'rejected':
          if (ev.owner === human) {
            this.hud.log(s, `Nicht möglich: ${ev.reason}`, 'bad');
            this.hud.flash(ev.reason);
          }
          break;
        default:
          break;
      }
    }
    if (this.session.mode !== 'play' || human === null || world.result) return;

    // Neue Gegner im Blickfeld?
    if (world.tick >= this.nextSightingCheck) {
      this.nextSightingCheck = world.tick + Math.round(4 * world.tps);
      const fresh = new Map<string, number>();
      for (const e of world.entities) {
        if (!e.alive || e.kind !== 'unit' || e.owner === human || this.seenEnemies.has(e.id)) continue;
        if (!world.isVisibleTo(human, e)) continue;
        this.seenEnemies.add(e.id);
        const key = `${e.name} (${ROUTE_NAMES[band(world, e.pos.y)]})`;
        fresh.set(key, (fresh.get(key) ?? 0) + 1);
      }
      if (fresh.size > 0) {
        const text = [...fresh].map(([k, n]) => `${n}× ${k}`).join(', ');
        this.hud.log(world.seconds, `Feind gesichtet: ${text}`, 'warn');
      }
    }
    // HQ unter Beschuss?
    const hq = world.hq(human);
    if (hq) {
      if (hq.hp < this.lastHqHp && world.seconds - this.lastHqWarning > 15) {
        this.lastHqWarning = world.seconds;
        this.hud.log(world.seconds, 'Dein HQ wird angegriffen!', 'bad');
      }
      this.lastHqHp = hq.hp;
    }
    // Erdwall wieder bereit?
    const ready = world.tick >= world.players[human].wallReadyTick;
    if (ready && !this.wallWasReady) this.hud.log(world.seconds, 'Erdwall wieder bereit', 'good');
    this.wallWasReady = ready;
    const emergency = checkEmergency(world, human).ok;
    if (emergency && !this.emergencyWasReady) {
      this.hud.log(world.seconds, 'Basis bedrängt: Notfallverlegung bereit (Q)', 'warn');
      this.hud.flash('Notfallverlegung bereit (Q)');
    }
    this.emergencyWasReady = emergency;
  }

  private followSelection(world: World): void {
    const sel = this.view.selected;
    if (!sel) return;
    if (sel.kind === 'pad') {
      const built = world.padBuilding[sel.padId];
      if (built) this.view.selected = { kind: 'entity', id: built };
    } else if (!world.get(sel.id)?.alive) {
      this.view.selected = null;
    }
  }

  private onEnd(now: number): void {
    this.endHandled = true;
    const world = this.session.world;
    const result = world.result!;
    if (this.session.mode === 'demo') {
      this.demoRestartAt = now + 3500;
      return;
    }
    const duration = clock(result.tick / world.tps);
    if (this.session.lockstep) {
      this.saveLastMatch();
      this.recordMatch(result.winner, result.reason);
      const me = this.session.human;
      const won = result.winner === me;
      const lost = result.winner === otherPlayer(me);
      this.hud.showEnd({
        eyebrow: `Multiplayer · ${duration} · ${world.map.def.name}`,
        title: won ? 'Sieg' : lost ? 'Niederlage' : 'Unentschieden',
        summary: won ? 'Das HQ deines Gegners ist gefallen.' : lost ? 'Dein HQ ist gefallen.' : 'Beide HQs sind gleichzeitig gefallen.',
        stats: [world.players[me].stats, world.players[otherPlayer(me)].stats],
        sideNames: ['Du', 'Gegner'],
        canReplay: true,
        replayNote: '',
        lobby: this.room?.status === 'connected',
      });
      return;
    }
    if (this.session.mode === 'play') {
      const ai = this.session.ais[0]!;
      const strat = AI_STRATEGIES[ai.strategyId];
      this.lastMatch = {
        mapId: this.session.mapId,
        seed: this.session.seed,
        level: this.session.level,
        factions: this.session.factions,
        overtime: this.session.overtime,
        stations: this.session.stations,
        human: this.session.human,
        log: [...world.log],
        hash: hashWorld(world),
        ticks: world.tick,
      };
      this.recordMatch(result.winner, result.reason);
      const me = this.session.human;
      const won = result.winner === me;
      const lost = result.winner === otherPlayer(me);
      const flank = ai.strategyId === 'raid' ? ` (Flanke ${ROUTE_NAMES[ai.flank]})` : '';
      this.hud.showEnd({
        eyebrow: `Runde vorbei · ${duration} · ${world.map.def.name}`,
        title: won ? 'Sieg' : lost ? 'Niederlage' : 'Unentschieden',
        summary:
          (won ? 'Das gegnerische HQ ist gefallen. ' : lost ? 'Dein HQ ist gefallen. ' : 'Beide HQs sind gleichzeitig gefallen. ') +
          `Die KI spielte „${strat.name}“: ${strat.description}${flank}.`,
        stats: [world.players[me].stats, world.players[otherPlayer(me)].stats],
        sideNames: ['Du', 'KI'],
        canReplay: true,
        replayNote: '',
      });
    } else {
      const original = this.replayOf;
      const hash = hashWorld(world);
      const same = !!original && original.hash === hash && original.ticks === world.tick;
      this.hud.showEnd({
        eyebrow: `Replay · ${duration} · ${world.map.def.name}`,
        title: 'Replay beendet',
        summary: same
          ? `Aus Seed und ${original!.log.length} Befehlen exakt nachgerechnet – derselbe Fingerabdruck wie im Original (${hash}).`
          : 'Das Replay weicht vom Original ab. Das deutet auf einen Determinismus-Fehler in src/sim hin.',
        stats: [world.players[original?.human ?? 0].stats, world.players[otherPlayer(original?.human ?? 0)].stats],
        sideNames: ['Du', 'KI'],
        canReplay: true,
        replayNote: same ? 'So funktioniert später auch Multiplayer: Beide Rechner tauschen nur Befehle aus.' : '',
      });
    }
  }

  // ------------------------------------------------------------------ Eingabe

  private bindInput(): void {
    const c = this.canvas;
    c.addEventListener('pointermove', (ev) => {
      this.pointer = { x: ev.clientX, y: ev.clientY };
      this.view.hover = this.renderer.cellAt(ev.clientX, ev.clientY, this.session.world);
      this.view.hoverPoint = this.view.hover ? this.renderer.pointAt(ev.clientX, ev.clientY, this.session.world) : null;
      if (this.view.swap && !this.view.prep && ev.buttons === 1 && this.view.hover) this.paint(this.view.hover);
    });
    c.addEventListener('pointerdown', (ev) => {
      if (!this.view.swap || ev.button !== 0) return;
      const cell = this.renderer.cellAt(ev.clientX, ev.clientY, this.session.world);
      this.lastPainted = null;
      if (cell) this.paint(cell, true);
    });
    c.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.view.hover = null;
      this.view.hoverPoint = null;
    });
    c.addEventListener('click', (ev) => {
      // HD-2D: Ziehen mit der linken Maustaste verschiebt die Karte – das ist kein Klick aufs Feld.
      if (this.renderer instanceof Hd2dRenderer && this.renderer.consumeDrag()) return;
      this.onBoardClick(ev.clientX, ev.clientY);
    });
    if (this.renderer instanceof Hd2dRenderer) this.renderer.leftDragAllowed = () => !this.view.swap;
    if (this.renderer instanceof Hd2dRenderer) this.renderer.keysAllowed = () => !this.titleOpen && !this.menuOpen && !this.codexOpen && !this.lobbyOpen;
    c.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      if (this.view.wall) this.rotateWall();
      else if (this.view.swap?.terrain === 'gorge' && !this.view.prep) this.rotateGorge();
      else this.back();
    });
    // Rechtsklick wirkt wie Esc – auch auf dem Befehlsraster und in der Konsole, nicht nur auf der Karte.
    this.doc.querySelector('.console')?.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      this.back();
    });
    this.doc.addEventListener('keydown', (ev) => this.onKey(ev));
    // Gamepad in Menüs: das jeweils oberste offene Menü ist der Fokusbereich.
    startMenuGamepad(this.doc, () => {
      if (this.codexOpen) return this.doc.getElementById('codex');
      if (this.titleOpen) return this.titleScreen === 'faction' ? this.doc.getElementById('faction-screen') : this.menuLayer;
      if (this.menuOpen) return this.pauseMenu?.element ?? null;
      return null;
    });
    const flow =this.doc.getElementById('flow-select') as HTMLSelectElement;
    flow.addEventListener('change', () => this.setFlow(flow.value === 'off' ? null : (flow.value as MoveProfileId)));
  }

  private onBoardClick(clientX: number, clientY: number): void {
    const world = this.session.world;
    const cell = this.renderer.cellAt(clientX, clientY, world);
    if (!cell) return;
    this.view.hover = cell;
    if (this.sandbox?.armed) {
      const pt = this.renderer.pointAt(clientX, clientY, world);
      this.sandbox.place(pt.x, pt.y);
      return;
    }
    const human = this.view.human;
    if (this.view.swap) return; // Malen passiert bei pointerdown/-move
    if (this.view.build && human !== null) {
      this.view.hoverPoint = this.renderer.pointAt(clientX, clientY, world);
      const site = siteUnderCursor(world, this.view.hoverPoint.x, this.view.hoverPoint.y);
      const check = checkBuild(world, human, site.x, site.y, BUILDINGS[this.view.build.building]);
      if (check.ok) {
        this.session.issue({ type: 'build', x: site.x, y: site.y, building: this.view.build.building });
        this.view.build = null;
      } else {
        this.hud.flash(check.reason);
      }
      return;
    }
    if (this.view.rally && human !== null) {
      const b = world.get(this.view.rally.entityId);
      if (b?.alive && b.rect && rectContains(b.rect, cell.x, cell.y)) this.session.issue({ type: 'setRally', entityId: b.id, x: -1, y: -1 });
      else if (b?.alive) {
        const reason = checkRally(world, b, cell.x, cell.y);
        if (reason) {
          this.hud.flash(reason);
          return;
        }
        this.session.issue({ type: 'setRally', entityId: b.id, x: cell.x, y: cell.y });
      }
      this.view.rally = null;
      return;
    }
    if (this.view.wall?.fill && human !== null) {
      this.session.issue({ type: 'fillWall', x: cell.x, y: cell.y });
      return;
    }
    if (this.view.wall && human !== null) {
      const check = checkWall(world, human, cell.x, cell.y, this.view.wall.vertical);
      if (check.ok) {
        // Nutzer 16.11.: im Wall-Modus bleiben – mehrere Wälle nacheinander setzen; Ende mit Rechtsklick, Esc oder dem Knopf.
        this.session.issue({ type: 'castWall', x: cell.x, y: cell.y, vertical: this.view.wall.vertical });
      } else {
        this.hud.flash(check.reason);
      }
      return;
    }
    // HD-2D: Gebäude nach ihrem Bild treffen (sie ragen in der Schrägsicht über die Kacheln dahinter).
    const hitId = this.renderer instanceof Hd2dRenderer ? this.renderer.structureAt(clientX, clientY) : null;
    const hit = hitId !== null ? world.get(hitId) : undefined;
    const structure = (hit?.alive && hit.kind !== 'wall' ? hit : undefined) ?? world.entities.find((e) => e.alive && e.rect && rectContains(e.rect, cell.x, cell.y));
    this.view.menu = 'main';
    this.hudSellArmed = 0;
    if (structure && (human === null || structure.kind === 'hq' || world.isVisibleTo(human, structure))) {
      this.view.selected = { kind: 'entity', id: structure.id };
      return;
    }
    const pad = world.map.pads.find((p) => rectContains(p.rect, cell.x, cell.y));
    if (pad && world.padBuilding[pad.id] === 0) {
      this.view.selected = { kind: 'pad', padId: pad.id };
      return;
    }
    this.view.selected = null;
  }

  private onKey(ev: KeyboardEvent): void {
    if (this.loading) return; // unter dem Ladebildschirm keine Befehle
    const tag = (ev.target as HTMLElement | null)?.tagName;
    // Ausnahme: der Lautstärke-Regler im Titelmenü – dort gelten ↑/↓ (weiter zum nächsten Eintrag) und Esc wie auf den Knöpfen.
    const titleSlider = (this.titleOpen || this.menuOpen) && tag === 'INPUT' && (ev.target as HTMLInputElement).type === 'range';
    // Fraktionswahl: Esc gilt auch aus einem Eingabefeld (Raum-Code) heraus.
    const factionEsc = this.titleOpen && this.titleScreen === 'faction' && ev.key === 'Escape';
    if ((tag === 'INPUT' && !titleSlider && !factionEsc) || tag === 'SELECT' || tag === 'TEXTAREA' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    let key = ev.key.toLowerCase();
    // Variante C (HD-2D): Shift + Ziffer/Buchstabe = die Taste selbst (Shift+1 liefert sonst „!“).
    const shifted = !!this.hudC && ev.shiftKey && /^(Digit|Key)/.test(ev.code);
    if (shifted) key = ev.code.replace(/^(Digit|Key)/, '').toLowerCase();
    if (this.codexOpen) {
      if (key === 'escape' || key === 'f1') {
        ev.preventDefault();
        this.closeCodex();
      } else if (codexKey(key)) ev.preventDefault();
      return;
    }
    if (key === 'f1') {
      ev.preventDefault();
      // In der eigenen Runde erst das Menü (pausiert), dann die Übersicht darüber. Im Multiplayer läuft das Spiel weiter.
      if (!this.titleOpen && !this.menuOpen && this.session.mode === 'play' && !this.session.world.result && !this.session.lockstep) this.toggleMenu();
      this.openCodex();
      return;
    }
    if (this.titleOpen && this.titleScreen === 'faction') {
      if (key === 'escape') {
        ev.preventDefault();
        this.onAction('faction-back', {});
      } else if (this.faction?.key(key, ev.target as HTMLElement | null)) ev.preventDefault();
      return;
    }
    if (this.titleOpen) {
      // Leinwand-Menü (Titel, Einstellungen, Fraktionswahl gegen die KI): Pfeile, Enter, Esc. Enter auf einem Knopf löst der Browser aus.
      const onButton = !!(ev.target as HTMLElement | null)?.closest?.('button');
      if (this.menu?.key(key, onButton)) ev.preventDefault();
      return;
    }
    if (key === 'f10') {
      ev.preventDefault();
      this.toggleMenu();
      return;
    }
    if (this.menuOpen) {
      if (key === 'escape') {
        ev.preventDefault();
        if (!this.pauseMenu?.back()) this.closeMenu();
      } else if (key === ' ' && this.session.lockstep && !(ev.target as HTMLElement | null)?.closest?.('button')) {
        ev.preventDefault();
        this.toggleOnlinePause();
      } else if (this.pauseMenu?.key(key, ev.shiftKey)) ev.preventDefault();
      return;
    }
    if (this.lobbyOpen) return;
    // Taste K (28.10. abends): Schlussstein-Karten öffnen/schließen – solange eine Wahl offen ist, vor dem Befehlsraster
    // (sonst „Umwidmen“ an der Fabrik).
    if (key === 'k' && this.session.mode === 'play' && this.keystones.toggle()) {
      ev.preventDefault();
      return;
    }
    // Pult (02.01.): 1–4 Zoomstufen, Tab nächste Lane, Pfeiltasten fahren, Raster-Tasten lösen Kacheln aus. Im Hauptmenü des
    // Rasters gehen sie vor (dessen Befehle liegen dann auf Shift + Taste), in Untermenüs nur, wenn dort nichts darauf liegt.
    if (this.hudC) {
      if (['k', '1', '2', '3', 'escape'].includes(key) && this.session.mode === 'play' && this.hudC.trickKey(key)) {
        ev.preventDefault();
        return;
      }
      if (key === 'tab') {
        ev.preventDefault();
        this.hudC.key('tab', ev.shiftKey);
        return;
      }
      if (key === 'escape' && this.hudC.closePop()) {
        ev.preventDefault();
        return;
      }
      if (VIEW_KEYS.has(key) && this.hudC.key(key, false)) {
        ev.preventDefault();
        return;
      }
      // Nutzer 06.11.: Keine Tastenkürzel für Fabriken, Bauen und Befehle – alles per Klick. Es bleiben Navigation
      // (WASD/Pfeile, 1–4, Tab, Zoom), Esc, Leertaste (Anhalten) und H (Konter-Tafel).
      // Raster-Tasten (Nutzer 02.01.): Q W E R T / A S D F G / Y X C V B lösen die Kachel an dieser Stelle aus.
      const slot = key.length === 1 && !ev.shiftKey ? GRID_KEYS.indexOf(key) : -1;
      if (slot >= 0) {
        const world = this.session.world;
        const canAct = this.session.mode === 'play' && !world.result;
        const b = gridButtons(commandsFor({ world, view: this.view, canAct, sellArmed: this.hudSellArmed }).buttons)[slot];
        if (b && !b.disabled) {
          ev.preventDefault();
          this.music.click();
          this.onAction(b.action, { ...b.data });
        }
        return;
      }
      if (!['escape', ' ', 'h', '+', '=', '-', '0'].includes(key)) return;
    }
    const handled = ((): boolean => {
      // Tasten des aktuellen Befehlsrasters gehen vor (Fronten: Q–R und A–F liegen auf Ansichtstasten).
      if (key !== 'escape' && key !== ' ' && !this.hudC) {
        const world = this.session.world;
        const canAct = this.session.mode === 'play' && !world.result;
        const button = commandsFor({ world, view: this.view, canAct, sellArmed: this.hudSellArmed }).buttons.find((b) => b.key === key && !b.disabled);
        if (button) {
          this.onAction(button.action, { ...button.data });
          return true;
        }
      }
      switch (key) {
        case ' ':
          if (this.session.lockstep) this.toggleOnlinePause();
          else this.paused = !this.paused;
          return true;
        case 'escape':
          // Erst abbrechen, was offen ist (Werkzeug, Untermenü, Auswahl); ist nichts offen, öffnet Esc das Pausemenü.
          if (!this.back()) this.toggleMenu();
          return true;
        case 'e':
          this.onAction('layer', { layer: 'influence' });
          return true;
        case 'n':
          if (this.session.lockstep) this.hud.flash('Im Multiplayer bleibt der Nebel an');
          else this.onAction('layer', { layer: 'fog' });
          return true;
        case 'g':
          this.onAction('layer', { layer: 'grid' });
          return true;
        case 'h':
          this.onAction('layer', { layer: 'counters' });
          return true;
        case '+':
        case '=':
          this.setZoom(this.zoom * 1.25);
          return true;
        case '-':
          this.setZoom(this.zoom / 1.25);
          return true;
        case '0':
          this.setZoom(1);
          return true;
        case 'v':
          this.onAction('layer', { layer: 'vision' });
          return true;
        case 'f': {
          const i = FLOW_CYCLE.indexOf(this.view.flow?.profile ?? null);
          this.setFlow(FLOW_CYCLE[(i + 1) % FLOW_CYCLE.length]!);
          return true;
        }
        default: {
          // Alle anderen Tasten gehören dem Befehlsraster (dieselbe Liste wie die Knöpfe).
          // Immer das aktuelle Menü nehmen (nicht das zuletzt gezeichnete) – sonst landen schnelle Tastenfolgen falsch.
          const world = this.session.world;
          const canAct = this.session.mode === 'play' && !world.result;
          const current = commandsFor({ world, view: this.view, canAct, sellArmed: this.hudSellArmed }).buttons;
          const button = current.find((b) => b.key === key && !b.disabled);
          if (!button) return false;
          this.onAction(button.action, { ...button.data });
          return true;
        }
      }
    })();
    if (handled) ev.preventDefault();
  }

  // ------------------------------------------------------------------ Titelbild und Musik

  private bindTitle(): void {
    const screen = this.doc.getElementById('title-screen');
    const stage = this.doc.getElementById('title-stage');
    if (screen && stage) mountStage(screen, stage, this.doc.getElementById('title-mark'));
    if (stage) this.faction = new FactionScreen(this.doc, stage, {
      mpFaction: (f) => {
        const st = this.lobby.settings;
        if (this.room?.role === 'host') {
          st.hostFaction = f;
          this.sendLobby();
        } else {
          st.guestFaction = f;
          if (this.room?.status === 'connected') this.room.send({ k: 'pick', faction: f });
        }
        this.renderLobbyCard();
      },
      mpSetting: (key, value) => {
        const st = this.lobby.settings;
        if (this.room?.role !== 'host') return;
        if (key === 'map') st.mapId = value;
        else if (key === 'side') st.hostSide = value === '1' ? 1 : 0;
        else st.overtime = value as typeof st.overtime;
        this.sendLobby();
        this.renderLobbyCard();
      },
    });
    this.bindMenu();
    const version = this.doc.getElementById('title-version');
    if (version) version.textContent = `Version ${gameVersion()}`;
    this.syncMusicButtons();
    this.syncSavedCount();
  }

  private titlePageId = 'main';

  /** Steht gerade der Ladebildschirm? Solange ruht die Partie. */
  private loading: LoadingScreen | null = null;

  /**
   * Eine Partie mit Ladebildschirm beginnen (Nutzer 02.01.: kein harter Schnitt ins Spiel – auch vor Tutorial, Sandbox,
   * Mehrspieler und „Neu starten"). `start` legt die Partie an, sobald der Schirm steht.
   */
  private async withLoading(mapId: string, left: FactionId, right: FactionId, start: () => void): Promise<void> {
    if (this.loading) return;
    const screen = new LoadingScreen(this.doc, { mapName: MAPS.find((m) => m.id === mapId)?.name ?? '', left, right });
    this.loading = screen;
    try {
      await screen.cover();
      start();
      await screen.finish();
    } catch (err) {
      screen.remove();
      this.reportError(err);
    } finally {
      this.loading = null;
      this.acc = 0;
    }
  }

  /** Freigegebene Partie gegen die KI. */
  private enterMatch(s: MenuStart): void {
    const [left, right] = s.side === 0 ? s.factions : [s.factions[1], s.factions[0]];
    void this.withLoading(s.mapId, left, right, () => {
      this.saveAbandoned();
      this.closeTitle();
      this.startMatch(s.mapId, s.level, s.factions, 'off', s.side, s.stations);
    });
  }

  /** Hauptmenü (Leinwand) über der alten Titel-Bühne anlegen; Version, Bilanz und Hinweise wandern mit. */
  private bindMenu(): void {
    const screen = this.doc.getElementById('title-screen');
    if (!screen) return;
    const layer = this.doc.createElement('div');
    layer.className = 'menu-canvas';
    layer.id = 'menu-canvas';
    screen.append(layer);
    this.menuLayer = layer;
    this.menu = mountMenu(layer, {
      single: (s) => {
        this.lastStart = s;
        this.enterMatch(s);
      },
      mpHost: () => {
        this.openLobby();
        this.hostRoom();
      },
      mpJoin: (code) => {
        this.lobby.joinCode = normalizeCode(code);
        this.openLobby();
        this.joinRoom(this.lobby.joinCode);
      },
      mpLocal: (on) => {
        this.lobby.local = on;
        this.menu?.sync({ local: on });
      },
      mpPick: (f) => this.lobbyPick(f),
      mpSetting: (key, value) => {
        const st = this.lobby.settings;
        if (this.room?.role !== 'host') return;
        if (key === 'map') st.mapId = value;
        else if (key === 'side') st.hostSide = value === '1' ? 1 : 0;
        else st.overtime = value as typeof st.overtime;
        this.sendLobby();
        this.renderLobbyCard();
      },
      mpStart: () => this.startOnline(),
      mpCopy: () => this.onAction('mp-copy', {}),
      mpLeave: () => {
        this.leaveRoom();
        this.lobbyOpen = false;
        this.lobbyPickedSelf = false;
      },
      codex: (f) => this.openCodex(f ?? undefined),
      music: () => {
        this.music.setEnabled(!this.music.enabled);
        this.syncMusicButtons();
      },
      volume: (v) => {
        this.music.setVolume(v);
        this.syncMusicButtons();
      },
      track: () => {
        this.music.cycleMenuTrack();
        this.syncMusicButtons();
      },
      exportMatches: () => this.onAction('export-matches', {}),
      tutorial: () => void this.withLoading('felsenpass', 'technoclan', 'myriaden', () => this.startTutorial()),
      sandbox: () => void this.withLoading('furt', 'technoclan', 'myriaden', () => this.startSandbox()),
      interact: () => this.music.unlock(),
      click: () => this.music.click(),
      confirm: () => this.music.ui('eroberung'),
      version: () => `Version ${gameVersion()}`,
      lexClose: () => this.closeCodex(),
    });
    for (const sel of ['.title-foot', '.tp-info']) {
      const el = this.doc.querySelector(sel);
      if (el) layer.append(el);
    }
    this.menu.showTitle('main');
  }

  /** Leinwand-Menü zeigen (Titel oder Fraktionswahl gegen die KI) bzw. verbergen (Mehrspieler-Fraktionswahl, Partie). */
  private showMenuLayer(on: boolean): void {
    if (this.menuLayer) this.menuLayer.hidden = !on;
    // Die alte Titel-Bühne darunter (nur noch für die Mehrspieler-Fraktionswahl) ist dann nicht erreichbar (Tab, Screenreader).
    const stage = this.doc.getElementById('title-stage');
    if (stage) stage.inert = on;
    if (!on) this.menu?.hide();
  }

  /** Startbildschirm: Seite auf der Menütafel (Hauptmenü, Einzelspieler, Optionen). Jede Seite belegt beide Tafeln. */
  private titlePage(page: string): void {
    const from = this.titlePageId;
    this.titlePageId = page;
    for (const el of this.doc.querySelectorAll<HTMLElement>('.tp-page')) el.hidden = el.dataset.page !== page;
    const stage = this.doc.getElementById('title-stage');
    if (stage) stage.dataset.page = page;
    // Zurück im Hauptmenü: Fokus auf den Knopf, von dem man kam. Sonst auf den ersten der Seite.
    const origin = page === 'main' ? this.doc.querySelector<HTMLElement>(`.tp-page[data-page="main"] .tp-btn[data-page="${from}"]`) : null;
    (origin ?? this.doc.querySelector<HTMLElement>(`.tp-page[data-page="${page}"] .tp-btn`))?.focus({ preventScroll: true });
  }

  /** Entwurf des Startbilds (A–D) – zum Vergleichen, merkt sich der Browser. */
  private setTitleVariant(v: string): void {
    const variant = (['a', 'b', 'd', 'e', 'f', 'g'].includes(v) ? v : 'g') as TitleVariant;
    const el = this.doc.getElementById('title-screen');
    if (el) for (const x of ['a', 'b', 'd', 'e', 'f', 'g']) el.classList.toggle(`ts-${x}`, x === variant);
    for (const b of this.doc.querySelectorAll<HTMLElement>('[data-action="title-variant"]')) b.setAttribute('aria-pressed', String(b.dataset.variant === variant));
    this.titleHero?.setVariant(variant);
    try {
      localStorage.setItem('tc-title-variant', variant);
    } catch {
      /* egal */
    }
  }

  /**
   * Fraktionswahl öffnen (zweiter Zustand der Titel-Bühne). Der Übergang ist reines CSS auf data-screen; `instant`
   * überspringt ihn (z. B. „Neue Runde“ nach dem Rundenende).
   */
  private openFaction(mode: 'ki' | 'mp', preset?: Parameters<FactionScreen['open']>[1], instant = false): void {
    if (mode === 'ki' && this.menu) {
      // Gegen die KI: Fraktionswahl auf der Leinwand (Banner und Konsole); mit Vorbelegung direkt an der Konsole.
      this.showMenuLayer(true);
      this.menu.openSelect(preset ?? undefined);
      return;
    }
    if (mode === 'mp' && this.menu) {
      // Mehrspieler (11.12.): Lobby auf der Leinwand – Bannerwahl mit Raumzeile, Konsole beim Host.
      this.showMenuLayer(true);
      this.menu.openLobby(this.lobby, preset?.factions?.[0] ?? null);
      return;
    }
    this.showMenuLayer(false);
    const stage = this.doc.getElementById('title-stage');
    if (!stage || !this.faction) return;
    this.titleScreen = 'faction';
    this.setTitleScreen(stage, 'faction', instant);
    this.faction.open(mode, preset);
    // Der Menüknopf, der hierher führte, ist jetzt unsichtbar: Fokus lösen, sonst löst Enter ihn noch einmal aus.
    (this.doc.activeElement as HTMLElement | null)?.blur?.();
    // Das Gefecht hinter den Plakaten ruht, sobald sie es verdecken.
    window.clearTimeout(this.titleFxTimer);
    this.titleFxTimer = window.setTimeout(() => {
      if (this.titleScreen !== 'faction') return;
      this.titleFx?.stop();
      this.titleHero?.stop();
    }, instant ? 0 : 1200);
  }

  private closeFaction(instant = false): void {
    const stage = this.doc.getElementById('title-stage');
    if (!stage || this.titleScreen !== 'faction') return;
    this.titleScreen = 'start';
    window.clearTimeout(this.titleFxTimer);
    this.setTitleScreen(stage, 'start', instant);
    this.faction?.close();
    // Zurück aus der Mehrspieler-Fraktionswahl: wieder das Leinwand-Menü.
    if (this.titleOpen) {
      this.showMenuLayer(true);
      this.menu?.showTitle('main');
    }
  }

  /** data-screen setzen; .fs-moving schaltet für die Dauer des Wechsels den Flug des Logos ein. */
  private setTitleScreen(stage: HTMLElement, screen: 'start' | 'faction', instant: boolean): void {
    window.clearTimeout(this.titleMoveTimer);
    if (instant) {
      stage.classList.remove('fs-moving');
      stage.classList.add('fs-instant');
      stage.dataset.screen = screen;
      void stage.offsetWidth; // Zustand ohne Übergang übernehmen
      stage.classList.remove('fs-instant');
      return;
    }
    stage.classList.add('fs-moving');
    stage.dataset.screen = screen;
    this.titleMoveTimer = window.setTimeout(() => stage.classList.remove('fs-moving'), 1300);
  }

  private closeTitle(): void {
    if (!this.titleOpen) return;
    this.titleOpen = false;
    const el = this.doc.getElementById('title-screen');
    if (el) el.hidden = true;
    this.titleFx?.stop();
    this.titleHero?.stop();
    this.closeFaction(true);
    this.showMenuLayer(false);
  }

  /** Zurück zum Startbildschirm (Wahl: gegen die KI oder Multiplayer). */
  private showTitle(): void {
    this.syncSavedCount();
    this.titleOpen = true;
    const el = this.doc.getElementById('title-screen');
    if (el) el.hidden = false;
    this.showMenuLayer(true);
    this.menu?.showTitle('main');
  }

  private syncMusicButtons(): void {
    for (const r of this.doc.querySelectorAll<HTMLInputElement>('input[data-volume]')) r.value = String(Math.round(this.music.volume * 100));
    for (const b of this.doc.querySelectorAll<HTMLElement>('[data-action="music-toggle"]')) {
      b.textContent = this.music.enabled ? '♪ Musik an' : '♪ Musik aus';
      b.setAttribute('aria-pressed', String(this.music.enabled));
    }
    const mt = this.doc.getElementById('btn-menu-track');
    if (mt) mt.textContent = `Startmusik: ${this.music.menuTrackName}`;
    this.menu?.sync({ enabled: this.music.enabled, volume: this.music.volume, track: this.music.menuTrackName, local: this.lobby.local });
  }

  /** Übersicht öffnen: eigene Fraktion vorgewählt, als Gegner die Fraktion der KI. */
  private openCodex(faction?: FactionId): void {
    const f = this.session.factions;
    const me = this.session.mode === 'play' ? this.session.human : 0;
    this.codex.faction = faction ?? f[me];
    this.codex.enemy = f[otherPlayer(me)] === f[me] ? FACTION_IDS.find((x) => x !== f[me])! : f[otherPlayer(me)];
    this.codexOpen = true;
    // Pult-Oberfläche: die Zeichenblätter des Bauplan-Menüs liegen über der Partie (dieselbe Übersicht wie im Hauptmenü).
    if (this.menu && this.menuLayer) {
      const ts = this.doc.getElementById('title-screen')!;
      ts.hidden = false;
      ts.classList.add('lex-over');
      this.menuLayer.hidden = false;
      this.menu.openLex();
      return;
    }
    this.doc.getElementById('codex')!.hidden = false;
    this.renderCodex();
  }

  private closeCodex(): void {
    const ts = this.doc.getElementById('title-screen')!;
    if (ts.classList.contains('lex-over')) {
      this.codexOpen = false;
      ts.classList.remove('lex-over');
      if (!this.titleOpen) {
        ts.hidden = true;
        if (this.menuLayer) this.menuLayer.hidden = true;
      }
      this.menu?.closeLex();
      return;
    }
    this.codexOpen = false;
    this.doc.getElementById('codex')!.hidden = true;
    hideCodex();
  }

  private renderCodex(): void {
    // Gekaufte Schlusssteine der laufenden Partie (mit Tor-Nummer) – nur die eigenen, nichts aus dem Nebel.
    const w = this.session?.world;
    const me = w ? (this.session.human ?? 0) : 0;
    const bought = w ? { [w.players[me].faction.id]: w.players[me].gate.byKeystone } : undefined;
    showCodex(this.doc, { ...this.codex, bought }, () => this.closeCodex());
  }

  /**
   * Pausemenü (Esc, F10, Menüknopf): In einer eigenen Runde hält es das Spiel an. Im Mehrspieler läuft die Runde
   * weiter – Aufgeben und Verlassen bleiben für beide Seiten erreichbar, pausieren kann nur der Host.
   */
  private toggleMenu(): void {
    if (this.menuOpen) {
      this.closeMenu();
      return;
    }
    const s = this.session;
    if (this.titleOpen || this.lobbyOpen || s.mode === 'demo' || s.world.result || this.onlineEnded || this.localEnded) return;
    this.menuOpen = true;
    this.menuAuto = false;
    if (!s.lockstep) {
      this.view.build = null;
      this.view.wall = null;
      this.view.swap = null;
    }
    this.pauseMenu ??= new PauseMenu(this.doc);
    this.pauseMenu.open(this.pauseContext());
  }

  private pauseContext(): Parameters<PauseMenu['open']>[0] {
    const s = this.session;
    return {
      online: !!s.lockstep,
      host: !!this.mp?.host,
      sharedPause: !!s.lockstep?.paused,
      kind: s.lockstep ? 'online' : s.mode === 'replay' ? 'replay' : this.tutorial ? 'tutorial' : this.sandbox ? 'sandbox' : 'ki',
      musicOn: this.music.enabled,
      volume: this.music.volume,
    };
  }

  private closeMenu(): void {
    if (!this.menuOpen) return;
    this.menuOpen = false;
    this.menuAuto = false;
    this.lastTime = 0;
    this.pauseMenu?.close();
  }

  /** Mehrspieler: Pause des Hosts im Menü nachführen; beim Gast geht das Panel mit der Pause auf und wieder zu. */
  private syncPauseMenu(): void {
    const ls = this.session.lockstep;
    if (ls && !this.mp?.host && !this.onlineEnded && !this.session.world.result) {
      if (ls.paused && !this.menuOpen && !this.codexOpen) {
        this.toggleMenu();
        this.menuAuto = this.menuOpen;
      } else if (!ls.paused && this.menuOpen && this.menuAuto) this.closeMenu();
    }
    if (this.menuOpen) this.pauseMenu?.update(this.pauseContext());
  }

  /** Esc: erst laufendes Werkzeug abbrechen, dann Untermenü schließen, dann Auswahl aufheben. false = es war nichts offen. */
  private back(): boolean {
    this.hudSellArmed = 0;
    if (this.sandbox?.disarm()) return true;
    if (this.view.build) this.view.build = null;
    else if (this.view.rally) this.view.rally = null;
    else if (this.view.wall) this.view.wall = null;
    else if (this.view.swap) this.view.swap = null;
    else if (this.view.menu !== 'main') this.view.menu = 'main';
    else if (this.view.selected) this.view.selected = null;
    else return false;
    return true;
  }

  private onAction(action: string, data: DOMStringMap): void {
    if (this.hudC?.handle(action, data)) return;
    const world = this.session.world;
    const sel = this.view.selected;
    const own = (): Entity | undefined => {
      if (sel?.kind !== 'entity') return undefined;
      const e = world.get(sel.id);
      return e?.alive && e.owner === this.view.human && e.producer ? e : undefined;
    };
    switch (action) {
      case 'new-round':
        // „Neue Runde“ auf der Auswertung: gleich in die Fraktionswahl, die letzte Auswahl ist noch gesetzt.
        this.saveAbandoned();
        this.closeMenu();
        this.startDemo();
        this.showTitle();
        this.openFaction('ki', this.lastStart ?? undefined, true);
        break;
      case 'pm-restart': {
        // Pausemenü → Optionen → Neu starten: dieselben Einstellungen, frische Runde.
        const s = this.session;
        if (s.mode !== 'play' || s.lockstep) break;
        const { mapId, level, overtime, human, stations } = s;
        const mine = s.factions[human];
        const theirs = s.factions[otherPlayer(human)];
        this.closeMenu();
        void this.withLoading(mapId, s.factions[0], s.factions[1], () => {
          this.saveAbandoned();
          this.startMatch(mapId, level, [mine, theirs], overtime, human, stations);
        });
        break;
      }
      case 'pm-setup': {
        // Pausemenü → Optionen → Andere Einstellungen: in die Fraktionswahl, mit der laufenden Runde vorbelegt.
        const s = this.session;
        if (s.mode !== 'play' || s.lockstep) break;
        const preset = { mapId: s.mapId, level: s.level, factions: [s.factions[s.human], s.factions[otherPlayer(s.human)]] as [FactionId, FactionId], side: s.human, stations: s.stations };
        this.leaveToTitle();
        this.openFaction('ki', preset, true);
        break;
      }
      case 'pm-resign':
        this.resignLocal();
        break;
      case 'pm-save': {
        // Es gibt keine ladbaren Spielstände: Gesichert wird die Partie als Datei zum Nachrechnen (wie nach dem Rundenende).
        const m = this.matchRecord(null, 'zwischenstand');
        downloadJson(`terrain-conquester-partie-${m.date.slice(0, 16).replace(/[:T]/g, '-')}.json`, m);
        this.hud.flash('Partie als Datei gesichert');
        break;
      }
      case 'pm-mp-pause':
        this.toggleOnlinePause();
        break;
      case 'faction-open':
        this.openFaction('ki');
        break;
      case 'faction-back':
        if (this.lobbyOpen) {
          // Mehrspieler: Raum verlassen und zurück zum Startmenü.
          this.leaveRoom();
          this.lobbyOpen = false;
        }
        this.closeFaction();
        break;
      case 'faction-start': {
        if (this.lobbyOpen) {
          if (this.faction?.canStart) this.startOnline();
          break;
        }
        const opts = this.faction?.options();
        if (!opts) break;
        this.saveAbandoned();
        this.closeTitle();
        this.startMatch(opts.mapId, opts.level, opts.factions, 'off', opts.side, opts.stations);
        break;
      }
      case 'game-menu':
        this.toggleMenu();
        break;
      case 'sandbox':
        this.startSandbox();
        break;
      case 'tutorial':
        this.startTutorial();
        break;
      case 'menu-track':
        this.music.cycleMenuTrack();
        this.syncMusicButtons();
        break;
      case 'tp-page':
        this.titlePage(data.page ?? 'main');
        break;
      case 'title-variant':
        this.setTitleVariant(data.variant ?? 'a');
        break;
      case 'save-match':
        if (this.lastSaved) downloadJson(`terrain-conquester-partie-${this.lastSaved.date.slice(0, 16).replace(/[:T]/g, '-')}.json`, this.lastSaved);
        break;
      case 'export-matches':
        void allMatches().then((all) => {
          if (all.length) downloadJson(`terrain-conquester-partien-${new Date().toISOString().slice(0, 10)}-${all.length}.json`, { version: gameVersion(), matches: all });
        });
        break;
      case 'cb-flip':
        this.counterBoard.flip = !this.counterBoard.flip;
        this.saveCounterBoard();
        break;
      case 'cb-close':
        this.counterBoard.on = false;
        this.saveCounterBoard();
        break;
      case 'to-title':
        this.leaveToTitle();
        break;
      case 'mp-open':
        this.openLobby();
        break;
      case 'mp-host':
        this.hostRoom();
        break;
      case 'mp-join':
        this.joinRoom(this.lobby.joinCode);
        break;
      case 'mp-copy':
        void navigator.clipboard?.writeText(this.lobby.link).then(() => {
          this.lobby.copied = true;
          this.renderLobbyCard();
        }).catch(() => this.hud.flash('Kopieren ging nicht – Link bitte markieren und kopieren'));
        break;
      case 'mp-start':
        this.startOnline();
        break;
      case 'mp-stop-wait':
        this.stopWaiting('Dein Mitspieler ist nicht zurückgekommen.');
        break;
      case 'mp-desync-dump':
        if (this.desyncReport) downloadJson(`terrain-conquester-abweichung-${this.desyncReport.date.slice(0, 16).replace(/[:T]/g, '-')}.json`, this.desyncReport);
        break;
      case 'mp-resume':
        if (this.mp?.host) this.session.lockstep?.resume();
        break;
      case 'mp-resign':
        this.closeMenu();
        if (this.session.lockstep && !this.session.world.result && !this.onlineEnded) {
          this.room?.send({ k: 'resign' });
          this.endOnline('Aufgegeben', 'Du hast die Runde aufgegeben.', false);
        }
        break;
      case 'mp-lobby':
        this.room?.send({ k: 'lobbyReturn' });
        this.returnToLobby();
        break;
      case 'codex':
        this.openCodex();
        break;
      case 'basics':
        this.codex.tab = 'basics';
        this.openCodex();
        break;
      case 'codex-close':
        this.closeCodex();
        break;
      case 'codex-tab':
        this.codex.tab = (data.tab as CodexState['tab']) ?? 'units';
        this.renderCodex();
        break;
      case 'codex-faction':
      case 'codex-enemy': {
        const f = data.faction as FactionId | undefined;
        if (f && FACTIONS[f]) {
          if (action === 'codex-faction') this.codex.faction = f;
          else this.codex.enemy = f;
        }
        this.renderCodex();
        break;
      }
      case 'music-toggle':
        this.music.setEnabled(!this.music.enabled);
        this.syncMusicButtons();
        break;
      case 'oldtc-toggle':
        // Mock-up 2 (06.11.): alte Technoclan-Figuren ein/aus, gilt ab Neustart der Seite.
        try {
          localStorage.setItem(OLD_TC_KEY, oldTechnoclan() ? '0' : '1');
        } catch {
          // ohne Speicher kein Umschalten
        }
        location.reload();
        break;
      case 'graphics-toggle':
        // Alte Version / neue Grafik (05.11.): umschalten und neu starten.
        switchGraphics(graphicsMode() === 'hd2d' ? 'classic' : 'hd2d');
        break;
      case 'resume':
        this.closeMenu();
        break;
      case 'replay':
        this.startReplay();
        break;
      case 'research-shortcut': {
        // Kurzwahl (29.10.): wie R an einer passenden Fabrik.
        const human = this.view.human;
        if (this.session.mode !== 'play' || human === null) break;
        const unit = data.unit as UnitId | undefined;
        const own2 = world.entities.filter((x) => x.alive && x.owner === human && x.producer);
        const mix = (x: Entity): UnitId | undefined => world.players[human].faction.buildings[x.defId as BuildingId]?.mix?.unit;
        const bld = data.building as string | undefined;
        const fac = world.players[human].faction;
        const target = bld && bld !== 'any'
          ? own2.find((x) => x.defId === bld) // Ausbau dieser Gebäudeart / Terra-Former-Linienfabrik
          : bld === 'any'
            ? own2.find((x) => !!fac.buildings[x.defId as BuildingId]?.former) // fraktionsweite Kette an einer Linienfabrik
            : unit
              ? own2.find((x) => x.producer!.unit === unit) ?? own2.find((x) => unlockedUnits(world, x).includes(unit) || mix(x) === unit)
              : undefined;
        if (!target) break;
        this.view.selected = { kind: 'entity', id: target.id };
        this.view.build = null;
        this.view.wall = null;
        this.view.swap = null;
        this.view.menu = 'research';
        this.view.researchFocus = data.full ? { full: true } : unit && !bld ? { unit } : { building: true };
        break;
      }
      case 'menu':
        this.view.researchFocus = null;
        this.view.menu = (data.menu as ViewState['menu']) ?? 'main';
        this.view.build = null;
        this.view.wall = null;
        break;
      case 'back':
        if (this.view.menu === 'terrain') this.view.swap = null;
        if (this.view.menu !== 'main') this.view.menu = 'main';
        else this.back();
        break;
      case 'build': {
        if (this.session.mode !== 'play' || world.result || !data.building) break;
        const building = data.building as BuildingId;
        // Außenposten ausgewählt? Dann direkt dort bauen.
        if (sel?.kind === 'pad') {
          const pad = world.map.pads[sel.padId]!;
          this.session.issue({ type: 'build', x: pad.rect.x, y: pad.rect.y, building });
          break;
        }
        this.view.build = this.view.build?.building === building ? null : { building };
        if (this.view.build) {
          this.view.wall = null;
          this.view.swap = null;
          this.view.selected = null;
        }
        break;
      }
      case 'merge': {
        const b = own();
        if (b) this.session.issue({ type: 'mergeBroods', entityId: b.id });
        break;
      }
      case 'convert-to': {
        const b = own();
        if (b && data.building) this.session.issue({ type: 'convertFactory', entityId: b.id, to: data.building as BuildingId });
        this.view.menu = 'main';
        break;
      }
      case 'select-unit': {
        const b = own();
        if (b && data.unit) this.session.issue({ type: 'selectUnit', entityId: b.id, unit: data.unit as UnitId });
        break;
      }
      case 'upgrade': {
        const b = own();
        if (b) this.session.issue({ type: 'upgradeFactory', entityId: b.id });
        break;
      }
      case 'research':
        if (data.upgrade) this.session.issue({ type: 'research', upgrade: data.upgrade });
        break;
      case 'research-cancel':
        if (data.upgrade) this.session.issue({ type: 'cancelResearch', upgrade: data.upgrade });
        break;
      case 'hq-upgrade':
        if (data.path === 'intel' || data.path === 'market' || data.path === 'terrain') this.session.issue({ type: 'hqUpgrade', path: data.path });
        break;
      case 'none':
        break;
      case 'laneGround':
        if (this.session.mode === 'play' && data.route) {
          this.session.issue({ type: 'setLaneGround', route: data.route as Route, ground: (data.ground || null) as 'meadow' | 'forest' | 'mud' | 'snow' | 'rubble' | null });
        }
        break;
      case 'stance':
        if (this.session.mode === 'play' && data.route && data.stance) {
          this.session.issue({ type: 'setStance', route: data.route as Route, stance: data.stance as Stance });
        }
        break;
      case 'route': {
        const b = own();
        if (b && data.route) this.session.issue({ type: 'setRoute', entityId: b.id, route: data.route as Route });
        break;
      }
      case 'route-rush': {
        const b = own();
        if (b) this.session.issue({ type: 'rushRoute', entityId: b.id });
        break;
      }
      case 'rush-order': {
        const b = own();
        if (b) this.session.issue({ type: 'rushOrder', entityId: b.id });
        break;
      }
      case 'rally-tool': {
        const b = own();
        if (!b) break;
        this.view.rally = this.view.rally?.entityId === b.id ? null : { entityId: b.id };
        this.hud.flash(this.view.rally ? 'Stellung: Kachel anklicken (auf die Fabrik klicken hebt sie auf)' : 'Stellung abgebrochen');
        break;
      }
      case 'buy': {
        const kind = data.kind as 'watch' | 'counter' | 'stock' | 'surge' | undefined;
        if (!kind) break;
        this.session.issue({ type: 'buy', kind, route: data.route as Route | undefined, part: data.part as PartId | undefined });
        if (kind === 'watch' || kind === 'stock') this.view.menu = 'main';
        break;
      }
      case 'wall-fill':
        if (this.view.wall) this.view.wall = { ...this.view.wall, fill: !this.view.wall.fill };
        break;
      case 'emergency':
        this.session.issue({ type: 'emergency' });
        break;
      case 'pause': {
        const b = own();
        if (b) this.session.issue({ type: 'setPaused', entityId: b.id, paused: !b.producer!.paused });
        break;
      }
      case 'sell': {
        const b = own();
        if (!b) break;
        if (this.hudSellArmed === b.id) {
          this.session.issue({ type: 'sell', entityId: b.id });
          this.hudSellArmed = 0;
        } else {
          this.hudSellArmed = b.id;
        }
        break;
      }
      case 'wall':
        if (this.session.mode !== 'play' || world.result) break;
        this.view.wall = this.view.wall ? null : { vertical: this.wallVertical };
        if (this.view.wall) {
          this.view.selected = null;
          this.view.swap = null;
          this.view.build = null;
        }
        break;
      case 'swap-tool': {
        if (this.session.mode !== 'play' || world.result) break;
        const terrain = (data.terrain as TerrainId | undefined) ?? this.lastSwapTerrain;
        this.view.swap = this.view.swap && this.view.swap.terrain === terrain ? null : { terrain, vertical: this.gorgeVertical };
        this.lastSwapTerrain = terrain;
        if (this.view.swap) {
          this.view.wall = null;
          this.view.selected = null;
          this.view.build = null;
        }
        break;
      }
      case 'disguise-as':
        if (data.building) this.view.disguiseAs = data.building as BuildingId;
        break;
      case 'disguise-route':
        if (data.route) this.view.disguiseRoute = data.route as Route;
        break;
      case 'disguise': {
        const b = own();
        if (b) this.session.issue({ type: 'disguise', entityId: b.id, as: this.view.disguiseAs, route: this.view.disguiseRoute });
        this.view.menu = 'main';
        break;
      }
      case 'order':
        if (data.part) this.session.issue({ type: 'order', part: data.part as PartId });
        break;
      case 'scout':
        this.session.issue({ type: 'scout' });
        break;
      case 'prep-ready':
        if (this.session.lockstep) {
          if (!this.session.prepActive || this.session.myPrepDone) break;
          const cmds = this.session.finishPrep();
          this.room?.send({ k: 'prep', cmds });
          this.view.swap = null;
          if (this.session.prepActive) {
            this.hud.log(0, 'Du bist bereit. Warte, bis dein Gegner sein Gelände geformt hat …', 'info');
            this.hud.flash('Warte auf deinen Gegner …');
          }
          break;
        }
        if (this.session.prepActive) {
          this.session.finishPrep();
          this.view.prep = false;
          this.view.swap = null;
          this.hud.log(0, 'Vorbereitung beendet – die Runde beginnt. Wähle unten ein Gebäude (1 2 3) und setz es in eine Bauzone.', 'info');
        }
        break;
      case 'hero-buy':
        if (this.session.mode === 'play' && data.route) this.session.issue({ type: 'buyHero', route: data.route as Route });
        break;
      case 'hero-mode':
        if (this.session.mode === 'play' && (data.mode === 'gather' || data.mode === 'strike')) this.session.issue({ type: 'heroMode', mode: data.mode });
        break;
      case 'hero-route':
        if (this.session.mode === 'play' && data.route) this.session.issue({ type: 'heroRoute', route: data.route as Route });
        break;
      case 'gorge-rotate':
        this.rotateGorge();
        break;
      case 'wall-rotate':
        this.rotateWall();
        break;
      case 'speed': {
        const s = Number(data.speed);
        if (this.session.lockstep) {
          if (s === 0) this.toggleOnlinePause();
          break;
        }
        if (s === 0) this.paused = !this.paused;
        else {
          this.speed = s;
          this.paused = false;
        }
        break;
      }
      case 'zoom':
        if (data.zoom === 'in') this.setZoom(this.zoom * 1.25);
        else if (data.zoom === 'out') this.setZoom(this.zoom / 1.25);
        else this.setZoom(1);
        break;
      case 'layer':
        if (data.layer === 'fog' && this.view.human !== null && !this.session.lockstep) this.view.fog = !this.view.fog;
        if (data.layer === 'grid') this.view.grid = !this.view.grid;
        if (data.layer === 'vision') this.view.visionRings = !this.view.visionRings;
        if (data.layer === 'influence') this.view.influence = !this.view.influence;
        if (data.layer === 'counters') {
          this.counterBoard.on = !this.counterBoard.on;
          this.saveCounterBoard();
        }
        break;
      default:
        break;
    }
  }

  private hudSellArmed = 0;
  private lastFlankLog = -1e9;
  private lastSwapTerrain: TerrainId = 'forest';
  private gorgeVertical = true;
  private lastPainted: { x: number; y: number } | null = null;

  /**
   * Gelände-Werkzeug: Jeder Klick formt eine Fläche (2×2, SWAP.brush). Beim Ziehen wird erst wieder
   * gekauft, wenn der Pinsel ein Stück weiter ist – so entstehen Bahnen ohne Doppelkäufe.
   */
  private paint(cell: { x: number; y: number }, notify = false): void {
    const human = this.view.human;
    if (!this.view.swap || human === null) return;
    if (this.view.prep) {
      // Vorbereitung: nur Klicks (kein Ziehen) – jede Fläche ist eine der wenigen Platzierungen.
      if (!notify || this.session.myPrepDone) return;
      const check = checkPrep(this.session.world, human, cell.x, cell.y, this.view.swap.terrain);
      if (check.ok) this.session.prepPlace({ type: 'prepTerrain', x: cell.x, y: cell.y, terrain: this.view.swap.terrain });
      else this.hud.flash(check.reason);
      return;
    }
    const last = this.lastPainted;
    if (!notify && last && Math.max(Math.abs(cell.x - last.x), Math.abs(cell.y - last.y)) < SWAP.brush - 1) return;
    const vertical = this.view.swap.vertical ?? true;
    if (!notify && this.view.swap.terrain === 'gorge') return; // Schluchten nur per Klick, nicht im Ziehen
    const check = checkSwapArea(this.session.world, human, cell.x, cell.y, this.view.swap.terrain, vertical);
    if (check.ok) {
      this.session.issue({ type: 'swapTerrain', x: cell.x, y: cell.y, terrain: this.view.swap.terrain, vertical });
      this.lastPainted = { ...cell };
    } else if (notify) this.hud.flash(check.reason);
  }

  /** Schlucht drehen: hochkant (2×4) oder quer (4×2). */
  private rotateGorge(): void {
    if (!this.view.swap) return;
    this.gorgeVertical = !(this.view.swap.vertical ?? this.gorgeVertical);
    this.view.swap = { ...this.view.swap, vertical: this.gorgeVertical };
  }

  private rotateWall(): void {
    this.wallVertical = !this.wallVertical;
    if (this.view.wall) this.view.wall.vertical = this.wallVertical;
  }

  private setFlow(profile: MoveProfileId | null): void {
    this.view.flow = profile ? { profile, towardHq: 1 } : null;
  }

  // ------------------------------------------------------------------ Multiplayer

  /** Lockstep-Schleife: rechnen, solange die Eingaben beider da sind; sonst warten. */
  private advanceOnline(dt: number, now: number): void {
    const s = this.session;
    const ls = s.lockstep;
    if (!ls || s.prepActive || s.world.result || this.onlineEnded) {
      this.stalledSince = 0;
      return;
    }
    if (ls.paused) {
      this.acc = 0;
      this.stalledSince = 0;
      return;
    }
    const tickMs = 1000 / s.world.tps;
    this.acc += dt;
    let steps = 0;
    let blocked = false;
    while (this.acc >= tickMs && steps < 60 && !s.world.result) {
      if (!s.tryStep()) {
        blocked = true;
        break;
      }
      this.acc -= tickMs;
      steps++;
    }
    if (blocked) {
      // Nicht beliebig aufstauen – nach dem Warten nur kurz aufholen.
      this.acc = Math.min(this.acc, tickMs * 8);
      if (!this.stalledSince) this.stalledSince = now;
    } else {
      this.stalledSince = 0;
    }
  }

  /** Alle 250 ms: Laufzeit messen (jede Sekunde) und im Hintergrund-Tab weiterrechnen. */
  private netTick(now: number): void {
    if (this.room?.status === 'connected' && now - this.lastPing >= 1000) {
      this.lastPing = now;
      const ls = this.session.lockstep;
      if (ls) ls.ping(now);
      else this.room.send({ k: 'ping', ts: now, rtt: Math.round(this.netRtt) });
    }
    this.advanceWithoutFrames(now);
  }

  /**
   * Multiplayer ohne Bilder weiterrechnen: im Hintergrund-Tab (Timer dort nur noch 1× pro Sekunde) und
   * wenn requestAnimationFrame ausbleibt, obwohl die Seite als sichtbar gilt (verdecktes Fenster, Vorschau).
   * Läuft auch bei jeder eintreffenden Eingabe – sonst bremst ein Hintergrund-Tab die Runde für beide.
   */
  private advanceWithoutFrames(now: number): void {
    if (!this.session.lockstep) return;
    if (!this.doc.hidden && now - this.lastFrameAt < 200) return;
    if (this.session.catchUp) {
      this.session.catchUpStep(14);
      if (!this.session.catchUp) this.onCatchUpDone();
      return;
    }
    const dt = Math.min(2000, now - (this.lastTime || now));
    this.lastTime = now;
    this.advanceOnline(dt, now);
  }

  /** Die Welt wurde ausgetauscht (Multiplayer: Vorbereitung beider fertig) – Anzeige nachziehen. */
  private onWorldSwapped(): void {
    this.shownWorld = this.session.world;
    this.renderer.invalidate();
    this.lastSeq = 0;
    this.acc = 0;
    this.view.prep = false;
    this.view.swap = null;
    this.view.selected = null;
    this.resize();
    if (this.session.lockstep && !this.session.prepActive) {
      this.hud.log(0, 'Beide sind bereit – die Runde beginnt. Wähle unten ein Gebäude (1 2 3) und setz es in eine Bauzone.', 'good');
    }
  }

  /** Pause-Banner, Warte-Hinweis, Abweichung. */
  private updateNetUi(now: number): void {
    const ls = this.session.lockstep;
    const banner = this.doc.getElementById('pause-banner')!;
    const net = this.doc.getElementById('net-banner')!;
    const paused = !!ls?.paused && !this.onlineEnded && !this.session.world.result;
    banner.hidden = !paused;
    if (paused) {
      this.doc.getElementById('pause-text')!.textContent = this.mp?.host
        ? 'Pause für beide – Einheiten, Fabriken und Übersicht (F1) bleiben offen.'
        : 'Der Host hat pausiert – Einheiten, Fabriken und Übersicht (F1) bleiben offen.';
      (this.doc.getElementById('pause-resume') as HTMLButtonElement).hidden = !this.mp?.host;
    }
    let text = '';
    let giveUp = false;
    let waited = 0;
    const cu = this.session.catchUp;
    if (cu) {
      text = `Hole die laufende Runde auf … ${Math.floor((this.session.world.tick / Math.max(1, cu.total)) * 100)} %`;
    } else if (ls && this.reconnectSince && !this.onlineEnded && !this.session.world.result) {
      const secs = Math.floor((now - this.reconnectSince) / 1000);
      waited = secs;
      text = `Verbindung unterbrochen – warte auf deinen Mitspieler (${clock(secs)}). Lädt er die Seite mit dem Raum-Link neu, geht es hier weiter.${secs >= 20 ? ` Ohne ihn endet die Runde in ${ONLINE_GIVE_UP_SECONDS - secs} s.` : ''}`;
      giveUp = secs >= 20;
    } else if (ls && !this.onlineEnded && !this.session.world.result) {
      if (this.session.prepActive && this.session.myPrepDone) text = 'Warte, bis dein Gegner bereit ist …';
      else if (this.stalledSince && now - this.stalledSince > 1200) {
        // Bricht die Leitung still ab (kein „close“), bleibt es hier – nach 20 s auch dann aufgeben können.
        const secs = Math.floor((now - this.stalledSince) / 1000);
        waited = secs;
        text = secs >= 20 ? `Keine Eingaben von deinem Mitspieler seit ${clock(secs)} – die Runde endet in ${ONLINE_GIVE_UP_SECONDS - secs} s.` : 'Warte auf deinen Mitspieler … (Verbindung langsam)';
        giveUp = secs >= 20;
      }
      if (ls.desyncAt !== null && !this.desyncShown) {
        this.desyncShown = true;
        this.onDesync(now);
      }
    }
    // 22.11.: Wer 60 s auf seinen Mitspieler wartet, dessen Runde endet als Abbruch (wie der Disconnect-Timer in SC2).
    if (waited >= ONLINE_GIVE_UP_SECONDS && !this.onlineEnded && !this.session.world.result) {
      this.stopWaiting(`Nach ${clock(ONLINE_GIVE_UP_SECONDS)} ohne Verbindung automatisch beendet.`);
      return;
    }
    let dump = false;
    if (!text && this.desyncReport && now - this.desyncAtMs < 30_000) {
      text = 'Die Spielstände weichen ab – die Runde läuft weiter, aber nicht mehr verlässlich.';
      dump = true;
    }
    const key = `${giveUp ? 'b' : ''}${dump ? 'd' : ''}|${text}`;
    if (net.dataset.key !== key) {
      net.dataset.key = key;
      net.textContent = text;
      const button = (action: string, label: string): void => {
        const btn = this.doc.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-mini';
        btn.dataset.action = action;
        btn.textContent = label;
        net.append(' ', btn);
      };
      if (giveUp) button('mp-stop-wait', 'Runde beenden');
      if (dump) button('mp-desync-dump', 'Diagnose speichern');
    }
    net.hidden = !text;
    this.updateNetStat(now);
  }

  /** Ping und Eingabeverzögerung im Spiel (22.11.) – wer verzögert spielt, sieht warum. */
  private updateNetStat(now: number): void {
    const el = this.doc.getElementById('net-stat');
    if (!el) return;
    const ls = this.session.lockstep;
    const show = !!ls && !this.onlineEnded && !this.session.world.result && !this.session.catchUp;
    el.hidden = !show;
    if (!show) return;
    const waiting = !!this.reconnectSince || (!!this.stalledSince && now - this.stalledSince > 1200);
    const rtt = Math.round(Math.max(ls.rtt, ls.remoteRtt));
    const delayMs = Math.round((ls.delay * 1000) / this.session.world.tps);
    const text = waiting ? 'wartet auf Gegner' : `Ping ${rtt} ms`;
    const q = waiting || rtt >= 250 ? 'bad' : rtt >= 120 ? 'warn' : 'good';
    const title = `Laufzeit hin und zurück: eigene ${Math.round(ls.rtt)} ms, Gegner ${Math.round(ls.remoteRtt)} ms. Deine Befehle wirken nach ${delayMs} ms (${ls.delay} Ticks Eingabeverzögerung).`;
    if (el.textContent !== text) el.textContent = text;
    if (el.dataset.q !== q) el.dataset.q = q;
    if (el.title !== title) el.title = title;
  }

  private toggleOnlinePause(): void {
    const ls = this.session.lockstep;
    if (!ls || this.session.prepActive || this.session.world.result || this.onlineEnded) return;
    if (!this.mp?.host) {
      this.hud.flash('Pausieren kann nur der Host');
      return;
    }
    if (ls.paused) ls.resume();
    else {
      ls.requestPause();
      this.hud.flash('Pause kommt gleich – für beide');
    }
  }

  /**
   * Mehrspieler-Lobby: die Fraktionswahl im Modus `mp` mit Raumzeile (Raum erstellen oder beitreten, Code, Stand).
   * `instant` ohne Übergang – Einladungslink, Rückkehr nach einer Runde.
   */
  private openLobby(instant = false): void {
    this.lobbyOpen = true;
    this.closeMenu();
    if (this.session.mode !== 'demo') this.startDemo();
    this.hud.hideOverlays();
    const wasOpen = this.titleOpen;
    if (!wasOpen) this.showTitle();
    // Nach einer Runde bleibt die eigene Fraktion gewählt – beide können gleich wieder starten.
    const st = this.lobby.settings;
    const mine = this.room?.status === 'connected' ? (this.room.role === 'host' ? (st.hostReady ? st.hostFaction : null) : st.guestFaction) : null;
    this.openFaction('mp', mine ? { factions: [mine, mine] } : undefined, instant || !wasOpen);
    this.renderLobbyCard();
  }

  /** Stand des Raums in die Fraktionswahl schreiben (der Name stammt von der früheren Lobby-Karte). */
  private renderLobbyCard(): void {
    if (!this.lobbyOpen) return;
    this.menu?.setLobby(this.lobby);
  }

  /** Eigene Fraktion in der Lobby fest wählen (null = Wahl lösen). Host: in den Einstellungen; Gast: an den Host melden. */
  private lobbyPick(f: FactionId | null): void {
    const st = this.lobby.settings;
    if (this.room?.role === 'host') {
      if (f) st.hostFaction = f;
      st.hostReady = !!f;
      this.sendLobby();
    } else {
      st.guestFaction = f;
      this.lobbyPickedSelf = true;
      if (this.room?.status === 'connected') this.room.send({ k: 'pick', faction: f });
    }
    this.renderLobbyCard();
  }

  private bindLobbyInputs(): void {
    const onChange = (ev: Event): void => {
      const el = ev.target as HTMLInputElement | HTMLSelectElement;
      if (el.matches('input[data-volume]')) {
        this.music.setVolume(Number(el.value) / 100);
        this.syncMusicButtons();
        return;
      }
      const key = el.dataset.mp;
      if (!key) return;
      const st = this.lobby.settings;
      const host = this.room?.role === 'host';
      switch (key) {
        case 'code':
          this.lobby.joinCode = normalizeCode(el.value);
          return;
        case 'local':
          this.lobby.local = (el as HTMLInputElement).checked;
          return;
        case 'faction':
          if (!FACTIONS[el.value as FactionId]) return;
          if (host) {
            st.hostFaction = el.value as FactionId;
            this.sendLobby();
          } else {
            st.guestFaction = el.value as FactionId;
            this.room?.send({ k: 'pick', faction: st.guestFaction });
          }
          break;
        case 'map':
          if (host) st.mapId = el.value;
          this.sendLobby();
          break;
        case 'overtime':
          if (host) st.overtime = el.value as typeof st.overtime;
          this.sendLobby();
          break;
        case 'side':
          if (host) st.hostSide = el.value === '1' ? 1 : 0;
          this.sendLobby();
          break;
        default:
          return;
      }
      if (ev.type === 'change') this.renderLobbyCard();
    };
    this.doc.addEventListener('change', onChange);
    this.doc.addEventListener('input', (ev) => {
      const el = ev.target as HTMLElement;
      if (el.matches('input[data-volume]') || (el as HTMLInputElement).dataset.mp === 'code') onChange(ev);
    });
    this.doc.addEventListener('keydown', (ev) => {
      const el = ev.target as HTMLElement;
      if (ev.key === 'Enter' && (el as HTMLInputElement).dataset?.mp === 'code') {
        ev.preventDefault();
        this.lobby.joinCode = normalizeCode((el as HTMLInputElement).value);
        this.joinRoom(this.lobby.joinCode);
      }
    });
  }

  private makeRoom(role: 'host' | 'guest', code: string): Room {
    const events = {
      status: (st: RoomStatus, detail?: string) => this.onRoomStatus(st, detail),
      message: (m: NetMsg) => this.onNet(m),
    };
    return this.lobby.local ? new LocalRoom(role, code, events) : new PeerRoom(role, code, events);
  }

  private hostRoom(fixedCode?: string): void {
    this.leaveRoom();
    const code = fixedCode ?? newRoomCode();
    this.setUrl(`?raum=${code}&h=1${this.lobby.local ? '&lokal=1' : ''}`);
    this.lobby = { ...this.lobby, role: 'host', status: 'connecting', detail: '', code, copied: false, ping: 0, settings: { ...this.lobby.settings, hostReady: false, guestFaction: null } };
    this.lobbyPickedSelf = false;
    this.lobby.link = `${location.origin}${location.pathname}?raum=${code}${this.lobby.local ? '&lokal=1' : ''}`;
    this.room = this.makeRoom('host', code);
    this.renderLobbyCard();
  }

  private joinRoom(raw: string): void {
    const code = normalizeCode(raw);
    if (!code) {
      this.lobby.detail = 'Bitte einen Raum-Code eingeben.';
      this.renderLobbyCard();
      return;
    }
    this.leaveRoom();
    this.setUrl(`?raum=${code}${this.lobby.local ? '&lokal=1' : ''}`);
    this.lobby = { ...this.lobby, role: 'guest', status: 'connecting', detail: '', code, link: '', copied: false, ping: 0 };
    // Ohne Vorgabe: Der Gast meldet seine Fraktion erst, wenn er ein Plakat gewählt hat.
    this.lobby.settings = { ...defaultLobbySettings(), guestFaction: null };
    this.lobbyPickedSelf = false;
    this.room = this.makeRoom('guest', code);
    this.renderLobbyCard();
  }

  /** Adresse der Seite anpassen – so findet ein Neuladen in denselben Raum zurück. */
  private setUrl(search: string): void {
    try {
      history.replaceState(null, '', `${location.pathname}${search}`);
    } catch {
      /* z. B. in einer Vorschau ohne eigene Adresse */
    }
  }

  private leaveRoom(): void {
    if (!this.room) return;
    this.setUrl('');
    this.room.send({ k: 'bye' });
    this.room.close();
    this.room = null;
    this.lobby = { ...this.lobby, role: null, status: 'idle', detail: '', code: '', link: '', ping: 0, copied: false };
    this.netRtt = 0;
    this.netRemoteRtt = 0;
  }

  private onRoomStatus(st: RoomStatus, detail?: string): void {
    this.lobby.status = st;
    this.lobby.detail = detail ?? '';
    if (st === 'connected') {
      this.room?.send({ k: 'hello', v: gameVersion(), match: this.activeMatchId() });
      const picked = this.lobby.settings.guestFaction;
      if (this.room?.role === 'guest' && picked) this.room.send({ k: 'pick', faction: picked });
    }
    if ((st === 'closed' || st === 'error') && this.activeMatchId()) {
      if (st === 'error' && this.reconnectSince) {
        this.reconnectSince = 0;
        this.endOnline('Verbindung verloren', detail || 'Die Verbindung zum Mitspieler ist abgebrochen.', null);
        return;
      }
      // Nicht gleich beenden: Der andere kann zurückkommen (Netz wieder da, Seite neu geladen).
      if (!this.reconnectSince) {
        this.reconnectSince = performance.now();
        this.hud.log(this.session.world.seconds, 'Verbindung unterbrochen – warte auf deinen Mitspieler. Lädt er die Seite mit dem Raum-Link neu, geht es an derselben Stelle weiter.', 'warn');
      }
      return;
    }
    this.renderLobbyCard();
  }

  private sendLobby(): void {
    if (this.room?.role === 'host') this.room.send({ k: 'lobby', lobby: this.lobby.settings });
  }

  private onNet(m: NetMsg): void {
    const now = performance.now();
    const ls = this.session.lockstep;
    switch (m.k) {
      case 'hello':
        if (m.v !== gameVersion()) {
          this.lobby.detail = 'Ihr habt unterschiedliche Spielversionen – bitte beide die Seite neu laden (Strg+F5).';
          this.lobby.status = 'error';
          this.room?.close();
          this.room = null;
          this.renderLobbyCard();
          return;
        }
        {
          const mine = this.activeMatchId();
          if (mine && m.match === mine && ls) {
            // Kurzer Abbruch, beide haben die Runde noch: verlorene Eingaben nachschicken lassen.
            this.room?.send({ k: 'resync', have: ls.have });
            this.reconnected();
            break;
          }
          if (mine && !m.match) {
            // Der andere hat neu geladen: ihm den Stand schicken.
            this.sendRejoin();
            this.reconnected();
            break;
          }
          if (!mine && m.match) {
            this.lobby.detail = 'Hole die laufende Runde …';
            this.renderLobbyCard();
            break;
          }
        }
        if (this.room?.role === 'host') this.sendLobby();
        break;
      case 'resync':
        if (ls) this.room?.send(ls.resendFrom(m.have));
        break;
      case 'fs':
        ls?.onMessage(m, now);
        this.advanceWithoutFrames(now);
        break;
      case 'rj':
        if (m.i === 0) this.rjParts = [];
        this.rjParts[m.i] = m.s;
        if (this.rjParts.filter((x) => x !== undefined).length === m.n) {
          const text = this.rjParts.join('');
          this.rjParts = [];
          this.adoptRejoin(JSON.parse(text) as RejoinPayload);
        }
        break;
      case 'lobby':
        if (this.room?.role === 'guest') {
          const mine = this.lobby.settings.guestFaction;
          this.lobby.settings = { ...m.lobby, guestFaction: this.lobbyPickedSelf ? mine : (mine ?? m.lobby.guestFaction) };
          this.renderLobbyCard();
        }
        break;
      case 'pick':
        if (this.room?.role === 'host' && (m.faction === null || FACTIONS[m.faction])) {
          this.lobby.settings.guestFaction = m.faction;
          this.sendLobby();
          this.renderLobbyCard();
        }
        break;
      case 'start':
        if (this.room?.role === 'guest') this.enterOnlineMatch(m.match);
        break;
      case 'prep':
        if (ls) this.session.receivePrep(m.cmds);
        break;
      case 'ping':
        if (ls) ls.onMessage(m, now);
        else this.room?.send({ k: 'pong', ts: m.ts });
        this.netRemoteRtt = m.rtt;
        break;
      case 'pong': {
        if (ls) {
          ls.onMessage(m, now);
          this.netRtt = ls.rtt;
        } else {
          const sample = Math.max(0, now - m.ts);
          this.netRtt = this.netRtt === 0 ? sample : this.netRtt * 0.7 + sample * 0.3;
        }
        this.lobby.ping = this.netRtt;
        const el = this.doc.getElementById('mp-ping');
        if (el) el.textContent = ` · Ping ${Math.round(this.netRtt)} ms`;
        break;
      }
      case 'f':
      case 'resume':
      case 'hash':
        ls?.onMessage(m, now);
        if (m.k !== 'hash') this.advanceWithoutFrames(now);
        break;
      case 'resign':
        if (ls && !this.session.world.result && !this.onlineEnded) this.endOnline('Sieg', 'Dein Gegner hat aufgegeben.', true);
        break;
      case 'lobbyReturn':
        if (ls && !this.session.world.result && !this.onlineEnded) this.endOnline('Sieg', 'Dein Gegner hat die Runde verlassen.', true);
        break;
      case 'bye':
        if (this.activeMatchId()) this.endOnline('Sieg', 'Dein Mitspieler hat den Raum verlassen.', true);
        else this.onRoomStatus('closed', 'Dein Mitspieler hat den Raum verlassen.');
        break;
      default:
        break;
    }
  }

  /** Konter-Tafel mit der Maus verschieben (an der Kopfzeile ziehen); die Stelle merkt sich der Browser. */
  private bindCounterBoardDrag(): void {
    const el = this.doc.getElementById('counter-board');
    const head = el?.querySelector<HTMLElement>('.cb-head');
    if (!el || !head) return;
    let start: { px: number; py: number; x: number; y: number } | null = null;
    const place = (x: number, y: number): void => {
      const frame = this.frameEl.getBoundingClientRect();
      const nx = Math.max(0, Math.min(frame.width - el.offsetWidth, x));
      const ny = Math.max(0, Math.min(frame.height - el.offsetHeight, y));
      el.style.left = `${nx}px`;
      el.style.top = `${ny}px`;
      el.style.right = 'auto';
      this.counterBoard.x = nx;
      this.counterBoard.y = ny;
    };
    head.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement).closest('button')) return;
      ev.preventDefault();
      start = { px: ev.clientX, py: ev.clientY, x: el.offsetLeft, y: el.offsetTop };
      head.setPointerCapture(ev.pointerId);
    });
    head.addEventListener('pointermove', (ev) => {
      if (start) place(start.x + ev.clientX - start.px, start.y + ev.clientY - start.py);
    });
    const end = (): void => {
      if (!start) return;
      start = null;
      this.saveCounterBoard();
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
    this.applyCounterBoardPos = (): void => {
      if (this.counterBoard.x !== undefined && this.counterBoard.y !== undefined) place(this.counterBoard.x, this.counterBoard.y);
    };
  }

  private applyCounterBoardPos: () => void = () => {};

  private saveCounterBoard(): void {
    try {
      localStorage.setItem('tc-counter-board', JSON.stringify(this.counterBoard));
    } catch {
      /* egal */
    }
  }

  /** Konter-Tafel: nur in eigenen Runden und Replays, neu gezeichnet nur bei Änderungen. */
  private updateCounterBoard(): void {
    const el = this.doc.getElementById('counter-board')!;
    const mode = this.session.mode;
    const overlay = !this.doc.getElementById('end-overlay')!.hidden || this.menuOpen;
    const show = this.counterBoard.on && mode !== 'demo' && !this.titleOpen && !overlay;
    (this.doc.getElementById('layer-counters') as HTMLElement).setAttribute('aria-pressed', String(this.counterBoard.on));
    const wasHidden = el.hidden;
    el.hidden = !show;
    if (!show) return;
    if (wasHidden) requestAnimationFrame(() => this.applyCounterBoardPos());
    const me = this.session.human;
    const mine = this.session.factions[me];
    const theirs = this.session.factions[otherPlayer(me)];
    const key = `${mine}|${theirs}|${this.counterBoard.flip}`;
    if (key === this.counterBoardKey) return;
    this.counterBoardKey = key;
    this.doc.getElementById('cb-flip')!.textContent = this.counterBoard.flip ? 'Gegner → du' : 'Du → Gegner';
    const myColor = PALETTE.player[me];
    const theirColor = PALETTE.player[otherPlayer(me)];
    this.doc.getElementById('cb-body')!.innerHTML = this.counterBoard.flip
      ? counterMatrix(theirs, mine, true, [theirColor, myColor])
      : counterMatrix(mine, theirs, true, [myColor, theirColor]);
  }

  /** Partie im Browser speichern (Befehle, Startwert, Lagebilder) – für später: Replays, Fehlersuche, KI-Training. */
  private recordMatch(winner: PlayerId | null, reason: string): void {
    const s = this.session;
    const world = s.world;
    if (s.mode !== 'play' || world.tick < 20 * world.tps) return; // ganz kurze Runden nicht
    const m = this.matchRecord(winner, reason);
    this.lastSaved = m;
    void saveMatch(m).then(() => this.syncSavedCount());
  }

  private matchRecord(winner: PlayerId | null, reason: string): SavedMatch {
    const s = this.session;
    const world = s.world;
    return {
      id: `${Date.now()}-${s.seed}`,
      date: new Date().toISOString(),
      version: gameVersion(),
      mode: s.lockstep ? 'multiplayer' : 'ki',
      mapId: s.mapId,
      seed: s.seed,
      factions: [s.factions[0], s.factions[1]],
      overtime: s.overtime,
      stations: s.stations,
      human: s.human,
      level: s.lockstep ? undefined : s.level,
      result: { winner, reason, seconds: Math.round(world.seconds) },
      log: [...world.log],
      hash: hashWorld(world),
      snapshots: [...this.snapshots, snapshotOf(world)],
      ...(s.lockstep?.desync ? { desync: s.lockstep.desync } : {}),
    };
  }

  /** Online-Abweichung: Diagnose sofort speichern (Browser) und zum Herunterladen anbieten. */
  private onDesync(now: number): void {
    const ls = this.session.lockstep!;
    const world = this.session.world;
    const m = this.matchRecord(null, 'abweichung');
    m.id = `${m.id}-abweichung`;
    this.desyncReport = m;
    this.desyncAtMs = now;
    void saveMatch(m).then(() => this.syncSavedCount());
    const where = ls.desync ? ls.desync.differ.map((k) => HASH_PART_NAMES[k]).join(', ') : 'unbekannt';
    this.hud.log(world.seconds, `Achtung: Die Spielstände beider Rechner weichen ab (seit ${clock((ls.desyncAt ?? 0) / world.tps)}, Bereich: ${where}). Die Diagnose-Datei ist gespeichert – bitte melden.`, 'bad');
  }

  /** Warten aufgeben: Raum verlassen, Runde als Abbruch beenden. */
  private stopWaiting(summary: string): void {
    this.reconnectSince = 0;
    this.leaveRoom();
    this.endOnline('Verbindung verloren', summary, null);
  }

  /** Bilanz in der Fußzeile des Titelbilds und Zahl der gespeicherten Partien auf dem Knopf unter Optionen. */
  private syncSavedCount(): void {
    void allMatches().then((all) => {
      const rec = this.doc.getElementById('tp-record');
      if (rec) {
        let wins = 0;
        let losses = 0;
        for (const m of all) {
          const w = m.result.winner;
          if (w === null || w === undefined) continue;
          if (w === m.human) wins++;
          else losses++;
        }
        const w = `${wins} ${wins === 1 ? 'Sieg' : 'Siege'}`;
        const l = `${losses} ${losses === 1 ? 'Niederlage' : 'Niederlagen'}`;
        // Kleine Zeile neben der Version: Siege grün mit ▲, Niederlagen rot mit ▼ (Form statt nur Farbe).
        rec.innerHTML = `<span class="title-rec-w">▲ ${w}</span><span class="title-rec-x">▼ ${l}</span>`;
        rec.setAttribute('aria-label', `Bilanz: ${w}, ${l}`);
        rec.hidden = wins + losses === 0;
      }
      this.menu?.sync({ saved: all.length });
      const b = this.doc.getElementById('btn-export-matches');
      if (!b) return;
      b.textContent = `Partien exportieren (${all.length})`;
      (b as HTMLButtonElement).disabled = all.length === 0;
    });
  }

  /** Kennung der laufenden Multiplayer-Runde (null = keine). */
  private activeMatchId(): string | null {
    const m = this.mpMatch;
    if (!m || !this.session.lockstep || this.onlineEnded || this.session.world.result) return null;
    return `${m.seed}:${m.mapId}`;
  }

  private reconnected(): void {
    if (!this.reconnectSince) return;
    this.reconnectSince = 0;
    this.hud.log(this.session.world.seconds, 'Wieder verbunden – es geht weiter.', 'good');
  }

  /** Den ganzen Stand an den neu geladenen Mitspieler schicken (in Stücken). */
  private sendRejoin(): void {
    if (!this.mpMatch || !this.session.lockstep) return;
    const text = JSON.stringify(this.session.rejoinPayload(this.mpMatch));
    const size = 12000;
    const n = Math.max(1, Math.ceil(text.length / size));
    for (let i = 0; i < n; i++) this.room?.send({ k: 'rj', i, n, s: text.slice(i * size, (i + 1) * size) });
  }

  /** Neu geladen: den Stand des anderen übernehmen und die Runde nachrechnen. */
  private adoptRejoin(p: RejoinPayload): void {
    const me = otherPlayer(p.holderSide);
    const host = me === p.match.hostSide;
    const ls = Lockstep.mirror(p.ls, me, host, (msg) => this.room?.send(msg), p.tick);
    ls.rtt = this.netRtt;
    ls.remoteRtt = this.netRemoteRtt;
    this.mpMatch = p.match;
    this.mp = { host };
    this.onlineEnded = false;
    this.desyncShown = false;
    this.stalledSince = 0;
    this.reconnectSince = 0;
    this.closeMenu();
    this.lobbyOpen = false;
    this.closeTitle();
    this.doc.body.classList.remove('start-mode');
    this.music.play('game');
    const m = p.match;
    this.session = new Session('play', m.mapId, m.seed, 'normal', m.factions, undefined, m.overtime, me, ls);
    this.resetView('play');
    this.hud.hideOverlays();
    this.hud.clearLog();
    this.session.restore(p);
    this.hud.log(0, `Zurück in der Runde auf ${this.session.world.map.def.name} (du spielst ${me === 0 ? 'links' : 'rechts'}).`, 'good');
    if (this.session.prepActive) {
      this.view.prep = true;
      this.view.swap = this.session.myPrepDone ? null : { terrain: 'forest' };
    }
  }

  private onCatchUpDone(): void {
    const world = this.session.world;
    // Die Ereignisse des Nachrechnens nicht alle in den Lagebericht schreiben.
    for (const ev of world.events) this.lastSeq = Math.max(this.lastSeq, ev.seq);
    this.acc = 0;
    this.renderer.invalidate();
    this.hud.log(world.seconds, this.session.catchUpMismatch ? 'Achtung: Nach dem Nachrechnen weicht der Spielstand ab – bitte melden.' : 'Runde aufgeholt – weiter geht’s.', this.session.catchUpMismatch ? 'bad' : 'good');
  }

  /** Host: Runde starten – beide bekommen dieselben Daten. */
  private startOnline(): void {
    const st = this.lobby.settings;
    if (this.loading || this.room?.role !== 'host' || this.room.status !== 'connected' || !st.guestFaction || !st.hostReady) return;
    const worst = Math.max(this.netRtt, this.netRemoteRtt);
    const match: OnlineMatch = {
      mapId: st.mapId === 'random' ? pick(PLAYABLE_MAPS).id : st.mapId,
      seed: randomSeed(),
      factions: st.hostSide === 0 ? [st.hostFaction, st.guestFaction] : [st.guestFaction, st.hostFaction],
      overtime: st.overtime,
      hostSide: st.hostSide,
      delay: Math.max(3, Math.min(15, Math.ceil(worst / 2 / 50) + 2)),
    };
    this.room.send({ k: 'start', match });
    this.enterOnlineMatch(match);
  }

  /** Mehrspieler-Partie mit Ladebildschirm: Die Vorbereitung läuft ohne Uhr, niemand verliert dadurch Zeit. */
  private enterOnlineMatch(m: OnlineMatch): void {
    void this.withLoading(m.mapId, m.factions[0], m.factions[1], () => this.startOnlineMatch(m));
  }

  private startOnlineMatch(m: OnlineMatch): void {
    const host = this.room?.role === 'host';
    const me: PlayerId = host ? m.hostSide : otherPlayer(m.hostSide);
    this.mpMatch = m;
    this.reconnectSince = 0;
    const ls = new Lockstep(me, host, (msg) => this.room?.send(msg), m.delay);
    ls.rtt = this.netRtt;
    ls.remoteRtt = this.netRemoteRtt;
    this.mp = { host };
    this.onlineEnded = false;
    this.desyncShown = false;
    this.stalledSince = 0;
    this.closeMenu();
    this.lobbyOpen = false;
    this.closeTitle();
    this.doc.body.classList.remove('start-mode');
    this.music.play('game');
    this.session = new Session('play', m.mapId, m.seed, 'normal', m.factions, undefined, m.overtime, me, ls);
    this.resetView('play');
    this.hud.hideOverlays();
    this.hud.clearLog();
    const where = me === 0 ? 'links' : 'rechts';
    this.hud.log(0, `Multiplayer auf ${this.session.world.map.def.name}, du spielst ${where} (${FACTIONS[m.factions[me]].name} gegen ${FACTIONS[m.factions[otherPlayer(me)]].name}). Vorbereitung: Forme bis zu ${this.session.world.players[me].prepLeft} Flächen in deiner Hälfte – dein Gegner sieht sie nicht. Enter = Bereit.`, 'info');
    this.view.prep = true;
    this.view.swap = { terrain: 'forest' };
  }

  private saveLastMatch(): void {
    const world = this.session.world;
    this.lastMatch = {
      mapId: this.session.mapId,
      seed: this.session.seed,
      level: this.session.level,
      factions: this.session.factions,
      overtime: this.session.overtime,
      stations: this.session.stations,
      human: this.session.human,
      log: [...world.log],
      hash: hashWorld(world),
      ticks: world.tick,
    };
  }

  /** Multiplayer-Runde außerhalb der Simulation beenden (Aufgabe, Abbruch). won: true/false/null = offen. */
  private endOnline(title: string, summary: string, won: boolean | null): void {
    this.onlineEnded = true;
    this.recordMatch(won === null ? null : won ? this.session.human : otherPlayer(this.session.human), won === null ? 'abbruch' : 'aufgabe');
    this.closeMenu();
    const world = this.session.world;
    const me = this.session.human;
    this.hud.showEnd({
      eyebrow: `Multiplayer · ${clock(world.seconds)} · ${world.map.def.name}`,
      title: won === null ? title : won ? 'Sieg' : 'Niederlage',
      summary,
      stats: [world.players[me].stats, world.players[otherPlayer(me)].stats],
      sideNames: ['Du', 'Gegner'],
      canReplay: false,
      replayNote: '',
      lobby: this.room?.status === 'connected',
    });
  }

  /** Nach der Runde: beide zurück in die Lobby (Verbindung bleibt). */
  private returnToLobby(): void {
    this.mp = null;
    this.onlineEnded = false;
    this.startDemo();
    this.openLobby(true);
  }

  /** Menü → Zurück zum Startbildschirm (im Multiplayer: aufgeben und Raum verlassen). */
  /** Runde gegen die KI abgebrochen: trotzdem speichern (als Aufgabe). */
  private saveAbandoned(): void {
    const s = this.session;
    if (s.mode === 'play' && !s.lockstep && !s.world.result && !s.prepActive && !this.localEnded) this.recordMatch(otherPlayer(s.human), 'aufgabe');
  }

  /** Pausemenü → Aufgeben (gegen die KI): Die Runde endet als Niederlage und zeigt die Auswertung. */
  private resignLocal(): void {
    const s = this.session;
    this.closeMenu();
    if (s.mode !== 'play' || s.lockstep || s.world.result || this.localEnded) return;
    this.saveAbandoned();
    this.localEnded = true;
    const world = s.world;
    const me = s.human;
    this.hud.showEnd({
      eyebrow: `Runde vorbei · ${clock(world.seconds)} · ${world.map.def.name}`,
      title: 'Niederlage',
      summary: 'Du hast die Runde aufgegeben.',
      stats: [world.players[me].stats, world.players[otherPlayer(me)].stats],
      sideNames: ['Du', 'KI'],
      canReplay: false,
      replayNote: '',
    });
  }

  private leaveToTitle(): void {
    this.saveAbandoned();
    if (this.session.lockstep && !this.session.world.result && !this.onlineEnded) this.room?.send({ k: 'resign' });
    this.leaveRoom();
    this.lobbyOpen = false;
    this.closeMenu();
    this.startDemo();
    this.showTitle();
  }

  // ------------------------------------------------------------------ Statuszeile

  private updateStatusLine(world: World): void {
    const h = this.view.hover;
    const human = this.view.human;
    if (!h) {
      this.hud.setStatus(
        this.session.mode === 'play'
          ? (this.hudC ? '' : 'Leertaste Pause · E N G V F Ansichts-Ebenen · Esc zurück')
          : this.session.mode === 'replay'
            ? 'Replay: Nebel aus, du siehst beide Seiten.'
            : 'Vorschau läuft – starte eine eigene Runde.',
      );
      return;
    }
    const i = world.grid.index(h.x, h.y);
    const planning = this.view.prep && human !== null && inOwnHalf(world, human, h.x); // Vorbereitung: eigene Hälfte ist bekannt
    if (this.view.fog && human !== null && !world.players[human].vision.explored[i] && !planning) {
      this.hud.setStatus(`(${h.x}, ${h.y}) Unerkundet – schick Einheiten hin, um zu sehen, was dort ist.`);
      return;
    }
    if (this.pointer) {
      const p = this.renderer.pointAt(this.pointer.x, this.pointer.y, world);
      const unit = world.entities.find(
        (e) =>
          e.alive && e.kind === 'unit' && dist(p, e.pos) <= e.radius + 0.25 &&
          (!this.view.fog || human === null || world.isVisibleTo(human, e)),
      );
      if (unit) {
        const who = human === null ? (unit.owner === 0 ? 'links' : 'rechts') : unit.owner === human ? 'deine' : 'Gegner';
        const m = unit.mover!;
        const squad = unit.models > 1 ? ` · ${aliveModels(unit)}/${unit.models} Modelle` : '';
        const w = unit.weapon?.def;
        const save = unit.save >= 7 ? 'keine' : `${unit.save}+`;
        const profile = w
          ? ` · Waffe: ${w.shots}× Schaden ${Math.round(w.damage * 10) / 10}, Treffen ${w.skill}+, Stärke ${w.strength}, Durchschlag ${w.ap}`
          : '';
        const enemyFaction = world.players[otherPlayer(unit.owner)].faction.id;
        // Technoclan: Bausteine und Elite (Netz; der Verbund ist seit v2 aus dem Spiel)
        const net = unit.net
          ? (unit.elite ? ` · ELITE ${unit.tech?.eliteFx?.kind === 'hybrid' ? `Hybrid (${PROTOCOLS[unit.tech.eliteFx.dominant].name})` : 'reinrassig'} (${unit.net.protocols.map((p) => PROTOCOLS[p].name).join(', ')})` : unit.net.protocols.length > 1 ? ` · Bausteine: ${unit.net.protocols.slice(1).map((p) => PROTOCOLS[p].name).join(', ')} (${unit.net.protocols.length}/${world.rules.network.eliteAt} bis Elite)` : unit.net.id !== 0 ? ' · im Netz' : '')
          : '';
        const mudN = unit.mud ? Math.round(unit.mud.n) : 0;
        const mud = mudN > 0 ? ` · Verschlammung ${mudN} – ${mudN * world.rules.mudStacks.dps}/s` : '';
        this.hud.setStatus(
          `${unit.name} (${who}) · ${Math.ceil(unit.hp)}/${unit.maxHp}${squad}${mud}${net} · ${weaponRoleOf(unit.defId as UnitId).label} · Panzerung ${ARMOR_LABEL[unit.armor as 'infantry' | 'light' | 'heavy'] ?? unit.armor} · ${counterLine(unit.defId as UnitId, enemyFaction)} · Widerstand ${unit.toughness}, Rüstung ${save}${profile} · ${ROUTE_NAMES[m.route]} · ${MOVE_PROFILES[m.profile].name}`,
        );
        return;
      }
    }
    const site = world.map.sites.findIndex((st) => (st.pos.x - h.x - 0.5) ** 2 + (st.pos.y - h.y - 0.5) ** 2 <= world.rules.sites.radius ** 2);
    if (site >= 0) {
      const def = world.map.sites[site]!;
      const st = world.siteStates[site]!;
      const owner = st.owner === null ? 'neutral' : human === null ? (st.owner === 0 ? 'links' : 'rechts') : st.owner === human ? 'deins' : 'gegnerisch';
      this.hud.setStatus(`${SITE_NAMES[def.kind]} (${ROUTE_NAMES[def.route]}, ${owner}${st.fortified ? ', befestigt' : ''}, ${siteActiveText(world, site)}): ${STATIONS[def.kind].text}. Nur für den Besitzer; ruht bei Gegnern unter ${world.rules.sites.contestRadius} Kacheln. Einnehmen: allein im Kreis – neutralisieren, dann ${world.rules.sites.captureSeconds} s.`);
      return;
    }
    const terrain = world.grid.terrainAt(h.x, h.y);
    const speeds = MOVE_PROFILE_IDS.map((id) => {
      const v = MOVE_PROFILES[id].speed[terrain.id];
      return `${MOVE_PROFILES[id].name} ${v > 0 ? percent(v) : '–'}`;
    }).join(' · ');
    const ctl = controllerAt(world, i);
    const owner = world.contested[i] ? 'umkämpft' : ctl === null ? 'neutral' : human === null ? (ctl === 0 ? 'links' : 'rechts') : ctl === human ? 'deins' : 'gegnerisch';
    const zone = world.map.buildZone[i];
    const zoneText = zone === BUILD_ZONE.base ? ' · Bauzone Basis' : zone === BUILD_ZONE.front ? ' · Bauzone Vorfeld' : '';
    this.hud.setStatus(`(${h.x}, ${h.y}) ${terrain.name}: ${terrain.hint} Tempo: ${speeds} · Gebiet: ${owner}${zoneText}`);
  }
}

function band(world: World, y: number): Route {
  const h = world.map.height;
  return y < h / 3 ? 'top' : y < (2 * h) / 3 ? 'mid' : 'bottom';
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

function randomSeed(): number {
  return 1 + Math.floor(Math.random() * 999_999);
}

