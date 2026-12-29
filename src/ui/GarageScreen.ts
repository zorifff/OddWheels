import { text } from '../i18n';
import { findSkin, SKINS, type Skin } from '../vehicle/skins';
import { thumbnail } from './thumbnails';

const KEY = 'gameku.skin';

/** Halaman pilih kendaraan. Kartunya berupa radio, jadi tombol panah juga berfungsi. */
export class GarageScreen {
  selected: Skin = findSkin(localStorage.getItem(KEY));
  private name = document.getElementById('garage-name')!;
  private about = document.getElementById('garage-about')!;
  private cards = document.getElementById('garage-cards')!;

  constructor(private onChange: (skin: Skin) => void) {}

  /** Kartu dibuat saat halaman pertama kali dibuka, supaya game tetap cepat dimuat. */
  open(): void {
    if (this.cards.childElementCount === 0) this.cards.append(...SKINS.map((skin) => this.createCard(skin)));
    this.describe();
    this.cards.querySelector<HTMLInputElement>('input:checked')?.focus();
  }

  /** Kartu dibuat ulang dengan bahasa yang baru saat halaman ini dibuka lagi. */
  refreshText(): void {
    this.cards.replaceChildren();
  }

  private createCard(skin: Skin): HTMLElement {
    const card = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'skin';
    radio.value = skin.id;
    radio.checked = skin === this.selected;
    radio.addEventListener('change', () => this.select(skin));
    const label = document.createElement('span');
    label.textContent = text.skins[skin.id].name;
    const face = document.createElement('div');
    face.append(thumbnail(skin), label);
    card.append(radio, face);
    return card;
  }

  private select(skin: Skin): void {
    this.selected = skin;
    localStorage.setItem(KEY, skin.id);
    this.describe();
    this.onChange(skin);
  }

  private describe(): void {
    const { name, about } = text.skins[this.selected.id];
    this.name.textContent = name;
    this.about.textContent = about;
  }
}
