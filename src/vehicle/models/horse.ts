import { CatmullRomCurve3, ConeGeometry, Group, TubeGeometry, Vector3 } from 'three';
import { gloss, mergeParts, part } from '../../core/parts';
import { ball, box, tube } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { leanIntoTurn } from './motion';
import { Person } from './Person';

const [COAT, MANE, HOOF, MUZZLE] = [gloss(0x965626, 0.5), 0x3a2519, 0x2a211c, 0xd9b08a];
const UPPER = 0.52;
const LOWER = 0.5;

/** Kuda dengan joki. Langkahnya memanjang dan mencepat mengikuti kecepatan. */
export function createHorse(): VehicleModel {
  const root = new Group();
  const lean = new Group();
  lean.scale.setScalar(1.4);
  root.add(lean);
  const body = new Group();
  body.position.y = 1.08;
  lean.add(body);

  const trunk = new Group();
  const barrel = part(ball(0.4), COAT, 0, 0.12);
  barrel.scale.set(0.95, 0.98, 1.95);
  trunk.add(barrel, part(ball(0.38), COAT, 0, 0.13, 0.52), part(ball(0.4), COAT, 0, 0.16, -0.55));
  // Pelana
  trunk.add(part(box(0.72, 0.09, 0.75, 0.8), 0x2f5fa8, 0, 0.48, -0.02), part(box(0.78, 0.56, 0.7, 0.6), 0x2f5fa8, 0, 0.24, -0.02));
  trunk.add(part(box(0.44, 0.16, 0.58, 0.95), 0x6d3f22, 0, 0.55, -0.04));
  body.add(mergeParts(trunk));

  const neck = new Group();
  neck.position.set(0, 0.32, 0.66);
  const neckShape = new Group();
  const neckPart = part(tube(0.17, 0.28, 0.85), COAT, 0, 0.34, 0.17);
  neckPart.rotation.x = 0.55;
  neckShape.add(neckPart);
  const skull = part(box(0.28, 0.32, 0.46, 0.85), COAT, 0, 0.75, 0.48);
  skull.rotation.x = 0.45;
  const nose = part(box(0.21, 0.22, 0.4, 0.85), MUZZLE, 0, 0.6, 0.78);
  nose.rotation.x = 0.45;
  neckShape.add(skull, nose, part(box(0.08, 0.32, 0.03).rotateX(0.45), 0xffffff, 0, 0.83, 0.68));
  for (const side of [-1, 1]) {
    neckShape.add(part(new ConeGeometry(0.06, 0.2, 5), COAT, side * 0.09, 1, 0.37));
    neckShape.add(part(ball(0.035), 0x1c1714, side * 0.135, 0.8, 0.52));
  }
  for (let i = 0; i < 6; i++) {
    const tuft = part(box(0.1, 0.3, 0.24, 0.9), MANE, 0, 0.12 + i * 0.16, -0.09 + i * 0.083);
    tuft.rotation.x = 0.55;
    neckShape.add(tuft);
  }
  neck.add(mergeParts(neckShape));
  body.add(neck);

  const tail = new Group();
  tail.position.set(0, 0.35, -0.9);
  const tailShape = new Group();
  // Beberapa untai rambut yang melengkung dan meruncing.
  for (let strand = 0; strand < 5; strand++) {
    const angle = (strand / 5) * Math.PI * 2;
    const curve = new CatmullRomCurve3(
      [0, 0.35, 0.7, 1].map((t) => new Vector3(Math.cos(angle) * 0.09 * Math.sin(t * 2.2), -t * (0.95 + (strand % 2) * 0.12), Math.sin(angle) * 0.08 * Math.sin(t * 2.2) - t * t * 0.22)),
    );
    const hair = new TubeGeometry(curve, 12, 1, 8);
    const { position } = hair.attributes;
    const [center, point] = [new Vector3(), new Vector3()];
    for (let i = 0; i < position.count; i++) {
      const t = Math.floor(i / 9) / 12;
      curve.getPointAt(t, center);
      point.fromBufferAttribute(position, i).sub(center).multiplyScalar(0.075 * (1 - t) ** 0.6 + 0.004).add(center);
      position.setXYZ(i, point.x, point.y, point.z);
    }
    hair.computeVertexNormals();
    tailShape.add(part(hair, MANE));
  }
  tail.add(mergeParts(tailShape));
  body.add(tail);

  const upperShape = new Group();
  const thigh = part(ball(0.18), COAT, 0, -0.06);
  thigh.scale.y = 1.7;
  upperShape.add(thigh, part(tube(0.14, 0.085, UPPER), COAT, 0, -UPPER / 2));
  const lowerShape = new Group();
  lowerShape.add(part(ball(0.095), COAT), part(tube(0.085, 0.065, LOWER), COAT, 0, -LOWER / 2), part(tube(0.08, 0.11, 0.13), HOOF, 0, -LOWER));
  const [upperMesh, lowerMesh] = [mergeParts(upperShape), mergeParts(lowerShape)];

  // Kaki depan dan belakang bergerak berlawanan, dengan sedikit jeda antara kiri dan kanan: itulah derap.
  const legs = [
    { x: 0.2, z: 0.52, phase: 0, front: true },
    { x: -0.2, z: 0.52, phase: 0.55, front: true },
    { x: 0.21, z: -0.6, phase: Math.PI + 0.25, front: false },
    { x: -0.21, z: -0.6, phase: Math.PI + 0.8, front: false },
  ].map((spec) => {
    const upper = new Group();
    upper.position.set(spec.x, 0, spec.z);
    const lower = new Group();
    lower.position.y = -UPPER;
    lower.add(lowerMesh.clone());
    upper.add(upperMesh.clone(), lower);
    body.add(upper);
    return { ...spec, upper, lower };
  });

  const rider = new Person({ skin: 0xc98d5e, shirt: 0xd8423a, pants: 0xe9e4d6, shoes: 0x3a2519, headwear: 'cowboy', accent: 0x7a4c2a });
  rider.pelvis.position.set(0, 0.66, -0.08);
  rider.root.scale.setScalar(0.95);
  rider.legs.forEach((leg, i) => {
    leg.upper.rotation.set(-0.75, 0, (i ? -1 : 1) * 0.62);
    leg.lower.rotation.x = 1.15;
  });
  rider.torso.rotation.x = 0.35;
  rider.holdWithArms(new Vector3(0, 0.92, 0.42));
  body.add(rider.root);

  // Kaki menapak saat ayunannya paling depan.
  const gait = { phase: 0, landings: legs.map((leg) => Math.PI / 2 - leg.phase) };
  return {
    root,
    gait,
    animate(motion, dt) {
      const pace = Math.min(1, Math.abs(motion.speed) / 30);
      gait.phase += Math.sign(motion.speed) * (Math.abs(motion.speed) < 0.3 ? 0 : 5 + pace * 13) * dt;
      const swing = Math.min(1, Math.abs(motion.speed) / 4) * (0.45 + pace * 0.5);
      for (const leg of legs) {
        const angle = gait.phase + leg.phase;
        leg.upper.rotation.x = -Math.sin(angle) * swing;
        // Lutut menekuk hanya saat kaki diayun ke depan.
        const fold = Math.max(0, Math.cos(angle)) * swing * 1.5;
        leg.lower.rotation.x = leg.front ? fold : fold * 0.8 - swing * 0.15;
      }
      body.position.y = 1.08 + Math.abs(Math.sin(gait.phase + 0.4)) * swing * 0.16;
      body.rotation.x = Math.sin(gait.phase) * swing * 0.11;
      neck.rotation.x = pace * 0.3 - Math.sin(gait.phase) * swing * 0.16;
      tail.rotation.x = 0.35 + pace * 0.95 + Math.sin(gait.phase * 0.5) * 0.12;
      rider.torso.rotation.x = 0.3 + pace * 0.35 + Math.sin(gait.phase) * swing * 0.08;
      leanIntoTurn(lean, motion, 0.28, dt);
    },
  };
}
