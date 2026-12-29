import { CircleGeometry, Group, Matrix4 } from 'three';
import { bakeParts, part } from '../../core/parts';
import { ball, tube } from '../../core/smooth';
import { createDrift, DRIFTS } from '../../effects/ambience';
import { grass } from './meadow';
import type { PlantBuilder } from './plants';
import { rock } from './rocks';
import type { SceneryKit } from './SceneryKit';
import { waterMaterial } from './water';

function deadTree() {
  const group = new Group();
  group.add(part(tube(0.16, 0.42, 6.4), 0x5d4d3e, 0, 2.9));
  for (const [y, turn, length, thick] of [[2.8, 0.4, 2.8, 0.15], [3.8, 2.6, 2.4, 0.13], [4.6, 4.4, 2, 0.1], [5.4, 1.3, 1.4, 0.08], [5.7, 3.6, 1.2, 0.07]]) {
    const arm = new Group();
    arm.position.y = y;
    arm.rotation.y = turn;
    const branch = part(tube(thick * 0.45, thick, length), 0x665545, length * 0.37, length * 0.32);
    branch.rotation.z = -0.85;
    const twig = part(tube(0.02, thick * 0.45, length * 0.7), 0x665545, length * 0.82, length * 0.98);
    twig.rotation.z = -0.25;
    arm.add(branch, twig);
    group.add(arm);
  }
  return bakeParts(group);
}

/** Pohon bakau: tajuk lebar di atas akar yang menjulur. */
const mangrove = (leaf: number) => (plant: PlantBuilder) => {
  const bark = 0x4b3b2c;
  for (let i = 0; i < 6; i++) {
    const turn = (i / 6) * Math.PI * 2;
    const root = new Matrix4().makeRotationY(turn).multiply(new Matrix4().makeTranslation(0.62, 0.9, 0)).multiply(new Matrix4().makeRotationZ(0.52));
    plant.solid(tube(0.13, 0.08, 2.7), bark, root);
  }
  plant.solid(tube(0.2, 0.32, 3).translate(0, 3.2, 0), bark);
  plant.clump(0, 5.3, 0, 2, leaf, 28, 0.62);
  for (let i = 0; i < 4; i++) {
    const turn = i * 1.65 + plant.random();
    plant.clump(Math.cos(turn) * 1.8, 4.5 + plant.random() * 0.7, Math.sin(turn) * 1.8, 1.35, leaf, 16, 0.6);
  }
  // Lumut yang menjuntai dari tajuk.
  for (let i = 0; i < 7; i++) {
    const turn = i * 0.95;
    const moss = new Matrix4().makeTranslation(Math.cos(turn) * 2, 3.7, Math.sin(turn) * 2);
    plant.solid(tube(0.05, 0.015, 1.1 + (i % 3) * 0.5), 0x7d8a5a, moss, 0.05);
  }
};

const reeds = (plant: PlantBuilder) => {
  plant.tuft(1.3, 1.9, 0x8d9a4e, 3, 0.16);
  for (let i = 0; i < 4; i++) {
    const [x, z] = [Math.cos(i * 2.4) * 0.3, Math.sin(i * 2.4) * 0.3];
    const height = 1.5 + (i % 3) * 0.3;
    plant.solid(tube(0.018, 0.022, height), 0x87914c, new Matrix4().makeTranslation(x, height / 2, z), 0.05);
    plant.solid(tube(0.06, 0.06, 0.32), 0x5e3c22, new Matrix4().makeTranslation(x, height, z), 0.1);
  }
};

function mushroom() {
  const group = new Group();
  group.add(part(tube(0.13, 0.2, 0.95), 0xe9dfc4, 0, 0.42));
  const cap = part(ball(0.65, 0, Math.PI * 2, 0, Math.PI * 0.62), 0xb84632, 0, 0.72);
  cap.scale.y = 0.8;
  group.add(cap);
  for (let i = 0; i < 9; i++) {
    const [turn, tilt] = [i * 2.4, 0.25 + (i / 9) * 0.95];
    const dot = part(ball(0.07), 0xf4ead2, Math.cos(turn) * Math.sin(tilt) * 0.64, 0.72 + Math.cos(tilt) * 0.52, Math.sin(turn) * Math.sin(tilt) * 0.64);
    dot.scale.y = 0.6;
    group.add(dot);
  }
  return bakeParts(group);
}

