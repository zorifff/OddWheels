import { Group, Quaternion, Vector3, type Mesh } from 'three';
import { matte, mergeParts, part, type Paint } from '../../core/parts';
import { ring, tube } from '../../core/smooth';

type Point = [x: number, y: number, z: number];
const UP = new Vector3(0, 1, 0);

/** Batang dari satu titik ke titik lain. Untuk rangka sepeda, poros, dan tiang. */
export function rod(from: Point, to: Point, radius: number, color: Paint): Mesh {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const direction = b.clone().sub(a);
  const mesh = part(tube(radius, radius, direction.length()), color);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.copy(new Quaternion().setFromUnitVectors(UP, direction.normalize()));
  return mesh;
}

/** Roda berjari-jari, berputar pada sumbu X. */
export function spokedWheel(radius: number, tire: number, spokes: number, rubber: number, metal: Paint): Mesh {
  const wheel = new Group();
  wheel.add(part(ring(radius - tire, tire).rotateY(Math.PI / 2), matte(rubber)));
  wheel.add(part(tube(tire * 1.3, tire * 1.3, tire * 3.4).rotateZ(Math.PI / 2), metal));
  for (let i = 0; i < spokes; i++) {
    const angle = (i / spokes) * Math.PI;
    const [y, z] = [Math.cos(angle) * (radius - tire), Math.sin(angle) * (radius - tire)];
    wheel.add(rod([0, y, z], [0, -y, -z], tire * 0.28, metal));
  }
  return mergeParts(wheel);
}
