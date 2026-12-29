import { Group } from 'three';
import type { VehicleModel } from '../VehicleModel';
import { leanIntoTurn } from './motion';
import { HIP_HEIGHT, Person } from './Person';

/** Orang berlari, secepat mobil. Langkahnya mencepat sampai batas yang masih enak dilihat. */
export function createRunner(): VehicleModel {
  const root = new Group();
  const lean = new Group();
  lean.scale.setScalar(1.75);
  root.add(lean);
  const runner = new Person({ skin: 0xc98d5e, shirt: 0xe23d4b, pants: 0x23304d, shoes: 0xffd23d, headwear: 'headband', accent: 0xffffff });
  lean.add(runner.root);

  // Kaki menapak saat ayunannya paling depan.
  const gait = { phase: 0, landings: [Math.PI / 2, -Math.PI / 2] };
  return {
    root,
    gait,
    animate(motion, dt) {
      const speed = Math.abs(motion.speed);
      const pace = Math.min(1, speed / 30);
      gait.phase += Math.sign(motion.speed) * (speed < 0.3 ? 0 : 6 + pace * 15) * dt;
      const swing = Math.min(1, speed / 4) * (0.55 + pace * 0.5);

      runner.legs.forEach((leg, i) => {
        const angle = gait.phase + (i ? Math.PI : 0);
        leg.upper.rotation.x = -Math.sin(angle) * swing - swing * 0.2;
        // Betis terlipat ke belakang saat paha diayun maju.
        leg.lower.rotation.x = 0.12 * swing + Math.max(0, Math.cos(angle)) * swing * 1.7;
      });
      runner.arms.forEach((arm, i) => {
        // Lengan berlawanan dengan kaki di sisi yang sama.
        const angle = gait.phase + (i ? 0 : Math.PI);
        arm.upper.rotation.x = -Math.sin(angle) * swing * 0.95;
        arm.lower.rotation.x = -(0.25 + swing * 1.35);
      });
      runner.pelvis.position.y = HIP_HEIGHT - swing * 0.05 + Math.abs(Math.cos(gait.phase)) * swing * 0.09;
      runner.pelvis.rotation.y = Math.sin(gait.phase) * swing * 0.16;
      runner.torso.rotation.set(0.06 + pace * 0.26, -Math.sin(gait.phase) * swing * 0.3, 0);
      runner.head.rotation.x = -pace * 0.2;
      leanIntoTurn(lean, motion, 0.3, dt);
    },
  };
}
