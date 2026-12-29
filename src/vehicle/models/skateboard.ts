import { Group } from 'three';
import { gloss, mergeParts, metal, part } from '../../core/parts';
import { box, tube } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { leanIntoTurn, Wheels } from './motion';
import { HIP_HEIGHT, Person } from './Person';

const DECK_HEIGHT = 0.17;

/** Skateboard. Pengendaranya berdiri menyamping, jongkok saat kencang, dan merentangkan tangan. */
export function createSkateboard(): VehicleModel {
  const root = new Group();
  const lean = new Group();
  lean.scale.setScalar(1.75);
  root.add(lean);

  const deck = new Group();
  deck.add(part(box(0.34, 0.035, 0.95), gloss(0x8a4fd0), 0, DECK_HEIGHT), part(box(0.33, 0.012, 0.94), 0x25272d, 0, DECK_HEIGHT + 0.022));
  for (const side of [-1, 1]) {
    const kick = part(box(0.33, 0.035, 0.28), gloss(0x8a4fd0), 0, DECK_HEIGHT + 0.045, side * 0.58);
    kick.rotation.x = -side * 0.35;
    deck.add(kick, part(box(0.24, 0.05, 0.08), metal(0xb9bfc9), 0, 0.11, side * 0.36));
  }
  lean.add(mergeParts(deck));

  const wheels = new Wheels(lean, 0.15);
  const wheelShape = new Group();
  wheelShape.add(part(tube(0.075, 0.075, 0.08).rotateZ(Math.PI / 2), 0xffc42e), part(box(0.09, 0.09, 0.03), 0xffffff));
  const wheel = mergeParts(wheelShape);
  for (const x of [-0.13, 0.13]) {
    wheels.add(wheel, 0.075, x, 0.36, true);
    wheels.add(wheel, 0.075, x, -0.36);
  }

  const rider = new Person({ skin: 0xb97a4d, shirt: 0xff7a33, pants: 0x3f5f9e, shoes: 0xf4f4f4, headwear: 'cap', accent: 0x2bb3c0 });
  // Badan menghadap ke samping, kepala menoleh ke depan.
  const stance = new Group();
  stance.rotation.y = -Math.PI / 2;
  stance.position.y = DECK_HEIGHT + 0.02;
  stance.add(rider.root);
  lean.add(stance);

  let time = 0;
  let crouch = 0.3;
  return {
    root,
    animate(motion, dt) {
      time += dt;
      wheels.update(motion, dt);
      leanIntoTurn(lean, motion, 0.36, dt);

      const pace = Math.min(1, Math.abs(motion.speed) / 35);
      const wanted = 0.3 + pace * 0.42 + Math.abs(motion.steer) * pace * 0.15;
      crouch += (wanted - crouch) * (1 - Math.exp(-5 * dt));
      const wobble = Math.sin(time * 3.1) * 0.06;

      // Paha maju dan betis mundur dengan sudut yang sama, jadi telapak kaki tetap di papan.
      rider.pelvis.position.y = HIP_HEIGHT - 0.88 * (1 - Math.cos(crouch) * Math.cos(0.36));
      rider.legs.forEach((leg, i) => {
        leg.upper.rotation.set(-crouch, 0, (i ? -1 : 1) * 0.36);
        leg.lower.rotation.x = crouch * 2;
      });
      rider.torso.rotation.x = crouch * 0.45;
      rider.arms.forEach((arm, i) => {
        const side = i ? -1 : 1;
        arm.upper.rotation.set(-0.25 - crouch * 0.4, 0, side * (1.15 + wobble * side - motion.steer * 0.3));
        arm.lower.rotation.x = -0.35;
      });
      rider.head.rotation.set(-crouch * 0.35, Math.PI / 2 - 0.15, 0, 'YXZ');
    },
  };
}
