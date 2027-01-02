import { Color, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, PlaneGeometry, SphereGeometry, Vector3, type BufferGeometry } from 'three';
import { bakeParts, part } from '../../core/parts';
import { ball, tube } from '../../core/smooth';
import { createBirds, createDrift, DRIFTS } from '../../effects/ambience';
import { createMist } from '../../effects/mist';
import { CliffTerrain } from '../CliffTerrain';
import { DESERT_ROCK, desertLand, duneShade, OASIS, OASIS_WATER_LEVEL } from './desertLand';
import { bush, grass } from './meadow';
import type { PlantBuilder } from './plants';
import { mesa, rock } from './rocks';
import type { Placement, SceneryKit } from './SceneryKit';
import { waterMaterial } from './water';

/** Menambahkan alur tegak khas kaktus: puncak alur terang, lembahnya gelap. */
function ribbed(geometry: BufferGeometry, ribs: number, color: number): BufferGeometry {
  const { position } = geometry.attributes;
  const base = new Color(color);
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const wave = Math.cos(Math.atan2(z, x) * ribs);
    position.setX(i, x * (1 + wave * 0.09));
    position.setZ(i, z * (1 + wave * 0.09));
    const light = 0.8 + wave * 0.28;
    colors.push(base.r * light, base.g * light, base.b * light);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function cactus(arms: [side: number, y: number, height: number][]) {
  const group = new Group();
  const green = 0x4c7f45;
  const column = (radius: number, height: number, x: number, y: number) => {
    group.add(part(ribbed(new CylinderGeometry(radius, radius * 1.08, height, 40), 10, green), green, x, y + height / 2));
    group.add(part(ribbed(new SphereGeometry(radius, 40, 12), 10, green), green, x, y + height));
  };
  column(0.42, 4.6, 0, 0);
  for (const [side, y, height] of arms) {
    const joint = part(tube(0.24, 0.24, 1.05), green, side * 0.7, y);
    joint.rotation.z = Math.PI / 2;
    group.add(joint, part(ball(0.25), green, side * 1.2, y));
    column(0.25, height, side * 1.2, y);
  }
  for (const [x, z] of [[0, 0.1], [0.16, -0.12], [-0.17, -0.06]]) group.add(part(ball(0.12), 0xee5f86, x, 5.02, z));
  return bakeParts(group);
}

/** Pohon kurma oasis: batang beruas melengkung dengan tandan buah kurma keemasan di bawah tajuknya. */
const datePalm = (lean: number, green: number) => (plant: PlantBuilder) => {
  const segments = 12;
  let x = 0;
  for (let i = 0; i < segments; i++) {
    const tilt = lean * (i / segments);
    const ringed = new Matrix4().makeTranslation(x, i * 0.66 + 0.1, 0).multiply(new Matrix4().makeRotationZ(-tilt));
    plant.solid(tube(0.26 - i * 0.008, 0.22 - i * 0.008, 0.74), i % 2 ? 0x8f6b45 : 0x7c5b39, ringed);
    x += Math.sin(tilt) * 0.66;
  }
  const crown = segments * 0.66;
  for (let i = 0; i < 6; i++) plant.frond(x, crown, i * 1.05 + 0.35, 3.2, green, 0.92);
  for (let i = 0; i < 8; i++) plant.frond(x, crown - 0.06, i * 0.78, 3.6, green, 0.42);
  for (let i = 0; i < 5; i++) {
    plant.solid(ball(0.22), 0xc87f28, new Matrix4().makeTranslation(x + Math.cos(i * 1.25) * 0.32, crown - 0.34, Math.sin(i * 1.25) * 0.32));
  }
};

/** Lengkungan batu pasir alami yang terkikis angin gurun, disusun dari bongkahan batu bertumpuk. */
function sandstoneArch(seed: number): BufferGeometry {
  const group = new Group();
  const stones = [0xc97442, 0xb55d33, 0xd78c56, 0xa24c28];
  const steps = 15;
  const span = 18;
  const archHeight = 15;
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * Math.PI;
    const x = Math.cos(angle) * span;
    const y = Math.sin(angle) * archHeight;
    const thick = 3.6 - Math.sin(angle) * 1.35;
    const block = rock(stones[(i + seed) % stones.length], seed * 19 + i, { squash: 0.78, detail: 2 });
    const piece = part(block, 0xffffff, x, y, Math.sin(i * 1.7 + seed) * 0.6);
    piece.scale.set(thick * 1.15, thick * 0.95, thick);
    piece.rotation.set(0, (i * 0.7 + seed) % 6.28, (angle - Math.PI / 2) * 0.45);
    group.add(piece);
  }
  return bakeParts(group);
}

