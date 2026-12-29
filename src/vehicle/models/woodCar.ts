import { ConeGeometry, Group, Vector3 } from 'three';
import { mergeParts, part } from '../../core/parts';
import { box, tube } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { CarSway, Wheels } from './motion';
import { Person } from './Person';
import { rod } from './shapes';

const [LIGHT, MIDDLE, DARK, BARK] = [0xd9a866, 0xc08a4c, 0x8f6032, 0x6b4527];

/** Mobil rakitan dari papan, peti, dan gelondongan kayu. */
export function createWoodCar(): VehicleModel {
  const root = new Group();
  const parts = new Group();

  // Lantai papan, sengaja tidak rata seperti buatan sendiri.
  for (let i = -2; i <= 2; i++) {
    parts.add(part(box(0.36, 0.14, 3.7 - Math.abs(i) * 0.12), i % 2 ? MIDDLE : LIGHT, i * 0.38, 0.72, (i % 2) * 0.05));
  }
  for (const z of [-1.2, 1.2]) parts.add(part(box(2.1, 0.16, 0.22), DARK, 0, 0.6, z));

  // Moncong dari gelondongan yang ditumpuk.
  for (const [x, y] of [[-0.42, 1], [0.42, 1], [0, 1.42]]) {
    parts.add(part(tube(0.38, 0.4, 1.3).rotateX(Math.PI / 2), BARK, x, y, 1.05));
    parts.add(part(tube(0.3, 0.3, 0.06).rotateX(Math.PI / 2), LIGHT, x, y, 1.72));
    parts.add(part(tube(0.14, 0.14, 0.08).rotateX(Math.PI / 2), MIDDLE, x, y, 1.73));
  }

  // Bak penumpang dan peti di belakang.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      parts.add(part(box(0.1, 0.24, 1.9), i % 2 ? LIGHT : MIDDLE, side * 0.95, 0.95 + i * 0.27, -0.6));
    }
    for (const z of [-1.45, 0.3]) parts.add(part(box(0.16, 0.95, 0.16), DARK, side * 0.95, 1.2, z));
  }
  parts.add(part(box(1.9, 0.8, 0.1), MIDDLE, 0, 1.2, -1.55));
  parts.add(part(box(1, 0.12, 0.8), DARK, 0, 0.98, -0.75), part(box(1, 0.8, 0.12), DARK, 0, 1.4, -1.15));
  parts.add(rod([0, 1.1, 0.35], [0, 1.68, 0], 0.05, DARK));
  parts.add(part(tube(0.3, 0.3, 0.07).rotateX(0.95), LIGHT, 0, 1.7, -0.02));

  // Bendera dari sapu tangan.
  parts.add(rod([0.8, 1.6, -1.45], [0.8, 3.3, -1.55], 0.04, DARK));
  const flag = part(new ConeGeometry(0.32, 0.9, 3).rotateX(-Math.PI / 2), 0xd8423a, 0.8, 3.05, -2.02);
  flag.scale.x = 0.08;
  parts.add(flag);

  const body = mergeParts(parts);
  root.add(body);

  const driver = new Person({ skin: 0xd79a6b, shirt: 0x5b8f4e, pants: 0x4a5d86, shoes: 0x4d3322, headwear: 'cap', accent: 0xe8b13c });
  driver.root.scale.setScalar(1.35);
  driver.pelvis.position.set(0, 0.83, -0.52);
  for (const leg of driver.legs) {
    leg.upper.rotation.x = -1.45;
    leg.lower.rotation.x = 0.75;
  }
  driver.holdWithArms(new Vector3(0, 1.28, -0.03));
  body.add(driver.root);

  const wheel = new Group();
  wheel.add(part(tube(0.5, 0.5, 0.3).rotateZ(Math.PI / 2), BARK));
  wheel.add(part(tube(0.42, 0.42, 0.33).rotateZ(Math.PI / 2), LIGHT));
  wheel.add(part(tube(0.26, 0.26, 0.35).rotateZ(Math.PI / 2), MIDDLE));
  wheel.add(part(box(0.37, 0.8, 0.09), DARK), part(tube(0.09, 0.09, 0.42).rotateZ(Math.PI / 2), DARK));
  const wheelMesh = mergeParts(wheel);
  const wheels = new Wheels(root);
  for (const x of [-1.15, 1.15]) {
    wheels.add(wheelMesh, 0.5, x, 1.2, true);
    wheels.add(wheelMesh, 0.5, x, -1.2);
  }

  // Lebih bergetar dari mobil lain, namanya juga rakitan.
  const sway = new CarSway(body, 0.03);
  return {
    root,
    animate(motion, dt) {
      wheels.update(motion, dt);
      sway.update(motion, dt);
      driver.head.rotation.y = -motion.steer * 0.35;
    },
  };
}
