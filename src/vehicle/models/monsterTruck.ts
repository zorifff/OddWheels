import { Group, Shape, ShapeGeometry, type BufferGeometry, type Mesh } from 'three';
import { gloss, matte, mergeParts, metal, part, type Paint } from '../../core/parts';
import { ball, box, puck, ring, tube, withDetail } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { Bounce, Wheels, Wobble } from './motion';
import { knobbyWheel, rod } from './shapes';
import { Shell } from './shell';

const [PURPLE, DEEP, CHROME, BLACK, GLASS] = [gloss(0x6d22c9, 0.14), gloss(0x3c1180, 0.25), metal(0xd6dbe2, 0.18), matte(0x17181c), gloss(0x101722, 0.05)];
const [FIRE, EMBER, SPARK, LAMP, SPRING] = [gloss(0xff7a14, 0.25), gloss(0xffb81f, 0.25), gloss(0xffea6b, 0.25), gloss(0xfffbe8, 0.05), gloss(0xb6f03c, 0.3)];

const WHEEL_RADIUS = 0.94;
const [FRONT, REAR, TRACK] = [1.24, -1.24, 1.16];
/** Badannya bergoyang di sekitar titik ini, tepat di atas pegas. */
const PIVOT = 1.35;
const FLOOR = 1.52;
const HALF = 0.93;

const BODY = new Shell(
  [[-2.1, 2.24, 0.88], [-2.0, 2.32, HALF], [0.7, 2.32, HALF], [1.5, 2.26, HALF], [1.95, 2.12, 0.9], [2.1, 1.96, 0.84]],
  { bottom: FLOOR, squareness: 6, arches: [FRONT, REAR].map((z) => ({ z, y: WHEEL_RADIUS + 0.22, radius: 0.85 })) },
);
const CAB = new Shell([[-0.66, 2.84, 0.76], [-0.5, 2.98, 0.82], [0.3, 2.99, 0.82], [0.62, 2.78, 0.82], [1.12, 2.3, 0.8]], { bottom: 2.0, squareness: 5 });

/** Pikap di atas roda raksasa. Tinggi, berisik, dan memantul, tetapi tidak lebih cepat dari siapa pun. */
export function createMonsterTruck(): VehicleModel {
  const root = new Group();
  const chassis = new Group();
  addChassis(chassis);
  root.add(mergeParts(chassis));

  const springs = new Group();
  springs.position.y = PIVOT;
  root.add(springs);
  const parts = new Group();
  parts.position.y = -PIVOT;
  parts.add(part(BODY.body(), PURPLE), part(CAB.body(), PURPLE), part(box(1.0, 0.24, 3.6), BLACK, 0, 1.48, 0));
  addCab(parts);
  addNose(parts);
  addBed(parts);
  for (const side of [-1, 1]) addFlames(parts, side);
  const body = mergeParts(new Group().add(parts));
  springs.add(body);

  // Keempat pegasnya memendek dan memanjang mengikuti badannya.
  const coils = mergeParts(withDetail(0.7, suspension));
  coils.position.y = WHEEL_RADIUS;
  root.add(coils);

  const wheel = knobbyWheel(WHEEL_RADIUS, 0.62, 15, SPARK, CHROME);
  const wheels = new Wheels(root, 0.24);
  for (const side of [-1, 1]) {
    wheels.add(wheel, WHEEL_RADIUS, side * TRACK, FRONT, true);
    wheels.add(wheel, WHEEL_RADIUS, side * TRACK, REAR);
  }

  const bounce = new Bounce(springs, 0.13);
  const sway = new Wobble(body, 150, 3.6);
  return {
    root,
    animate(motion, dt) {
      wheels.update(motion, dt);
      bounce.update(motion, dt);
      sway.update(motion, dt);
      coils.scale.y = 1 + bounce.offset / COIL_LENGTH;
    },
  };
}

const COIL_LENGTH = 0.56;

function suspension(): Group {
  const coils = new Group();
  for (const x of [-0.56, 0.56]) {
    for (const z of [FRONT, REAR]) {
      coils.add(part(tube(0.045, 0.045, COIL_LENGTH), CHROME, x, COIL_LENGTH / 2, z));
      for (let i = 0; i < 6; i++) {
        const turn = part(ring(0.11, 0.025).rotateX(Math.PI / 2 + 0.16), SPRING, x, 0.05 + (i * (COIL_LENGTH - 0.08)) / 5, z);
        coils.add(turn);
      }
    }
  }
  return coils;
}

