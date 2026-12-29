import koffi from 'koffi';
import { expect, test } from 'vitest';
import { posixTz, posixZone } from './core-clock';

test('la zona POSIX dice cuántas horas hay al oeste', () => {
  expect(posixTz(0)).toBe('SSL0:00:00');
  expect(posixTz(3 * 3600 + 5 * 60 + 7)).toBe('SSL3:05:07');
  expect(posixTz(-90 * 60)).toBe('SSL-1:30:00');
});

test.skipIf(process.platform === 'win32')('cambia la hora de la biblioteca de C, no la de JavaScript, y la devuelve', () => {
  const lib = koffi.load(null);
  const localtime = lib.func('void *localtime(const int64_t *time)');
  const hour = () => koffi.decode(localtime([0]), 8, 'int') as number;
  const [before, offset] = [hour(), new Date().getTimezoneOffset()];
  const zone = posixZone();
  zone.set(-5 * 3600);
  expect(hour()).toBe(5);
  expect(new Date().getTimezoneOffset()).toBe(offset);
  zone.restore();
  expect(hour()).toBe(before);
});
