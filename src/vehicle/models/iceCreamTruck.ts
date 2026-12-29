import { Group } from 'three';
import { gloss, matte, mergeParts, metal, part, type Paint } from '../../core/parts';
import { ball, box, puck, ring, tube, withDetail } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { CarSway, Wheels, Wobble } from './motion';
import { rod } from './shapes';
import { Shell } from './shell';

const [PINK, CREAM, WHITE, MINT, CHERRY, CHOCOLATE] = [
  gloss(0xf58bab, 0.24), gloss(0xfff3dc, 0.28), gloss(0xffffff, 0.3), gloss(0x7fd6bd, 0.3), gloss(0xd3182f, 0.12), gloss(0x5b301d, 0.35),
];
const [GLASS, CHROME, BLACK, WAFFLE, WAFFLE_LINE] = [gloss(0x1b2a35, 0.05), metal(0xd8dce2, 0.18), matte(0x15161a), 0xdc9c4e, 0xb06f2b];
const SPRINKLES = [0xff4f6d, 0x49b6ff, 0xffd84d, 0x55cf7c, 0xffffff];

const WHEEL_RADIUS = 0.42;
const [FRONT, REAR, TRACK] = [1.32, -1.28, 0.92];
const ROOF = 2.14;

/** Bodi dua warna seperti van zaman dulu: bawah merah muda, atas krem. */
const LOWER = new Shell(
  [[-2.16, 1.16, 0.96], [-2.06, 1.22, 1.07], [1.3, 1.22, 1.08], [1.75, 1.18, 1.05], [2.06, 1.06, 0.96], [2.17, 0.9, 0.8]],
  { bottom: 0.26, squareness: 5.5, arches: [FRONT, REAR].map((z) => ({ z, y: WHEEL_RADIUS, radius: WHEEL_RADIUS + 0.08 })) },
);
const UPPER = new Shell(
  [[-2.1, 1.98, 0.9], [-1.98, 2.12, 1.0], [0.75, ROOF, 1.02], [1.02, 2.04, 1.01], [1.42, 1.52, 0.97], [1.66, 1.16, 0.92]],
  { bottom: 0.8, squareness: 6 },
);

/** Truk es krim dengan cone raksasa yang bergoyang di atapnya. */
export function createIceCreamTruck(): VehicleModel {
  const root = new Group();
  const parts = new Group();

  parts.add(part(LOWER.body(), PINK), part(UPPER.body(), CREAM), part(box(1.2, 0.6, 3.6, 0.2), BLACK, 0, 0.55, -0.1));
  parts.add(part(UPPER.decal([-0.8, 0.8], [1.08, 1.5], 0.012), GLASS));
  // Hiasannya kecil-kecil dan banyak, jadi cukup dibuat lebih sederhana.
  withDetail(0.7, () => [-1, 1].forEach((side) => addSide(parts, side)));
  addFront(parts);
  addRear(parts);

  // Dudukan cone di atap, dan corong pengeras suara.
  parts.add(part(puck(0.4, 0.14), MINT, 0, ROOF + 0.02, -0.35));
  parts.add(part(tube(0.17, 0.05, 0.3).rotateX(Math.PI / 2), CHROME, 0, ROOF + 0.13, 0.72), part(puck(0.08, 0.1), BLACK, 0, ROOF + 0.02, 0.6));

  const body = mergeParts(parts);
  root.add(body);
  const cone = mergeParts(withDetail(0.75, giantCone));
  cone.position.set(0, ROOF + 0.05, -0.35);
  // Jangan lebih besar dari ini: cone-nya mulai menutupi jalan di depan pemain.
  cone.scale.setScalar(0.8);
  body.add(cone);

  const wheels = new Wheels(root, 0.4);
  const wheel = whitewallWheel();
  for (const side of [-1, 1]) {
    wheels.add(wheel, WHEEL_RADIUS, side * TRACK, FRONT, true);
    wheels.add(wheel, WHEEL_RADIUS, side * TRACK, REAR);
  }

  const sway = new CarSway(body, 0.014, 0.8);
  const wobble = new Wobble(cone);
  return {
    root,
    animate(motion, dt) {
      wheels.update(motion, dt);
      sway.update(motion, dt);
      wobble.update(motion, dt);
    },
  };
}