/** Poros, gardan, dan batang penahan. Bagian ini tidak ikut memantul. */
function addChassis(parts: Group): void {
  for (const z of [FRONT, REAR]) {
    parts.add(rod([-TRACK, WHEEL_RADIUS, z], [TRACK, WHEEL_RADIUS, z], 0.1, BLACK), part(ball(0.23), CHROME, 0.1, WHEEL_RADIUS, z));
    for (const side of [-1, 1]) parts.add(rod([side * 0.4, WHEEL_RADIUS, z], [side * 0.3, 1.24, 0], 0.045, SPRING));
  }
  parts.add(part(box(0.72, 0.18, 0.9), BLACK, 0, 1.24, 0), rod([0, WHEEL_RADIUS, REAR], [0, 1.2, 0], 0.05, CHROME), rod([0, WHEEL_RADIUS, FRONT], [0, 1.2, 0], 0.05, CHROME));
}

function addCab(parts: Group): void {
  parts.add(part(CAB.decal([-0.66, 0.66], [0.46, 0.98], 0.014), GLASS), part(box(1.3, 0.4, 0.04, 0.5), GLASS, 0, 2.62, -0.65));
  for (const side of [-1, 1]) {
    parts.add(part(box(0.04, 0.4, 0.86, 0.5), GLASS, side * 0.815, 2.6, -0.08), part(box(0.05, 0.05, 0.18, 0.9), CHROME, side * 0.945, 2.16, -0.34));
    parts.add(rod([side * 0.8, 2.4, 0.62], [side * 1.02, 2.48, 0.62], 0.022, CHROME), part(box(0.16, 0.2, 0.06, 0.8), CHROME, side * 1.08, 2.52, 0.62));
    // Knalpot tegak di belakang kabin.
    parts.add(rod([side * 0.72, 2.2, -0.86], [side * 0.72, 3.1, -0.86], 0.07, CHROME), rod([side * 0.72, 3.08, -0.86], [side * 0.72, 3.24, -0.98], 0.07, CHROME), part(tube(0.05, 0.05, 0.02).rotateX(-0.64), BLACK, side * 0.72, 3.25, -0.985));
  }
  // Deretan lampu di atap.
  parts.add(part(box(1.36, 0.06, 0.1, 0.8), BLACK, 0, 3.02, 0.1));
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.29;
    parts.add(part(tube(0.12, 0.09, 0.12).rotateX(Math.PI / 2), BLACK, x, 3.13, 0.1), part(puck(0.105, 0.04).rotateX(Math.PI / 2), LAMP, x, 3.13, 0.165));
  }
}

/** Moncong galak: gril bergigi, pemasukan udara di kap mesin, dan bumper pipa. */
function addNose(parts: Group): void {
  parts.add(part(box(1.44, 0.36, 0.08, 0.6), BLACK, 0, 1.88, 2.08));
  for (let i = 0; i < 6; i++) {
    const tooth = part(tube(0.07, 0.008, 0.2), CHROME, (i - 2.5) * 0.15, 1.93, 2.13);
    tooth.scale.z = 0.5;
    parts.add(tooth);
  }
  parts.add(part(box(0.56, 0.24, 0.5, 0.5), CHROME, 0, 2.4, 1.42), part(box(0.44, 0.14, 0.06, 0.5), BLACK, 0, 2.42, 1.67));
  for (const side of [-1, 1]) {
    // Lampu sipit yang miring, supaya mukanya tampak marah.
    const eye = part(box(0.34, 0.15, 0.08, 0.7), LAMP, side * 0.6, 1.95, 2.12);
    eye.rotation.z = side * 0.3;
    const brow = part(box(0.42, 0.07, 0.12, 0.7), DEEP, side * 0.59, 2.06, 2.12);
    brow.rotation.z = side * 0.3;
    parts.add(eye, brow, rod([side * 0.46, 1.52, 1.9], [side * 0.46, 1.6, 2.2], 0.05, CHROME), rod([side * 0.46, 1.6, 2.2], [side * 0.34, 1.84, 2.2], 0.04, CHROME));
  }
  parts.add(rod([-0.82, 1.6, 2.18], [0.82, 1.6, 2.18], 0.06, CHROME), rod([-0.34, 1.84, 2.2], [0.34, 1.84, 2.2], 0.04, CHROME));
}