/** Menata pohon kurma dan semak rimbun mengelilingi tepian danau oasis. */
function plantOasis(kit: SceneryKit, terrain: CliffTerrain): void {
  const palms: Placement[] = [];
  const greenery: Placement[] = [];
  for (let i = 0; i < 900; i++) {
    const angle = kit.random() * Math.PI * 2;
    const radial = 0.72 + kit.random() * 0.85;
    const x = OASIS.x + Math.cos(angle) * OASIS.width * radial;
    const z = OASIS.z + Math.sin(angle) * OASIS.depth * radial;
    const y = terrain.height(x, z);
    if (y < OASIS_WATER_LEVEL + 0.35 || y > OASIS_WATER_LEVEL + 8.5) continue;
    if (terrain.steepness(x, z) > 0.85 || kit.clearance(x, z) < 6) continue;
    if (palms.length < 95 && kit.random() < 0.42) palms.push(kit.spot(x, z, 0.9, 1.45));
    else if (greenery.length < 180) greenery.push(kit.spot(x, z, 0.7, 1.55));
  }
  kit.settle(palms, 0.35);
  kit.plants('frond', [datePalm(0.38, 0x4f8c39), datePalm(0.18, 0x5f9c42), datePalm(0.55, 0x467f34)], palms, { castShadow: true, variation: 0.2 });
  kit.plants('broad', [bush(0x5b8c3a), bush(0x749f46)], greenery, { castShadow: true });
}

/** Lautan bukit pasir, tebing ngarai batu pasir, dan oasis berkilau di tepi lurusan 3 km. */
export function desertScenery(kit: SceneryKit): void {
  const { track, theme, center, reach } = kit;
  const terrain = kit.place(new CliffTerrain(track, theme, center, reach, desertLand, duneShade, DESERT_ROCK));

  // Air oasis biru kehijauan dan kabut debu tipis yang mengambang di dasar ngarai.
  const water = new Mesh(
    new PlaneGeometry(OASIS.width * 2.8, OASIS.depth * 2.6).rotateX(-Math.PI / 2),
    waterMaterial({ shallow: 0x3db6a6, deep: 0x156575, waves: 0.07, opacity: 0.92, reflection: 0.8 }),
  );
  water.position.set(OASIS.x, OASIS_WATER_LEVEL, OASIS.z);
  water.renderOrder = 1;
  kit.group.add(
    water,
    createMist({ color: 0xf4d7ab, layers: [-5.2, -1.8], opacity: 0.34, x: OASIS.x + 60, z: OASIS.z, size: 1500, from: -1100, full: -400 }),
  );

  plantOasis(kit, terrain);

  // Lengkungan batu pasir raksasa yang membingkai pemandangan di sisi lurusan 3 km.
  const archSpots: Placement[] = [
    [-468, 920, 1.05, 0.22],
    [-372, 260, 1.15, -0.28],
    [-472, -620, 1.1, 0.18],
    [-370, -1180, 0.95, -0.2],
  ]
    .filter(([x, z, scale]) => kit.clearance(x, z) > 22 * scale)
    .map(([x, z, scale, spin]) => ({ position: new Vector3(x, terrain.height(x, z) - 1.5, z), scale, spin }));
  kit.variety([sandstoneArch(1), sandstoneArch(2)], kit.settle(archSpots, 14), { castShadow: true, variation: 0.12 });

  // Hanya tanah yang tidak terlalu terjal dan tidak terendam oasis yang ditumbuhi tanaman gurun.
  kit.allowed = (x, z) => terrain.height(x, z) > OASIS_WATER_LEVEL + 0.9 && terrain.steepness(x, z) < 0.95;
  const farFromRoad = (radius: number) => (p: { position: { x: number; z: number }; scale: number }) =>
    kit.clearance(p.position.x, p.position.z) > radius * p.scale + 8;

  const mesas = [mesa(1), mesa(2), mesa(3)];
  kit.variety(mesas, kit.settle(kit.along(84, 34, 240, 0.55, 1.3).filter(farFromRoad(36)), 26), { castShadow: true, variation: 0.15, cell: 180 });
  kit.variety(
    [cactus([[1, 2, 1.7], [-1, 2.7, 1.3]]), cactus([[1, 1.7, 2.2]]), cactus([])],
    kit.settle(kit.along(540, 2.6, 110, 0.65, 1.45), 0.35),
    { castShadow: true, variation: 0.25 },
  );
  kit.variety(
    [rock(0xc27646, 1), rock(0xa85c35, 2, { squash: 0.55 }), rock(0xd18a58, 3), rock(0x944d2c, 4, { squash: 0.88 })],
    kit.settle(kit.along(920, 2.2, 125, 0.45, 3.1), 0.55),
    { castShadow: true, variation: 0.24 },
  );
  kit.plants('broad', [bush(0x9c8e50), bush(0xad8e49)], kit.along(420, 1.6, 65, 0.4, 1.05), { castShadow: true });
  kit.plants(
    'grass',
    [grass(0xcba65c, 1.05, 0.6), grass(0xbc954e, 0.85, 0.78)],
    [...kit.shoulder(1.8), ...kit.along(3200, 0.7, 44, 0.7, 1.55)],
    { detail: true },
  );
  kit.variety(mesas, kit.horizon(28, 280, 1.5, 3), { variation: 0.15, cell: 320 });

  // Elang gurun berputar di atas tebing utara, di atas oasis lurusan 3 km, dan di punggungan selatan.
  kit.group.add(
    createDrift(DRIFTS.dust),
    createBirds(new Vector3(-280, 24, 1100), 7, 0x3b2d22, 180, 74),
    createBirds(new Vector3(OASIS.x + 40, 0, OASIS.z), 9, 0x33271e, 140, 48),
    createBirds(new Vector3(-250, 18, -1050), 7, 0x423327, 170, 66),
  );
}
