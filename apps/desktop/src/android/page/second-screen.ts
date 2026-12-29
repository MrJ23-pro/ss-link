// La segunda pantalla de una consola Android (una AYN Thor): la táctil de la DS va en una ventana aparte, que MainActivity
// pone en ella. La abre esta página con `window.open`, así que dibuja en ella directamente, sin mandarle nada.

export type SecondWindow = Pick<Window, 'close' | 'closed'>;

/** Cuántas veces se abre con un juego: si Android la cierra siempre, se sigue en una pantalla. */
const TRIES = 3;

export interface SecondScreenOptions<W> {
  /** ¿Hay ahora otra pantalla donde ponerla? */
  has(): boolean;
  open(): W | null;
  /** Dónde va la pantalla táctil desde ahora: en esa ventana o, con null, en la de siempre. */
  changed(where: W | null): void;
}

export class SecondScreen<W extends SecondWindow> {
  private wanted = false;
  private allowed = true;
  /** Las veces que se ha pedido, haya salido bien o no. Se olvidan al salir del juego y al quitar la pantalla. */
  private tries = 0;
  private opened: W | null = null;
  private used = false;

  constructor(private readonly options: SecondScreenOptions<W>) {}

  /** Con el juego en marcha, sí. Fuera de él, la otra pantalla queda para lo que tenga Android. */
  want(on: boolean): void {
    this.wanted = on;
    this.update();
  }

  /** El jugador puede preferir las dos juntas: la otra pantalla puede ser una tele, que no se toca. */
  allow(on: boolean): void {
    this.allowed = on;
    this.update();
  }

  /** También cuando se pone o se quita una pantalla. */
  update(): void {
    if (this.wanted && this.allowed && this.options.has()) {
      if (this.tries > 0 && !this.opened?.closed) return;
      this.drop();
      if (this.tries === TRIES) return;
      this.tries++;
      this.opened = this.options.open();
      return;
    }
    this.tries = 0;
    this.drop();
  }

  private drop(): void {
    if (this.used) this.options.changed(null); // antes de cerrar: lo que hay dibujado en ella es de esta página
    this.used = false;
    this.opened?.close();
    this.opened = null;
  }

  /** La ventana ha cargado su página (second.ts). */
  ready(where: W): void {
    if (!this.opened) return where.close();
    this.opened = where;
    this.used = true;
    this.options.changed(where);
  }
}