/** Bak belakang dengan palang guling dan ban cadangan kecil. Sisi yang dilihat pemain. */
function addBed(parts: Group): void {
  parts.add(part(box(1.5, 0.04, 1.16, 0), BLACK, 0, 2.33, -1.4));
  for (const side of [-1, 1]) {
    parts.add(part(box(0.12, 0.1, 1.3, 0.7), DEEP, side * 0.8, 2.35, -1.36), rod([side * 0.62, 2.3, -1.05], [side * 0.56, 2.82, -1.05], 0.045, CHROME), rod([side * 0.56, 2.82, -1.05], [side * 0.62, 2.3, -1.85], 0.04, CHROME));
    parts.add(part(box(0.13, 0.34, 0.06, 0.6), gloss(0xff2a20, 0.12), side * 0.72, 2.02, -2.08), part(box(0.13, 0.1, 0.06, 0.6), gloss(0xffa62e, 0.12), side * 0.72, 1.78, -2.08));
  }
  parts.add(rod([-0.56, 2.82, -1.05], [0.56, 2.82, -1.05], 0.045, CHROME), part(box(1.62, 0.1, 0.12, 0.7), DEEP, 0, 2.33, -2.0));
  parts.add(rod([-0.84, 1.58, -2.12], [0.84, 1.58, -2.12], 0.065, CHROME), part(box(0.2, 0.18, 0.14), BLACK, 0, 1.52, -2.12));
  // Api besar di pintu bak.
  for (const [scale, color, depth] of [[1, FIRE, 0], [0.68, EMBER, 0.012], [0.38, SPARK, 0.024]] as [number, Paint, number][]) {
    const fire = part(blaze(), color, 0, 1.72, -2.108 - depth);
    fire.rotation.y = Math.PI;
    fire.scale.set(scale, scale, 1);
    parts.add(fire);
  }
}

/** Lidah api yang menjilat dari roda depan ke belakang. */
function addFlames(parts: Group, side: number): void {
  for (const [size, color, lift] of [[1, FIRE, 0.004], [0.72, EMBER, 0.012], [0.42, SPARK, 0.02]] as [number, Paint, number][]) {
    parts.add(flames(side, size, color, lift));
  }
}

/** Gambar api yang ditempelkan ke sisi bodi: runcing ke belakang, tebal di moncong. */
function flames(side: number, size: number, color: Paint, lift: number): Mesh {
  const shape = new Shape();
  const [front, low, high] = [1.05, 2.12 - size * 0.12, 2.12 + size * 0.15];
  shape.moveTo(front, low);
  const tongues = [0.62, 1.25, 0.86, 1.45, 0.7];
  const step = (high - low) / tongues.length;
  tongues.forEach((length, i) => {
    const y = low + i * step;
    shape.quadraticCurveTo(front - length * size, y, front - length * size * 1.5, y + step * 0.75);
    shape.quadraticCurveTo(front - length * size * 0.7, y + step * 0.6, front - 0.1 * size, y + step);
  });
  shape.lineTo(front, high);
  return part(ontoSide(new ShapeGeometry(shape, 8), side, lift), color);
}

/** Gambar datar (x, y) dipindahkan ke sisi bodi, mengikuti lekuknya. */
function ontoSide(geometry: BufferGeometry, side: number, lift: number): BufferGeometry {
  const { position, normal } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y] = [position.getX(i), position.getY(i)];
    position.setXYZ(i, side * (BODY.widthAt(y, x) + lift + 0.006), y, x);
    normal.setXYZ(i, side, 0, 0);
  }
  const index = geometry.index!;
  // Menukar x dan z membalik arah segitiganya, jadi sisi kiri dan kanan butuh urutan berbeda.
  if (side > 0) for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 2));
    index.setX(i + 2, a);
  }
  return geometry;
}

/** Kobaran api simetris, titik asalnya di tengah bawah. */
function blaze(): ShapeGeometry {
  const fire = new Shape();
  fire.moveTo(-0.44, 0);
  const tips: [number, number, number][] = [[-0.42, 0.3, -0.27], [-0.2, 0.44, -0.1], [0, 0.56, 0.1], [0.2, 0.44, 0.27], [0.42, 0.3, 0.44]];
  for (const [x, y, next] of tips) {
    fire.quadraticCurveTo(x - 0.07, y * 0.5, x, y);
    fire.quadraticCurveTo(x + 0.08, y * 0.45, next, next === 0.44 ? 0 : 0.14);
  }
  return new ShapeGeometry(fire, 8);
}
