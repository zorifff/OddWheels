/** Dua anak panah bersilang, untuk pilihan acak. */
export const SHUFFLE_PATH = 'M12 14H20C31 14 33 30 44 30H50M45 25L50 30L45 35M12 30H20C24 30 26.5 28 28.5 25.5M35.5 18.5C37.5 16 40 14 44 14H50M45 9L50 14L45 19';

const POINTS = 90;

/** Menggambar garis tengah lintasan dilihat dari atas, pas di dalam kotak dengan tepi kosong `margin`. */
export function routeShape(line: { x: number; z: number }[], width = 64, height = 44, margin = 7): string {
  const step = Math.max(1, Math.floor(line.length / POINTS));
  const all = line.filter((_, i) => i % step === 0);
  // Rute yang jangkung direbahkan supaya mengisi kotak yang melebar.
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);
  const lying = span(all.map(({ x }) => x)) >= span(all.map(({ z }) => z));
  // Sumbu x dibalik karena di dunia game kanan pemain adalah -x saat menghadap +z.
  const points = all.map(({ x, z }) => (lying ? [-x, -z] : [-z, x]));
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const scale = Math.min((width - margin * 2) / span(xs), (height - margin * 2) / span(ys));
  const [left, top] = [(width - span(xs) * scale) / 2 - Math.min(...xs) * scale, (height - span(ys) * scale) / 2 - Math.min(...ys) * scale];
  return `M${points.map(([x, y]) => `${(x * scale + left).toFixed(1)} ${(y * scale + top).toFixed(1)}`).join('L')}Z`;
}
