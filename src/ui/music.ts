import ingameTrack from '../../assets/music/ingame.mp3';
// 25.10. abends: eigenes Orchesterstück fürs Startmenü (d-Moll, Streicher, Horn, Chor, Harfe, Pauken; erzeugt).
import menuTrack from '../../assets/music/leitstelle.mp3';
// Zweites Stück (Wunsch des Nutzers, Orientierung: eisige Fantasy-Menümusik): Wind, tiefer Chor, Tremolo, Glocken.
import frostTrack from '../../assets/music/frostwacht.mp3';
import uiKlick from '../../assets/sfx/ui_klick.mp3';
import uiEroberung from '../../assets/sfx/ui_eroberung.mp3';
import uiVerlegen from '../../assets/sfx/verlegen.mp3';

/** Startmusik zur Wahl (Optionen). */
export const MENU_TRACKS = [
  { id: 'leitstelle', name: 'Leitstelle', url: menuTrack },
  { id: 'frostwacht', name: 'Frostwacht', url: frostTrack },
] as const;
/**
 * Kampfmusik: ein festes Stück, kein Wechsel (Nutzer 02.01.) – wieder das ursprüngliche (Nutzer 02.01. abends: Das ruhige
 * Ersatzstück war zu beiläufig, eher Menümusik). Gemessen lag es auch dort: wenige Anschläge, dunkel, kein Schlagwerk.
 * Maßstab für jedes neue Stück ist dieses hier: helle Chiptune-Stimmen, gut drei Anschläge je Sekunde, leichtes Schlagwerk.
 */
const GAME_TRACK: string = ingameTrack;
/** Abgleich: die Startmusik ist lauter gemischt als die Kampfmusik – hier gesenkt, damit beide ähnlich leise untermalen. */
const GAIN: Record<string, number> = { [menuTrack]: 0.3, [frostTrack]: 0.4 };
/** Bedien-Ton: nur der leise Klick. Weitere Töne (Fenster, Haltung, Fanfare …) sind auf Wunsch wieder raus (02.01.). */
const UI = {
  klick: [uiKlick, 0.22],
  /** Nur der Menüpunkt „Eroberung“ (Nutzer 02.01.). */
  eroberung: [uiEroberung, 0.26],
  /** Notfallverlegung: gedämpftes Grollen, dumpfe Landung. */
  verlegen: [uiVerlegen, 0.4],
} as const;
export type UiSound = keyof typeof UI;
const KEY_MENU = 'tc-menu-track';

/**
 * Musik: eine Spur fürs Spiel (eingebettet) und eine fürs Startmenü.
 *
 * Die Startmenü-Musik wählt man in den Optionen aus MENU_TRACKS (eine eigene Datei ist nicht mehr vorgesehen).
 *
 * Browser spielen Ton erst nach der ersten Eingabe ab – deshalb startet die Musik beim ersten Klick.
 */
export type Track = 'menu' | 'game';

const KEY_ENABLED = 'tc-music-enabled';
const KEY_VOLUME = 'tc-music-volume';

export class Music {
  private readonly audio: HTMLAudioElement;
  private current: Track | null = null;
  private unlocked = false;
  enabled = true;
  /** Gewählte Startmusik: eine aus MENU_TRACKS. */
  menuChoice = 'leitstelle';
  private readonly uiLast: Partial<Record<UiSound, number>> = {};
  /** Lautstärke 0–1 (Regler; gilt nur auf diesem Rechner – im Multiplayer hat jeder seine eigene). */
  volume = 0.7;

  constructor(doc: Document) {
    this.audio = new Audio();
    this.audio.loop = true;
    const unlock = (): void => this.unlock();
    doc.addEventListener('pointerdown', unlock, { once: false });
    doc.addEventListener('keydown', unlock, { once: false });
  }

  /** Erste Eingabe des Spielers: ab jetzt darf der Browser Ton abspielen. Auch vom Bauplan-Menü aus (eigener Rahmen). */
  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    this.apply();
  }

  play(track: Track): void {
    if (this.current === track) return;
    this.current = track;
    this.apply();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    try {
      localStorage.setItem(KEY_ENABLED, on ? '1' : '0');
    } catch {
      /* egal */
    }
    this.apply();
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    try {
      localStorage.setItem(KEY_VOLUME, String(this.volume));
    } catch {
      /* egal */
    }
    this.apply();
  }

  /** Name der laufenden Startmusik. */
  get menuTrackName(): string {
    return (MENU_TRACKS.find((t) => t.id === this.menuChoice) ?? MENU_TRACKS[0]).name;
  }

  /** Nächste Startmusik. */
  cycleMenuTrack(): void {
    const ids: string[] = MENU_TRACKS.map((t) => t.id);
    const i = ids.indexOf(this.menuChoice);
    this.menuChoice = ids[(i + 1) % ids.length]!;
    try {
      localStorage.setItem(KEY_MENU, this.menuChoice);
    } catch {
      /* egal */
    }
    if (this.current === 'menu') this.reload();
  }

  /** Klick auf Knöpfe (Menü und Befehle). */
  click(): void {
    this.ui('klick');
  }

  /** Bedien-Ton abspielen. Folgt Musik an/aus und Lautstärke; derselbe Ton höchstens alle 60 ms. */
  ui(name: UiSound): void {
    if (!this.enabled || this.volume <= 0) return;
    const now = performance.now();
    if (now - (this.uiLast[name] ?? -1e9) < 60) return;
    this.uiLast[name] = now;
    try {
      const [url, gain] = UI[name];
      const a = new Audio(url);
      a.volume = Math.max(0, Math.min(1, gain * this.volume));
      void a.play().catch(() => undefined);
    } catch {
      /* kein Ton */
    }
  }

  private srcFor(track: Track): string {
    if (track === 'menu') {
      return (MENU_TRACKS.find((t) => t.id === this.menuChoice) ?? MENU_TRACKS[0]).url;
    }
    return GAME_TRACK;
  }

  private reload(): void {
    this.audio.dataset.src = '';
    this.apply();
  }

  private apply(): void {
    if (!this.enabled || !this.current) {
      this.audio.pause();
      return;
    }
    const src = this.srcFor(this.current);
    const base = 0.64;
    this.audio.volume = Math.max(0, Math.min(1, base * this.volume * (GAIN[src] ?? 1)));
    if (this.audio.dataset.src !== src) {
      this.audio.dataset.src = src;
      this.audio.src = src;
    }
    if (!this.unlocked) return;
    void this.audio.play().catch(() => {
      /* Autoplay blockiert – beim nächsten Klick */
      this.unlocked = false;
    });
  }
}
