import { fitStage } from './stage';

/**
 * Pausemenü (Menü-Umbau Phase E): schmales Holo-Panel mittig über dem abgedunkelten Spielfeld. Ersetzt die alte
 * Startkarte, die bis dahin auch als Pausemenü diente. Einträge sind Textzeilen mit Pfeil-Marker bei Hover und Fokus.
 * Aufgeben, Hauptmenü und Neustart fragen im Panel kurz nach. Die Klasse zeichnet nur; was ein Eintrag tut, macht
 * game.ts über `data-action` (derselbe Klick-Verteiler wie überall).
 */
export interface PauseContext {
  /** Mehrspieler-Runde: Das Menü hält das Spiel nicht an. */
  online: boolean;
  host: boolean;
  /** Mehrspieler: Der Host hat für beide pausiert. */
  sharedPause: boolean;
  /** Replay, Tutorial oder Test-Box: kein Aufgeben, kein Neustart mit Einstellungen. */
  kind: 'ki' | 'tutorial' | 'sandbox' | 'replay' | 'online';
  musicOn: boolean;
  volume: number;
}

type Page = 'main' | 'options' | 'resign' | 'title' | 'restart' | 'setup';

const CONFIRM: Record<Exclude<Page, 'main' | 'options'>, { q: string; yes: string; action: string }> = {
  resign: { q: 'Die Runde aufgeben? Sie zählt als Niederlage.', yes: 'Ja, aufgeben', action: 'pm-resign' },
  title: { q: 'Zum Hauptmenü? Die laufende Runde endet.', yes: 'Ja, zum Hauptmenü', action: 'to-title' },
  restart: { q: 'Neu starten? Dieselbe Karte, dieselben Fraktionen, von vorn.', yes: 'Ja, neu starten', action: 'pm-restart' },
  setup: { q: 'Zur Fraktionswahl? Die laufende Runde endet, deine Einstellungen sind vorbelegt.', yes: 'Ja, zur Fraktionswahl', action: 'pm-setup' },
};

export class PauseMenu {
  private readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private page: Page = 'main';
  private ctx: PauseContext | null = null;

