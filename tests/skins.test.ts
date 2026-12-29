import { Box3, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Wobble } from '../src/vehicle/models/motion';
import { drawBotSkins, SKINS } from '../src/vehicle/skins';

const DT = 1 / 60;

describe('undian kendaraan bot', () => {
  it('selalu berbeda-beda dan tidak menyamai pemain', () => {
    for (const player of SKINS) {
      for (let i = 0; i < 30; i++) {
        const drawn = drawBotSkins(player, 5);
        expect(new Set(drawn).size).toBe(5);
        expect(drawn).not.toContain(player);
      }
    }
  });
});

describe.each(SKINS)('$id', ({ create }) => {
  const size = new Vector3();
  const measure = (root: Parameters<Box3['setFromObject']>[0]) => {
    const box = new Box3().setFromObject(root, true);
    box.getSize(size);
    return box;
  };

  it('berdiri di tanah dengan ukuran yang sebanding', () => {
    const model = create();
    model.animate({ speed: 0, steer: 0 }, DT);
    const box = measure(model.root);
    expect(box.min.y).toBeGreaterThan(-0.12);
    expect(box.min.y).toBeLessThan(0.12);
    // Mobil sport memang paling rendah.
    expect(size.y).toBeGreaterThan(1.5);
    expect(size.y).toBeLessThan(4.2);
    expect(size.x).toBeLessThan(3.4);
    expect(size.z).toBeLessThan(4.6);
  });

  it('animasinya tetap wajar di semua kecepatan', () => {
    const model = create();
    for (const speed of [0, 5, 43, -8, 0]) {
      for (let i = 0; i < 90; i++) {
        model.animate({ speed, steer: Math.sin(i / 9) }, DT);
        if (i % 10) continue;
        const box = measure(model.root);
        expect(Number.isFinite(size.x + size.y + size.z)).toBe(true);
        expect(box.min.y).toBeGreaterThan(-0.4);
        expect(size.y).toBeLessThan(4.6);
      }
    }
  });
});

describe('cone yang bergoyang', () => {
  it('terayun saat digas lalu tenang lagi, juga di komputer yang lambat', () => {
    for (const dt of [1 / 144, 1 / 60, 0.1]) {
      const cone = new Object3D();
      const wobble = new Wobble(cone);
      let biggest = 0;
      for (let t = 0; t < 6; t += dt) {
        wobble.update({ speed: Math.min(40, t * 18), steer: 0 }, dt);
        biggest = Math.max(biggest, Math.abs(cone.rotation.x));
      }
      expect(biggest).toBeGreaterThan(0.03);
      expect(biggest).toBeLessThan(0.3);
      expect(Math.abs(cone.rotation.x)).toBeLessThan(0.01);
    }
  });
});