export function swampScenery(kit: SceneryKit): void {
  kit.ground();
  const pool = new CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  const water = waterMaterial({ shallow: 0x4d5f43, deep: 0x1f3029, waves: 0.05, opacity: 0.93, reflection: 0.45 });

  // Air di bawah setiap jembatan.
  const underBridges = (kit.track.definition.bridges ?? []).map(({ from, to }) => {
    const middle = kit.track.sample(Math.round((from + to) / 2 / kit.track.spacing));
    return { position: middle.position.clone().setY(-0.09), scale: (to - from) / 2 + 3, spin: 0 };
  });
  const pools = kit.along(130, 7, 60, 3, 9).filter((p) => kit.clearance(p.position.x, p.position.z) > p.scale);
  for (const p of pools) p.position.y = -0.1;
  // Tepi lumpur basah di sekeliling air.
  kit.scatter(pool, 0x3a3423, pools.map((p) => ({ ...p, position: p.position.clone().setY(-0.13), scale: p.scale + 0.7 })));
  kit.scatter(pool, 0xffffff, [...pools, ...underBridges], { material: water });
  const inPool = (x: number, z: number) =>
    [...pools, ...underBridges].some((p) => Math.hypot(p.position.x - x, p.position.z - z) < p.scale);

  const pads = pools.flatMap((p) =>
    Array.from({ length: 6 }, (_, i) => ({
      position: p.position.clone().add({ x: Math.cos(i * 1.9) * p.scale * (0.35 + (i % 3) * 0.18), y: 0.04, z: Math.sin(i * 1.9) * p.scale * (0.35 + (i % 3) * 0.18) }),
      scale: 0.35 + (i % 3) * 0.18,
      spin: i,
    })),
  );
  kit.scatter(new CircleGeometry(1, 24, 0.3, 5.7).rotateX(-Math.PI / 2), 0x5f8f3f, pads, { variation: 0.35 });
  const lilies = pads.filter((_, i) => i % 5 === 0).map((p) => ({ ...p, position: p.position.clone().setY(0.02), scale: 0.2 }));
  kit.scatter(ball(1), 0xf2b8d0, lilies, { variation: 0.1, detail: true });

  kit.allowed = (x, z) => !inPool(x, z);
  kit.plants('broad', [mangrove(0x59703a), mangrove(0x66783f), mangrove(0x4e6637)], [...kit.along(480, 2.5, 85, 0.9, 1.8), ...kit.along(240, 2.5, 24, 0.7, 1.3)], { castShadow: true });
  kit.scatter(deadTree(), 0xffffff, kit.along(150, 2, 60, 0.8, 1.5), { castShadow: true, variation: 0.25 });
  kit.plants('grass', [reeds], kit.along(520, 1, 28, 0.7, 1.3), { castShadow: true });
  kit.scatter(mushroom(), 0xffffff, kit.along(110, 1, 16, 0.35, 1.05), { castShadow: true, variation: 0.2 });
  kit.variety([rock(0x666c57, 1, { top: 0x6f8044 }), rock(0x5e6450, 2, { top: 0x6f8044 })], kit.along(110, 1.5, 50, 0.4, 1.4), { castShadow: true, variation: 0.2 });
  kit.plants('grass', [grass(0x7b8a42, 1.2, 0.8), grass(0x8c8a48, 1.2, 0.55)], [...kit.shoulder(2.4), ...kit.along(3000, 0.5, 34, 0.7, 1.6)], { detail: true });
  kit.group.add(createDrift(DRIFTS.fireflies), createDrift(DRIFTS.pollen));
}
