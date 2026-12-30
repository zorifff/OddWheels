import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { bakeParts, matte, mergeParts, part, type Paint } from '../../core/parts';
import { box, puck, ring, tube } from '../../core/smooth';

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

const clearGlass = new MeshStandardMaterial({ color: 0xdff2f5, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.24, depthWrite: false });

/** Kaca yang benar-benar tembus pandang. Butuh material sendiri, jadi terpisah dari badan kendaraan. */
export function clearPanes(...panes: Mesh[]): Mesh {
  return new Mesh(bakeParts(new Group().add(...panes)), clearGlass);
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

/** Ban kasar dengan kembang besar yang selang-seling. `lugs` = banyaknya kembang di setiap sisi. */
export function knobbyWheel(radius: number, width: number, lugs: number, rim: Paint, hub: Paint): Mesh {
  const wheel = new Group();
  const rubber = matte(0x1b1c20);
  const depth = radius * 0.08;
  wheel.add(part(puck(radius - depth, width, 0.5).rotateZ(Math.PI / 2), rubber));
  for (let i = 0; i < lugs * 2; i++) {
    const angle = (i / lugs) * Math.PI;
    const lug = part(box(width * 0.5, depth * 2.4, ((Math.PI * radius) / lugs) * 0.95, 0), rubber, (i % 2 ? 1 : -1) * width * 0.24);
    lug.position.y = Math.cos(angle) * (radius - depth * 1.2);
    lug.position.z = Math.sin(angle) * (radius - depth * 1.2);
    lug.rotation.x = angle;
    wheel.add(lug);
  }
  for (const side of [-1, 1]) {
    const face = side * width * 0.5;
    wheel.add(part(ring(radius * 0.55, radius * 0.06).rotateY(Math.PI / 2), rim, face));
    wheel.add(part(puck(radius * 0.54, 0.06).rotateZ(Math.PI / 2), rim, face - side * 0.018), part(puck(radius * 0.2, 0.1).rotateZ(Math.PI / 2), hub, face + side * 0.03));
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      wheel.add(part(new CylinderGeometry(radius * 0.09, radius * 0.09, 0.05, 8).rotateZ(Math.PI / 2), hub, face + side * 0.012, Math.cos(angle) * radius * 0.37, Math.sin(angle) * radius * 0.37));
    }
  }
  return mergeParts(wheel);
}
