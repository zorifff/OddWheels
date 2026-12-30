import type { Random } from '../core/random';
import type { SkinId } from '../i18n';
import { createBajaj } from './models/bajaj';
import { createBathtub } from './models/bathtub';
import { createBicycle } from './models/bicycle';
import { createBurgerCar } from './models/burgerCar';
import { createClassicCar } from './models/classicCar';
import { createHorse } from './models/horse';
import { createIceCreamTruck } from './models/iceCreamTruck';
import { createMeatballCart } from './models/meatballCart';
import { createMonsterTruck } from './models/monsterTruck';
import { createMotorcycle } from './models/motorcycle';
import { createOffRoader } from './models/offRoader';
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
  /** Warna penandanya di peta kecil dan daftar urutan. Kuning disimpan untuk pemain. */
  color: string;
  create: () => VehicleModel;
}

export const SKINS: Skin[] = [
  {
    id: 'burger',
    color: '#ff9d3b',
    stance: 1.1,
    create: createBurgerCar,
  },
  {
    id: 'kayu',
    color: '#d9b98a',
    stance: 1.1,
    create: createWoodCar,
  },
  {
    id: 'klasik',
    color: '#3fae7c',
    stance: 1.05,
    create: createClassicCar,
  },
  {
    id: 'sport',
    color: '#f2333d',
    stance: 1,
    create: createSportsCar,
  },
  {
    id: 'eskrim',
    color: '#ffa3c4',
    stance: 0.95,
    create: createIceCreamTruck,
  },
  {
    id: 'jip',
    color: '#7f8f2a',
    stance: 1,
    create: createOffRoader,
  },
  {
    id: 'bajaj',
    color: '#8fd0ff',
    stance: 0.8,
    create: createBajaj,
  },
  {
    id: 'bakmandi',
    color: '#a9f5cf',
    stance: 1,
    create: createBathtub,
  },
  {
    id: 'bakso',
    color: '#8e8a86',
    stance: 0.9,
    create: createMeatballCart,
  },
  {
    id: 'monster',
    color: '#e23bd6',
    stance: 1.15,
    create: createMonsterTruck,
  },
  {
    id: 'kuda',
    color: '#a8622f',
    stance: 0.25,
    create: createHorse,
  },
  {
    id: 'sepeda',
    color: '#2bd4cb',
    stance: 0.05,
    create: createBicycle,
  },
  {
    id: 'motor',
    color: '#4a8bff',
    stance: 0.1,
    create: createMotorcycle,
  },
  {
    id: 'skateboard',
    color: '#a768f2',
    stance: 0.2,
    create: createSkateboard,
  },
  {
    id: 'pelari',
    color: '#ffffff',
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
