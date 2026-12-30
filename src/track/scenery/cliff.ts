import { Mesh, PlaneGeometry, Vector3 } from 'three';
import { createBirds } from '../../effects/ambience';
import { createMist } from '../../effects/mist';
import { CliffTerrain } from '../CliffTerrain';
import { cliffLand, forestAt, WATER_LEVEL } from './cliffLand';
import { farBroadleaf, farPine, wallBush } from './forest';
import { broadleaf, bush, grass, pine } from './meadow';
import { rock } from './rocks';
import type { Placement, SceneryKit } from './SceneryKit';
import { waterMaterial } from './water';

/** Gunung batu yang dibelah jurang, dengan sungai berkabut di dasarnya. */
export function cliffScenery(kit: SceneryKit): void {
  const { track, theme, center, reach } = kit;
  const terrain = kit.place(new CliffTerrain(track, theme, center, reach, cliffLand, forestAt));

  const size = (reach + 280) * 2;
  const water = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), waterMaterial({ shallow: 0x4f8a86, deep: 0x1f5560, waves: 0.09, opacity: 0.9, reflection: 0.75 }));
  water.position.set(center.x, WATER_LEVEL, center.z);
  water.renderOrder = 1;
  kit.group.add(water, createMist({ color: 0xe9eeee, layers: [-5.4, -2.2, 1.6], opacity: 0.6, x: center.x, z: center.z, size, from: 330, full: 470 }));

  plantForest(kit, terrain);
  // Batu juga ada di dalam sungai, tapi tidak menggantung di dinding yang tegak.
  kit.allowed = (x, z) => terrain.steepness(x, z) < 0.95;
  const stones = [rock(0x9c8f7d, 1), rock(0xa39684, 2), rock(0x857a6c, 3, { squash: 0.95 })];
  kit.variety(stones, kit.settle(kit.along(620, 2.5, 110, 0.5, 3.4), 0.5), { castShadow: true, variation: 0.2 });
  // Satu kawanan di atas map, satu berputar di sekitar jembatan, dan satu lagi di bawahnya.
  const gorge = new Vector3(-215, 0, 850);
  kit.group.add(createBirds(kit.center, 7, 0x3a3630, 260, 84), createBirds(gorge, 9, 0x2f2c29, 90, 52), createBirds(gorge, 8, 0xe9e6de, 60, 14));
}

/** Hanya barisan terdepan yang memakai bentuk lengkap. Sampai MIDDLE pohonnya masih membuat bayangan. */
const NEAR = 11;
const MIDDLE = 24;
const BARK = 0x5f4636;

/** Hutan pegunungan: cemara dan pohon rindang di setiap lereng yang bisa ditumbuhi, dan semak di tebing. */
function plantForest(kit: SceneryKit, terrain: CliffTerrain): void {
  const { track } = kit;
  const empty = () => ({ pines: [] as Placement[], leafy: [] as Placement[] });
  const [near, middle, far] = [empty(), empty(), empty()];
  const wall: Placement[] = [];
  for (let i = 0; i < 38000; i++) {
    const s = track.sample(Math.floor(kit.random() * track.samples.length));
    // Paling rapat di dekat jalan, lalu menipis sampai ke kaki langit.
    const out = (kit.random() < 0.5 ? -1 : 1) * (s.barrier + 3 + kit.random() ** 1.45 * 330);
    const [x, z] = [s.position.x + s.right.x * out, s.position.z + s.right.z * out];
    const dense = kit.random();
    if (terrain.height(x, z) < WATER_LEVEL + 0.8) continue;
    const steep = terrain.steepness(x, z);
    if (steep > 2.6 || (steep < 1.15 && dense > 0.3 + forestAt(x, z) * 0.7)) continue;
    const clearance = kit.clearance(x, z);
    if (clearance < 2.6) continue;
    if (steep >= 1.15) {
      // Cemara kecil masih bisa berpegang di dinding yang tidak terlalu tegak.
      if (steep < 1.8 && dense < 0.35) far.pines.push(kit.spot(x, z, 0.55, 1.05));
      else if (dense < 0.8) wall.push(kit.spot(x, z, 0.9, 2.4));
      continue;
    }
    // Di lembah yang datar, yang jauh tertutup barisan depannya. Cukup beberapa saja.
    if (z < 330 && clearance > 30 && terrain.height(x, z) < 7 && dense > 0.24) continue;
    // Cemara menguasai lereng yang tinggi, pohon rindang menguasai lembah.
    const leafy = kit.random() < 0.5 - terrain.height(x, z) / 110;
    const tier = clearance < NEAR ? near : clearance < MIDDLE ? middle : far;
    if (leafy) tier.leafy.push(kit.spot(x, z, 0.85, 1.5));
    else tier.pines.push(kit.spot(x, z, 0.85, 1.75));
  }
  for (const { pines, leafy } of [near, middle, far]) for (const spots of [pines, leafy]) kit.settle(spots, 0.3);

  kit.plants('needle', [pine(0x3a6338, 0x5b4335), pine(0x4b7540, 0x64483a)], near.pines, { castShadow: true });
  kit.plants('broad', [broadleaf(0x5f8f38, BARK, 1, 1), broadleaf(0x7a9f42, BARK, 1.12, 1)], near.leafy, { castShadow: true });
  for (const [{ pines, leafy }, options] of [[middle, { castShadow: true }], [far, { cell: 170 }]] as const) {
    kit.plants('needle', [farPine(0x3a6338, 0x1d3320, BARK), farPine(0x4d7a42, 0x24391f, BARK)], pines, options);
    kit.plants('broad', [farBroadleaf(0x5a8a36, 0x24391a, BARK), farBroadleaf(0x7b9f44, 0x2f431d, BARK, 1.15)], leafy, options);
  }
  kit.plants('broad', [wallBush(0x6d9340, 0x3a5226), wallBush(0x88a04c, 0x48592c)], kit.settle(wall, 0.35), { cell: 130 });

  kit.allowed = (x, z) => terrain.height(x, z) > WATER_LEVEL + 0.7 && terrain.steepness(x, z) < 1;
  kit.plants('broad', [bush(0x658a3a), bush(0x7f9843)], kit.along(520, 1.4, 40, 0.6, 1.5), { castShadow: true });
  kit.plants('grass', [grass(0x7d9a45), grass(0x9cab58, 1.3, 0.8)], [...kit.shoulder(3), ...kit.along(3600, 0.8, 34, 0.7, 1.7)], { detail: true });
}
