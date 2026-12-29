import type { DriveInput } from '../vehicle/VehiclePhysics';

/** Chrome di Windows kadang mengirim lompatan besar palsu saat kursor terkunci. */
const MAX_MOUSE_JUMP = 200;
const limitJump = (value: number) => Math.max(-MAX_MOUSE_JUMP, Math.min(MAX_MOUSE_JUMP, value));

/**
 * Membaca keyboard dan mouse.
 * Memakai event.code (letak tombol), jadi WASD tetap benar di tata letak keyboard lain.
 */
export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();
  private mouseX = 0;
  private mouseY = 0;

  constructor() {
    window.addEventListener('keydown', (event) => {
      if (!event.repeat) this.pressed.add(event.code);
      this.held.add(event.code);
    });
    window.addEventListener('keyup', (event) => this.held.delete(event.code));
    window.addEventListener('mousemove', (event) => {
      this.mouseX += limitJump(event.movementX);
      this.mouseY += limitJump(event.movementY);
    });
    // Tanpa ini, tombol bisa "nyangkut" saat pemain pindah jendela.
    window.addEventListener('blur', () => this.clear());
  }

  drive(): DriveInput {
    const on = (code: string) => (this.held.has(code) ? 1 : 0);
    return { throttle: on('KeyW'), brake: on('KeyS'), steer: on('KeyD') - on('KeyA') };
  }

  /** Benar satu kali untuk setiap penekanan tombol. */
  consumePress(code: string): boolean {
    return this.pressed.delete(code);
  }

  /** Gerakan mouse sejak terakhir dipanggil, dalam piksel. */
  consumeMouse(): { x: number; y: number } {
    const moved = { x: this.mouseX, y: this.mouseY };
    this.mouseX = 0;
    this.mouseY = 0;
    return moved;
  }

  clear(): void {
    this.held.clear();
    this.pressed.clear();
    this.consumeMouse();
  }
}
