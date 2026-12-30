import { Group, Vector3 } from 'three';
import { gloss, matte, mergeParts, metal, part } from '../../core/parts';
import { ball, box, puck, ring, tube } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { Bounce, Wheels, Wobble } from './motion';
import { Person } from './Person';
import { clearPanes, knobbyWheel, rod } from './shapes';

const [OLIVE, DEEP, CANVAS, STEEL, BLACK, SEAT] = [gloss(0x74803a, 0.5), gloss(0x565f2b, 0.55), matte(0xb9a778), metal(0xaeb3b8, 0.4), matte(0x1d1f22), matte(0x4a3b2a)];
const [LAMP, GLASS, CAN] = [gloss(0xfff6d8, 0.06), gloss(0xbfd9dc, 0.08), gloss(0xb5412f, 0.45)];

const WHEEL_RADIUS = 0.52;
const [FRONT, REAR, TRACK] = [1.22, -1.12, 0.98];
/** Badannya bergoyang di sekitar titik ini, setinggi poros roda. */
const PIVOT = 0.6;
/** Kaca depannya sedikit rebah ke belakang. */
const SCREEN_TILT = -0.16;

/** Mobil hutan yang mengotak: atap terbuka, ban serep, dan suspensi yang empuk sekali. */
export function createOffRoader(): VehicleModel {
  const root = new Group();
  const springs = new Group();
  springs.position.y = PIVOT;
  root.add(springs);
  const parts = new Group();
  parts.position.y = -PIVOT;

  parts.add(part(box(1.05, 0.22, 3.6), BLACK, 0, 0.66, 0));
  addCabin(parts);
  addNose(parts);
  addTail(parts);
  const shell = new Group().add(parts);
  const body = mergeParts(shell);
  springs.add(body);

  const pane = part(box(1.46, 0.5, 0.03, 0), GLASS, 0, 1.46 - PIVOT + 0.3, 0.32 + 0.3 * Math.sin(SCREEN_TILT));
  pane.rotation.x = SCREEN_TILT;
  body.add(clearPanes(pane));

  const driver = new Person({ skin: 0xb9794c, shirt: 0xc9b27c, pants: 0x5b5a3c, shoes: 0x3a2a1e, headwear: 'cowboy', accent: 0x8a7443 });
  driver.root.scale.setScalar(1.25);
  driver.root.position.set(-0.4, -PIVOT, 0);
  driver.pelvis.position.set(0, 0.92, -0.38);
  for (const leg of driver.legs) {
    leg.upper.rotation.x = -1.4;
    leg.lower.rotation.x = 0.9;
  }
  driver.holdWithArms(new Vector3(0, 1.28, 0.08));
  body.add(driver.root);

  // Antena panjang yang melecut.
  const whip = new Group();
  whip.add(rod([0, 0, 0], [0, 1.25, 0], 0.012, BLACK), part(box(0.02, 0.16, 0.26, 0), 0xf0642c, 0, 1.16, -0.13));
  const antenna = mergeParts(whip);
  antenna.position.set(0.8, 1.5 - PIVOT, -1.55);
  body.add(antenna);

  const wheel = knobbyWheel(WHEEL_RADIUS, 0.36, 13, OLIVE, STEEL);
  const wheels = new Wheels(root, 0.42);
  for (const side of [-1, 1]) {
    wheels.add(wheel, WHEEL_RADIUS, side * TRACK, FRONT, true);
    wheels.add(wheel, WHEEL_RADIUS, side * TRACK, REAR);
  }

  const bounce = new Bounce(springs, 0.045);
  const sway = new Wobble(body, 125, 4.5);
  const whipping = new Wobble(antenna, 70, 2.5);
  return {
    root,
    animate(motion, dt) {
      wheels.update(motion, dt);
      bounce.update(motion, dt);
      sway.update(motion, dt);
      whipping.update(motion, dt);
      driver.head.rotation.y = -motion.steer * 0.35;
    },
  };
}

