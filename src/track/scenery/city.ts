import { BoxGeometry, ConeGeometry, DoubleSide, Group, PlaneGeometry, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeParts, part } from '../../core/parts';
import { ball, box, tube } from '../../core/smooth';
import { createBirds } from '../../effects/ambience';
import { facadeMaterial, SHOP_COUNT, shopMaterial, WINDOWS, type FacadeStyle } from './facades';
import { broadleaf, bush } from './meadow';
import { glowMaterial, type Placement, type SceneryKit } from './SceneryKit';

interface Building {
  size: number;
  floors: number;
  color: number;
  style: FacadeStyle;
}

const BUILDINGS: Building[] = [
  { size: 15, floors: 4, color: 0xa8583e, style: 'brick' },
  { size: 17, floors: 6, color: 0x8d95ad, style: 'concrete' },
  { size: 16, floors: 8, color: 0x8a5a6b, style: 'brick' },
  { size: 14, floors: 5, color: 0xc9a27a, style: 'concrete' },
  { size: 18, floors: 12, color: 0x5d6a94, style: 'glass' },
  { size: 15, floors: 5, color: 0xb98a55, style: 'brick' },
];

const FLOOR = 3.5;
const SHOP_HEIGHT = 4;
const BAY = 2.8;

/** Empat dinding dengan tekstur yang skalanya sama di gedung mana pun. */
function walls(size: number, bottom: number, height: number, uv: (side: number) => [u0: number, u1: number, v0: number, v1: number]): BufferGeometry {
  return mergeGeometries(
    [0, 1, 2, 3].map((side) => {
      const wall = new PlaneGeometry(size, height);
      const [u0, u1, v0, v1] = uv(side);
      const { uv: coordinates } = wall.attributes;
      for (let i = 0; i < 4; i++) coordinates.setXY(i, i % 2 ? u1 : u0, i < 2 ? v1 : v0);
      return wall.translate(0, bottom + height / 2, size / 2).rotateY((side * Math.PI) / 2);
    }),
  );
}

function buildingShapes({ size, floors }: Building, kind: number) {
  const height = floors * FLOOR;
  const bays = Math.floor(size / BAY);
  const upper = walls(size, SHOP_HEIGHT, height, (side) => {
    const shift = ((side * 3 + kind) % WINDOWS) / WINDOWS;
    return [shift, shift + bays / WINDOWS, 0, floors / WINDOWS];
  });
  const shops = walls(size + 0.5, 0, SHOP_HEIGHT, (side) => {
    const first = (side * 3 + kind * 2) % SHOP_COUNT;
    return [first / SHOP_COUNT, (first + 3) / SHOP_COUNT, 0, 1];
  });

  const trim = new Group();
  const top = SHOP_HEIGHT + height;
  trim.add(part(box(size + 1.1, 0.35, size + 1.1, 0.3), 0xcfc6b8, 0, SHOP_HEIGHT));
  trim.add(part(box(size + 1.3, 0.5, size + 1.3, 0.3), 0xbdb3a6, 0, top), part(box(size + 0.8, 0.9, size + 0.8, 0.2), 0x9a9088, 0, top + 0.5));
  trim.add(part(new BoxGeometry(size, 0.1, size), 0x4b4854, 0, top + 0.96));
  trim.add(part(box(3.4, 2.6, 3.2, 0.1), 0x8c8590, size * 0.2, top + 2.1, -size * 0.18));
  for (let i = 0; i < 3; i++) trim.add(part(box(1.3, 0.9, 1.1, 0.25), 0xaab0b8, -size * 0.28 + i * 1.8, top + 1.4, size * 0.24));
  if (kind % 2 === 0) {
    // Tangki air di atas empat kaki.
    for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) trim.add(part(tube(0.07, 0.07, 2), 0x4a4450, -size * 0.24 + x, top + 1.9, -size * 0.24 + z));
    trim.add(part(tube(1.25, 1.25, 2.1), 0x8a5f42, -size * 0.24, top + 3.9, -size * 0.24));
    trim.add(part(new ConeGeometry(1.4, 0.9, 28), 0x5a4a48, -size * 0.24, top + 5.4, -size * 0.24));
  } else {
    trim.add(part(tube(0.03, 0.07, 6), 0x3a3744, size * 0.3, top + 4, size * 0.05), part(ball(0.14), 0xff5a4a, size * 0.3, top + 7, size * 0.05));
  }
  return { upper, shops, trim: bakeParts(trim) };
}

function lampPost() {
  const pole = new Group();
  const iron = 0x2c2f3b;
  pole.add(part(tube(0.17, 0.22, 0.9), iron, 0, 0.45), part(tube(0.07, 0.11, 6.4), iron, 0, 3.6));
  // Lengan melengkung dari beberapa ruas.
  for (let i = 0; i < 6; i++) {
    const angle = (i / 5) * (Math.PI / 2);
    const segment = part(tube(0.055, 0.055, 0.62), iron, 0, 6.75 + Math.sin(angle) * 0.9, 1.1 - Math.cos(angle) * 1.1);
    segment.rotation.x = angle;
    pole.add(segment);
  }
  pole.add(part(tube(0.05, 0.05, 1), iron, 0, 7.66, 1.55).rotateX(Math.PI / 2), part(box(0.42, 0.16, 0.8, 0.8), iron, 0, 7.62, 2.2));
  return bakeParts(pole);
}

