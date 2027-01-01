import ingameTrack from '../../assets/music/ingame.mp3';
// 25.10. abends: eigenes Orchesterstück fürs Startmenü (d-Moll, Streicher, Horn, Chor, Harfe, Pauken; erzeugt).
import menuTrack from '../../assets/music/leitstelle.mp3';
// Zweites Stück (Wunsch des Nutzers, Orientierung: eisige Fantasy-Menümusik): Wind, tiefer Chor, Tremolo, Glocken.
import frostTrack from '../../assets/music/frostwacht.mp3';
import kampfAufmarsch from '../../assets/music/kampf_aufmarsch.mp3';
import kampfGefecht from '../../assets/music/kampf_gefecht.mp3';
import kampfEntscheidung from '../../assets/music/kampf_entscheidung.mp3';
import uiKlick from '../../assets/sfx/ui_klick.mp3';
import uiReiter from '../../assets/sfx/ui_reiter.mp3';
import uiAuswahl from '../../assets/sfx/ui_auswahl.mp3';
import uiAuf from '../../assets/sfx/ui_auf.mp3';
import uiZu from '../../assets/sfx/ui_zu.mp3';
import uiOk from '../../assets/sfx/ui_ok.mp3';
import uiFehler from '../../assets/sfx/ui_fehler.mp3';
import uiBauen from '../../assets/sfx/ui_bauen.mp3';
import uiForschung from '../../assets/sfx/ui_forschung.mp3';
import uiSchlussstein from '../../assets/sfx/ui_schlussstein.mp3';
import uiStart from '../../assets/sfx/ui_start.mp3';
import uiBefehl from '../../assets/sfx/ui_befehl.mp3';

/** Startmusik zur Wahl (Optionen). */
export const MENU_TRACKS = [
  { id: 'leitstelle', name: 'Leitstelle', url: menuTrack },
  { id: 'frostwacht', name: 'Frostwacht', url: frostTrack },
] as const;
/**
 * Kampfmusik (01.01.): vier Stücke im Wechsel – das bisherige und drei eigene Varianten im selben 8-Bit-Stil (PixelLab).
 * Ist eines zu Ende, folgt ein anderes. Alle vier sind auf dieselbe Lautheit gebracht (rund −20 LUFS).
 */
const GAME_TRACKS: readonly string[] = [ingameTrack, kampfAufmarsch, kampfGefecht, kampfEntscheidung];
/** Abgleich: die Startmusik ist lauter gemischt als die Kampfmusik – hier auf rund −18 LUFS gesenkt. */
const GAIN: Record<string, number> = { [menuTrack]: 0.53, [frostTrack]: 0.72 };
/** Bedien-Töne (PixelLab, 8-Bit): Name → Datei und Pegel. */
const UI = {
  klick: [uiKlick, 0.5], reiter: [uiReiter, 0.45], auswahl: [uiAuswahl, 0.4], auf: [uiAuf, 0.5], zu: [uiZu, 0.45], ok: [uiOk, 0.5],
  fehler: [uiFehler, 0.5], bauen: [uiBauen, 0.6], forschung: [uiForschung, 0.55], schlussstein: [uiSchlussstein, 0.65], start: [uiStart, 0.6], befehl: [uiBefehl, 0.45],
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
  private gameIdx = 0;
  private readonly uiLast: Partial<Record<UiSound, number>> = {};
  /** Lautstärke 0–1 (Regler; gilt nur auf diesem Rechner – im Multiplayer hat jeder seine eigene). */
  volume = 0.7;

  constructor(doc: Document) {
    this.audio = new Audio();
    this.audio.loop = true;
    // Kampfmusik: ist ein Stück zu Ende, folgt ein anderes.
    this.audio.addEventListener('ended', () => {
      if (this.current !== 'game') return;
      let next = this.gameIdx;
      while (next === this.gameIdx) next = Math.floor(Math.random() * GAME_TRACKS.length);
      this.gameIdx = next;
      this.apply();
    });
    try {
      this.enabled = localStorage.getItem(KEY_ENABLED) !== '0';
      const v = Number(localStorage.getItem(KEY_VOLUME));
      if (localStorage.getItem(KEY_VOLUME) !== null && Number.isFinite(v)) this.volume = Math.max(0, Math.min(1, v));
      const saved = localStorage.getItem(KEY_MENU);
      // Früher gab es eine eigene Datei ('custom') – die fällt jetzt auf Leitstelle zurück.
      if (saved && MENU_TRACKS.some((t) => t.id === saved)) this.menuChoice = saved;
    } catch {
      /* ohne Speicher: Musik an */
    }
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
    // Jede Partie beginnt mit einem anderen Stück.
    if (track === 'game') this.gameIdx = Math.floor(Math.random() * GAME_TRACKS.length);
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
    return GAME_TRACKS[this.gameIdx] ?? ingameTrack;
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
    this.audio.loop = this.current !== 'game';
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
