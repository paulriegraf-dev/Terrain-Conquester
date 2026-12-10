/**
 * Bilder des Hauptmenüs (10.12., PixelLab): Titelbild „Felsenpass“ (400×224), Truppen der Gefechte (Streifen: Stand,
 * 4× Laufen, 4× Schießen; dazu die kleine Frontansicht), die drei Stoffbanner der Fraktionswahl und das Konsolen-Banner.
 * Austausch = Datei ersetzen (gleicher Name, gleiche Größe).
 */
import m_banner_myr from '../../../assets/ui/menu/banner_myr.png';
import m_banner_tc from '../../../assets/ui/menu/banner_tc.png';
import m_banner_tf from '../../../assets/ui/menu/banner_tf.png';
import m_console_banner from '../../../assets/ui/menu/console_banner.png';
import m_title_felsenpass from '../../../assets/ui/menu/title_felsenpass.png';
import m_troop_myr from '../../../assets/ui/menu/troop_myr.png';
import m_troop_myr_front from '../../../assets/ui/menu/troop_myr_front.png';
import m_troop_tc from '../../../assets/ui/menu/troop_tc.png';
import m_troop_tc_front from '../../../assets/ui/menu/troop_tc_front.png';
import m_troop_tf from '../../../assets/ui/menu/troop_tf.png';
import m_troop_tf_front from '../../../assets/ui/menu/troop_tf_front.png';

export const MENU_IMG: Readonly<Record<string, string>> = {
  banner_myr: m_banner_myr,
  banner_tc: m_banner_tc,
  banner_tf: m_banner_tf,
  console: m_console_banner,
  title: m_title_felsenpass,
  troop_myr: m_troop_myr,
  troop_myr_front: m_troop_myr_front,
  troop_tc: m_troop_tc,
  troop_tc_front: m_troop_tc_front,
  troop_tf: m_troop_tf,
  troop_tf_front: m_troop_tf_front,
};
