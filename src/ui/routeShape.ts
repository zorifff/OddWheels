/** Dua anak panah bersilang, untuk pilihan acak. */
export const SHUFFLE_PATH = 'M12 14H20C31 14 33 30 44 30H50M45 25L50 30L45 35M12 30H20C24 30 26.5 28 28.5 25.5M35.5 18.5C37.5 16 40 14 44 14H50M45 9L50 14L45 19';

/** Titik atau arah di dunia game, dilihat dari atas. */
export interface Flat {
  x: number;
  z: number;
}

/** Cara memindahkan dunia game ke dalam satu kotak gambar. */
export interface RouteFit {
  /** Letak sebuah titik dunia di dalam kotak. */
  place(point: Flat): [number, number];
  /** Arah dunia menjadi arah di gambar, tanpa digeser dan diperkecil. */
  turn(direction: Flat): [number, number];
}

/** Mengepaskan garis tengah lintasan ke dalam kotak dengan tepi kosong `margin`. */
export function fitRoute(line: Flat[], width: number, height: number, margin: number): RouteFit {
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);
  // Rute yang jangkung direbahkan supaya mengisi kotak yang melebar.
  const lying = span(line.map(({ x }) => x)) >= span(line.map(({ z }) => z));
  // Sumbu x dibalik karena di dunia game kanan pemain adalah -x saat menghadap +z.
  const turn = ({ x, z }: Flat): [number, number] => (lying ? [-x, -z] : [-z, x]);
  const points = line.map(turn);
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const scale = Math.min((width - margin * 2) / span(xs), (height - margin * 2) / span(ys));
  const [left, top] = [(width - span(xs) * scale) / 2 - Math.min(...xs) * scale, (height - span(ys) * scale) / 2 - Math.min(...ys) * scale];
  return {
    turn,
    place: (point) => {
      const [x, y] = turn(point);
      return [x * scale + left, y * scale + top];
    },
  };
}

/** Garis tengah lintasan sebagai isi atribut `d`, disederhanakan menjadi sekitar `count` titik. */
export function routePath(line: Flat[], fit: RouteFit, count = 90): string {
  const step = Math.max(1, Math.floor(line.length / count));
  const points = line.filter((_, i) => i % step === 0).map(fit.place);
  return `M${points.map((point) => point.map((value) => value.toFixed(1)).join(' ')).join('L')}Z`;
}

/** Gambar kecil sebuah rute untuk menu. */
export function routeShape(line: Flat[], width = 64, height = 44, margin = 7): string {
  return routePath(line, fitRoute(line, width, height, margin));
}
