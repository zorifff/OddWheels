import { Group, Vector3, type Mesh } from 'three';
import { gloss, mergeParts, metal, part, type Paint } from '../../core/parts';
import { ball, box, puck, ring, tube, withDetail } from '../../core/smooth';
import type { VehicleModel } from '../VehicleModel';
import { CarSway, leanIntoTurn, Wheels, Wobble } from './motion';
import { Person } from './Person';
import { Puffs, steam } from './puffs';
import { clearPanes, rod, spokedWheel } from './shapes';
import { Stride } from './stride';

const [WOOD, PLANK, DARK, TEAL, CREAM] = [gloss(0xb9773c, 0.5), gloss(0xcf9252, 0.5), gloss(0x74451f, 0.55), gloss(0x1f8f86, 0.35), gloss(0xfff0cf, 0.4)];
const [STEEL, SOUP, MEAT, NOODLE, GREEN, RED, CHINA] = [metal(0xccd1d6, 0.25), gloss(0xc98a45, 0.12), 0x9a7560, 0xf4d679, 0x5cae45, gloss(0xd8342c, 0.4), gloss(0xffffff, 0.12)];

const WHEEL_RADIUS = 0.52;
/** Letak gerobak di depan penjualnya, dan tinggi mejanya. */
const [CART_Z, TABLE] = [0.85, 1.42];
const VENDOR = { scale: 1.45, z: -1.28 };
const ROOF = 2.72;

/** Gerobak bakso yang didorong sambil berlari, lengkap dengan kuah yang masih mengepul. */
export function createMeatballCart(): VehicleModel {
  const root = new Group();
  const cart = new Group();
  cart.position.z = CART_Z;
  root.add(cart);

  const parts = new Group();
  addCabinet(parts);
  withDetail(0.8, () => addFood(parts));
  addRoof(parts);
  const body = mergeParts(parts);
  cart.add(body);

  body.add(cartWindows());

  const bowls = mergeParts(withDetail(0.8, stackedBowls));
  bowls.position.set(-0.5, TABLE + 0.03, -0.62);
  body.add(bowls);

  const vapour = new Puffs(steam, { count: 9, size: 0.27, rise: 1.5, spread: 0.36, life: 1.9 }, 5);
  vapour.mesh.position.set(0.36, TABLE + 0.42, -0.5);
  cart.add(vapour.mesh);

  const wheels = new Wheels(cart);
  const wheel = spokedWheel(WHEEL_RADIUS, 0.055, 6, 0x1c1d21, RED);
  for (const side of [-1, 1]) wheels.add(wheel, WHEEL_RADIUS, side * 0.94, 0.1);

  const lean = new Group();
  lean.position.z = VENDOR.z;
  lean.scale.setScalar(VENDOR.scale);
  root.add(lean);
  const vendor = new Person({ skin: 0xbd8154, shirt: 0xf6f3ea, pants: 0x3c4a68, shoes: 0x5a3a24, headwear: 'cap', accent: 0xd8342c });
  lean.add(vendor.root);
  // Handuk kecil di leher, ikut bergerak dengan badannya.
  const towel = new Group();
  towel.add(part(ring(0.11, 0.035).rotateX(Math.PI / 2 - 0.25), TEAL, 0, 0.53));
  for (const side of [-1, 1]) towel.add(part(box(0.09, 0.26, 0.03, 0.6), TEAL, side * 0.09, 0.4, 0.135));
  vendor.torso.add(mergeParts(towel));

  const stride = new Stride(vendor);
  const handle = new Vector3(0, 1.0, 0.5);
  const sway = new CarSway(body, 0.012, 0.75);
  const rattling = new Wobble(bowls, 150, 3);
  return {
    root,
    gait: stride.gait,
    animate(motion, dt) {
      wheels.update(motion, dt);
      sway.update(motion, dt);
      rattling.update(motion, dt);
      vapour.update(motion, dt);
      stride.update(motion, dt);
      // Gerobaknya mengangguk mengikuti langkah pendorongnya.
      cart.rotation.x = Math.sin(stride.gait.phase * 2) * 0.012 * stride.swing;
      // Badannya condong mendorong, tetapi dadanya tetap lurus ke pegangan.
      vendor.torso.rotation.y = -vendor.pelvis.rotation.y;
      vendor.torso.rotation.x += 0.1;
      vendor.holdWithArms(handle);
      vendor.head.rotation.y = -motion.steer * 0.35;
      leanIntoTurn(lean, motion, 0.1, dt);
    },
  };
}

