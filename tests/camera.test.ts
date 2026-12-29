import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FollowCamera } from '../src/core/FollowCamera';

const DT = 1 / 60;
const STILL = { x: 0, y: 0 };
const origin = new Vector3();

function heightAfter(mouseY: number): number {
  const follow = new FollowCamera();
  follow.update(origin, 0, 0, { x: 0, y: mouseY }, DT);
  for (let i = 0; i < 60; i++) follow.update(origin, 0, 0, STILL, DT);
  return follow.camera.position.y;
}

describe('kamera', () => {
  it('bisa melihat dari atas dan dari bawah tanpa menembus tanah', () => {
    expect(heightAfter(5000)).toBeGreaterThan(9);
    expect(heightAfter(-5000)).toBeGreaterThan(0.4);
    expect(heightAfter(-5000)).toBeLessThan(0.7);
  });

  it('diam total selama mouse tidak bergerak dan kendaraan berhenti', () => {
    const follow = new FollowCamera();
    follow.update(origin, 0, 0, STILL, DT);
    const before = follow.camera.position.clone();
    for (let i = 0; i < 300; i++) follow.update(origin, 0, 0, STILL, DT);
    expect(follow.camera.position.distanceTo(before)).toBeLessThan(1e-9);
  });

  it('kembali ke belakang kendaraan saat melaju', () => {
    const follow = new FollowCamera();
    follow.update(origin, 0, 30, { x: 900, y: 0 }, DT);
    for (let i = 0; i < 60; i++) follow.update(origin, 0, 30, STILL, DT);
    expect(Math.abs(follow.camera.position.x)).toBeGreaterThan(2);
    for (let i = 0; i < 360; i++) follow.update(origin, 0, 30, STILL, DT);
    expect(Math.abs(follow.camera.position.x)).toBeLessThan(0.1);
  });
});