  constructor(private readonly doc: Document) {
    this.root = doc.getElementById('pause-menu')!;
    this.panel = doc.getElementById('pm-panel')!;
    this.panel.addEventListener('click', (ev) => {
      const page = (ev.target as HTMLElement).closest<HTMLElement>('[data-pm-page]')?.dataset.pmPage as Page | undefined;
      if (page) this.show(page);
    });
    const fit = (): void => {
      const win = doc.defaultView!;
      this.root.style.setProperty('--pm-s', String(fitStage(win.innerWidth, win.innerHeight, win.devicePixelRatio || 1).scale));
    };
    doc.defaultView!.addEventListener('resize', fit);
    fit();
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  get element(): HTMLElement {
    return this.panel;
  }

  open(ctx: PauseContext): void {
    this.ctx = ctx;
    this.root.hidden = false;
    this.show('main');
  }

  close(): void {
    this.root.hidden = true;
  }

  /** Stand geändert (Pause des Hosts, Musik): neu zeichnen, Seite und Fokus bleiben. */
  update(ctx: PauseContext): void {
    const same = this.ctx && this.ctx.sharedPause === ctx.sharedPause && this.ctx.musicOn === ctx.musicOn && this.ctx.host === ctx.host;
    this.ctx = ctx;
    if (this.isOpen && !same) this.show(this.page, true);
  }

  /** Esc: von einer Unterseite zurück zur Liste (true), auf der Liste nichts (false = Menü schließen). */
  back(): boolean {
    if (this.page === 'main') return false;
    this.show('main');
    return true;
  }

  /** ↑/↓ wandern mit Umlauf, Tab bleibt im Panel. true = verbraucht. */
  key(key: string, shift: boolean): boolean {
    const dir = key === 'arrowdown' || (key === 'tab' && !shift) ? 1 : key === 'arrowup' || key === 'tab' ? -1 : 0;
    if (!dir) return false;
    const list = [...this.panel.querySelectorAll<HTMLElement>('button:not(:disabled), input')];
    const i = list.indexOf(this.doc.activeElement as HTMLElement);
    list[i < 0 ? 0 : (i + dir + list.length) % list.length]?.focus();
    return true;
  }

  private show(page: Page, keepFocus = false): void {
    const c = this.ctx!;
    const prev = this.page;
    this.page = page;
    const focusKey = keepFocus ? (this.doc.activeElement as HTMLElement | null)?.dataset?.pmKey : undefined;
    const item = (key: string, label: string, attr: string, kbd = '', cls = ''): string =>
      `<button type="button" class="pm-item ${cls}" data-pm-key="${key}" ${attr}><span>${label}</span>${kbd ? `<kbd>${kbd}</kbd>` : ''}</button>`;
    let html: string;
    if (page === 'main') {
      const title = c.online && !c.sharedPause ? 'Menü' : 'Pause';
      const note = c.online
        ? c.sharedPause
          ? c.host ? 'Du hast für beide pausiert.' : 'Der Host hat pausiert. Nur er kann fortsetzen.'
          : c.host ? 'Das Spiel läuft weiter.' : 'Das Spiel läuft weiter. Pausieren kann nur der Host.'
        : '';
      const pause = c.online && c.host ? item('pause', c.sharedPause ? 'Pause aufheben' : 'Für beide pausieren', 'data-action="pm-mp-pause"', 'Leertaste') : '';
      const playing = c.kind === 'ki' || c.kind === 'online';
      html = `<h2 class="pm-title" id="pm-title">${title}</h2>${note ? `<p class="pm-note">${note}</p>` : ''}<div class="pm-list">
        ${item('resume', 'Weiter', 'data-action="resume"', 'Esc')}${pause}
        ${c.kind === 'replay' ? '' : item('save', 'Partie als Datei sichern', 'data-action="pm-save" title="Lädt die Partie als Datei herunter: Startwert, alle Befehle und Lagebilder zum Nachrechnen. Kein Spielstand zum Weiterspielen."')}
        ${item('options', 'Optionen', 'data-pm-page="options"')}
        ${item('codex', 'Übersicht', 'data-action="codex"', 'F1')}
        <hr class="pm-rule">
        ${playing ? item('resign', 'Aufgeben', 'data-pm-page="resign"', '', 'pm-warn') : ''}
        ${item('title', 'Zum Hauptmenü', 'data-pm-page="title"', '', 'pm-warn')}</div>`;
    } else if (page === 'options') {
      html = `<h2 class="pm-title" id="pm-title">Optionen</h2><div class="pm-list">
        ${item('music', c.musicOn ? '♪ Musik an' : '♪ Musik aus', `data-action="music-toggle" aria-pressed="${c.musicOn}"`)}
        <label class="pm-vol" title="Lautstärke der Musik (nur bei dir)"><span>Lautstärke</span><input type="range" min="0" max="100" step="5" data-volume data-pm-key="vol" value="${Math.round(c.volume * 100)}" aria-label="Lautstärke der Musik"></label>
        ${c.kind === 'ki' ? `<hr class="pm-rule">${item('restart', 'Neu starten', 'data-pm-page="restart"')}${item('setup', 'Andere Einstellungen …', 'data-pm-page="setup"')}` : ''}
        <hr class="pm-rule">
        ${item('back', 'Zurück', 'data-pm-page="main"', 'Esc')}</div>`;
    } else {
      const q = c.online && page === 'title' ? 'Zum Hauptmenü? Du gibst die Runde auf und verlässt den Raum.' : c.online && page === 'resign' ? 'Die Runde aufgeben? Dein Mitspieler gewinnt.' : CONFIRM[page].q;
      const action = c.online && page === 'resign' ? 'mp-resign' : CONFIRM[page].action;
      html = `<h2 class="pm-title" id="pm-title">Sicher?</h2><p class="pm-ask">${q}</p><div class="pm-list">
        ${item('yes', CONFIRM[page].yes, `data-action="${action}"`, '', 'pm-warn')}
        ${item('no', 'Zurück', 'data-pm-page="main"', 'Esc')}</div>`;
    }
    this.panel.innerHTML = html;
    this.panel.dataset.page = page;
    // Fokus: beim Neuzeichnen derselbe Eintrag; zurück auf der Liste der Eintrag, von dem man kam; sonst der erste
    // (auf Rückfragen der sichere: „Zurück“).
    const want = focusKey ?? (page === 'main' && prev !== 'main' ? (prev === 'options' ? 'options' : prev) : page === 'main' || page === 'options' ? '' : 'no');
    (this.panel.querySelector<HTMLElement>(`[data-pm-key="${want}"]`) ?? this.panel.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }
}
