import { Group, LatheGeometry, Vector2, Vector3, type BufferGeometry, type Mesh } from 'three';
import { gloss, matte, mergeParts, metal, part } from '../../core/parts';
import { ball, box, puck, ring, tube, withDetail } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { CarSway, Wheels, Wobble } from './motion';
import { Person } from './Person';
import { Puffs, soap } from './puffs';
import { rod, spokedWheel } from './shapes';

const [PORCELAIN, INSIDE, GOLD, WATER, FOAM, FOAM_SHADE] = [gloss(0xfbfaf6, 0.12), gloss(0xe9eef0, 0.18), metal(0xe0ab3e, 0.22), gloss(0x8fd3e8, 0.08), matte(0xffffff), matte(0xe4f3fb)];
const [DUCK, BEAK, BLACK] = [gloss(0xffd21f, 0.3), gloss(0xff7a1f, 0.35), 0x1c1d21];

const WHEEL_RADIUS = 0.4;
const [FRONT, REAR, TRACK] = [1.12, -1.12, 0.98];
/** Dasar bak, permukaan air, dan seberapa lonjong baknya. */
const [FLOOR, WATER_LEVEL, LENGTH] = [0.62, 1.42, 1.82];
const SKIN = 0xe3ae85;

/** Bak mandi berkaki emas yang ngebut selagi airnya masih hangat. */
export function createBathtub(): VehicleModel {
  const root = new Group();
  const parts = new Group();
  parts.add(part(tubShell(), PORCELAIN), part(tubLining(), INSIDE));
  addUndercarriage(parts);
  addPlumbing(parts);
  const body = mergeParts(parts);
  root.add(body);

  // Air dan busanya terayun sendiri, terlambat dari baknya.
  const slosh = mergeParts(withDetail(0.7, bathWater));
  slosh.position.y = WATER_LEVEL;
  body.add(slosh);

  const driver = new Person({ skin: SKIN, shirt: SKIN, pants: SKIN, shoes: SKIN, headwear: 'showerCap', accent: 0xff8fb8 });
  driver.root.scale.setScalar(1.3);
  driver.pelvis.position.set(0, 0.74, -0.5);
  // Kakinya terjulur di bawah busa.
  for (const leg of driver.legs) {
    leg.upper.rotation.x = -1.62;
    leg.lower.rotation.x = 0.08;
  }
  driver.holdWithArms(new Vector3(0, 1.28, 0.06));
  body.add(driver.root);

  const duck = mergeParts(rubberDuck());
  duck.position.set(0, 1.62, 1.66);
  body.add(duck);

  const bubbles = new Puffs(soap, { count: 12, size: 0.13, rise: 1.7, spread: 1.3, life: 2.6 }, 7);
  bubbles.mesh.position.set(0, WATER_LEVEL + 0.15, -0.1);
  root.add(bubbles.mesh);

  const wheels = new Wheels(root, 0.45);
  const wheel = goldWheel();
  for (const side of [-1, 1]) {
    wheels.add(wheel, WHEEL_RADIUS, side * TRACK, FRONT, true);
    wheels.add(wheel, WHEEL_RADIUS, side * TRACK, REAR);
  }

  const sway = new CarSway(body, 0.014, 0.9);
  const sloshing = new Wobble(slosh, 75, 2.2);
  const nodding = new Wobble(duck, 110, 2.6);
  return {
    root,
    animate(motion, dt) {
      wheels.update(motion, dt);
      sway.update(motion, dt);
      sloshing.update(motion, dt);
      nodding.update(motion, dt);
      bubbles.update(motion, dt);
      driver.head.rotation.y = -motion.steer * 0.35;
    },
  };
}

/** Memutar garis profil menjadi bak lonjong, dengan sandaran yang meninggi di belakang. */
function oval(profile: [radius: number, height: number][]): BufferGeometry {
  const shape = new LatheGeometry(profile.map(([radius, height]) => new Vector2(radius, height)), 56);
  const points = shape.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const [y, z] = [points.getY(i), points.getZ(i)];
    const back = Math.max(0, -z - 0.15);
    points.setY(i, y + back ** 1.6 * 0.42 * Math.max(0, y - 0.3) + Math.max(0, z - 0.4) * 0.16 * Math.max(0, y - 0.3));
    points.setZ(i, z * LENGTH);
  }
  shape.computeVertexNormals();
  shape.translate(0, FLOOR, 0);
  return shape;
}

const tubShell = () => oval([[0.001, 0], [0.5, 0.01], [0.7, 0.08], [0.82, 0.26], [0.89, 0.55], [0.93, 0.82], [0.97, 0.94], [1.04, 0.97], [1.08, 1.01], [1.07, 1.06], [1.01, 1.08], [0.95, 1.06], [0.91, 1.0]]);
const tubLining = () => oval([[0.915, 1.01], [0.88, 0.85], [0.84, 0.55], [0.72, 0.2], [0.001, 0.14]]);

/** Kaki cakar emas yang menggigit poros roda. */
function addUndercarriage(parts: Group): void {
  for (const z of [FRONT, REAR]) {
    parts.add(rod([-TRACK, WHEEL_RADIUS, z], [TRACK, WHEEL_RADIUS, z], 0.05, GOLD));
    for (const side of [-1, 1]) {
      const x = side * 0.6;
      parts.add(part(ball(0.15), GOLD, x, 0.9, z * 0.93), rod([x, 0.86, z * 0.95], [x * 1.1, 0.52, z], 0.085, GOLD), part(ball(0.12), GOLD, x * 1.1, 0.44, z));
      for (const toe of [-1, 0, 1]) parts.add(part(ball(0.05), GOLD, x * 1.1 + side * 0.09, 0.4, z + toe * 0.085));
    }
  }
  // Garis emas yang mengelilingi bak, dan lampu rem dari dua sabun merah.
  const band = part(ring(0.905, 0.022).rotateX(Math.PI / 2), GOLD, 0, FLOOR + 0.6);
  band.scale.z = LENGTH;
  parts.add(band);
  for (const side of [-1, 1]) parts.add(part(box(0.24, 0.13, 0.1, 0.95), gloss(0xff3b30, 0.15), side * 0.36, 1.2, -1.6));
  parts.add(part(tube(0.07, 0.05, 0.26).rotateX(Math.PI / 2 - 0.3), GOLD, 0, 0.78, -1.5));
}

