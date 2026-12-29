import { ConeGeometry, Group, MathUtils, Matrix4, Mesh, PlaneGeometry, Vector3, type BufferGeometry } from 'three';
import { bakeParts, part } from '../../core/parts';
import { ball, box, tube } from '../../core/smooth';
import { createBirds } from '../../effects/ambience';
import { bush, grass } from './meadow';
import type { PlantBuilder } from './plants';
import { peak, rock } from './rocks';
import { SHORE } from './shore';
import type { Placement, SceneryKit } from './SceneryKit';
import { waterMaterial } from './water';

const SEA_LEVEL = -0.75;

const palm = (lean: number, green: number) => (plant: PlantBuilder) => {
  // Batang melengkung dari banyak ruas pendek yang saling menutup.
  const segments = 11;
  let x = 0;
  for (let i = 0; i < segments; i++) {
    const tilt = lean * (i / segments);
    const ringed = new Matrix4().makeTranslation(x, i * 0.64 + 0.1, 0).multiply(new Matrix4().makeRotationZ(-tilt));
    plant.solid(tube(0.24 - i * 0.008, 0.2 - i * 0.008, 0.72), i % 2 ? 0x94744f : 0x866743, ringed);
    x += Math.sin(tilt) * 0.64;
  }
  const crown = segments * 0.64;
  for (let i = 0; i < 6; i++) plant.frond(x, crown, i * 1.05 + 0.4, 3.1, green, 0.95);
  for (let i = 0; i < 7; i++) plant.frond(x, crown - 0.05, i * 0.9, 3.5, green, 0.45);
  for (let i = 0; i < 4; i++) {
    plant.solid(ball(0.2), 0x6b4a2b, new Matrix4().makeTranslation(x + Math.cos(i * 1.6) * 0.28, crown - 0.3, Math.sin(i * 1.6) * 0.28));
  }
};

function umbrella(color: number) {
  const group = new Group();
  group.add(part(tube(0.045, 0.045, 2.7), 0xf6f2ea, 0, 1.3), part(ball(0.08), 0xf6f2ea, 0, 3.08));
  for (let i = 0; i < 10; i++) {
    const slice = part(ball(2.1, (i / 10) * Math.PI * 2, Math.PI / 5, 0, 0.95), i % 2 ? 0xffffff : color, 0, 1.9);
    slice.scale.y = 0.55;
    group.add(slice);
  }
  // Kursi santai dan handuk.
  const back = part(box(0.75, 0.1, 0.95, 0.8), color, 1.5, 0.62, -0.75);
  back.rotation.x = 0.75;
  group.add(part(box(0.75, 0.1, 1.4, 0.8), color, 1.5, 0.34, 0.3), back, part(box(0.8, 0.05, 1.9), 0xf3e6c0, -1.4, 0.04, 0.2));
  for (const [x, z] of [[1.2, 0.8], [1.8, 0.8], [1.2, -0.3], [1.8, -0.3]]) group.add(part(tube(0.03, 0.03, 0.34), 0xc9ced6, x, 0.17, z));
  return bakeParts(group);
}

function hut(wall: number) {
  const group = new Group();
  for (let i = 0; i < 12; i++) group.add(part(box(0.36, 2.8, 0.14, 0.4), i % 2 ? wall : 0xf3e2bd, -2.06 + i * 0.375, 1.9, 1.95));
  group.add(part(box(4.5, 2.8, 3.8, 0.05), wall, 0, 1.9, 0), part(box(1.1, 2, 0.12, 0.2), 0x2b7f8a, -0.9, 1.5, 2.05), part(box(1.1, 0.9, 0.12, 0.2), 0x9fd4ea, 1, 2, 2.05));
  group.add(part(box(5.6, 0.18, 5.6, 0.3), 0x9c7448, 0, 0.42, 0.5));
  for (const x of [-2.4, 2.4]) for (const z of [-2, 3]) group.add(part(tube(0.1, 0.1, 1), 0x86623c, x, 0, z));
  for (const x of [-2.4, 2.4]) group.add(part(tube(0.07, 0.07, 3), 0x86623c, x, 1.9, 3));
  // Atap jerami bertumpuk tiga lapis.
  for (let i = 0; i < 3; i++) {
    const roof = part(new ConeGeometry(4.6 - i * 1.25, 1.5, 28, 1), [0xb48a4e, 0xc39a5a, 0xcfa868][i], 0, 3.9 + i * 0.75, 0.4);
    group.add(roof);
  }
  return bakeParts(group);
}

