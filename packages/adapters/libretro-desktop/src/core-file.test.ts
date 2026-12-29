import { expect, test } from 'vitest';
import { coreFileName } from './core-file';

test('cada sistema llama a su manera al archivo del núcleo', () => {
  expect(coreFileName('melondsds_libretro', 'win32')).toBe('melondsds_libretro.dll');
  expect(coreFileName('melondsds_libretro', 'linux')).toBe('melondsds_libretro.so');
  expect(coreFileName('melondsds_libretro', 'android')).toBe('libmelondsds_libretro.so');
});
