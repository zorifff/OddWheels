import { Group } from 'three';
import { bakeParts, part } from '../../core/parts';
import { ball, box, tube } from '../../core/smooth';
import { createBirds, createDrift, DRIFTS } from '../../effects/ambience';
import type { PlantBuilder } from './plants';
import { peak, rock } from './rocks';
import type { SceneryKit } from './SceneryKit';

/** Cemara bersalju: setiap tingkat dahan hijau ditindih selapis dahan putih yang lebih pendek. */
const snowyPine = (needle: number, snow: number) => (plant: PlantBuilder) => {
  plant.trunk(6.9, 0.3, 0.04, 0x55402f);
  for (let i = 0; i < 8; i++) {
    const t = 1 - (1 - i / 7) ** 1.45;
    const [y, radius, count] = [1.6 + t * 5.4, 2.4 * (1 - t) + 0.42, 8 - Math.floor(t * 3)];
    plant.bough(y, radius, count, needle, 0.42 + t * 0.35, 0.7 + t * 0.25);
    plant.bough(y + 0.2, radius * snow, count - 1, 0xf6fbff, 0.36 + t * 0.35, 1.18);
  }
};

function cabin() {
  const group = new Group();
  const logs = 9;
  for (let i = 0; i < logs; i++) {
    const y = 0.18 + i * 0.35;
    const tone = i % 2 ? 0x8a5a3b : 0x7c4f33;
    for (const z of [-2.1, 2.1]) group.add(part(tube(0.19, 0.19, 5.9).rotateZ(Math.PI / 2), tone, 0, y, z));
    for (const x of [-2.6, 2.6]) group.add(part(tube(0.19, 0.19, 4.8).rotateX(Math.PI / 2), tone, x, y + 0.12, 0));
  }
  group.add(part(box(5, 3, 3.9, 0), 0x5f3d28, 0, 1.5));
  group.add(part(box(1.1, 2.1, 0.16, 0.2), 0x402a1c, -1.2, 1.05, 2.3));
  for (const x of [0.9, 1.9]) group.add(part(box(0.75, 0.9, 0.12, 0.2), 0xffd27a, x, 1.7, 2.3));
  for (const side of [-1, 1]) {
    const roof = part(box(6.6, 0.2, 3.5, 0.3), 0x5a3a28, 0, 3.95, side * 1.35);
    const snow = part(box(6.75, 0.42, 3.4, 0.95), 0xf7fbff, 0, 4.2, side * 1.32);
    roof.rotation.x = snow.rotation.x = side * 0.65;
    group.add(roof, snow);
  }
  group.add(part(box(0.75, 2.2, 0.75, 0.15), 0x75777c, 1.6, 4.8, -0.8), part(box(0.95, 0.28, 0.95, 0.9), 0xf7fbff, 1.6, 5.95, -0.8));
  return bakeParts(group);
}

function snowman() {
  const group = new Group();
  group.add(part(ball(0.8), 0xffffff, 0, 0.65), part(ball(0.58), 0xffffff, 0, 1.75), part(ball(0.4), 0xffffff, 0, 2.55));
  const nose = part(tube(0.01, 0.075, 0.5), 0xff8a2b, 0, 2.55, 0.6);
  nose.rotation.x = Math.PI / 2;
  group.add(nose, part(tube(0.47, 0.5, 0.17), 0xd8423a, 0, 2.2), part(box(0.2, 0.75, 0.1, 0.7), 0xd8423a, 0.28, 1.88, 0.5));
  group.add(part(tube(0.44, 0.44, 0.06), 0x23262d, 0, 2.86), part(tube(0.29, 0.31, 0.42), 0x23262d, 0, 3.07));
  for (const side of [-1, 1]) {
    group.add(part(ball(0.055), 0x22252b, side * 0.15, 2.68, 0.36));
    const arm = part(tube(0.03, 0.045, 1.1), 0x5a4030, side * 0.95, 2.05);
    arm.rotation.z = side * -1.05;
    group.add(arm);
  }
  for (const y of [1.5, 1.75, 2]) group.add(part(ball(0.05), 0x22252b, 0, y, 0.57));
  return bakeParts(group);
}

export function mountainScenery(kit: SceneryKit): void {
  kit.ground();
  kit.plants('needle', [snowyPine(0x37604d, 0.72), snowyPine(0x2f5747, 0.6), snowyPine(0x436b55, 0.82)], kit.along(1000, 2.5, 110, 0.8, 1.8), { castShadow: true, variation: 0.16 });
  kit.variety([rock(0x7d8794, 1, { top: 0xf7fbff }), rock(0x6f7986, 2, { top: 0xf7fbff, squash: 0.9 })], kit.settle(kit.along(280, 2, 90, 0.5, 2.6), 0.6), { castShadow: true, variation: 0.15 });
  kit.scatter(cabin(), 0xffffff, kit.settle(kit.along(28, 9, 45, 0.9, 1.3), 3.4), { castShadow: true, variation: 0.15 });
  kit.scatter(snowman(), 0xffffff, kit.along(40, 1.5, 9, 0.7, 1.1), { castShadow: true });
  kit.variety([rock(0xf4f9fd, 4, { squash: 0.45, detail: 2 })], [...kit.shoulder(0.8, 0.2, 0.55), ...kit.along(500, 0.5, 40, 0.3, 1.4)], { variation: 0.05, detail: true });

  const alp = (seed: number) => peak({ radius: 125, height: 150, base: 0xdde7ef, rock: 0x6c7a8b, cap: 0xfbfdff, capFrom: 0.5, rugged: 1, seed });
  const alps = [alp(1), alp(2), alp(3), alp(4)];
  const near = kit.along(26, 60, 200, 0.2, 0.5).filter((p) => kit.clearance(p.position.x, p.position.z) > 120 * p.scale + 8);
  kit.variety(alps, kit.settle(near, 100), { variation: 0.1 });
  kit.variety(alps, kit.horizon(28, 240, 0.9, 1.8), { variation: 0.1 });
  kit.group.add(createDrift(DRIFTS.snow), createBirds(kit.center, 8, 0x2c3138, 260, 60));
}
