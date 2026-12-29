import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { roomVersion } from '../../src/android/node/version';

test('el teléfono dice en la sala la misma versión que el ordenador', () => {
  const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };
  expect(roomVersion).toBe(version);
});

test('y es la que responde a la página', () => {
  const main = readFileSync(new URL('../../src/android/node/main.ts', import.meta.url), 'utf8');
  expect(main).toContain("'app-info': () => ({ version: roomVersion,");
});
