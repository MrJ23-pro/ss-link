import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { romFile } from '../../src/engine/rom-file';
import { importSave, keepRom, pickedFile, pruneRoms, readSave } from '../../src/android/node/imports';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'sslink-'));
  mkdirSync(join(root, 'imports'));
  mkdirSync(join(root, 'saves'));
});
afterEach(() => rmSync(root, { recursive: true }));

const put = (name: string, data: string | Uint8Array) => {
  const path = join(root, 'imports', name);
  writeFileSync(path, data);
  return path;
};

test('solo valen los archivos que ha copiado la app', () => {
  writeFileSync(join(root, 'config.json'), '{}');
  expect(() => pickedFile(root, { path: join(root, 'config.json'), name: 'a.nds' })).toThrow();
  expect(() => pickedFile(root, { path: join(root, 'imports/../config.json'), name: 'a.nds' })).toThrow();
  expect(() => pickedFile(root, null)).toThrow();
  expect(pickedFile(root, { path: put('1', 'x'), name: '../Negro.nds' }).name).toBe('.._Negro.nds');
});

test('la misma ROM no se guarda dos veces, y otra con su nombre lleva un número', async () => {
  const keep = (name: string, data: string) => keepRom(root, { path: put('1', data), name }, romFile);
  expect(await keep('Negro.nds', 'uno')).toBe(join(root, 'roms/Negro.nds'));
  expect(await keep('Negro.nds', 'uno')).toBe(join(root, 'roms/Negro.nds'));
  expect(await keep('Negro.nds', 'dos')).toBe(join(root, 'roms/Negro (2).nds'));
  expect(readdirSync(join(root, 'roms')).sort()).toEqual(['Negro (2).nds', 'Negro.nds']);
  expect(readdirSync(join(root, 'imports'))).toEqual([]);
});

test('se borran las copias de ROMs que no están en la biblioteca, y solo esas', () => {
  pruneRoms(root, []); // sin carpeta de ROMs todavía
  mkdirSync(join(root, 'roms'));
  for (const name of ['usada.nds', 'suelta.nds']) writeFileSync(join(root, 'roms', name), 'x');
  pruneRoms(root, [join(root, 'roms/usada.nds')]);
  expect(readdirSync(join(root, 'roms'))).toEqual(['usada.nds']);
});

test('una partida: el .sav tal cual, el .dsv sin lo que añade DeSmuME, y nada más', () => {
  const save = new Uint8Array(512).fill(7);
  expect(readSave(put('a', save))).toEqual(Buffer.from(save));
  const dsv = Buffer.concat([save, Buffer.from('|<--Snip above here to create a raw sav by excluding this DeSmuME savedata footer:xxxx|-DESMUME SAVE-|')]);
  expect(readSave(put('b', dsv))).toEqual(Buffer.from(save));
  expect(readSave(put('c', 'esto no es una partida'))).toBeNull();
});

test('una partida de 3DS no mide una potencia de dos, y solo vale para un juego de 3DS', () => {
  const save = new Uint8Array(0x76000).fill(7);
  expect(readSave(put('a', save), '3ds')).toEqual(Buffer.from(save));
  expect(readSave(put('b', save))).toBeNull();
  expect(readSave(put('c', 'esto no es una partida'), '3ds')).toBeNull();
});

test('importar una partida deja una copia de la que había, y otra importación no la pisa', async () => {
  writeFileSync(join(root, 'saves/Negro.sav'), 'original');
  const bring = (data: string) => importSave(root, 'Negro', Buffer.from(data), async (key, bytes) => writeFileSync(join(root, key), bytes));
  await bring('equivocada');
  await bring('buena');
  const saved = (name: string) => readFileSync(join(root, 'saves', name), 'utf8');
  expect([saved('Negro.sav'), saved('Negro.sav.importada.bak'), saved('Negro.sav.importada2.bak')]).toEqual(['buena', 'original', 'equivocada']);
});
