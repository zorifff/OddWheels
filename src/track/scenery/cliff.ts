import { createBirds } from '../../effects/ambience';
import { bush, grass, pine } from './meadow';
import { peak, rock } from './rocks';
import type { SceneryKit } from './SceneryKit';

/** Dataran tinggi berumput kering, dengan cemara dan batu. Tebing dan jurangnya menyusul di tahap berikutnya. */
export function cliffScenery(kit: SceneryKit): void {
  kit.ground();
  kit.plants('needle', [pine(0x476b3f, 0x64483a), pine(0x54773f, 0x64483a)], kit.along(420, 4, 130, 0.8, 1.7), { castShadow: true });
  kit.plants('broad', [bush(0x7d8f45), bush(0x94934c)], kit.along(200, 1.5, 45, 0.6, 1.4), { castShadow: true });
  kit.variety([rock(0x8d857a, 1), rock(0x9b9184, 2), rock(0x7f786f, 3, { squash: 0.95 })], kit.settle(kit.along(320, 2, 90, 0.4, 2.8), 0.6), { castShadow: true, variation: 0.2 });
  kit.plants('grass', [grass(0x9da552), grass(0xb8ae66, 1.3, 0.8)], [...kit.shoulder(3), ...kit.along(3600, 1.5, 34, 0.7, 1.7)], { detail: true });
  const hill = (seed: number) => peak({ radius: 125, height: 95, base: 0x8b8f58, rock: 0x857c70, cap: 0xa8a07a, capFrom: 0.75, rugged: 0.8, seed });
  kit.variety([hill(1), hill(2), hill(3)], kit.horizon(28, 240, 0.8, 1.7), { variation: 0.15 });
  kit.group.add(createBirds(kit.center, 9, 0x3a3630, 220, 80));
}