function trafficCone() {
  const cone = new Group();
  cone.add(part(box(0.5, 0.06, 0.5, 0.4), 0xd9531e, 0, 0.03), part(tube(0.05, 0.19, 0.72), 0xff6a24, 0, 0.42));
  cone.add(part(tube(0.107, 0.142, 0.18), 0xffffff, 0, 0.44));
  return bakeParts(cone);
}

export function cityScenery(kit: SceneryKit): void {
  kit.ground();
  // Gedung berjajar menghadap jalan. Lingkaran di sekelilingnya tidak boleh menyentuh gedung lain.
  const spots: Placement[][] = BUILDINGS.map(() => []);
  const taken: { x: number; z: number; radius: number }[] = [];
  const tryPlace = (x: number, z: number, spin: number) => {
    const kind = Math.floor(kit.random() * BUILDINGS.length);
    const radius = BUILDINGS[kind].size * 0.72;
    if (kit.clearance(x, z) < radius) return;
    if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.radius + radius - 4)) return;
    taken.push({ x, z, radius });
    spots[kind].push({ position: new Vector3(x, -0.15, z), scale: 1, spin });
  };
  for (const row of [14, 34, 56, 80]) {
    for (let i = 0; i < kit.track.samples.length; i += 4) {
      const s = kit.track.samples[i];
      for (const side of [-1, 1]) {
        const offset = side * (s.barrier + row);
        const spin = Math.atan2(s.tangent.x, s.tangent.z);
        tryPlace(s.position.x + s.right.x * offset, s.position.z + s.right.z * offset, spin);
      }
    }
  }
  const shopFront = shopMaterial();
  BUILDINGS.forEach((building, kind) => {
    const { upper, shops, trim } = buildingShapes(building, kind);
    const facade = facadeMaterial(building.style, building.color, kind + 1);
    kit.scatter(upper, 0xffffff, spots[kind], { castShadow: true, variation: 0.25, material: facade });
    kit.scatter(shops, 0xffffff, spots[kind], { castShadow: true, material: shopFront });
    kit.scatter(trim, 0xffffff, spots[kind], { castShadow: true, variation: 0.2 });
  });

  // Lampu jalan, bergantian kiri dan kanan, masing-masing dengan genangan cahaya di aspal.
  const lamps: Placement[] = [];
  const every = Math.round(24 / kit.track.spacing);
  for (let i = 0; i < kit.track.samples.length; i += every) {
    const s = kit.track.samples[i];
    const side = (i / every) % 2 ? 1 : -1;
    const position = s.position.clone().addScaledVector(s.right, side * (s.barrier + 0.7));
    if (kit.clearance(position.x, position.z) < 0.3) continue;
    lamps.push({
      position,
      scale: 1,
      spin: Math.atan2(-side * s.right.x, -side * s.right.z),
    });
  }
  kit.scatter(lampPost(), 0xffffff, lamps, { castShadow: true });
  kit.scatter(box(0.34, 0.06, 0.66, 0.5).translate(0, 7.53, 2.2), 0xffedbd, lamps, { glow: true });
  kit.scatter(new PlaneGeometry(13, 13).rotateX(-Math.PI / 2).translate(0, 0.06, 3), 0xffffff, lamps, { material: glowMaterial(0xffb765, 0.3) });
  // Dua bidang bersilangan, jadi pendarnya terlihat dari segala arah.
  const halo = mergeGeometries([new PlaneGeometry(2.6, 2.6), new PlaneGeometry(2.6, 2.6).rotateY(Math.PI / 2)]).translate(0, 7.5, 2.2);
  const haloMaterial = glowMaterial(0xffc880, 0.5);
  haloMaterial.side = DoubleSide;
  kit.scatter(halo, 0xffffff, lamps, { material: haloMaterial });

  kit.plants('broad', [broadleaf(0x6b8a4a, 0x4b3830, 0.85), broadleaf(0x7d8f4c, 0x4b3830, 0.8)], kit.along(80, 1.6, 5, 0.6, 0.85), { castShadow: true });
  kit.plants('broad', [bush(0x5f7f48)], kit.along(90, 1.2, 4, 0.5, 0.8), { castShadow: true });
  kit.scatter(trafficCone(), 0xffffff, kit.shoulder(0.12, 0.9, 1.1), { castShadow: true });

  // Kota yang lebih jauh, hanya siluet dengan jendela menyala.
  const far = facadeMaterial('glass', 0x6b648c, 40);
  [18, 26, 36].forEach((floors, i) => {
    const tower = walls(30, -4, floors * FLOOR, () => [0, 10 / WINDOWS, 0, floors / WINDOWS]);
    kit.scatter(tower, 0xffffff, kit.horizon(18, 90 + i * 30, 0.8, 1.2), { material: far, variation: 0.25 });
  });
  kit.group.add(createBirds(kit.center, 9, 0x3a3546, 120, 48));
}
