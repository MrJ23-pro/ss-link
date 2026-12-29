// Los archivos que elige el jugador. Android no da una ruta, sino un documento: la app lo copia en `imports/` y aquí se
// guarda donde toca. Las ROMs se quedan en la carpeta privada de la app.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import type { RomFile } from '@ss-link/core';

export interface Picked {
  path: string;
  name: string;
}

/** El archivo que ha copiado la app: la página no puede señalar otro. */
export function pickedFile(root: string, picked: unknown): Picked {
  const { path, name } = Object(picked) as Partial<Picked>;
  if (typeof path !== 'string' || typeof name !== 'string' || dirname(resolve(path)) !== resolve(root, 'imports') || !existsSync(path)) throw new Error('Ese archivo no lo ha elegido la app');
  // eslint-disable-next-line no-control-regex
  return { path, name: basename(name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')) || 'archivo' };
}

/** Pasa la ROM a `roms/`. Si ya estaba la misma, vale esa; con el mismo nombre y otro contenido, lleva un número. */
export async function keepRom(root: string, { path, name }: Picked, romFile: (path: string) => RomFile): Promise<string> {
  const dir = join(root, 'roms');
  mkdirSync(dir, { recursive: true });
  const ext = extname(name);
  const base = basename(name, ext);
  const sha1 = await romFile(path).sha1();
  for (let n = 1; ; n++) {
    const to = join(dir, n === 1 ? name : `${base} (${n})${ext}`);
    if (!existsSync(to)) {
      renameSync(path, to);
      return to;
    }
    if (statSync(to).size === statSync(path).size && (await romFile(to).sha1()) === sha1) {
      rmSync(path);
      return to;
    }
  }
}

/** Borra las copias de ROMs que ya no usa la biblioteca (rechazadas, canceladas o quitadas): cada una ocupa cientos de MB. */
export function pruneRoms(root: string, used: readonly string[]): void {
  const dir = join(root, 'roms');
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) if (!used.includes(join(dir, name))) rmSync(join(dir, name));
}

/** Lo que añade DeSmuME al final de sus `.dsv`: los bytes de antes son la partida tal cual. */
const DSV_FOOTER = '|<--Snip above here to create a raw sav by excluding this DeSmuME savedata footer:';
/** De 512 bytes a 8 MiB, siempre una potencia de dos: lo que miden las memorias de los cartuchos. */
const isSaveSize = (n: number) => n >= 512 && n <= 8 << 20 && (n & (n - 1)) === 0;

/** La de 3DS es el archivo `main` de su carpeta: lo que mide depende del juego, siempre bloques de 512 bytes. */
const isSaveSize3ds = (n: number) => n >= 512 && n <= 8 << 20 && n % 512 === 0;

/** Los bytes de la partida, o null si no lo parece. `systemId`: la consola del juego que la va a usar. */
export function readSave(path: string, systemId = 'nds'): Buffer | null {
  const bytes = readFileSync(path);
  if (systemId === '3ds') return isSaveSize3ds(bytes.length) ? bytes : null;
  const footer = bytes.length > 512 ? bytes.lastIndexOf(Buffer.from(DSV_FOOTER)) : -1;
  const save = footer < 0 ? bytes : bytes.subarray(0, footer);
  return isSaveSize(save.length) ? save : null;
}

/** Cambia la partida de un juego por otra. La que había se queda al lado, en `.sav.importada.bak`; las siguientes, con un número: nunca se pisa una copia. */
export async function importSave(root: string, save: string, bytes: Uint8Array, put: (key: string, data: Uint8Array) => Promise<void>): Promise<void> {
  const file = join(root, 'saves', `${save}.sav`);
  const copy = (n: number) => `${file}.importada${n === 1 ? '' : n}.bak`;
  let n = 1;
  while (existsSync(copy(n))) n++;
  if (existsSync(file)) copyFileSync(file, copy(n));
  await put(`saves/${save}.sav`, bytes);
}
