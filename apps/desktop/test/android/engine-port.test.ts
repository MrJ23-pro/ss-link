import { EventEmitter } from 'node:events';
import { expect, test } from 'vitest';
import { EnginePort } from '../../src/android/node/engine-port';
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