/** Lemari kayu di bawah meja, pegangan, dan kaki penyangga. */
function addCabinet(parts: Group): void {
  parts.add(part(box(1.56, 0.72, 1.86, 0.12), WOOD, 0, 1.0, 0));
  parts.add(part(box(1.74, 0.08, 2.02, 0.6), PLANK, 0, TABLE - 0.02, 0), part(box(1.64, 0.09, 1.94, 0.4), DARK, 0, 0.64, 0));
  for (const side of [-1, 1]) {
    const wall = side * 0.79;
    for (let i = 0; i < 3; i++) parts.add(part(box(0.03, 0.5, 0.5, 0), TEAL, wall, 1.02, -0.6 + i * 0.6), part(box(0.035, 0.36, 0.36, 0), CREAM, wall, 1.02, -0.6 + i * 0.6));
    for (let i = 0; i < 3; i++) parts.add(part(ball(0.1), i === 1 ? MEAT : RED, side * 0.8, 1.02, -0.6 + i * 0.6));
    // Dua batang dorong ke arah penjual.
    parts.add(rod([side * 0.42, TABLE - 0.12, -0.9], [side * 0.42, 1.46, -1.42], 0.04, DARK));
    parts.add(rod([side * 0.62, 0.64, 0.82], [side * 0.62, 0.24, 0.86], 0.045, DARK));
  }
  parts.add(rod([-0.56, 1.46, -1.42], [0.56, 1.46, -1.42], 0.045, STEEL));
  parts.add(rod([-0.94, WHEEL_RADIUS, 0.1], [0.94, WHEEL_RADIUS, 0.1], 0.045, STEEL));
  // Pintu kabinet belakang, tabung gas hijau polos, lampu, dan ember cuci.
  for (const side of [-1, 1]) {
    parts.add(part(box(0.66, 0.54, 0.03, 0), PLANK, side * 0.36, 1.02, -0.94), part(ball(0.035), STEEL, side * 0.08, 1.02, -0.97));
    parts.add(part(puck(0.07, 0.05).rotateX(Math.PI / 2), gloss(0xff2a20, 0.15), side * 0.72, 0.76, -0.95), part(puck(0.1, 0.06).rotateX(Math.PI / 2), gloss(0xfff6d8, 0.08), side * 0.6, 0.82, 0.96));
  }
  parts.add(part(tube(0.15, 0.12, 0.24), gloss(0x4a8bd8, 0.4), 0.95, 0.94, -0.72), part(ring(0.15, 0.015).rotateX(Math.PI / 2), CHINA, 0.95, 1.06, -0.72));
}

/** Kuali kuah di dekat penjual, lalu mi, sayur, dan bakso di balik kaca. */
function addFood(parts: Group): void {
  const [x, z] = [0.36, -0.5];
  parts.add(part(tube(0.36, 0.33, 0.4), STEEL, x, TABLE + 0.2, z), part(ring(0.36, 0.028).rotateX(Math.PI / 2), STEEL, x, TABLE + 0.4, z), part(tube(0.34, 0.34, 0.02), SOUP, x, TABLE + 0.37, z));
  for (let i = 0; i < 9; i++) parts.add(part(ball(0.075), MEAT, x + Math.cos(i * 2.4) * (0.06 + i * 0.022), TABLE + 0.4, z + Math.sin(i * 2.4) * (0.06 + i * 0.022)));
  parts.add(rod([x + 0.2, TABLE + 0.36, z], [x + 0.5, TABLE + 0.78, z - 0.12], 0.018, STEEL));
  for (const side of [-1, 1]) parts.add(part(ring(0.07, 0.018), STEEL, x + side * 0.38, TABLE + 0.3, z));

  // Piramida bakso, bakso telur besar di puncaknya.
  for (let layer = 0; layer < 3; layer++) {
    const side = 3 - layer;
    for (let i = 0; i < side * side; i++) {
      parts.add(part(ball(0.095), MEAT, -0.32 + ((i % side) - (side - 1) / 2) * 0.185, TABLE + 0.13 + layer * 0.14, 0.52 + (Math.floor(i / side) - (side - 1) / 2) * 0.185));
    }
  }
  for (let i = 0; i < 9; i++) {
    const nest = part(ring(0.09 + (i % 3) * 0.025, 0.026).rotateX(Math.PI / 2 + ((i % 3) - 1) * 0.3), NOODLE, 0.18 + (i % 3) * 0.2, TABLE + 0.08 + Math.floor(i / 3) * 0.055, 0.68);
    parts.add(nest);
  }
  for (let i = 0; i < 8; i++) parts.add(part(ball(0.09), i % 3 ? GREEN : 0x8fce5e, 0.14 + (i % 4) * 0.14, TABLE + 0.09 + (i > 3 ? 0.09 : 0), 0.3 + (i % 2) * 0.09));
  // Botol kecap dan sambal di pinggir meja.
  for (const [k, color] of [0x3a1d12, 0xd8342c, 0xf08a24].entries()) {
    parts.add(part(tube(0.055, 0.06, 0.24), gloss(color, 0.2), -0.14 + k * 0.01, TABLE + 0.14, -0.88 + k * 0.15), part(tube(0.015, 0.04, 0.09), k ? CHINA : RED, -0.14 + k * 0.01, TABLE + 0.3, -0.88 + k * 0.15));
  }
}

