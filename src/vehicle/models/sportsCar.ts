import { Group } from 'three';
import { gloss, matte, mergeParts, metal, part } from '../../core/parts';
import { box, puck, ring, tube } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { CarSway, Wheels } from './motion';
import { rod } from './shapes';
import { Shell } from './shell';

const [PAINT, STRIPE, GLASS, CARBON, BLACK, ALLOY] = [
  gloss(0xc9101c, 0.13), gloss(0xf5f3ee, 0.2), gloss(0x0d141c, 0.05), gloss(0x17191d, 0.38), matte(0x0c0d10), metal(0xc8cdd5, 0.24),
];
const [LAMP, TAIL_LAMP] = [gloss(0xf6fbff, 0.05), gloss(0xff2a20, 0.1)];

const WHEEL_RADIUS = 0.43;
const [FRONT, REAR, TRACK] = [1.36, -1.3, 0.98];

const BODY = new Shell(
  [
    [-2.2, 0.94, 0.9], [-2.08, 1.02, 1.03], [-1.3, 1.04, 1.16], [-0.45, 0.97, 1.07], [0.35, 0.96, 1.05],
    [1.0, 0.95, 1.09], [1.36, 0.91, 1.11], [1.85, 0.74, 1.05], [2.16, 0.58, 0.92], [2.28, 0.46, 0.74],
  ],
  {
    bottom: 0.24,
    squareness: 3.6,
    arches: [FRONT, REAR].map((z) => ({ z, y: WHEEL_RADIUS, radius: WHEEL_RADIUS + 0.07 })),
    fenders: [
      { z: FRONT - 0.03, x: 0.82, height: 0.13, length: 0.5 },
      { z: REAR, x: 0.86, height: 0.14, length: 0.62 },
    ],
  },
);

const CABIN = new Shell(
  [[-1.75, 0.95, 0.42], [-1.2, 1.2, 0.62], [-0.55, 1.45, 0.76], [0, 1.5, 0.8], [0.4, 1.38, 0.8], [0.85, 1.1, 0.76], [1.12, 0.93, 0.66]],
  { bottom: 0.72, squareness: 2.7 },
);

