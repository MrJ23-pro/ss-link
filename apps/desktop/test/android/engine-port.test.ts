import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { expect, test } from 'vitest';
import { EnginePort } from '../../src/android/node/engine-port';
import { splitter } from '../../src/android/page/frames';
import { decode, encode } from '../../src/android/wire';

class FakeSocket extends EventEmitter {
  sent: unknown[] = [];
  send = (data: Uint8Array) => void this.sent.push(decode(data));
}

test('lo que manda el motor antes de que conecte la página no se pierde, salvo las imágenes', () => {
  const port = new EnginePort(() => {});
  port.postMessage({ t: 'av' });
  port.postMessage({ t: 'frame' });
  const ws = new FakeSocket();
  port.attach(ws as never);
  port.postMessage({ t: 'frame' });
  expect(ws.sent).toEqual([{ t: 'av' }, { t: 'frame' }]);
});

test('la pausa de la app no llega al motor, y lo demás sí', () => {
  const pauses: boolean[] = [];
  const orders: unknown[] = [];
  const port = new EnginePort((on) => pauses.push(on));
  port.on('message', (e) => orders.push(e.data));
  const ws = new FakeSocket();
  port.attach(ws as never);
  ws.emit('message', Buffer.from(encode({ t: 'app-pause', on: true })));
  ws.emit('message', Buffer.from(encode({ t: 'refresh', at: 1 })));
  expect(pauses).toEqual([true]);
  expect(orders).toEqual([{ t: 'refresh', at: 1 }]);
});

test('las imágenes con más detalle van por su camino, enteras aunque lleguen a trozos; si se corta, por el de siempre', async () => {
  let detail: { data: Uint8Array<ArrayBuffer>; width: number; height: number } | null = { data: Uint8Array.of(1, 2, 3, 4), width: 2, height: 1 };
  const port = new EnginePort(() => {}, () => detail);
  const ws = new FakeSocket();
  port.attach(ws as never);
  const frame = (n: number) => ({ t: 'frame', rgba: Uint8Array.of(n, 0, 0, 255).buffer, width: 1, height: 1, wide: null });
  port.postMessage(frame(0)); // la página aún no lo ha abierto
  const stream = new PassThrough();
  port.stream(stream);
  port.postMessage(frame(1));
  port.postMessage({ t: 'speed', real: 1 });
  port.postMessage(frame(2));
  detail = null;
  port.postMessage(frame(3));
  expect(ws.sent).toEqual([frame(0), { t: 'speed', real: 1 }, frame(3)]);

  const bytes = stream.read() as Buffer;
  for (const step of [1, 3, 7, bytes.length]) {
    const got: unknown[] = [];
    const push = splitter((m) => got.push(decode(m)));
    for (let i = 0; i < bytes.length; i += step) push(bytes.subarray(i, i + step));
    expect(got).toEqual([1, 2].map((n) => ({ ...frame(n), detail: { data: Uint8Array.of(1, 2, 3, 4), width: 2, height: 1 } })));
  }

  detail = { data: Uint8Array.of(0, 0), width: 1, height: 1 };
  stream.destroy();
  await new Promise((done) => stream.once('close', done));
  port.postMessage(frame(4));
  expect(ws.sent.at(-1)).toEqual(frame(4));
});
