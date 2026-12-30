/** Memberi browser kesempatan menggambar satu frame sebelum pekerjaan berat dilanjutkan. */
export function breathe(): Promise<void> {
  return new Promise((resolve) => {
    // Di tab yang tersembunyi requestAnimationFrame berhenti, jadi ada batas waktunya.
    const fallback = setTimeout(resolve, 150);
    requestAnimationFrame(() => {
      clearTimeout(fallback);
      setTimeout(resolve);
    });
  });
}
