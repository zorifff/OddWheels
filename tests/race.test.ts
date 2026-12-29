import { describe, expect, it } from 'vitest';
import { seededRandom } from '../src/core/random';
import { BotDriver } from '../src/race/BotDriver';
import { BOT_SKILLS, COOLDOWN_SKILL } from '../src/race/bots';
import { adjustSkill, type Difficulty } from '../src/race/difficulty';
import { Race } from '../src/race/Race';
import { Racer, type Driver } from '../src/race/Racer';
import { buildRacingLine } from '../src/race/racingLine';
import { collideVehicles } from '../src/race/vehicleCollision';
import { ALL_MAPS } from '../src/track/maps';
import { practiceTrack } from '../src/track/maps/practice';
import { Track } from '../src/track/Track';
import { createVehicleState } from '../src/vehicle/VehiclePhysics';

const DT = 1 / 60;
const track = new Track(practiceTrack);
const line = buildRacingLine(track);
const afterFinish = () => new BotDriver(COOLDOWN_SKILL);
const fixed = (throttle: number, brake: number): Driver => ({ drive: () => ({ throttle, brake, steer: 0 }) });

function botRace(
  seed: number,
  order = [...BOT_SKILLS.keys()],
  difficulty: Difficulty = 'sedang',
  onTrack = track,
  onLine = line,
): Race {
  const racers = order.map((i) => new Racer(`Bot ${i}`, new BotDriver(adjustSkill(BOT_SKILLS[i], difficulty), seededRandom(seed * 100 + i))));
  return new Race(onTrack, onLine, racers, afterFinish);
}

function runToEnd(race: Race): void {
  for (let t = 0; t < 400 && race.racers.some((r) => r.finishTime === null); t += DT) race.step(DT);
}

describe.each(ALL_MAPS)('balapan di $id', (definition) => {
  const map = new Track(definition);
  const ideal = buildRacingLine(map);
  const solo = (pace: number) => {
    const racer = new Racer('Uji', new BotDriver({ pace, mistakes: 0, lane: 0 }, seededRandom(1)));
    const race = new Race(map, ideal, [racer], afterFinish);
    runToEnd(race);
    return racer.finishTime ?? Infinity;
  };

  it('jalur ideal tetap di jalan dan lebih landai dari garis tengah', () => {
    ideal.offsets.forEach((offset, i) => expect(Math.abs(offset)).toBeLessThan(map.samples[i].halfWidth - 1));
    const bend = (values: number[]) => values.reduce((sum, c) => sum + c * c, 0);
    expect(bend(ideal.curvatures)).toBeLessThan(bend(map.samples.map((s) => s.curvature)));
  });

  // Aturan terpenting game ini: kelincahan harus mengalahkan gas terus.
  it('mengerem di tikungan lebih cepat daripada gas terus', () => {
    expect(solo(0.75)).toBeLessThan(solo(1000) * 0.97);
  });

  it.each(['mudah', 'sulit'] as const)('semua bot %s sampai finis', (difficulty) => {
    const race = botRace(3, undefined, difficulty, map, ideal);
    runToEnd(race);
    expect(race.racers.every((r) => r.finishTime !== null)).toBe(true);
  });
});

describe('aturan balapan', () => {
  it('semua diam selama hitung mundur', () => {
    const race = new Race(track, line, [new Racer('A', fixed(1, 0))], afterFinish);
    const z = race.racers[0].state.z;
    for (let t = 0; t < 2.9; t += DT) race.step(DT);
    expect(race.racers[0].state.z).toBe(z);
    expect(race.time).toBe(0);
  });

  it('mundur melewati garis start tidak dihitung sebagai putaran', () => {
    const race = new Race(track, line, [new Racer('A', fixed(0, 1))], afterFinish);
    for (let t = 0; t < 10; t += DT) race.step(DT);
    expect(race.racers[0].progress).toBeLessThan(-10);
    expect(race.lapOf(race.racers[0])).toBe(1);
    expect(race.racers[0].finishTime).toBeNull();
  });

  it('kembali ke jalan tidak pernah menambah jarak tempuh', () => {
    const race = new Race(track, line, [new Racer('A', fixed(1, 0))], afterFinish);
    const racer = race.racers[0];
    for (let t = 0; t < 6; t += DT) race.step(DT);
    const before = racer.progress;
    for (let i = 0; i < 20; i++) race.resetToRoad(racer);
    expect(racer.progress).toBeLessThanOrEqual(before);
    expect(racer.progress).toBeGreaterThan(before - 3);
  });
});

describe('tabrakan antar kendaraan', () => {
  it('memisahkan keduanya dan memindahkan dorongan', () => {
    const a = createVehicleState(0, 0, 0, 0);
    const b = createVehicleState(0, 0, 3.5, 0);
    a.vz = 20;
    expect(collideVehicles(a, b)).toBe(true);
    expect(b.z - a.z).toBeCloseTo(4, 5);
    expect(a.vz).toBeLessThan(10);
    expect(b.vz).toBeGreaterThan(10);
    expect(a.vz + b.vz).toBeCloseTo(20, 5);
  });
});

describe('bot', () => {
  it('selalu menyelesaikan balapan, dan yang jago lebih sering menang', () => {
    const wins = new Map<string, number>();
    for (let seed = 1; seed <= 8; seed++) {
      // Urutan start dibalik di setengah balapan, supaya hasilnya bukan karena posisi start.
      const race = botRace(seed, seed % 2 ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0]);
      runToEnd(race);
      const order = race.standings();
      expect(order.every((r) => r.finishTime !== null)).toBe(true);
      wins.set(order[0].id, (wins.get(order[0].id) ?? 0) + 1);
    }
    const slowest = `Bot ${BOT_SKILLS.length - 1}`;
    expect(wins.get(slowest) ?? 0).toBe(0);
  });

  it('setiap tingkat kesulitan jelas lebih cepat dari sebelumnya', () => {
    const average = (['mudah', 'sedang', 'sulit'] as const).map((difficulty) => {
      const times = [1, 2, 3].flatMap((seed) => {
        const race = botRace(seed, undefined, difficulty);
        runToEnd(race);
        return race.racers.map((r) => r.finishTime ?? Infinity);
      });
      return times.reduce((a, b) => a + b) / times.length;
    });
    expect(average[0] - average[1]).toBeGreaterThan(4);
    expect(average[1] - average[2]).toBeGreaterThan(3);
    expect(average[0]).toBeLessThan(90);
  });
});
