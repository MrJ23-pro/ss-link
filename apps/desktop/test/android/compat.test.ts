import { expect, test } from 'vitest';
import { strictDecoder } from '../../src/android/node/compat';

test('sin ICU, un texto roto da error igual que con `fatal`', () => {
  const Decoder = strictDecoder(TextDecoder);
  const strict = new Decoder('utf-8', { fatal: true });
  expect(strict.decode(new TextEncoder().encode('{"ñ":1}'))).toBe('{"ñ":1}');
  expect(() => strict.decode(new Uint8Array([0x7b, 0xff]))).toThrow(TypeError);
  expect(new Decoder().decode(new Uint8Array([0xff]))).toBe('\ufffd');
});
