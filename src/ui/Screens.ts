export type Screen = 'home' | 'garage' | 'settings' | 'loading' | 'playing' | 'paused' | 'results' | 'podium';

/**
 * Mengatur layar mana yang tampil. Setiap layar adalah <section data-for="nama"> di index.html,
 * kecuali 'playing' dan 'loading' yang tidak punya menu. `body[data-screen]` dipakai CSS untuk menyesuaikan sisanya.
 */
export class Screens {
  current: Screen = 'home';
  private sections = document.querySelectorAll<HTMLElement>('section[data-for]');

  show(next: Screen): void {
    this.current = next;
    document.body.dataset.screen = next;
    for (const section of this.sections) {
      section.hidden = section.dataset.for !== next;
      if (!section.hidden) section.querySelector<HTMLElement>('[data-focus]')?.focus();
    }
  }
}
