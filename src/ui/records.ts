const KEY = 'gameku.records';

type Records = Record<string, number>;

function load(storage: Storage): Records {
  try {
    const saved: unknown = JSON.parse(storage.getItem(KEY) ?? '{}');
    return saved !== null && typeof saved === 'object' ? (saved as Records) : {};
  } catch {
    // Isi yang rusak dianggap kosong, supaya game tetap bisa dibuka.
    return {};
  }
}

/** Waktu terbaik pemain di sebuah map (detik), atau null kalau belum pernah finis. */
export function recordFor(mapId: string, storage: Storage = localStorage): number | null {
  const time = load(storage)[mapId];
  return Number.isFinite(time) ? time : null;
}

/** Menyimpan waktu kalau lebih cepat. Mengembalikan rekor sebelumnya. */
export function submitRecord(mapId: string, time: number, storage: Storage = localStorage): number | null {
  const previous = recordFor(mapId, storage);
  if (previous === null || time < previous) storage.setItem(KEY, JSON.stringify({ ...load(storage), [mapId]: time }));
  return previous;
}
