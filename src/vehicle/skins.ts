import type { Random } from '../core/random';
import type { SkinId } from '../i18n';
import { createBicycle } from './models/bicycle';
import { createBurgerCar } from './models/burgerCar';
import { createClassicCar } from './models/classicCar';
import { createHorse } from './models/horse';
import { createIceCreamTruck } from './models/iceCreamTruck';
import { createMotorcycle } from './models/motorcycle';
import { createRunner } from './models/runner';
import { createSkateboard } from './models/skateboard';
import { createSportsCar } from './models/sportsCar';
import { createWoodCar } from './models/woodCar';
import type { VehicleModel } from './VehicleModel';

/** Pilihan kendaraan. Hanya tampilan: tidak ada angka performa di sini, supaya balapan selalu adil. */
export interface Skin {
  /** Nama dan keterangannya ada di kamus, src/i18n. */
  id: SkinId;
  /** Setengah jarak roda kiri dan kanan (meter), hanya untuk letak semburan debu. */
  stance: number;
  create: () => VehicleModel;
}

export const SKINS: Skin[] = [
  {
    id: 'burger',
    stance: 1.1,
    create: createBurgerCar,
  },
  {
    id: 'kayu',
    stance: 1.1,
    create: createWoodCar,
  },
  {
    id: 'klasik',
    stance: 1.05,
    create: createClassicCar,
  },
  {
    id: 'sport',
    stance: 1,
    create: createSportsCar,
  },
  {
    id: 'eskrim',
    stance: 0.95,
    create: createIceCreamTruck,
  },
  {
    id: 'kuda',
    stance: 0.25,
    create: createHorse,
  },
  {
    id: 'sepeda',
    stance: 0.05,
    create: createBicycle,
  },
  {
    id: 'motor',
    stance: 0.1,
    create: createMotorcycle,
  },
  {
    id: 'skateboard',
    stance: 0.2,
    create: createSkateboard,
  },
  {
    id: 'pelari',
    stance: 0.18,
    create: createRunner,
  },
];

export function findSkin(id: string | null): Skin {
  return SKINS.find((skin) => skin.id === id) ?? SKINS[0];
}

/** Mengundi kendaraan bot: semuanya berbeda, dan tidak ada yang sama dengan milik pemain. */
export function drawBotSkins(player: Skin, count: number, random: Random = Math.random): Skin[] {
  const rest = SKINS.filter((skin) => skin !== player);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return rest.slice(0, count);
}