/** Tiang, atap bergaris, dan papan nama yang terbaca dari belakang maupun depan. */
function addRoof(parts: Group): void {
  for (const x of [-0.78, 0.78]) {
    for (const z of [-0.92, 0.02, 0.92]) parts.add(part(box(0.07, ROOF - TABLE, 0.07, 0.3), DARK, x, (ROOF + TABLE) / 2, z));
    parts.add(part(box(0.06, 0.06, 0.94), DARK, x, TABLE + 0.72, 0.47));
  }
  parts.add(part(box(1.62, 0.06, 0.06), DARK, 0, TABLE + 0.72, 0.92), part(box(1.62, 0.06, 0.06), DARK, 0, TABLE + 0.72, 0.02), part(box(1.5, 0.05, 0.86), PLANK, 0, TABLE + 0.72, 0.47));
  // Atap pelana bergaris merah putih.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const stripe = part(box(1.02, 0.05, 0.25, 0.2), i % 2 ? CHINA : RED, side * 0.48, ROOF + 0.15, -1 + i * 0.25);
      stripe.rotation.z = -side * 0.28;
      parts.add(stripe, part(ball(0.12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), i % 2 ? CHINA : RED, side * 0.97, ROOF + 0.02, -1 + i * 0.25));
    }
  }
  parts.add(part(box(0.1, 0.07, 2.28, 0.9), DARK, 0, ROOF + 0.31, 0));
  for (const facing of [-1, 1]) {
    const board = new Group();
    board.position.set(0, ROOF - 0.02, facing * 1.16);
    board.rotation.y = facing > 0 ? 0 : Math.PI;
    board.add(part(box(1.46, 0.36, 0.05, 0.5), CREAM), part(box(1.54, 0.44, 0.03, 0), TEAL, 0, 0, -0.02));
    write(board, 'BAKSO', 0.05, RED);
    parts.add(board);
  }
}

const LETTERS: Record<string, string[]> = {
  B: ['###.', '#..#', '###.', '#..#', '###.'],
  A: ['.##.', '#..#', '####', '#..#', '#..#'],
  K: ['#..#', '#.#.', '##..', '#.#.', '#..#'],
  S: ['.###', '#...', '.##.', '...#', '###.'],
  O: ['.##.', '#..#', '#..#', '#..#', '.##.'],
};

/** Menulis dengan kotak-kotak kecil, karena model kendaraan tidak memakai gambar tempel. */
function write(board: Group, word: string, pixel: number, paint: Paint): void {
  const wide = (word.length * 5 - 1) * pixel;
  [...word].forEach((letter, k) => {
    LETTERS[letter].forEach((row, y) => {
      for (const run of row.matchAll(/#+/g)) {
        const across = (k * 5 + run.index + run[0].length / 2) * pixel - wide / 2;
        board.add(part(box(run[0].length * pixel, pixel, 0.03, 0), paint, across, (2 - y) * pixel, 0.035));
      }
    });
  });
}

function cartWindows(): Mesh {
  const [height, middle] = [0.66, TABLE + 0.36];
  const sides = [-0.78, 0.78].map((x) => part(box(0.015, height, 0.86, 0), 0xffffff, x, middle, 0.47));
  return clearPanes(...sides, part(box(1.5, height, 0.015, 0), 0xffffff, 0, middle, 0.92));
}

/** Dua tumpuk mangkuk porselen bergaris biru. Inilah yang berbunyi "ting ting". */
function stackedBowls(): Group {
  const stacks = new Group();
  for (const [x, count] of [[-0.12, 6], [0.14, 4]]) {
    for (let i = 0; i < count; i++) {
      const y = 0.06 + i * 0.075;
      stacks.add(part(tube(0.125, 0.07, 0.1), CHINA, x, y, 0), part(ring(0.122, 0.012).rotateX(Math.PI / 2), i % 2 ? gloss(0x2f6fd0, 0.2) : RED, x, y + 0.045, 0));
    }
  }
  return stacks;
}
