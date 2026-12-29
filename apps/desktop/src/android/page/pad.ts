// Los botones en pantalla son un mando más: se suman a los que dé `navigator.getGamepads`, y la ventana del escritorio los
// lee como cualquier otro (Ajustes → Controles también les vale).
import type { PadLike } from '../../renderer/gamepad';

/** Índices de la distribución estándar de un mando, por posición: el A de la DS es el de la derecha. */
export const PAD = { B: 0, A: 1, Y: 2, X: 3, L: 4, R: 5, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;
const BUTTONS = 17;

export class VirtualPad {
  /** Qué botones tiene pulsados cada dedo. */
  private readonly fingers = new Map<number, readonly number[]>();
  /** Lo pulsado desde la última lectura: un toque más corto que un refresco también cuenta. */
  private readonly fresh = new Set<number>();

  hold(finger: number, buttons: readonly number[]): void {
    this.fingers.set(finger, buttons);
    buttons.forEach((b) => this.fresh.add(b));
  }

  release(finger: number): void {
    this.fingers.delete(finger);
  }

  releaseAll(): void {
    this.fingers.clear();
    this.fresh.clear();
  }

  get held(): ReadonlySet<number> {
    return new Set([...this.fingers.values()].flat());
  }

  read(): PadLike {
    const now = new Set([...this.held, ...this.fresh]);
    this.fresh.clear();
    return { id: 'ss-link', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: BUTTONS }, (_, i) => ({ pressed: now.has(i), value: now.has(i) ? 1 : 0 })) };
  }
}

/** Las direcciones de la cruceta para un dedo a (x, y) de su centro, medido en radios. En el centro, ninguna. */
export function crossAt(x: number, y: number): number[] {
  if (Math.hypot(x, y) < 0.22) return [];
  const turn = ((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 8) + 8) % 8;
  const { RIGHT, DOWN, LEFT, UP } = PAD;
  // Las diagonales de la DS casi no se usan: para que no salgan al andar, su sitio es más estrecho.
  const exact = Math.atan2(y, x) / (Math.PI / 4);
  const diagonal = turn % 2 === 1 && Math.abs(exact - Math.round(exact)) < 0.3;
  if (turn % 2 === 1 && !diagonal) return [Math.abs(x) > Math.abs(y) ? (x > 0 ? RIGHT : LEFT) : y > 0 ? DOWN : UP];
  return [[RIGHT], [RIGHT, DOWN], [DOWN], [DOWN, LEFT], [LEFT], [LEFT, UP], [UP], [UP, RIGHT]][turn];
}
