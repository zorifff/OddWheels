import { ConeGeometry, Group, Vector3 } from 'three';
import { gloss, matte, mergeParts, metal, part } from '../../core/parts';
import { ball, box, puck, ring, tube } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { CarSway, Wheels, Wobble } from './motion';
import { Person } from './Person';
import { clearPanes, rod } from './shapes';
import { Shell } from './shell';

const [BLUE, CREAM, ROOF, SEAM, BLACK, CHROME] = [gloss(0x3f9fe0, 0.25), gloss(0xfff1cf, 0.3), matte(0x2b2d33), matte(0x44474f), matte(0x1a1b1f), metal(0xcfd4da, 0.25)];
const [SEAT, GLASS, LAMP] = [gloss(0xa8322d, 0.5), gloss(0xc4dfe6, 0.07), gloss(0xfff6d8, 0.06)];
const TASSELS = [0xffd84d, 0xf2555a, 0x55cf7c];

const WHEEL_RADIUS = 0.36;
const [FRONT, REAR, TRACK] = [1.28, -1.02, 0.78];
const ROOF_EDGE = 2.42;

/** Bagian belakang yang gemuk, tempat bangku penumpang dan mesinnya. */
const TUB = new Shell(
  [[-1.72, 1.12, 0.78], [-1.55, 1.24, 0.88], [-0.5, 1.24, 0.92], [-0.02, 1.2, 0.9]],
  { bottom: 0.36, squareness: 5, arches: [{ z: REAR, y: WHEEL_RADIUS, radius: WHEEL_RADIUS + 0.08 }] },
);
/** Moncong yang mengecil ke satu roda depan. */
const NOSE = new Shell([[0.72, 1.3, 0.82], [1.0, 1.32, 0.76], [1.3, 1.16, 0.55], [1.56, 0.92, 0.3]], { bottom: 0.52, squareness: 3 });
const CANOPY = new Shell([[-1.74, 2.56, 0.78], [-1.5, 2.76, 0.92], [0.4, 2.82, 0.94], [1.0, 2.66, 0.84]], { bottom: ROOF_EDGE - 0.08, squareness: 4 });

/** Bajaj: tiga roda, setang motor, dan badan yang nyaris terguling di setiap tikungan. */
export function createBajaj(): VehicleModel {
  const root = new Group();
  // Roda dan badannya miring bersama, bertumpu pada roda di sisi luar.
  const tilting = new Group();
  root.add(tilting);

  const parts = new Group();
  addTub(parts);
  addNose(parts);
  addCanopy(parts);
  const body = mergeParts(parts);
  tilting.add(body);
  const screen = part(box(1.4, 1.02, 0.025, 0), GLASS, 0, 1.86, 0.86);
  screen.rotation.x = -0.1;
  body.add(clearPanes(screen));

  const driver = new Person({ skin: 0xa86a42, shirt: 0xf0ede4, pants: 0x4a5160, shoes: 0x2a2320, headwear: 'cap', accent: 0xe5533d });
  driver.root.scale.setScalar(1.22);
  driver.pelvis.position.set(0, 0.78, 0.05);
  for (const leg of driver.legs) {
    leg.upper.rotation.x = -1.35;
    leg.lower.rotation.x = 1.05;
  }
  body.add(driver.root);

  const bars = new Group();
  bars.add(rod([-0.4, 0, -0.06], [-0.14, 0.03, 0.04], 0.026, CHROME), rod([0.4, 0, -0.06], [0.14, 0.03, 0.04], 0.026, CHROME), rod([-0.14, 0.03, 0.04], [0.14, 0.03, 0.04], 0.026, CHROME));
  for (const side of [-1, 1]) bars.add(rod([side * 0.27, 0.01, -0.02], [side * 0.45, 0, -0.08], 0.042, BLACK));
  bars.add(rod([0, 0.02, 0.04], [0, -0.55, 0.3], 0.035, BLACK));
  const handlebar = mergeParts(bars);
  handlebar.position.set(0, 1.4, 0.52);
  body.add(handlebar);
  driver.holdWithArms(new Vector3(0, 1.17, 0.4));

  // Hiasan yang berayun di kaca depan.
  const charm = new Group();
  charm.add(rod([0, 0, 0], [0, -0.2, 0], 0.008, BLACK), part(ball(0.055), 0xf2555a, 0, -0.24), part(new ConeGeometry(0.045, 0.13, 8), 0xffd84d, 0, -0.33));
  const dangling = mergeParts(charm);
  dangling.position.set(0.3, 2.36, 0.86);
  body.add(dangling);

  const wheels = new Wheels(tilting, 0.6);
  const wheel = bajajWheel();
  wheels.add(wheel, WHEEL_RADIUS, 0, FRONT, true);
  for (const side of [-1, 1]) wheels.add(wheel, WHEEL_RADIUS, side * TRACK, REAR);

  const sway = new CarSway(body, 0.03, 0.4);
  // Pegas ini hanya dipakai untuk menghitung miringnya.
  const roll = new Group();
  const tipping = new Wobble(roll, 85, 6);
  const swinging = new Wobble(dangling, 60, 1.6);
  return {
    root,
    animate(motion, dt) {
      wheels.update(motion, dt);
      sway.update(motion, dt);
      swinging.update(motion, dt);
      tipping.update(motion, dt);
      const lean = roll.rotation.z;
      tilting.rotation.z = lean;
      // Roda luar tetap di aspal, roda dalamnya yang terangkat.
      tilting.position.set(-Math.sign(lean) * TRACK * (1 - Math.cos(lean)), TRACK * Math.sin(Math.abs(lean)), 0);
      handlebar.rotation.y = -motion.steer * 0.35;
      driver.head.rotation.set(0, -motion.steer * 0.5, -lean * 0.8);
    },
  };
}

