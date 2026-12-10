/**
 * Bilder der Übersicht (Lexikon, 10.12.): Bodenbilder aus den Spiel-Atlanten (terr_ 128×64, tt_ 32×32), PixelLab-Symbole
 * (Waffenarten w32_/w16_, Grundlagen g32_, Ausbau-Arten u32_/u16_), kleine Symbole und die Wappen der Fraktionsreiter,
 * dazu die Rahmen aus assets/ui. Austausch = Datei ersetzen (gleicher Name, gleiche Größe). Erzeugt aus assets/ui/lexikon.
 */
import a_emb_myr from '../../../assets/ui/lexikon/emb_myr.png';
import a_emb_tc from '../../../assets/ui/lexikon/emb_tc.png';
import a_emb_tf from '../../../assets/ui/lexikon/emb_tf.png';
import a_g32_aufklaerung from '../../../assets/ui/lexikon/g32_aufklaerung.png';
import a_g32_energie from '../../../assets/ui/lexikon/g32_energie.png';
import a_g32_fabrik from '../../../assets/ui/lexikon/g32_fabrik.png';
import a_g32_forschung from '../../../assets/ui/lexikon/g32_forschung.png';
import a_g32_gelaende from '../../../assets/ui/lexikon/g32_gelaende.png';
import a_g32_haltung from '../../../assets/ui/lexikon/g32_haltung.png';
import a_g32_held from '../../../assets/ui/lexikon/g32_held.png';
import a_g32_markt from '../../../assets/ui/lexikon/g32_markt.png';
import a_g32_phasen from '../../../assets/ui/lexikon/g32_phasen.png';
import a_g32_schluss from '../../../assets/ui/lexikon/g32_schluss.png';
import a_g32_ziel from '../../../assets/ui/lexikon/g32_ziel.png';
import a_ico_bolt from '../../../assets/ui/lexikon/ico_bolt.png';
import a_ico_fab from '../../../assets/ui/lexikon/ico_fab.png';
import a_ico_key from '../../../assets/ui/lexikon/ico_key.png';
import a_ico_spec from '../../../assets/ui/lexikon/ico_spec.png';
import a_proj from '../../../assets/ui/lexikon/proj.png';
import a_terr_forest from '../../../assets/ui/lexikon/terr_forest.png';
import a_terr_gorge from '../../../assets/ui/lexikon/terr_gorge.png';
import a_terr_meadow from '../../../assets/ui/lexikon/terr_meadow.png';
import a_terr_mountain from '../../../assets/ui/lexikon/terr_mountain.png';
import a_terr_mud from '../../../assets/ui/lexikon/terr_mud.png';
import a_terr_rubble from '../../../assets/ui/lexikon/terr_rubble.png';
import a_terr_snow from '../../../assets/ui/lexikon/terr_snow.png';
import a_terr_wall from '../../../assets/ui/lexikon/terr_wall.png';
import a_terr_waste from '../../../assets/ui/lexikon/terr_waste.png';
import a_tt_forest from '../../../assets/ui/lexikon/tt_forest.png';
import a_tt_gorge from '../../../assets/ui/lexikon/tt_gorge.png';
import a_tt_meadow from '../../../assets/ui/lexikon/tt_meadow.png';
import a_tt_mountain from '../../../assets/ui/lexikon/tt_mountain.png';
import a_tt_mud from '../../../assets/ui/lexikon/tt_mud.png';
import a_tt_rubble from '../../../assets/ui/lexikon/tt_rubble.png';
import a_tt_snow from '../../../assets/ui/lexikon/tt_snow.png';
import a_tt_wall from '../../../assets/ui/lexikon/tt_wall.png';
import a_tt_waste from '../../../assets/ui/lexikon/tt_waste.png';
import a_u16_kampf from '../../../assets/ui/lexikon/u16_kampf.png';
import a_u16_ks from '../../../assets/ui/lexikon/u16_ks.png';
import a_u16_spez from '../../../assets/ui/lexikon/u16_spez.png';
import a_u16_verh from '../../../assets/ui/lexikon/u16_verh.png';
import a_u32_kampf from '../../../assets/ui/lexikon/u32_kampf.png';
import a_u32_ks from '../../../assets/ui/lexikon/u32_ks.png';
import a_u32_spez from '../../../assets/ui/lexikon/u32_spez.png';
import a_u32_verh from '../../../assets/ui/lexikon/u32_verh.png';
import a_w16_belagerung from '../../../assets/ui/lexikon/w16_belagerung.png';
import a_w16_durchschlag from '../../../assets/ui/lexikon/w16_durchschlag.png';
import a_w16_gewehr from '../../../assets/ui/lexikon/w16_gewehr.png';
import a_w16_kanone from '../../../assets/ui/lexikon/w16_kanone.png';
import a_w16_splitter from '../../../assets/ui/lexikon/w16_splitter.png';
import a_w16_sprengkopf from '../../../assets/ui/lexikon/w16_sprengkopf.png';
import a_w16_zersetzung from '../../../assets/ui/lexikon/w16_zersetzung.png';
import a_w32_belagerung from '../../../assets/ui/lexikon/w32_belagerung.png';
import a_w32_durchschlag from '../../../assets/ui/lexikon/w32_durchschlag.png';
import a_w32_gewehr from '../../../assets/ui/lexikon/w32_gewehr.png';
import a_w32_kanone from '../../../assets/ui/lexikon/w32_kanone.png';
import a_w32_splitter from '../../../assets/ui/lexikon/w32_splitter.png';
import a_w32_sprengkopf from '../../../assets/ui/lexikon/w32_sprengkopf.png';
import a_w32_zersetzung from '../../../assets/ui/lexikon/w32_zersetzung.png';
import ui_plate from '../../../assets/ui/plate_steel.png';
import ui_board from '../../../assets/ui/frame_board.png';
import ui_thin from '../../../assets/ui/frame_thin.png';
import ui_plaque from '../../../assets/ui/plaque.png';

