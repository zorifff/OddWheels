import { Group } from 'three';
import type { VehicleModel } from '../VehicleModel';
import { leanIntoTurn } from './motion';
import { Person } from './Person';
import { Stride } from './stride';

/** Orang berlari, secepat mobil. */
export function createRunner(): VehicleModel {
  const root = new Group();
  const lean = new Group();
  lean.scale.setScalar(1.75);
  root.add(lean);
  const runner = new Person({ skin: 0xc98d5e, shirt: 0xe23d4b, pants: 0x23304d, shoes: 0xffd23d, headwear: 'headband', accent: 0xffffff });
  lean.add(runner.root);

  const stride = new Stride(runner);
  const { gait } = stride;
  return {
    root,
    gait,
    animate(motion, dt) {
      stride.update(motion, dt);
      const { swing } = stride;
      runner.arms.forEach((arm, i) => {
        // Lengan berlawanan dengan kaki di sisi yang sama.
        const angle = gait.phase + (i ? 0 : Math.PI);
        arm.upper.rotation.x = -Math.sin(angle) * swing * 0.95;
        arm.lower.rotation.x = -(0.25 + swing * 1.35);
      });
      leanIntoTurn(lean, motion, 0.3, dt);
    },
  };
}
