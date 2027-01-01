/** Bilder der Pult-Oberfläche (01.01.): Pult, Fensterrahmen, Raum und Symbole je Fraktion – von PixelLab, siehe assets/ui/pult/README.md. */
import pult_tc from '../../assets/ui/pult/pult_tc.png';
import raum_tc from '../../assets/ui/pult/raum_tc.webp';
import rahmen_tc_b from '../../assets/ui/pult/rahmen_tc_b.png';
import rahmen_tc_s from '../../assets/ui/pult/rahmen_tc_s.png';
import ic_tc_arms from '../../assets/ui/pult/ic/tc_arms.png';
import ic_tc_defend from '../../assets/ui/pult/ic/tc_defend.png';
import ic_tc_energy from '../../assets/ui/pult/ic/tc_energy.png';
import ic_tc_front from '../../assets/ui/pult/ic/tc_front.png';
import ic_tc_hold from '../../assets/ui/pult/ic/tc_hold.png';
import ic_tc_keystone from '../../assets/ui/pult/ic/tc_keystone.png';
import ic_tc_log from '../../assets/ui/pult/ic/tc_log.png';
import ic_tc_market from '../../assets/ui/pult/ic/tc_market.png';
import ic_tc_plates from '../../assets/ui/pult/ic/tc_plates.png';
import ic_tc_push from '../../assets/ui/pult/ic/tc_push.png';
import ic_tc_retreat from '../../assets/ui/pult/ic/tc_retreat.png';
import ic_tc_scout from '../../assets/ui/pult/ic/tc_scout.png';
import ic_tc_secure from '../../assets/ui/pult/ic/tc_secure.png';
import ic_tc_terrain from '../../assets/ui/pult/ic/tc_terrain.png';
import ic_tc_wall from '../../assets/ui/pult/ic/tc_wall.png';
import ic_tc_wheels from '../../assets/ui/pult/ic/tc_wheels.png';
import pult_myr from '../../assets/ui/pult/pult_myr.png';
import raum_myr from '../../assets/ui/pult/raum_myr.webp';
import rahmen_myr_b from '../../assets/ui/pult/rahmen_myr_b.png';
import rahmen_myr_s from '../../assets/ui/pult/rahmen_myr_s.png';
import ic_myr_arms from '../../assets/ui/pult/ic/myr_arms.png';
import ic_myr_defend from '../../assets/ui/pult/ic/myr_defend.png';
import ic_myr_energy from '../../assets/ui/pult/ic/myr_energy.png';
import ic_myr_front from '../../assets/ui/pult/ic/myr_front.png';
import ic_myr_hold from '../../assets/ui/pult/ic/myr_hold.png';
import ic_myr_keystone from '../../assets/ui/pult/ic/myr_keystone.png';
import ic_myr_log from '../../assets/ui/pult/ic/myr_log.png';
import ic_myr_market from '../../assets/ui/pult/ic/myr_market.png';
import ic_myr_plates from '../../assets/ui/pult/ic/myr_plates.png';
import ic_myr_push from '../../assets/ui/pult/ic/myr_push.png';
import ic_myr_retreat from '../../assets/ui/pult/ic/myr_retreat.png';
import ic_myr_scout from '../../assets/ui/pult/ic/myr_scout.png';
import ic_myr_secure from '../../assets/ui/pult/ic/myr_secure.png';
import ic_myr_terrain from '../../assets/ui/pult/ic/myr_terrain.png';
import ic_myr_wall from '../../assets/ui/pult/ic/myr_wall.png';
import ic_myr_wheels from '../../assets/ui/pult/ic/myr_wheels.png';
import pult_tf from '../../assets/ui/pult/pult_tf.png';
import raum_tf from '../../assets/ui/pult/raum_tf.webp';
import rahmen_tf_b from '../../assets/ui/pult/rahmen_tf_b.png';
import rahmen_tf_s from '../../assets/ui/pult/rahmen_tf_s.png';
import ic_tf_arms from '../../assets/ui/pult/ic/tf_arms.png';
import ic_tf_defend from '../../assets/ui/pult/ic/tf_defend.png';
import ic_tf_energy from '../../assets/ui/pult/ic/tf_energy.png';
import ic_tf_front from '../../assets/ui/pult/ic/tf_front.png';
import ic_tf_hold from '../../assets/ui/pult/ic/tf_hold.png';
import ic_tf_keystone from '../../assets/ui/pult/ic/tf_keystone.png';
import ic_tf_log from '../../assets/ui/pult/ic/tf_log.png';
import ic_tf_market from '../../assets/ui/pult/ic/tf_market.png';
import ic_tf_plates from '../../assets/ui/pult/ic/tf_plates.png';
import ic_tf_push from '../../assets/ui/pult/ic/tf_push.png';
import ic_tf_retreat from '../../assets/ui/pult/ic/tf_retreat.png';
import ic_tf_scout from '../../assets/ui/pult/ic/tf_scout.png';
import ic_tf_secure from '../../assets/ui/pult/ic/tf_secure.png';
import ic_tf_terrain from '../../assets/ui/pult/ic/tf_terrain.png';
import ic_tf_wall from '../../assets/ui/pult/ic/tf_wall.png';
import ic_tf_wheels from '../../assets/ui/pult/ic/tf_wheels.png';
import ic_clock from '../../assets/ui/pult/ic/clock.png';
import ic_sell from '../../assets/ui/pult/ic/sell.png';
import type { FactionId } from '../data/factions';

