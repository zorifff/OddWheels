import { describe, expect, it } from 'vitest';
import { recordFor, submitRecord } from '../src/ui/records';

function fakeStorage(initial?: string): Storage {
  const data = new Map<string, string>(initial === undefined ? [] : [['gameku.records', initial]]);
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  } as Storage;
}

describe('rekor waktu', () => {
  it('hanya menyimpan waktu yang lebih cepat, terpisah untuk setiap map', () => {
    const storage = fakeStorage();
    expect(submitRecord('kota', 70, storage)).toBeNull();
    expect(submitRecord('kota', 72, storage)).toBe(70);
    expect(recordFor('kota', storage)).toBe(70);
    expect(submitRecord('kota', 65.5, storage)).toBe(70);
    expect(recordFor('kota', storage)).toBe(65.5);
    expect(recordFor('rawa', storage)).toBeNull();
  });

  it.each(['bukan json', 'null', '[]', '{"kota":"cepat"}'])('tahan terhadap simpanan rusak: %s', (broken) => {
    const storage = fakeStorage(broken);
    expect(recordFor('kota', storage)).toBeNull();
    submitRecord('kota', 60, storage);
    expect(recordFor('kota', storage)).toBe(60);
  });
});
