import { ConeGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4 } from 'three';
import type { PlantBuilder } from './plants';

const at = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);

/*
 * Pohon untuk lereng yang jauh. Segitiganya seperempat dari pohon di tepi jalan,
 * jadi hutan berisi ribuan pohon tetap ringan digambar.
 */

export const farPine = (needle: number, dark: number, bark: number) => (plant: PlantBuilder) => {
  plant.solid(new CylinderGeometry(0.12, 0.3, 3, 5, 1, true), bark, at(0, 1, 0));
  plant.solid(new ConeGeometry(1.25, 5.2, 6, 1, true), dark, at(0, 4, 0));
  [[1.6, 2.7, 6], [2.9, 2.2, 5], [4.2, 1.65, 5], [5.5, 1.1, 4], [6.4, 0.6, 3]].forEach(([y, radius, count], i) => {
    plant.bough(y, radius, count, needle, 0.45 + i * 0.07, 0.78 + i * 0.09);
  });
};

export const farBroadleaf = (leaf: number, dark: number, bark: number, wide = 1) => (plant: PlantBuilder) => {
  plant.solid(new CylinderGeometry(0.2, 0.36, 3.6, 5, 1, true), bark, at(0, 1.3, 0));
  for (const [x, y, z, radius, cards] of [[0, 4.9, 0, 1.9, 13], [1.2, 3.8, 0.5, 1.35, 7], [-1, 3.7, -0.7, 1.4, 7]]) {
    plant.solid(new IcosahedronGeometry(radius * wide * 0.72, 0), dark, at(x * wide, y, z * wide), 0.02);
    plant.crown(x * wide, y, z * wide, radius * wide, leaf, cards);
  }
};

/** Semak gemuk yang bergantung di celah tebing. */
export const wallBush = (leaf: number, dark: number) => (plant: PlantBuilder) => {
  for (const [x, y, z, radius, cards] of [[0, 0.3, 0, 1, 10], [0.95, 0.1, 0.4, 0.75, 7], [-0.7, 0.15, -0.6, 0.7, 7]]) {
    plant.solid(new IcosahedronGeometry(radius * 0.6, 0), dark, at(x, y, z), 0.02);
    plant.crown(x, y, z, radius, leaf, cards);
  }
};