/** Jendela jualan dengan tenda bergaris, papan menu, jendela sopir, dan lampu hias. */
function addSide(parts: Group, side: number): void {
  const wall = side * 1.02;
  parts.add(part(box(0.05, 0.62, 1.24, 0.5), CHOCOLATE, wall, 1.55, -0.62), part(box(0.24, 0.06, 1.4, 0.7), WHITE, side * 1.1, 1.24, -0.62));
  // Es krim yang dipajang di balik jendela.
  [PINK, MINT, CREAM, CHERRY].forEach((flavor, i) => {
    const z = -1.04 + i * 0.28;
    parts.add(part(ball(0.085), flavor, side * 1.06, 1.49, z), part(tube(0.07, 0.02, 0.17), WAFFLE, side * 1.06, 1.36, z));
  });
  for (let i = 0; i < 8; i++) {
    const stripe = part(box(0.38, 0.035, 0.175, 0.3), i % 2 ? WHITE : CHERRY, side * 1.17, 1.87, -1.232 + i * 0.175);
    stripe.rotation.z = -side * 0.5;
    parts.add(stripe, part(ball(0.0875), i % 2 ? WHITE : CHERRY, side * 1.325, 1.775, -1.232 + i * 0.175));
  }
  // Papan menu di dekat ekor.
  parts.add(part(box(0.04, 0.5, 0.42, 0.4), WHITE, wall, 1.56, -1.6));
  [PINK, MINT, CHERRY].forEach((color, i) => {
    parts.add(part(box(0.03, 0.07, 0.07, 0.9), color, side * 1.045, 1.7 - i * 0.14, -1.72), part(box(0.02, 0.025, 0.2), CHOCOLATE, side * 1.045, 1.7 - i * 0.14, -1.55));
  });

  parts.add(part(box(0.05, 0.5, 0.62, 0.5), GLASS, side * 1.005, 1.58, 0.6));
  parts.add(part(box(0.05, 0.05, 0.2, 0.9), CHROME, side * 1.09, 1.05, 0.42));
  parts.add(rod([side * 0.96, 1.42, 1.1], [side * 1.2, 1.5, 1.14], 0.022, CHROME), part(box(0.05, 0.24, 0.16, 0.9), CHROME, side * 1.22, 1.54, 1.14));
  // Garis krom di pertemuan dua warna, dan taburan warna-warni di bodi bawah.
  parts.add(part(box(0.04, 0.045, 3.1, 0.9), CHROME, side * 1.075, 1.13, -0.4));
  for (let i = 0; i < 11; i++) {
    const sprinkle = part(box(0.02, 0.045, 0.14, 0.9), SPRINKLES[i % SPRINKLES.length], side * 1.082, 0.62 + ((i * 7) % 5) * 0.085, -0.62 + i * 0.135);
    sprinkle.rotation.x = i * 1.9;
    parts.add(sprinkle);
  }
  for (const z of [FRONT, REAR]) parts.add(part(ring(WHEEL_RADIUS + 0.085, 0.03, Math.PI).rotateY(Math.PI / 2), WHITE, side * 1.07, WHEEL_RADIUS, z));
  for (let i = 0; i < 10; i++) parts.add(part(ball(0.05), gloss(SPRINKLES[i % SPRINKLES.length], 0.15), side * 0.9, ROOF - 0.03, -1.85 + i * 0.28));
}

/** Lampu bulat dan bumper melengkung: mukanya selalu tersenyum. */
function addFront(parts: Group): void {
  for (const side of [-1, 1]) {
    parts.add(part(ball(0.2), CHROME, side * 0.66, 0.88, 1.98), part(ball(0.165), gloss(0xfffbe8, 0.06), side * 0.66, 0.88, 2.1));
    parts.add(part(ball(0.06), gloss(0xffa62e, 0.15), side * 0.88, 0.66, 2.02));
  }
  const smile = part(ring(0.42, 0.035, Math.PI * 0.72).rotateZ(Math.PI * 1.14), CHROME, 0, 0.98, 2.185);
  smile.scale.y = 0.75;
  parts.add(smile, part(ball(0.09), CHERRY, 0, 0.93, 2.16));
  parts.add(part(box(1.9, 0.13, 0.16, 0.95), CHROME, 0, 0.36, 2.14));
  for (const x of [-0.34, 0.34]) parts.add(rod([x - 0.18, 1.29, 1.66], [x + 0.2, 1.47, 1.53], 0.014, BLACK));
}

