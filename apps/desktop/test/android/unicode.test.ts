import { expect, test } from 'vitest';
import { withoutUnicodeProperties } from '../../src/android/build/unicode';

test('una propiedad Unicode dentro de una clase pasa a rangos equivalentes', () => {
  const code = withoutUnicodeProperties(String.raw`/[\p{Cc}\p{Cf}\u2028]/u`);
  expect(code).not.toContain('\\p');
  const [ours, real] = [new RegExp(code.slice(1, -2), 'u'), /[\p{Cc}\p{Cf}\u2028]/u];
  for (let c = 0; c < 0x11000; c++) expect(ours.test(String.fromCodePoint(c))).toBe(real.test(String.fromCodePoint(c)));
});

test('fuera de una clase para la compilación, en vez de fallar en el teléfono', () => {
  expect(() => withoutUnicodeProperties(String.raw`x = /\p{L}+/u`)).toThrow(/no vale en Android/);
});
