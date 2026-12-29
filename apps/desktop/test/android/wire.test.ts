import { expect, test } from 'vitest';
import { decode, encode } from '../../src/android/wire';

const trip = (v: unknown) => decode(encode(v));

test('un mensaje llega igual que por un MessagePort', () => {
  const m = {
    t: 'plugin',
    text: 'Pokémon ñ',
    none: undefined,
    nil: null,
    list: [1, undefined, { a: Infinity }],
    sprite: { rgba: new Uint8Array([1, 2, 3]), colors: new Uint16Array([500, 6]) },
    map: new Map<unknown, unknown>([['a', { b: new Set([1]) }]]),
    big: 12345678901234567890n,
    at: new Date(5),
    $: 'no es una marca',
  };
  expect(trip(m)).toEqual(m);
  expect(Object.keys(trip({ reason: undefined }) as object)).toEqual(['reason']);
});

test('una imagen llega con su propio buffer', () => {
  const rgba = new Uint8ClampedArray(256 * 384 * 4).map((_, i) => i).buffer;
  const back = trip({ t: 'frame', rgba, width: 256 }) as { rgba: ArrayBuffer };
  expect(back.rgba).toBeInstanceOf(ArrayBuffer);
  expect(back.rgba.byteLength).toBe(rgba.byteLength);
  expect(Buffer.from(back.rgba).equals(Buffer.from(rgba))).toBe(true);
});

test('vale con un Buffer de Node a mitad de otro', () => {
  const whole = Buffer.concat([Buffer.from([9, 9, 9]), encode({ a: Buffer.from('hola') })]);
  expect(decode(whole.subarray(3))).toEqual({ a: new Uint8Array(Buffer.from('hola')) });
});

test('lo que no se puede enviar da un error', () => {
  expect(() => encode({ f: () => 1 })).toThrow(/function/);
  const cut = encode({ a: new Uint8Array(100) });
  expect(() => decode(cut.subarray(0, 60))).toThrow(/cortado/);
});
