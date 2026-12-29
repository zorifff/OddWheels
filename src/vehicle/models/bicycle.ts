import { Group, Vector3 } from 'three';
import { gloss, mergeParts, metal, part } from '../../core/parts';
import { box, tube } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { leanIntoTurn, Wheels } from './motion';
import { Person, reach } from './Person';
import { rod, spokedWheel } from './shapes';

const [FRAME, METAL, BLACK] = [gloss(0x12a09b), metal(0xc9ced6), 0x25272d];
const WHEEL = 0.36;
const CRANK = { y: 0.34, z: 0.02, length: 0.16 };
const SEAT = { y: 1.02, z: -0.22 };

/** Sepeda. Kaki pengendara benar-benar mengikuti pedal lewat inverse kinematics. */
export function createBicycle(): VehicleModel {
  const root = new Group();
  const lean = new Group();
  lean.scale.setScalar(1.7);
  root.add(lean);

  const frame = new Group();
  const [bottom, seatTop, headTube, rear]: [number, number, number][] = [
    [0, CRANK.y, CRANK.z], [0, 0.9, -0.2], [0, 0.86, 0.4], [0, WHEEL, -0.58],
  ];
  frame.add(rod(bottom, seatTop, 0.028, FRAME), rod(bottom, headTube, 0.032, FRAME), rod([0, 0.8, -0.17], headTube, 0.028, FRAME));
  for (const x of [-0.06, 0.06]) {
    frame.add(rod([x, CRANK.y, CRANK.z], [x, rear[1], rear[2]], 0.018, FRAME), rod([x, 0.82, -0.18], [x, rear[1], rear[2]], 0.018, FRAME));
    frame.add(rod([x, 0.86, 0.4], [x, WHEEL, 0.58], 0.022, METAL));
  }
  frame.add(rod(headTube, [0, 1.04, 0.36], 0.022, METAL), rod([-0.27, 1.06, 0.38], [0.27, 1.06, 0.38], 0.02, BLACK));
  frame.add(part(box(0.17, 0.06, 0.28), BLACK, 0, 0.94, -0.22));
  frame.add(part(box(0.34, 0.2, 0.26), 0xb98247, 0, 0.98, 0.6), part(box(0.3, 0.06, 0.22), 0xf2b03d, 0, 1.09, 0.6));
  lean.add(mergeParts(frame));

  const crank = new Group();
  crank.position.set(0, CRANK.y, CRANK.z);
  const crankShape = new Group();
  crankShape.add(part(tube(0.1, 0.1, 0.02).rotateZ(Math.PI / 2), METAL, -0.05));
  for (const side of [1, -1]) {
    crankShape.add(rod([side * 0.08, 0, 0], [side * 0.08, side * CRANK.length, 0], 0.014, METAL));
    crankShape.add(part(box(0.1, 0.025, 0.07), BLACK, side * 0.12, side * CRANK.length));
  }
  crank.add(mergeParts(crankShape));
  lean.add(crank);

  const rider = new Person({ skin: 0xe0ab7f, shirt: 0xf2b03d, pants: 0x25272d, shoes: 0xf4f4f4, headwear: 'helmet', accent: 0xd8423a });
  rider.pelvis.position.set(0, SEAT.y, SEAT.z);
  rider.torso.rotation.x = 0.62;
  rider.head.rotation.x = -0.45;
  rider.holdWithArms(new Vector3(0, 1.1, 0.38));
  lean.add(rider.root);

  const wheels = new Wheels(lean, 0.3);
  const wheel = spokedWheel(WHEEL, 0.032, 7, BLACK, METAL);
  wheels.add(wheel, WHEEL, 0, 0.58, true);
  wheels.add(wheel, WHEEL, 0, -0.58);

  let pedal = 0;
  return {
    root,
    animate(motion, dt) {
      wheels.update(motion, dt);
      pedal += Math.min(17, motion.speed * 0.55) * dt;
      crank.rotation.x = pedal;
      rider.legs.forEach((leg, i) => {
        const side = i ? -1 : 1;
        const footY = CRANK.y + Math.cos(pedal) * CRANK.length * side + 0.09;
        const footZ = CRANK.z + Math.sin(pedal) * CRANK.length * side - 0.04;
        reach(leg, footY - SEAT.y, footZ - SEAT.z, 1);
      });
      const effort = Math.min(1, Math.abs(motion.speed) / 25);
      rider.torso.rotation.z = Math.sin(pedal) * 0.05 * effort;
      leanIntoTurn(lean, motion, 0.42, dt);
    },
  };
}
