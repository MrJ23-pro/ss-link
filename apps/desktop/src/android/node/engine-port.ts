// El canal del motor con la ventana: lo que en el escritorio es un MessagePort de Electron, sobre un WebSocket. Como en
// aquel, lo que se manda antes de que la ventana conecte no se pierde.
import type { WebSocket } from 'ws';
import type { PortMainLike } from '../../engine/process';
import { decode, encode } from '../wire';

/** Órdenes de la app de Android que no son del motor: pasar a segundo plano y volver. */
export type AppOrder = { t: 'app-pause'; on: boolean };
const isAppOrder = (m: unknown): m is AppOrder => typeof m === 'object' && m !== null && (m as { t?: unknown }).t === 'app-pause';

export class EnginePort implements PortMainLike {
  private socket: Pick<WebSocket, 'send' | 'on'> | null = null;
  private waiting: unknown[] = [];
  private listener: (e: { data: unknown }) => void = () => {};

  constructor(private readonly onPause: (on: boolean) => void) {}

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
    if (this.socket) return void this.socket.send(encode(message));
    const { t } = message as { t?: unknown };
    if (t !== 'frame' && t !== 'audio') this.waiting.push(message); // las imágenes viejas no interesan a nadie
  }
}
