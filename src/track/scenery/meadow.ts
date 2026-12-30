import { createBirds, createDrift, DRIFTS } from '../../effects/ambience';
import type { PlantBuilder } from './plants';
import { peak, rock } from './rocks';
import type { SceneryKit } from './SceneryKit';

/** Pohon rindang dengan beberapa gumpal tajuk yang bersusun. */
export const broadleaf = (leaf: number, bark: number, spread = 1, round = 2) => (plant: PlantBuilder) => {
  plant.trunk(3.4, 0.36, 0.2, bark);
  plant.clump(0, 4.7, 0, 1.9 * spread, leaf, 30, 0.85, round);
  for (let i = 0; i < 4; i++) {
    const turn = i * 1.7 + plant.random();
    plant.clump(Math.cos(turn) * 1.35 * spread, 3.6 + plant.random() * 1.1, Math.sin(turn) * 1.35 * spread, 1.25 * spread, leaf, 17, 0.85, round);
  }
};

export const pine = (needle: number, bark: number) => (plant: PlantBuilder) => {
  plant.trunk(6.7, 0.3, 0.04, bark);
  for (let i = 0; i < 9; i++) {
    // Makin ke pucuk makin rapat dan makin pendek.
    const t = 1 - (1 - i / 8) ** 1.45;
    plant.bough(1.5 + t * 5.3, 2.4 * (1 - t) + 0.42, 9 - Math.floor(t * 4), needle, 0.4 + t * 0.35, 0.75 + t * 0.35);
  }
};

export const bush = (leaf: number) => (plant: PlantBuilder) => {
  plant.clump(0, 0.45, 0, 0.85, leaf, 16, 0.75).clump(0.7, 0.3, 0.3, 0.6, leaf, 10, 0.75);
};

export const grass = (color: number, width = 1.1, height = 0.62, cards = 3) => (plant: PlantBuilder) => {
  plant.tuft(width, height, color, cards);
};

export function meadowScenery(kit: SceneryKit): void {
  kit.ground();
  kit.plants('needle', [pine(0x3f7447, 0x6b4a33), pine(0x4b8450, 0x6b4a33)], kit.along(230, 3, 130, 0.9, 1.8), { castShadow: true });
  kit.plants('broad', [broadleaf(0x6fa23c, 0x6d4d38), broadleaf(0x86ad44, 0x6d4d38, 1.15), broadleaf(0x5b9440, 0x5f4431)], kit.along(200, 3, 120, 0.9, 1.6), { castShadow: true });
  kit.plants('broad', [bush(0x68993c), bush(0x7fa548)], kit.along(170, 1.5, 45, 0.7, 1.5), { castShadow: true });
  kit.variety([rock(0x97978f, 1), rock(0x8b8c86, 2)], kit.along(90, 2, 90, 0.4, 1.6), { castShadow: true, variation: 0.2 });
  kit.plants('grass', [grass(0x86b04a), grass(0x9dbb58, 1.3, 0.8)], [...kit.shoulder(4), ...kit.along(3600, 0.5, 34, 0.7, 1.7)], { detail: true });
  const hill = (seed: number) => peak({ radius: 120, height: 58, base: 0x7ba05a, rock: 0x7c9468, cap: 0x8fae70, capFrom: 0.8, rugged: 0.3, seed });
  kit.variety([hill(1), hill(2), hill(3)], kit.horizon(26, 240, 0.7, 1.5), { variation: 0.15 });
  kit.group.add(createDrift(DRIFTS.pollen), createBirds(kit.center, 12, 0x3a3f45, 160, 34));
}