/** Mobil sport: rendah, lebar, bersayap, dan sama cepatnya dengan yang lain. */
export function createSportsCar(): VehicleModel {
  const root = new Group();
  const parts = new Group();

  parts.add(part(BODY.body(), PAINT), part(CABIN.body(), GLASS));
  // Rangka bawah menutup celah di antara roda.
  parts.add(part(box(1.24, 0.52, 3.6, 0.2), BLACK, 0, 0.5, -0.2));

  // Atap sewarna bodi, lalu garis balap dari moncong sampai ekor.
  parts.add(part(CABIN.decal([-0.55, 0.55], [-1.45, 0.22], 0.012), PAINT));
  for (const side of [-1, 1]) {
    const across: [number, number] = side > 0 ? [0.07, 0.3] : [-0.3, -0.07];
    parts.add(part(BODY.decal(across, [1.08, 2.2]), STRIPE));
    parts.add(part(CABIN.decal(across, [-1.45, 0.22], 0.02), STRIPE));
    parts.add(part(BODY.decal(across, [-2.12, -1.7]), STRIPE));

    // Lampu depan sipit di atas bingkai gelap.
    const lamp: [number, number] = side > 0 ? [0.5, 0.86] : [-0.86, -0.5];
    const frame: [number, number] = side > 0 ? [0.44, 0.9] : [-0.9, -0.44];
    parts.add(part(BODY.decal(frame, [2.0, 2.26], 0.006, -0.32), CARBON), part(BODY.decal(lamp, [2.07, 2.2], 0.014, -0.32), LAMP));
    // Lubang angin kap mesin.
    const vent: [number, number] = side > 0 ? [0.4, 0.64] : [-0.64, -0.4];
    for (const z of [1.34, 1.45, 1.56]) parts.add(part(BODY.decal(vent, [z, z + 0.055], 0.01, -0.15), BLACK));

    // Lubang udara samping, ambang pintu, dan spion.
    parts.add(part(box(0.1, 0.27, 0.42, 0.5).rotateX(0.28), BLACK, side * 1.045, 0.68, -0.56));
    parts.add(part(box(0.16, 0.12, 1.62, 0.6), CARBON, side * 1.02, 0.29, 0.03));
    parts.add(rod([side * 0.74, 1.04, 0.62], [side * 1.02, 1.17, 0.58], 0.025, CARBON), part(box(0.24, 0.14, 0.13, 0.9), PAINT, side * 1.08, 1.19, 0.57));

    // Bibir lengkungan roda.
    for (const [z, x] of [[FRONT, 1.075], [REAR, 1.115]]) {
      parts.add(part(ring(WHEEL_RADIUS + 0.075, 0.026, Math.PI).rotateY(Math.PI / 2), CARBON, side * x, WHEEL_RADIUS, z));
    }

    // Knalpot ganda dan sirip di bawah ekor.
    for (const x of [0.24, 0.42]) {
      parts.add(part(tube(0.075, 0.075, 0.24, true).rotateX(Math.PI / 2), ALLOY, side * x, 0.42, -2.17), part(tube(0.068, 0.068, 0.2).rotateX(Math.PI / 2), BLACK, side * x, 0.42, -2.16));
    }
    for (const x of [0.12, 0.6, 0.78]) parts.add(part(box(0.03, 0.2, 0.34), CARBON, side * x, 0.32, -2.1));

    // Tiang dan ujung sayap.
    parts.add(part(box(0.05, 0.5, 0.2, 0.5).rotateX(-0.25), CARBON, side * 0.6, 1.26, -1.88), part(box(0.045, 0.27, 0.54, 0.6), PAINT, side * 1.1, 1.5, -1.98));
  }
  parts.add(part(box(2.2, 0.06, 0.44, 0.9).rotateX(0.1), CARBON, 0, 1.53, -1.98));

  // Moncong: mulut lebar dan bibir bawah. Ekor: panel gelap dengan lampu memanjang.
  parts.add(part(box(1.1, 0.15, 0.2, 0.8), BLACK, 0, 0.4, 2.2), part(box(1.62, 0.045, 0.36, 0.8), CARBON, 0, 0.225, 2.08));
  parts.add(part(box(1.62, 0.34, 0.06, 0.8), CARBON, 0, 0.7, -2.19), part(box(1.5, 0.075, 0.05, 0.9), TAIL_LAMP, 0, 0.8, -2.215));
  parts.add(part(box(1.5, 0.16, 0.3, 0.6), CARBON, 0, 0.34, -2.08));

  const body = mergeParts(parts);
  root.add(body);

  const wheels = new Wheels(root, 0.36);
  const wheel = sportWheel();
  for (const side of [-1, 1]) {
    wheels.add(wheel, WHEEL_RADIUS, side * TRACK, FRONT, true);
    wheels.add(wheel, WHEEL_RADIUS, side * TRACK, REAR);
  }

  // Suspensinya keras: badannya jauh lebih tenang daripada mobil lain.
  const sway = new CarSway(body, 0.005, 0.4);
  return {
    root,
    animate(motion, dt) {
      wheels.update(motion, dt);
      sway.update(motion, dt);
    },
  };
}

/** Ban lebar dengan pelek palang lima ganda. */
function sportWheel() {
  const wheel = new Group();
  wheel.add(part(puck(WHEEL_RADIUS, 0.34, 0.4).rotateZ(Math.PI / 2), matte(0x1a1b1f)));
  for (const side of [-1, 1]) {
    wheel.add(part(tube(0.31, 0.31, 0.02).rotateZ(Math.PI / 2), BLACK, side * 0.165));
    wheel.add(part(ring(0.305, 0.022).rotateY(Math.PI / 2), ALLOY, side * 0.172));
    wheel.add(part(tube(0.055, 0.07, 0.05).rotateZ(-side * (Math.PI / 2)), PAINT, side * 0.19));
    for (let i = 0; i < 5; i++) {
      for (const spread of [-0.13, 0.13]) {
        const [a, b] = [(i / 5) * Math.PI * 2, (i / 5) * Math.PI * 2 + spread];
        wheel.add(rod([side * 0.182, Math.cos(a) * 0.05, Math.sin(a) * 0.05], [side * 0.175, Math.cos(b) * 0.3, Math.sin(b) * 0.3], 0.018, ALLOY));
      }
    }
  }
  return mergeParts(wheel);
}