/** Bak terbuka: dinding rendah di depan kursi, tinggi di belakang. */
function addCabin(parts: Group): void {
  parts.add(part(box(1.6, 0.1, 2.1), DEEP, 0, 0.82, -0.75));
  for (const side of [-1, 1]) {
    const wall = side * 0.82;
    parts.add(part(box(0.1, 0.62, 1.12, 0.6), OLIVE, wall, 1.12, -1.24), part(box(0.1, 0.24, 0.8, 0.6), OLIVE, wall, 0.93, -0.32), part(box(0.1, 0.62, 0.34, 0.6), OLIVE, wall, 1.12, 0.16));
    // Jok, sabuk warna gelap, dan spion.
    parts.add(part(box(0.56, 0.16, 0.56, 0.7), SEAT, side * 0.4, 1.0, -0.5), part(box(0.56, 0.62, 0.15, 0.7), SEAT, side * 0.4, 1.32, -0.83));
    parts.add(rod([side * 0.8, 1.48, 0.28], [side * 1.08, 1.56, 0.24], 0.02, BLACK), part(puck(0.11, 0.05).rotateX(Math.PI / 2), BLACK, side * 1.12, 1.6, 0.24));
    // Tiang pengaman dan jeriken di atas roda belakang.
    parts.add(rod([side * 0.74, 1.35, -1.0], [side * 0.7, 2.28, -0.98], 0.045, BLACK), rod([side * 0.7, 2.28, -0.98], [side * 0.74, 1.4, -1.72], 0.04, BLACK));
    const can = side > 0 ? CAN : DEEP;
    parts.add(part(box(0.19, 0.56, 0.42, 0.35), can, side * 0.98, 1.4, -1.24), part(tube(0.05, 0.05, 0.1), BLACK, side * 0.98, 1.71, -1.12), part(box(0.05, 0.05, 0.22), can, side * 0.98, 1.72, -1.3));
    parts.add(rod([side * 1.08, 1.2, -1.4], [side * 1.08, 1.6, -1.08], 0.016, BLACK), rod([side * 1.08, 1.6, -1.4], [side * 1.08, 1.2, -1.08], 0.016, BLACK));
    parts.add(part(box(0.23, 0.05, 0.46), BLACK, side * 0.98, 1.3, -1.24));
  }
  parts.add(rod([-0.7, 2.28, -0.98], [0.7, 2.28, -0.98], 0.045, BLACK));
  parts.add(part(box(1.66, 0.34, 0.14, 0.6), OLIVE, 0, 1.32, 0.3), part(tube(0.23, 0.23, 0.05).rotateX(1.05), BLACK, -0.4, 1.6, 0.04), rod([-0.4, 1.4, 0.26], [-0.4, 1.6, 0.05], 0.025, BLACK));
  // Bingkai kaca depan.
  const screen = new Group();
  screen.position.set(0, 1.46, 0.32);
  screen.rotation.x = SCREEN_TILT;
  screen.add(part(box(1.62, 0.08, 0.07), OLIVE, 0, 0.58), part(box(1.62, 0.08, 0.07), OLIVE, 0, 0.04));
  for (const x of [-0.77, 0, 0.77]) screen.add(part(box(x ? 0.08 : 0.04, 0.56, 0.06), OLIVE, x, 0.3));
  parts.add(screen);
  // Tenda yang digulung di belakang kursi.
  parts.add(part(tube(0.15, 0.15, 1.35).rotateZ(Math.PI / 2), CANVAS, 0, 1.52, -1.5));
  for (const x of [-0.42, 0.42]) parts.add(part(ring(0.152, 0.018).rotateY(Math.PI / 2), SEAT, x, 1.52, -1.5));
}

/** Kap mesin datar, lampu bulat, dan bumper dengan derek. */
function addNose(parts: Group): void {
  parts.add(part(box(1.2, 0.5, 1.34, 0.3), OLIVE, 0, 1.18, 1.02), part(box(1.0, 0.04, 1.0, 0), DEEP, 0, 1.44, 1.0));
  parts.add(part(box(1.4, 0.6, 0.1, 0.5), OLIVE, 0, 1.13, 1.72));
  for (let i = 0; i < 3; i++) parts.add(part(box(0.56, 0.07, 0.05), BLACK, 0, 0.98 + i * 0.14, 1.765));
  for (const side of [-1, 1]) {
    parts.add(part(tube(0.18, 0.18, 0.1).rotateX(Math.PI / 2), BLACK, side * 0.48, 1.18, 1.78), part(ball(0.15), LAMP, side * 0.48, 1.18, 1.79));
    parts.add(part(puck(0.06, 0.05).rotateX(Math.PI / 2), gloss(0xff9a2e, 0.15), side * 0.48, 0.92, 1.78));
    // Spatbor datar yang patah di ujungnya.
    parts.add(part(box(0.44, 0.08, 1.05, 0.5), OLIVE, side * 0.96, 1.22, 1.24));
    for (const [z, tilt] of [[1.86, 0.75], [0.6, -0.75]]) parts.add(part(box(0.44, 0.08, 0.36, 0.5).rotateX(tilt), OLIVE, side * 0.96, 1.11, z));
    parts.add(part(box(0.44, 0.08, 1.05, 0.5), OLIVE, side * 0.98, 1.2, REAR), part(box(0.3, 0.06, 0.95), BLACK, side * 0.98, 0.66, 0.06));
    parts.add(part(box(0.06, 0.05, 0.16), BLACK, side * 0.56, 1.45, 1.3));
    parts.add(rod([side * 0.34, 0.74, 1.95], [side * 0.34, 1.12, 1.98], 0.035, BLACK));
  }
  parts.add(part(box(1.9, 0.2, 0.18, 0.5), BLACK, 0, 0.72, 1.92), rod([-0.34, 1.12, 1.98], [0.34, 1.12, 1.98], 0.035, BLACK));
  parts.add(part(tube(0.1, 0.1, 0.4).rotateZ(Math.PI / 2), STEEL, 0, 0.86, 1.94));
  // Sekop di sisi kap mesin.
  parts.add(rod([0.64, 1.36, 0.55], [0.64, 1.36, 1.25], 0.025, matte(0x9a6b3c)), part(box(0.04, 0.2, 0.3, 0.8), STEEL, 0.65, 1.36, 1.4));
}

/** Pintu belakang dengan ban serep: sisi yang paling sering dilihat pemain. */
function addTail(parts: Group): void {
  parts.add(part(box(1.7, 0.62, 0.1, 0.6), OLIVE, 0, 1.12, -1.8), part(box(1.8, 0.18, 0.16, 0.5), BLACK, 0, 0.72, -1.88));
  const spare = knobbyWheel(0.46, 0.27, 12, OLIVE, STEEL);
  // Digabung dengan badannya, jadi tidak menambah perintah gambar.
  spare.rotation.y = Math.PI / 2;
  spare.position.set(0, 1.28, -2.0);
  parts.add(spare);
  for (const side of [-1, 1]) {
    parts.add(part(box(0.16, 0.24, 0.06, 0.6), gloss(0xff2a20, 0.15), side * 0.7, 1.2, -1.87), part(box(0.16, 0.08, 0.06, 0.6), gloss(0xffa62e, 0.15), side * 0.7, 1.02, -1.87));
  }
}