/** Schlüssel wie im Prototyp (AS[key]). */
export const LEX_ASSETS: Readonly<Record<string, string>> = {
  g32_aufklaerung: a_g32_aufklaerung,
  g32_energie: a_g32_energie,
  g32_fabrik: a_g32_fabrik,
  g32_forschung: a_g32_forschung,
  g32_gelaende: a_g32_gelaende,
  g32_haltung: a_g32_haltung,
  g32_held: a_g32_held,
  g32_markt: a_g32_markt,
  g32_phasen: a_g32_phasen,
  g32_schluss: a_g32_schluss,
  g32_ziel: a_g32_ziel,
  bolt: a_ico_bolt,
  fab: a_ico_fab,
  key: a_ico_key,
  spec: a_ico_spec,
  proj: a_proj,
  terr_forest: a_terr_forest,
  terr_gorge: a_terr_gorge,
  terr_meadow: a_terr_meadow,
  terr_mountain: a_terr_mountain,
  terr_mud: a_terr_mud,
  terr_rubble: a_terr_rubble,
  terr_snow: a_terr_snow,
  terr_wall: a_terr_wall,
  terr_waste: a_terr_waste,
  tt_forest: a_tt_forest,
  tt_gorge: a_tt_gorge,
  tt_meadow: a_tt_meadow,
  tt_mountain: a_tt_mountain,
  tt_mud: a_tt_mud,
  tt_rubble: a_tt_rubble,
  tt_snow: a_tt_snow,
  tt_wall: a_tt_wall,
  tt_waste: a_tt_waste,
  u16_kampf: a_u16_kampf,
  u16_ks: a_u16_ks,
  u16_spez: a_u16_spez,
  u16_verh: a_u16_verh,
  u32_kampf: a_u32_kampf,
  u32_ks: a_u32_ks,
  u32_spez: a_u32_spez,
  u32_verh: a_u32_verh,
  w16_belagerung: a_w16_belagerung,
  w16_durchschlag: a_w16_durchschlag,
  w16_gewehr: a_w16_gewehr,
  w16_kanone: a_w16_kanone,
  w16_splitter: a_w16_splitter,
  w16_sprengkopf: a_w16_sprengkopf,
  w16_zersetzung: a_w16_zersetzung,
  w32_belagerung: a_w32_belagerung,
  w32_durchschlag: a_w32_durchschlag,
  w32_gewehr: a_w32_gewehr,
  w32_kanone: a_w32_kanone,
  w32_splitter: a_w32_splitter,
  w32_sprengkopf: a_w32_sprengkopf,
  w32_zersetzung: a_w32_zersetzung,
  ui_plate,
  ui_board,
  ui_thin,
  ui_plaque,
};

/** Wappen der Fraktionsreiter (64×64), Schlüssel tc/myr/tf. */
export const LEX_EMBLEMS: Readonly<Record<string, string>> = {
  myr: a_emb_myr,
  tc: a_emb_tc,
  tf: a_emb_tf,
};