/** Lambung perahu: bola yang diruncingkan ke depan dan dipotong datar di atas. */
function sailboat(sailColor: number) {
  const group = new Group();
  const hull = ball(1) as BufferGeometry;
  const { position } = hull.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const taper = 1 - Math.max(0, z) ** 2 * 0.75;
    position.setXYZ(i, x * taper, Math.min(y, 0.25) * 0.9, z * 3.4);
  }
  hull.computeVertexNormals();
  group.add(part(hull, 0xffffff, 0, 0.45), part(box(1.3, 0.1, 4.2, 0.3), 0xb98a57, 0, 0.7, -0.4), part(tube(0.05, 0.08, 8.2), 0x8a6a48, 0, 4.4, 0.3));
  for (const [length, z, height] of [[3, -0.2, 7], [1.9, 2.4, 5.4]]) {
    const sail = new PlaneGeometry(length, height, 6, 8);
    const p = sail.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const up = p.getY(i) / height + 0.5;
      const back = (0.5 - p.getX(i) / length) * (1 - up * 0.96);
      // Layar menggembung ditiup angin.
      p.setXYZ(i, Math.sin(back * Math.PI) * 0.45 * (1 - up), up * height, -back * length);
    }
    sail.computeVertexNormals();
    group.add(part(sail, z > 0 ? 0xffffff : sailColor, 0.05, 1.2, z));
  }
  return bakeParts(group);
}

/** Hamparan laut sampai ke kaki langit. */
function sea(kit: SceneryKit): Mesh {
  const width = 2600;
  const mesh = new Mesh(
    new PlaneGeometry(width, 6000).rotateX(-Math.PI / 2),
    waterMaterial({ shallow: 0x59d0cb, deep: 0x0f6fa3, waves: 0.2, opacity: 0.96, shore: SHORE + 6 }),
  );
  mesh.position.set(SHORE + 14 - width / 2, SEA_LEVEL, kit.center.z);
  mesh.receiveShadow = true;
  return mesh;
}

export function beachScenery(kit: SceneryKit): void {
  // Pasir menurun landai ke laut dan terus ke dasarnya.
  kit.ground((x, _z, height) => {
    const slope = MathUtils.smoothstep(SHORE + 18 - x, 0, 40);
    return MathUtils.lerp(height, -3.4, slope);
  });
  kit.allowed = (x) => x > SHORE + 10;
  kit.group.add(sea(kit));

  kit.plants('frond', [palm(0.45, 0x5f9a3f), palm(0.2, 0x6da646), palm(0.7, 0x568f3c)], kit.along(330, 2.5, 90, 0.85, 1.35), { castShadow: true, variation: 0.22 });
  kit.variety([umbrella(0xe8503f), umbrella(0x2bb3c0), umbrella(0xf2a72e)], kit.settle(kit.along(75, 4, 15, 0.9, 1.15), 1.6), { castShadow: true, variation: 0.1 });
  kit.variety([hut(0xf0b35a), hut(0x6fc0c4), hut(0xef8f77)], kit.settle(kit.along(34, 8, 45, 0.9, 1.25), 2), { castShadow: true, variation: 0.12 });
  kit.variety([rock(0xb3a58a, 1), rock(0xa2967e, 2)], kit.along(110, 2, 70, 0.35, 1.6), { castShadow: true, variation: 0.2 });
  kit.plants('broad', [bush(0x7da04c), bush(0x8fae58)], kit.along(190, 2, 80, 0.6, 1.5), { castShadow: true });
  kit.plants('grass', [grass(0xa9b665, 1.1, 0.75), grass(0xbdbb74, 1, 0.6)], [...kit.shoulder(1.3), ...kit.along(1800, 0.5, 45, 0.7, 1.6)], { detail: true });

  const boats = Array.from({ length: 16 }, (): Placement => ({
    position: new Vector3(SHORE - kit.between(45, 260), SEA_LEVEL - 0.1, kit.center.z + kit.between(-480, 480)),
    scale: kit.between(1, 1.9),
    spin: kit.random() * 6,
  }));
  kit.variety([sailboat(0xff8a5c), sailboat(0xf4f1e6), sailboat(0x4f9fd6)], boats, { variation: 0.05 });
  const island = (seed: number) => peak({ radius: 125, height: 50, base: 0x86a862, rock: 0x6f9a58, cap: 0x7fae66, capFrom: 0.7, rugged: 0.35, seed });
  kit.variety([island(1), island(2), island(3)], kit.horizon(28, 240, 0.7, 1.5), { variation: 0.12 });
  // Pulau kecil di kejauhan laut.
  const isles = Array.from({ length: 6 }, (_, i): Placement => ({
    position: new Vector3(SHORE - kit.between(420, 640), SEA_LEVEL - 6, kit.center.z - 600 + i * 240),
    scale: kit.between(0.35, 0.8),
    spin: i,
  }));
  kit.variety([island(5), island(6)], isles);
  kit.group.add(createBirds(new Vector3(SHORE - 10, 0, kit.center.z), 18, 0xf4f6f8, 260, 16));
}

