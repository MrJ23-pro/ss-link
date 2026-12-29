import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
// @ts-expect-error natives.mjs no lleva tipos: lo usa apk.mjs con Node
import { KOFFI_VERSION } from '../../android/natives.mjs';

test('el koffi del teléfono es el mismo que usa el adaptador', () => {
  const pkg = new URL('../../../../packages/adapters/libretro-desktop/node_modules/koffi/package.json', import.meta.url);
  expect((JSON.parse(readFileSync(pkg, 'utf8')) as { version: string }).version).toBe(KOFFI_VERSION);
});
