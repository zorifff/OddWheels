import { text, type SkinId } from '../i18n';
import type { Racer } from '../race/Racer';

/** Nama peserta di layar. Nama bot mengikuti kendaraannya. */
export function racerName({ id, isPlayer }: Racer): string {
  return isPlayer ? text.you : text.skins[id as SkinId].bot;
}
