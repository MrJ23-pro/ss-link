// El servidor local de cada proceso de Node: un WebSocket en 127.0.0.1 que solo admite a la página de la app.
import { timingSafeEqual } from 'node:crypto';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';

function same(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

/** La dirección que piden, o null si está rota: la escribe cualquiera, y un error sin capturar cerraría la app. */
export function requestUrl(path = '/'): URL | null {
  try {
    return new URL(path, 'http://localhost');
  } catch {
    return null;
  }
}

/** ¿Lleva la clave de esta ejecución? */
export const allowed = (url: URL | null, token: string) => same(url?.searchParams.get('k') ?? '', token);

export interface LocalOptions {
  /** El secreto de esta ejecución: cualquier app del teléfono puede conectar con 127.0.0.1. */
  token: string;
  /** Los puertos que se prueban, por orden; 0 es uno libre cualquiera. */
  ports: number[];
  serve?: RequestListener;
  onSocket(ws: WebSocket): void;
}

export async function listenLocal({ token, ports, serve, onSocket }: LocalOptions): Promise<{ port: number; server: Server }> {
  const server = createServer(serve ?? ((_, res) => res.writeHead(404).end()));
  const sockets = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 64 << 20 });
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => {}); // si se va a mitad
    if (!allowed(requestUrl(req.url), token)) return socket.destroy();
    sockets.handleUpgrade(req, socket, head, (ws) => {
      ws.binaryType = 'nodebuffer';
      ws.on('error', () => {}); // siempre llega después un close
      onSocket(ws);
    });
  });
  for (const [i, port] of ports.entries()) {
    const failed = await new Promise<Error | null>((done) => {
      const fail = (err: Error) => done(err);
      server.once('error', fail);
      server.listen(port, '127.0.0.1', () => {
        server.off('error', fail);
        done(null);
      });
    });
    if (!failed) break;
    if (i === ports.length - 1) throw failed;
  }
  return { port: (server.address() as AddressInfo).port, server };
}
