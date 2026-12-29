import { once } from 'node:events';
import type { Server } from 'node:http';
import { connect } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import WebSocket from 'ws';
import { listenLocal } from '../../src/android/node/socket';

const token = 'a'.repeat(48);
const open: Server[] = [];
afterEach(() => {
  for (const s of open.splice(0)) {
    s.closeAllConnections();
    s.close();
  }
});
let sockets = 0;
async function local(ports = [0]) {
  sockets = 0;
  const done = await listenLocal({ token, ports, onSocket: () => void sockets++ });
  open.push(done.server);
  return done;
}
/** Una petición escrita a mano: `fetch` y `ws` no dejan mandar direcciones rotas. */
async function raw(port: number, path: string, headers = ''): Promise<string> {
  const socket = connect(port, '127.0.0.1');
  let got = '';
  socket.on('data', (d) => (got += d));
  socket.on('error', () => {});
  socket.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: ${headers ? 'Upgrade' : 'close'}\r\n${headers}\r\n`);
  await once(socket, 'close');
  return got;
}
const UPGRADE = 'Upgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n';

test('con la clave se entra', async () => {
  const { port } = await local();
  const ws = new WebSocket(`ws://127.0.0.1:${port}/?k=${token}`);
  await once(ws, 'open');
  expect(sockets).toBe(1);
  ws.terminate();
});

test('sin ella no, y ninguna petición rota tumba el proceso', async () => {
  const { port } = await local();
  for (const path of ['/', '/?k=', `/?k=${'b'.repeat(48)}`, `/?k=${'%C3%A9'.repeat(48)}`, '//', '/?k=%ff']) expect(await raw(port, path, UPGRADE)).toBe('');
  expect(await raw(port, '//')).toMatch(/^HTTP\/1.1 404/);
  expect(sockets).toBe(0);
});

test('si el puerto está ocupado, prueba el siguiente', async () => {
  const { port } = await local();
  expect((await local([port, 0])).port).not.toBe(port);
  await expect(local([port])).rejects.toThrow(/EADDRINUSE/);
});
