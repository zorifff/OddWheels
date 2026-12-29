import { Color, CylinderGeometry, SphereGeometry, Float32BufferAttribute, Group, type BufferGeometry } from 'three';
import { bakeParts, part } from '../../core/parts';
import { ball, tube } from '../../core/smooth';
import { createDrift, DRIFTS } from '../../effects/ambience';
import { bush, grass } from './meadow';
import { mesa, rock } from './rocks';
import type { SceneryKit } from './SceneryKit';

/** Menambahkan alur tegak khas kaktus: puncak alur terang, lembahnya gelap. */
function ribbed(geometry: BufferGeometry, ribs: number, color: number): BufferGeometry {
  const { position } = geometry.attributes;
  const base = new Color(color);
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i), position.getZ(i)];
    const wave = Math.cos(Math.atan2(z, x) * ribs);
    position.setX(i, x * (1 + wave * 0.09));
    position.setZ(i, z * (1 + wave * 0.09));
    const light = 0.8 + wave * 0.28;
    colors.push(base.r * light, base.g * light, base.b * light);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function cactus(arms: [side: number, y: number, height: number][]) {
  const group = new Group();
  const green = 0x4c7f45;
  const column = (radius: number, height: number, x: number, y: number) => {
    group.add(part(ribbed(new CylinderGeometry(radius, radius * 1.08, height, 40), 10, green), green, x, y + height / 2));
    group.add(part(ribbed(new SphereGeometry(radius, 40, 12), 10, green), green, x, y + height));
  };
  column(0.42, 4.6, 0, 0);
  for (const [side, y, height] of arms) {
    const joint = part(tube(0.24, 0.24, 1.05), green, side * 0.7, y);
    joint.rotation.z = Math.PI / 2;
    group.add(joint, part(ball(0.25), green, side * 1.2, y));
    column(0.25, height, side * 1.2, y);
  }
  for (const [x, z] of [[0, 0.1], [0.16, -0.12], [-0.17, -0.06]]) group.add(part(ball(0.12), 0xee5f86, x, 5.02, z));
  return bakeParts(group);
}

export function desertScenery(kit: SceneryKit): void {
  kit.ground();
  const farFromRoad = (radius: number) => (p: { position: { x: number; z: number }; scale: number }) =>
    kit.clearance(p.position.x, p.position.z) > radius * p.scale + 5;

  const mesas = [mesa(1), mesa(2), mesa(3)];
  kit.variety(mesas, kit.settle(kit.along(54, 26, 210, 0.5, 1.2).filter(farFromRoad(36)), 26), { castShadow: true, variation: 0.15 });
  kit.variety([cactus([[1, 2, 1.7], [-1, 2.7, 1.3]]), cactus([[1, 1.7, 2.2]]), cactus([])], kit.along(250, 2, 90, 0.6, 1.4), { castShadow: true, variation: 0.25 });
  kit.variety([rock(0xb4683f, 1), rock(0xa55a35, 2, { squash: 0.55 }), rock(0xc07b4e, 3)], kit.settle(kit.along(300, 2, 100, 0.4, 2.3), 0.6), { castShadow: true, variation: 0.25 });
  kit.plants('broad', [bush(0x9a8f52), bush(0xa58a4a)], kit.along(160, 1.5, 60, 0.35, 0.9), { castShadow: true });
  kit.plants('grass', [grass(0xc6a35c, 1, 0.55), grass(0xb8944f, 0.8, 0.75)], [...kit.shoulder(1.1), ...kit.along(1300, 0.5, 40, 0.7, 1.5)], { detail: true });
  kit.variety(mesas, kit.horizon(22, 260, 1.4, 2.8), { variation: 0.15 });
  kit.group.add(createDrift(DRIFTS.dust));
}