function addTub(parts: Group): void {
  parts.add(part(TUB.body(), BLUE), part(box(1.5, 0.14, 1.1, 0.4), BLACK, 0, 0.46, 0.42), part(box(0.9, 0.3, 1.9), BLACK, 0, 0.5, -0.6));
  // Bangku penumpang, dan jok sopir yang kecil.
  parts.add(part(box(1.5, 0.18, 0.56, 0.8), SEAT, 0, 1.3, -0.82), part(box(1.5, 0.62, 0.18, 0.8), SEAT, 0, 1.64, -1.2));
  parts.add(part(box(0.62, 0.14, 0.42, 0.8), SEAT, 0, 0.86, 0.02), part(box(0.4, 0.4, 0.3), BLACK, 0, 0.64, 0.02));
  for (const side of [-1, 1]) {
    parts.add(part(box(0.04, 0.1, 1.5, 0.9), CREAM, side * 0.915, 0.98, -0.82));
    parts.add(part(ring(WHEEL_RADIUS + 0.09, 0.035, Math.PI).rotateY(Math.PI / 2), CREAM, side * 0.9, WHEEL_RADIUS, REAR));
    parts.add(part(puck(0.09, 0.06).rotateX(Math.PI / 2), gloss(0xff2a20, 0.12), side * 0.62, 0.92, -1.7), part(puck(0.06, 0.06).rotateX(Math.PI / 2), gloss(0xffa62e, 0.12), side * 0.62, 0.72, -1.7));
  }
  // Pintu mesin bergaris angin, bumper, dan knalpot kecil yang rajin berasap.
  for (let i = 0; i < 4; i++) parts.add(part(box(0.7, 0.045, 0.05), BLACK, 0, 0.7 + i * 0.09, -1.71));
  parts.add(part(box(1.5, 0.09, 0.1, 0.9), CHROME, 0, 0.5, -1.76), part(tube(0.04, 0.04, 0.3).rotateX(Math.PI / 2), CHROME, 0.45, 0.34, -1.68));
}

function addNose(parts: Group): void {
  parts.add(part(NOSE.body(), BLUE), part(NOSE.decal([-0.09, 0.09], [0.8, 1.5]), CREAM));
  parts.add(part(ball(0.17), CHROME, 0, 1.06, 1.46), part(ball(0.14), LAMP, 0, 1.07, 1.52));
  // Sepatbor roda depan.
  const fender = part(ring(WHEEL_RADIUS + 0.06, 0.07, 2.2).rotateY(Math.PI / 2), CREAM, 0, WHEEL_RADIUS, FRONT);
  fender.rotation.x = 0.45;
  parts.add(fender);
  for (const side of [-1, 1]) {
    parts.add(part(ball(0.05), gloss(0xffa62e, 0.15), side * 0.5, 1.08, 1.3), rod([side * 0.12, 0.7, FRONT], [side * 0.12, WHEEL_RADIUS, FRONT], 0.03, CHROME));
    // Bingkai kaca depan, tiang atap, dan spion bulat.
    parts.add(rod([side * 0.72, 1.26, 0.92], [side * 0.72, ROOF_EDGE + 0.06, 0.8], 0.035, BLUE), rod([side * 0.86, 1.2, -0.08], [side * 0.86, ROOF_EDGE + 0.06, -0.12], 0.03, BLUE));
    parts.add(rod([side * 0.72, 1.62, 0.9], [side * 1.0, 1.7, 0.86], 0.016, CHROME), part(puck(0.1, 0.04).rotateX(Math.PI / 2), CHROME, side * 1.04, 1.72, 0.86));
  }
  parts.add(rod([0.25, 1.38, 0.94], [-0.18, 1.72, 0.9], 0.014, BLACK));
}

/** Atap kain dengan rumbai, seperti yang dihias sendiri oleh sopirnya. */
function addCanopy(parts: Group): void {
  parts.add(part(CANOPY.body(), ROOF));
  for (const z of [-1.1, -0.5, 0.1, 0.65]) parts.add(part(CANOPY.decal([-0.86, 0.86], [z, z + 0.04], 0.012), SEAM));
  // Dinding kain belakang dengan jendela plastik.
  parts.add(part(box(1.66, 1.2, 0.06), ROOF, 0, 1.84, -1.6), part(box(0.9, 0.42, 0.03, 0), GLASS, 0, 2.02, -1.64));
  for (const y of [1.78, 2.26]) parts.add(part(box(0.98, 0.04, 0.04), SEAM, 0, y, -1.64));
  for (const side of [-1, 1]) {
    parts.add(part(box(0.05, 1.2, 0.5), ROOF, side * 0.84, 1.84, -1.36));
    for (let i = 0; i < 12; i++) {
      parts.add(part(new ConeGeometry(0.07, 0.16, 4).rotateX(Math.PI), TASSELS[i % 3], side * 0.9, ROOF_EDGE - 0.1, -1.5 + i * 0.2));
    }
  }
}

function bajajWheel() {
  const wheel = new Group();
  wheel.add(part(puck(WHEEL_RADIUS, 0.2, 0.6).rotateZ(Math.PI / 2), matte(0x1c1d21)));
  for (const side of [-1, 1]) {
    wheel.add(part(puck(0.21, 0.05).rotateZ(Math.PI / 2), CREAM, side * 0.09), part(puck(0.09, 0.06).rotateZ(Math.PI / 2), CHROME, side * 0.11));
    for (let i = 0; i < 4; i++) wheel.add(part(ball(0.025), BLACK, side * 0.115, Math.cos((i * Math.PI) / 2) * 0.15, Math.sin((i * Math.PI) / 2) * 0.15));
  }
  return mergeParts(wheel);
}
