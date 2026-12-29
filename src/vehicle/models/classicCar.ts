import { Group, Vector3 } from 'three';
import { gloss, mergeParts, metal, part } from '../../core/parts';
import { ball, box, tube } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { CarSway, Wheels } from './motion';
import { Person } from './Person';
import { rod, spokedWheel } from './shapes';

const [PAINT, TRIM, BRASS, LEATHER, BLACK] = [gloss(0x17503f, 0.14), gloss(0x12352b), metal(0xdba640, 0.2), gloss(0x8a3b2a, 0.45), 0x1c1e23];

/** Mobil tahun 1900-an: roda jari-jari tinggi, lampu kuningan, dan atap kain. */
export function createClassicCar(): VehicleModel {
  const root = new Group();
  const parts = new Group();

  parts.add(part(box(1.1, 0.16, 3.7), BLACK, 0, 0.78, 0));
  // Kap mesin dan radiator tegak.
  parts.add(part(box(0.95, 0.75, 1.15), PAINT, 0, 1.22, 1.05));
  parts.add(part(tube(0.475, 0.475, 1.15, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), PAINT, 0, 1.58, 1.05));
  parts.add(part(box(1.02, 1.05, 0.14), BRASS, 0, 1.32, 1.68), part(box(0.8, 0.8, 0.06), BLACK, 0, 1.3, 1.75));
  for (let i = -3; i <= 3; i++) parts.add(part(box(0.035, 0.8, 0.04), BRASS, i * 0.115, 1.3, 1.79));
  parts.add(part(ball(0.1), BRASS, 0, 1.95, 1.68));

  // Kabin terbuka dan jok kulit.
  parts.add(part(box(1.55, 0.5, 2), PAINT, 0, 1.1, -0.65), part(box(1.6, 0.08, 2.05), TRIM, 0, 1.36, -0.65));
  parts.add(part(box(1.35, 0.25, 0.6), LEATHER, 0, 1.45, -0.55), part(box(1.4, 0.75, 0.2), LEATHER, 0, 1.75, -0.92));
  parts.add(part(box(1.35, 0.55, 0.65), PAINT, 0, 1.6, -1.4), part(box(1.2, 0.45, 0.4), LEATHER, 0, 1.15, -1.82));
  parts.add(part(box(1.2, 0.5, 0.06), gloss(0xbfe0ea, 0.06), 0, 1.92, 0.42), rod([-0.62, 1.4, 0.45], [-0.62, 2.2, 0.4], 0.03, BRASS), rod([0.62, 1.4, 0.45], [0.62, 2.2, 0.4], 0.03, BRASS));

  // Atap kain di atas empat tiang.
  parts.add(part(box(1.75, 0.09, 2.15), 0xe9dcc0, 0, 3.12, -0.6), part(box(1.8, 0.2, 0.05), 0xd2c09a, 0, 3.05, 0.48));
  for (const side of [-1, 1]) {
    parts.add(rod([side * 0.72, 1.4, 0.35], [side * 0.8, 3.1, 0.4], 0.035, BRASS), rod([side * 0.72, 1.4, -1.5], [side * 0.8, 3.1, -1.6], 0.035, BRASS));
    // Lampu, spatbor, dan pijakan kaki.
    parts.add(part(tube(0.2, 0.13, 0.26).rotateX(Math.PI / 2), BRASS, side * 0.72, 1.6, 1.62));
    parts.add(part(tube(0.16, 0.16, 0.04).rotateX(Math.PI / 2), 0xfff3c4, side * 0.72, 1.6, 1.76));
    for (const z of [1.25, -1.3]) {
      parts.add(part(box(0.34, 0.07, 0.9), BLACK, side * 1.08, 1.4, z));
      parts.add(part(box(0.34, 0.07, 0.5).rotateX(-0.75), BLACK, side * 1.08, 1.25, z - 0.6));
      parts.add(part(box(0.34, 0.07, 0.4).rotateX(0.75), BLACK, side * 1.08, 1.28, z + 0.56));
    }
    parts.add(part(box(0.4, 0.07, 1.35), BLACK, side * 1, 0.8, 0));
  }
  parts.add(rod([-0.35, 1.45, 0.4], [-0.35, 1.95, 0.08], 0.03, BRASS));
  parts.add(part(tube(0.23, 0.23, 0.05).rotateX(1), BLACK, -0.35, 1.97, 0.06));

  const body = mergeParts(parts);
  root.add(body);

  const driver = new Person({ skin: 0xf0c39a, shirt: 0x33343d, pants: 0x4b4d5a, shoes: 0x22242a, headwear: 'topHat', accent: 0x24262e });
  driver.root.scale.setScalar(1.2);
  driver.root.position.x = -0.35;
  driver.pelvis.position.set(0, 1.36, -0.48);
  driver.head.scale.setScalar(0.95);
  for (const leg of driver.legs) {
    leg.upper.rotation.x = -1.4;
    leg.lower.rotation.x = 1.2;
  }
  driver.holdWithArms(new Vector3(0, 1.68, 0.05));
  body.add(driver.root);

  const wheels = new Wheels(root);
  const front = spokedWheel(0.6, 0.075, 6, BLACK, 0xe6d3a2);
  for (const x of [-1.08, 1.08]) {
    wheels.add(front, 0.6, x, 1.25, true);
    wheels.add(front, 0.6, x, -1.3);
  }

  const sway = new CarSway(body, 0.025);
  return {
    root,
    animate(motion, dt) {
      wheels.update(motion, dt);
      sway.update(motion, dt);
      driver.head.rotation.y = -motion.steer * 0.35;
    },
  };
}