/** Keran di moncong, pancuran di belakang sopir, dan putaran keran sebagai setir. */
function addPlumbing(parts: Group): void {
  parts.add(rod([0, 1.6, 1.62], [0, 1.92, 1.4], 0.05, GOLD), rod([0, 1.92, 1.4], [0, 1.88, 1.16], 0.05, GOLD), part(tube(0.05, 0.075, 0.16), GOLD, 0, 1.8, 1.14));
  for (const [side, color] of [[-1, 0x4aa3e8], [1, 0xf0554a]]) {
    parts.add(rod([0, 1.72, 1.55], [side * 0.3, 1.76, 1.5], 0.035, GOLD), part(puck(0.085, 0.06), gloss(color, 0.2), side * 0.3, 1.82, 1.5));
    for (const turn of [0, Math.PI / 2]) parts.add(part(box(0.28, 0.04, 0.05, 0.9).rotateY(turn + 0.5), GOLD, side * 0.3, 1.79, 1.5));
  }
  parts.add(rod([0, 1.3, 0.72], [0, 1.68, 0.14], 0.035, GOLD));
  const steering = new Group();
  steering.position.set(0, 1.7, 0.1);
  steering.rotation.x = 0.95;
  steering.add(part(ring(0.22, 0.032).rotateX(Math.PI / 2), GOLD), part(puck(0.07, 0.07), PORCELAIN));
  for (const turn of [0, Math.PI / 2]) steering.add(part(box(0.42, 0.03, 0.045, 0.9).rotateY(turn), GOLD));
  parts.add(steering);

  // Pipa pancuran cukup tipis, supaya jalan di depannya tetap terlihat.
  parts.add(rod([0.62, 1.55, -1.52], [0.62, 3.1, -1.6], 0.035, GOLD), rod([0.62, 3.1, -1.6], [0.3, 3.32, -1.42], 0.035, GOLD), rod([0.3, 3.32, -1.42], [0.1, 3.24, -1.2], 0.035, GOLD));
  const head = part(tube(0.06, 0.24, 0.14), GOLD, 0.05, 3.14, -1.12);
  head.rotation.x = 0.3;
  parts.add(head, part(ball(0.06), GOLD, 0.62, 3.1, -1.6));
  // Handuk bergaris yang disampirkan di bibir bak.
  for (let i = 0; i < 5; i++) parts.add(part(box(0.06, 0.62, 0.13, 0.4), i % 2 ? matte(0xffffff) : matte(0x54b9b0), 1.06, 1.42, -0.62 + i * 0.125));
  parts.add(part(box(0.3, 0.07, 0.63, 0.7), matte(0x54b9b0), 0.96, 1.74, -0.37));
}

/** Permukaan air dengan gundukan busa di tepinya. */
function bathWater(): Group {
  const water = new Group();
  const surface = part(tube(0.87, 0.87, 0.03), WATER);
  surface.scale.z = LENGTH;
  water.add(surface);
  for (let i = 0; i < 34; i++) {
    const angle = i * 2.4;
    const out = 0.45 + ((i * 7) % 10) * 0.032;
    const [x, z] = [Math.cos(angle) * out, Math.sin(angle) * out * LENGTH];
    // Tempat duduk sopirnya dibiarkan kosong.
    if (Math.abs(x) < 0.36 && z > -1 && z < -0.1) continue;
    water.add(part(ball(0.15 + ((i * 5) % 6) * 0.018), i % 3 ? FOAM : FOAM_SHADE, x, 0.06, z));
  }
  for (const [x, y, z, size] of [[0.3, 0.2, 0.75, 0.2], [-0.34, 0.2, 0.6, 0.22], [0, 0.24, 1.0, 0.24], [0.42, 0.18, 0.2, 0.17], [-0.45, 0.18, -0.9, 0.18]]) {
    water.add(part(ball(size), FOAM, x, y, z));
  }
  return water;
}

/** Bebek karet, menghadap ke depan seperti hiasan kap mesin. */
function rubberDuck(): Group {
  const duck = new Group();
  const belly = part(ball(0.2), DUCK, 0, 0.16);
  belly.scale.set(0.95, 0.78, 1.25);
  const tail = part(ball(0.09), DUCK, 0, 0.25, -0.24);
  tail.scale.set(0.8, 0.7, 1.2);
  duck.add(belly, tail, part(ball(0.145), DUCK, 0, 0.42, 0.1));
  const beak = part(ball(0.07), BEAK, 0, 0.39, 0.25);
  beak.scale.set(1.15, 0.45, 1.1);
  duck.add(beak);
  for (const side of [-1, 1]) {
    const wing = part(ball(0.11), DUCK, side * 0.17, 0.19, -0.03);
    wing.scale.set(0.4, 0.7, 1.2);
    duck.add(wing, part(ball(0.022), BLACK, side * 0.07, 0.46, 0.215));
  }
  return duck;
}

function goldWheel(): Mesh {
  return spokedWheel(WHEEL_RADIUS, 0.07, 5, BLACK, GOLD);
}