export type PultKey = 'tc' | 'myr' | 'tf';
export const PULT_KEY: Record<FactionId, PultKey> = { technoclan: 'tc', myriaden: 'myr', terraformer: 'tf' };
export const PULT_IMG: Record<PultKey, { pult: string; raum: string; gross: string; klein: string }> = {
  tc: { pult: pult_tc, raum: raum_tc, gross: rahmen_tc_b, klein: rahmen_tc_s },
  myr: { pult: pult_myr, raum: raum_myr, gross: rahmen_myr_b, klein: rahmen_myr_s },
  tf: { pult: pult_tf, raum: raum_tf, gross: rahmen_tf_b, klein: rahmen_tf_s },
};
export type PultIcon = 'arms' | 'defend' | 'energy' | 'front' | 'hold' | 'keystone' | 'log' | 'market' | 'plates' | 'push' | 'retreat' | 'scout' | 'secure' | 'terrain' | 'wall' | 'wheels';
export const PULT_ICON: Record<PultKey, Record<PultIcon, string>> = {
  tc: { arms: ic_tc_arms, defend: ic_tc_defend, energy: ic_tc_energy, front: ic_tc_front, hold: ic_tc_hold, keystone: ic_tc_keystone, log: ic_tc_log, market: ic_tc_market, plates: ic_tc_plates, push: ic_tc_push, retreat: ic_tc_retreat, scout: ic_tc_scout, secure: ic_tc_secure, terrain: ic_tc_terrain, wall: ic_tc_wall, wheels: ic_tc_wheels },
  myr: { arms: ic_myr_arms, defend: ic_myr_defend, energy: ic_myr_energy, front: ic_myr_front, hold: ic_myr_hold, keystone: ic_myr_keystone, log: ic_myr_log, market: ic_myr_market, plates: ic_myr_plates, push: ic_myr_push, retreat: ic_myr_retreat, scout: ic_myr_scout, secure: ic_myr_secure, terrain: ic_myr_terrain, wall: ic_myr_wall, wheels: ic_myr_wheels },
  tf: { arms: ic_tf_arms, defend: ic_tf_defend, energy: ic_tf_energy, front: ic_tf_front, hold: ic_tf_hold, keystone: ic_tf_keystone, log: ic_tf_log, market: ic_tf_market, plates: ic_tf_plates, push: ic_tf_push, retreat: ic_tf_retreat, scout: ic_tf_scout, secure: ic_tf_secure, terrain: ic_tf_terrain, wall: ic_tf_wall, wheels: ic_tf_wheels },
};
export const PULT_CLOCK = ic_clock;
export const PULT_SELL = ic_sell;
