// Dibujar a más resolución en Android (ADR 0070 y 0080): lo de `hidden-gl.ts`, con OpenGL ES. El núcleo pide el de
// escritorio, y quien lo traduce es una biblioteca nuestra (`apps/desktop/android/native/app/src/main/cpp/gl.cpp`).
import koffi from 'koffi';
import { CONTEXT, type HardwareRender, HW, type Image, VERSION } from './hidden-gl';

/** La pantalla de arriba con más detalle que la imagen: RGB565, con la primera fila arriba. */
export interface Detail {
  data: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
}

const DS = { width: 256, height: 384 };
/** Más de esto no cabe por el camino hasta la página a 60 por segundo: lo que se dibuja a más se reduce, y los bordes salen suaves. */
const MAX_DETAIL = 4;

/** koffi no deja repetir el nombre de un tipo. */
let types = 0;

/**
 * La imagen sale en dos partes: `read` da las dos pantallas a la resolución de la consola, y `detail`, la de arriba con
 * todo lo que se ha dibujado. La de abajo, en estos juegos, son menús: a más resolución saldría igual.
 * Lanza un error si este equipo no tiene OpenGL ES 3.2 o no entiende los programas del núcleo.
 */
export class GlesRender implements HardwareRender {
  /** El modo clásico: los programas del otro no se han podido traducir. */
  readonly options = { melonds_render_mode: 'opengl', melonds_opengl_better_polygons: 'enabled' };
  private readonly fn;
  private readonly at: { framebuffer: any; proc: any };
  private readonly small: Image = { rgba: new Uint8ClampedArray(DS.width * DS.height * 4), ...DS };
  private readonly fine: Detail;
  private hw: { reset: any; destroy: any } | null = null;
  private ready = false;
  private failed = false;

  constructor(library: string, private readonly resolution: number) {
    const lib = koffi.load(library);
    this.fn = {
      open: lib.func('const char *sslink_gl_open(int w, int h, int dw, int dh)'),
      size: lib.func('bool sslink_gl_size(int w, int h, int dw, int dh)'),
      read: lib.func('void sslink_gl_read(_Out_ void *small, _Out_ void *fine)'),
      failure: lib.func('const char *sslink_gl_failure()'),
      close: lib.func('void sslink_gl_close()'),
    };
    this.at = { framebuffer: lib.symbol('sslink_gl_framebuffer', 'void'), proc: lib.symbol('sslink_gl_proc', 'void') };
    const scale = Math.min(resolution, MAX_DETAIL);
    const [width, height] = [DS.width * scale, (DS.height / 2) * scale];
    this.fine = { data: new Uint8Array(width * height * 2), width, height };
    const why = this.fn.open(DS.width * resolution, DS.height * resolution, width, height) as string | null;
    if (why === null) return;
    this.dispose();
    throw new Error(`Sin OpenGL ES para dibujar a más resolución: ${why}`);
  }

  get active(): boolean {
    return this.hw !== null;
  }

  /** La de arriba, del último fotograma leído; null si aún no hay o la tarjeta gráfica ha fallado. El búfer se reutiliza. */
  get detail(): Detail | null {
    return this.ready && !this.failed ? this.fine : null;
  }

  /** Llega desde dentro del núcleo: aquí solo se leen y se escriben sus datos. */
  accept(data: any): boolean {
    this.hw = null;
    if (!data) return false;
    const type = koffi.decode(data, HW.type, 'int') as number;
    if (type === CONTEXT.NONE) return true;
    const major = koffi.decode(data, HW.major, 'unsigned int') as number;
    if (type !== CONTEXT.OPENGL_CORE || major > VERSION.major) return false;
    koffi.encode(data, HW.framebuffer, 'void *', this.at.framebuffer);
    koffi.encode(data, HW.proc, 'void *', this.at.proc);
    this.hw = { reset: koffi.decode(data, HW.reset, 'void *'), destroy: koffi.decode(data, HW.destroy, 'void *') };
    return true;
  }

  start(): void {
    if (this.hw) this.call(this.hw.reset);
  }

  read(): Image {
    this.fn.read(this.small.rgba, this.fine.data);
    this.ready = true;
    if (!this.failed) {
      const why = this.fn.failure() as string | null;
      if (why !== null) console.error('OpenGL ES ha fallado:', why);
      this.failed = why !== null;
    }
    return this.small;
  }

  stop(): void {
    if (this.hw?.destroy) this.call(this.hw.destroy);
    this.hw = null;
  }

  dispose(): void {
    this.fn.close();
    this.hw = null;
  }

  private call(fn: any): void {
    if (fn) koffi.decode(fn, koffi.proto(`void sslink_gles_${types++}()`))();
  }
}
