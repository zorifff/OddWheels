import { Group, Vector3 } from 'three';
import { gloss, matte, mergeParts, metal, part } from '../../core/parts';
import { ball, box, ring, tube } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { leanIntoTurn, Wheels } from './motion';
import { Person, reach } from './Person';
import { rod } from './shapes';

const [PAINT, STRIPE, METAL, BLACK] = [gloss(0x1f5fc8, 0.16), 0xffffff, metal(0xc4cad3), 0x24262c];
const WHEEL = 0.38;
const SEAT = { y: 0.86, z: -0.3 };

/** Motor besar dengan pengendara berhelm yang makin menunduk saat ngebut. */
export function createMotorcycle(): VehicleModel {
  const root = new Group();
  const lean = new Group();
  lean.scale.setScalar(1.6);
  root.add(lean);

  const parts = new Group();
  const tank = part(ball(0.24), PAINT, 0, 0.88, 0.12);
  tank.scale.set(0.85, 0.75, 1.45);
  parts.add(tank, part(box(0.06, 0.03, 0.55), STRIPE, 0, 1.06, 0.12));
  parts.add(part(box(0.27, 0.11, 0.62), BLACK, 0, 0.8, -0.4), part(box(0.22, 0.12, 0.3).rotateX(0.35), PAINT, 0, 0.88, -0.78));
  parts.add(part(box(0.12, 0.05, 0.04), 0xff3b30, 0, 0.88, -0.95));
  // Mesin dan knalpot
  parts.add(part(box(0.32, 0.34, 0.48), metal(0x565b65, 0.45), 0, 0.5, 0.05));
  for (let i = 0; i < 4; i++) parts.add(part(box(0.38, 0.025, 0.4), METAL, 0, 0.45 + i * 0.07, 0.06));
  for (const x of [-0.21, 0.21]) {
    parts.add(rod([x, 0.36, 0.2], [x, 0.3, -0.35], 0.04, METAL), rod([x, 0.3, -0.35], [x, 0.44, -0.95], 0.065, METAL));
    parts.add(rod([x * 0.55, 0.95, 0.44], [x * 0.55, WHEEL, 0.74], 0.035, METAL), rod([x * 0.6, 0.55, -0.1], [x * 0.6, WHEEL, -0.72], 0.04, BLACK));
    parts.add(rod([x, 1.08, 0.36], [x * 1.75, 1.12, 0.28], 0.025, BLACK));
    parts.add(part(box(0.16, 0.03, 0.08), METAL, x * 1.15, 0.36, -0.18));
  }
  // Kedok depan dan lampu
  const cowl = part(ball(0.22), PAINT, 0, 1.02, 0.5);
  cowl.scale.set(0.95, 1, 0.8);
  parts.add(cowl, part(ball(0.11), 0xfff3c4, 0, 1.02, 0.64), part(box(0.28, 0.24, 0.03).rotateX(-0.6), gloss(0x9fd4ea, 0.08), 0, 1.24, 0.46));
  const fender = part(ring(WHEEL + 0.04, 0.05, 1.6).rotateY(Math.PI / 2), PAINT, 0, WHEEL, 0.74);
  fender.rotation.x = 0.8;
  parts.add(fender);
  lean.add(mergeParts(parts));

  const rider = new Person({ skin: 0xe0ab7f, shirt: 0x24262c, pants: 0x2f343f, shoes: 0x1b1c20, headwear: 'helmet', accent: 0xffc42e });
  rider.pelvis.position.set(0, SEAT.y + 0.08, SEAT.z);
  for (const leg of rider.legs) reach(leg, 0.44 - SEAT.y - 0.08, -0.16 - SEAT.z, 1);
  rider.legs[0].upper.rotation.z = 0.22;
  rider.legs[1].upper.rotation.z = -0.22;
  lean.add(rider.root);

  const wheelShape = new Group();
  wheelShape.add(part(ring(WHEEL - 0.085, 0.085).rotateY(Math.PI / 2), matte(BLACK)));
  wheelShape.add(part(tube(0.1, 0.1, 0.14).rotateZ(Math.PI / 2), METAL));
  for (let i = 0; i < 3; i++) {
    const spoke = part(box(0.05, (WHEEL - 0.1) * 2, 0.06), METAL);
    spoke.rotation.x = (i / 3) * Math.PI;
    wheelShape.add(spoke);
  }
  const wheel = mergeParts(wheelShape);
  const wheels = new Wheels(lean, 0.25);
  wheels.add(wheel, WHEEL, 0, 0.74, true);
  wheels.add(wheel, WHEEL, 0, -0.72);

  const handlebar = new Vector3(0, 1.14, 0.26);
  let crouch = -1;
  return {
    root,
    animate(motion, dt) {
      wheels.update(motion, dt);
      leanIntoTurn(lean, motion, 0.5, dt);
      const wanted = 0.45 + Math.min(1, Math.abs(motion.speed) / 35) * 0.4;
      const next = crouch < 0 ? wanted : crouch + (wanted - crouch) * (1 - Math.exp(-4 * dt));
      if (Math.abs(next - crouch) < 0.001) return;
      crouch = next;
      rider.torso.rotation.x = crouch;
      rider.head.rotation.x = -crouch * 0.75;
      rider.holdWithArms(handlebar);
    },
  };
}
