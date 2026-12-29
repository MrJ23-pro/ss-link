// El canal del motor con la ventana: lo que en el escritorio es un MessagePort de Electron, sobre un WebSocket. Como en
// aquel, lo que se manda antes de que la ventana conecte no se pierde.
import type { Writable } from 'node:stream';
import type { WebSocket } from 'ws';
import type { PortMainLike } from '../../engine/process';
import type { ScreenDetail } from '../../engine/protocol';
import { decode, encode } from '../wire';

/** Órdenes de la app de Android que no son del motor: pasar a segundo plano y volver. */
export type AppOrder = { t: 'app-pause'; on: boolean };
const isAppOrder = (m: unknown): m is AppOrder => typeof m === 'object' && m !== null && (m as { t?: unknown }).t === 'app-pause';

export class EnginePort implements PortMainLike {
  private socket: Pick<WebSocket, 'send' | 'on'> | null = null;
  private waiting: unknown[] = [];
  private listener: (e: { data: unknown }) => void = () => {};

  /** Por donde van las imágenes con más detalle, si la página lo ha abierto. */
  private frames: Writable | null = null;

  constructor(
    private readonly onPause: (on: boolean) => void,
    /** La pantalla de arriba de la última imagen, con más detalle; null si se dibuja a la resolución de la consola. */
    private readonly detail: () => ScreenDetail | null = () => null,
  ) {}

  /**
   * Una respuesta HTTP que no acaba: cada imagen, precedida de lo que mide. Un WebSocket solo llega a unos 100 MB/s, y
   * esto, al triple; las imágenes con detalle son 120.
   */
  stream(frames: Writable): void {
    this.frames = frames;
    frames.on('error', () => {}); // siempre llega después un close
    frames.on('close', () => {
      if (this.frames === frames) this.frames = null;
    });
  }

  attach(ws: Pick<WebSocket, 'send' | 'on'>): void {
    this.socket = ws;
    ws.on('message', (data: Buffer) => {
      const m = decode(data);
      if (isAppOrder(m)) this.onPause(m.on === true);
      else this.listener({ data: m });
    });
    ws.on('close', () => {
      if (this.socket === ws) this.socket = null;
    });
    for (const m of this.waiting) ws.send(encode(m));
    this.waiting = [];
  }

  on(_event: 'message', cb: (e: { data: unknown }) => void): void {
    this.listener = cb;
  }

  start(): void {}

  postMessage(message: unknown): void {
    const { t } = message as { t?: unknown };
    const detail = t === 'frame' ? this.detail() : null;
    if (detail && this.frames) {
      const bytes = encode({ ...(message as object), detail });
      const size = Buffer.alloc(4);
      size.writeUInt32LE(bytes.length);
      this.frames.cork();
      this.frames.write(size);
      this.frames.write(bytes);
      return this.frames.uncork();
    }
    if (this.socket) return void this.socket.send(encode(message));
    if (t !== 'frame' && t !== 'audio') this.waiting.push(message); // las imágenes viejas no interesan a nadie
  }
}
