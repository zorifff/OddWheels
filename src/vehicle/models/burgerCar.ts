import { CylinderGeometry, Group } from 'three';
import { gloss, matte, mergeParts, metal, part } from '../../core/parts';
import { ball, box, puck, tube } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { CarSway, Wheels } from './motion';

const WHEEL_RADIUS = 0.45;
const BUN = gloss(0xe0983f, 0.42);

export function createBurgerCar(): VehicleModel {
  const root = new Group();
  const parts = new Group();

  // Burger sedikit lonjong supaya terbaca sebagai mobil.
  const burger = new Group();
  burger.scale.set(1, 1, 1.35);
  parts.add(burger);

  burger.add(part(puck(1.24, 0.44), BUN, 0, 0.72));
  burger.add(part(puck(1.35, 0.3), 0x5f341d, 0, 1.06));

  const cheese = part(box(1.98, 0.07, 1.98), 0xffc42e, 0, 1.22);
  cheese.rotation.y = Math.PI / 4;
  burger.add(cheese);

  // Selada: cakram yang tepinya dibuat bergelombang.
  const lettuceGeometry = new CylinderGeometry(1.42, 1.3, 0.07, 120, 3);
  const points = lettuceGeometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i);
    const z = points.getZ(i);
    const angle = Math.atan2(z, x);
    if (Math.hypot(x, z) > 1) points.setY(i, points.getY(i) + Math.sin(angle * 11) * 0.07 + Math.sin(angle * 4 + 1) * 0.04);
  }
  lettuceGeometry.computeVertexNormals();
  burger.add(part(lettuceGeometry, 0x74c043, 0, 1.33));
  burger.add(part(puck(1.24, 0.16), gloss(0xd93a28), 0, 1.45));

  const bun = part(ball(1.32, 0, Math.PI * 2, 0, Math.PI / 2), BUN, 0, 1.52);
  bun.scale.y = 0.72;
  burger.add(bun);

  // Biji wijen tersebar merata dengan sudut emas.
  const seed = ball(0.06);
  for (let i = 0; i < 34; i++) {
    const tilt = 0.12 + Math.sqrt(i / 34) * 0.95;
    const turn = i * 2.4;
    burger.add(part(
      seed,
      0xfff1cf,
      Math.sin(tilt) * Math.cos(turn) * 1.33,
      1.53 + Math.cos(tilt) * 1.33 * 0.72,
      Math.sin(tilt) * Math.sin(turn) * 1.33,
    ));
  }

  // Lampu depan berbentuk mata.
  for (const side of [-1, 1]) {
    parts.add(part(ball(0.27), gloss(0xffffff, 0.12), side * 0.55, 1.78, 1.52));
    parts.add(part(ball(0.13), gloss(0x15171c, 0.08), side * 0.53, 1.8, 1.74));
  }

  // Kentang goreng sebagai spoiler belakang.
  parts.add(part(box(1.3, 0.6, 0.45), 0xd8322c, 0, 1.35, -1.85));
  for (let i = 0; i < 9; i++) {
    const fry = part(box(0.11, 0.75, 0.11), 0xffd257, -0.52 + i * 0.13, 1.8 + ((i * 5) % 4) * 0.07, -1.85 + ((i % 3) - 1) * 0.12);
    fry.rotation.z = (i - 4) * -0.05;
    parts.add(fry);
  }

  const body = mergeParts(parts);
  root.add(body);

  const wheel = new Group();
  wheel.add(part(puck(WHEEL_RADIUS, 0.38, 0.55).rotateZ(Math.PI / 2), matte(0x1d1f24)));
  wheel.add(part(tube(0.25, 0.25, 0.4).rotateZ(Math.PI / 2), metal(0xd9dde3)));
  for (let i = 0; i < 3; i++) {
    const spoke = part(box(0.42, 0.42, 0.09), gloss(0xffc42e));
    spoke.rotation.x = (i / 3) * Math.PI;
    wheel.add(spoke);
  }
  const wheelMesh = mergeParts(wheel);
  const wheels = new Wheels(root);
  for (const x of [-1.12, 1.12]) {
    wheels.add(wheelMesh, WHEEL_RADIUS, x, 1.15, true);
    wheels.add(wheelMesh, WHEEL_RADIUS, x, -1.15);
  }

  const sway = new CarSway(body);
  return {
    root,
    animate(motion, dt) {
      wheels.update(motion, dt);
      sway.update(motion, dt);
    },
  };
}