/** Bagian yang paling sering dilihat pemain: gambar es krim besar di pintu belakang. */
function addRear(parts: Group): void {
  parts.add(part(box(1.5, 1.42, 0.05, 0.6), WHITE, 0, 1.24, -2.155), part(box(1.38, 1.3, 0.05, 0.6), MINT, 0, 1.24, -2.168));
  const cone = part(tube(0.25, 0.03, 0.56), WAFFLE, 0, 0.98, -2.19);
  cone.scale.z = 0.3;
  parts.add(cone);
  for (const [x, y, flavor] of [[-0.15, 1.33, PINK], [0.15, 1.33, CREAM], [0, 1.55, CHOCOLATE]] as [number, number, Paint][]) {
    const scoop = part(ball(0.205), flavor, x, y, -2.19);
    scoop.scale.z = 0.35;
    parts.add(scoop);
  }
  parts.add(part(ball(0.07), CHERRY, 0, 1.78, -2.21));
  for (const side of [-1, 1]) {
    parts.add(part(puck(0.095, 0.07).rotateX(Math.PI / 2), gloss(0xff2a20, 0.1), side * 0.87, 0.86, -2.14), part(puck(0.07, 0.07).rotateX(Math.PI / 2), gloss(0xffa62e, 0.12), side * 0.87, 0.64, -2.14));
  }
  parts.add(part(box(1.9, 0.13, 0.16, 0.95), CHROME, 0, 0.36, -2.14), part(tube(0.05, 0.05, 0.22).rotateX(Math.PI / 2), CHROME, 0.55, 0.25, -2.12));
}

/** Cone wafel, es krim lembut yang melilit, cokelat batang, dan ceri. Titik asalnya di kaki cone. */
function giantCone(): Group {
  const cone = new Group();
  const [height, top, foot] = [0.72, 0.4, 0.17];
  cone.add(part(tube(top, foot, height), WAFFLE, 0, height / 2));
  // Pola wafel: garis miring dari dua arah.
  for (let i = 0; i < 12; i++) {
    for (const twist of [-0.6, 0.6]) {
      const angle = (i / 12) * Math.PI * 2;
      const at = (t: number): [number, number, number] => {
        const radius = foot + (top - foot) * t + 0.004;
        return [Math.cos(angle + twist * t) * radius, height * t, Math.sin(angle + twist * t) * radius];
      };
      cone.add(rod(at(0.02), at(0.5), 0.011, WAFFLE_LINE), rod(at(0.5), at(0.97), 0.011, WAFFLE_LINE));
    }
  }
  cone.add(part(ring(top, 0.045).rotateX(Math.PI / 2), WAFFLE, 0, height));

  const layers: [radius: number, thickness: number, y: number, flavor: Paint][] = [
    [0.27, 0.19, 0.86, PINK], [0.21, 0.165, 1.06, WHITE], [0.14, 0.14, 1.24, PINK], [0.07, 0.11, 1.39, WHITE],
  ];
  layers.forEach(([radius, thickness, y, flavor], i) => {
    // Sedikit miring bergantian, supaya terlihat melilit.
    cone.add(part(ring(radius, thickness).rotateX(Math.PI / 2 + (i % 2 ? -0.13 : 0.13)), flavor, 0, y), part(tube(radius, radius, thickness * 1.3), flavor, 0, y));
    for (let k = 0; k < 9 - i * 2; k++) {
      const angle = k * 2.4 + i;
      const sprinkle = part(box(0.035, 0.035, 0.12, 0.9), SPRINKLES[(k + i) % SPRINKLES.length], Math.cos(angle) * (radius + thickness * 0.72), y + thickness * 0.68, Math.sin(angle) * (radius + thickness * 0.72));
      sprinkle.rotation.set(k, angle, 0.4);
      cone.add(sprinkle);
    }
  });
  cone.add(rod([0.16, 1.1, 0.06], [0.42, 1.62, 0.16], 0.055, CHOCOLATE), part(ball(0.115), CHERRY, 0, 1.55), rod([0, 1.62, 0], [0.05, 1.78, 0.03], 0.012, 0x3f7d3a));
  return cone;
}

/** Ban bergaris putih dengan dop merah muda. */
function whitewallWheel() {
  const wheel = new Group();
  wheel.add(part(puck(WHEEL_RADIUS, 0.3, 0.5).rotateZ(Math.PI / 2), matte(0x1c1d21)));
  for (const side of [-1, 1]) {
    wheel.add(part(ring(0.295, 0.035).rotateY(Math.PI / 2), WHITE, side * 0.135), part(puck(0.25, 0.05).rotateZ(Math.PI / 2), PINK, side * 0.145));
    wheel.add(part(puck(0.1, 0.06).rotateZ(Math.PI / 2), CHROME, side * 0.165));
    // Titik-titik supaya putarannya terlihat.
    for (let i = 0; i < 5; i++) wheel.add(part(ball(0.032), WHITE, side * 0.17, Math.cos((i / 5) * Math.PI * 2) * 0.17, Math.sin((i / 5) * Math.PI * 2) * 0.17));
  }
  return mergeParts(wheel);
}
