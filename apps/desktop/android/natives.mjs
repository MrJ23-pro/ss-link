// Las bibliotecas que lleva la app de Android, cada una en una versión fija y comprobada por su huella (como ADR 0016).
// No se versionan. Se descargan a dist/downloads.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256, TAR } from '../../../tools/core/pinned-core.mjs';

/** El único procesador para el que se compila: el de los teléfonos desde hace años. */
export const ABI = 'arm64-v8a';

const NODE = {
  url: 'https://github.com/nodejs-mobile/nodejs-mobile/releases/download/v18.20.4/nodejs-mobile-v18.20.4-android.zip',
  sha256: 'bd7321eaa1a7602fbe0bb87302df2d79d87835cf4363fbdd17c350dbb485c2af',
};
export const KOFFI_VERSION = '3.4.1'; // la misma que el adaptador: la comprueba test/android/natives.test.ts
const KOFFI = {
  url: `https://registry.npmjs.org/@koromix/koffi-android-arm64/-/koffi-android-arm64-${KOFFI_VERSION}.tgz`,
  sha256: '9a76066444be9cc8f5f08b0889aa2b1cf4b7c3e51d75dbb87a24a746911ba943',
};

/**
 * El de 3DS, que no se descarga: Azahar no publica uno que deje leer la memoria del juego (ADR 0073), así que se compila con
 * `tools/core/azahar/build-android.sh`. Va por versión: con otro `source.env`, el compilado antes ya no vale.
 */
export function azaharFile() {
  const env = readFileSync(fileURLToPath(new URL('../../../tools/core/azahar/source.env', import.meta.url)), 'utf8');
  const value = (name) => new RegExp(`^${name}=(\\S+)`, 'm').exec(env)[1];
  return `libazahar_libretro-${value('AZAHAR_VERSION')}-sslink.${value('SSLINK_BUILD')}.so`;
}

async function archive(dir, { url, sha256: hash }) {
  const file = join(dir, url.split('/').pop());
  if (existsSync(file) && sha256(readFileSync(file)) === hash) return file;
  console.log(`Descargando ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Descarga fallida de ${url}: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (sha256(bytes) !== hash) throw new Error(`La huella de ${url} no es la esperada: no se usa.`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, bytes);
  return file;
}

/** Saca un archivo de un zip o un tgz y lo deja en `to`. */
function extract(file, name, to) {
  const tmp = mkdtempSync(join(dirname(file), '.tmp-'));
  try {
    // El tar de Linux no abre zips; los de Windows y macOS sí.
    if (file.endsWith('.zip') && process.platform === 'linux') execFileSync('unzip', ['-q', file, name, '-d', tmp]);
    else execFileSync(TAR, ['-xf', file, '-C', tmp, name]);
    copyFileSync(join(tmp, name), to);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const MELONDS = fileURLToPath(new URL('../../../tools/core/melonds/', import.meta.url));
const SCRIPT = fileURLToPath(new URL('core.sh', import.meta.url));

/**
 * El núcleo de DS, compilado aquí (ADR 0080): el oficial de Android no sabe dibujar a más resolución. Tarda un par de
 * minutos, y solo se repite si cambia de qué código sale.
 */
export function buildCore(ndk, dir) {
  const sources = [SCRIPT, join(MELONDS, 'source.env'), ...readdirSync(join(MELONDS, 'patches')).sort().map((p) => join(MELONDS, 'patches', p))];
  const print = sha256(Buffer.concat(sources.map((s) => readFileSync(s)))).slice(0, 16);
  const core = join(dir, `melondsds-${print}.so`);
  if (!existsSync(core)) execFileSync('bash', [SCRIPT, ndk, join(dir, 'core-build'), core], { stdio: 'inherit' });
  return core;
}

/** Deja en `dir` las bibliotecas que se descargan. */
export async function fetchNatives(dir, downloads) {
  mkdirSync(dir, { recursive: true });
  const azahar = join(downloads, azaharFile());
  if (!existsSync(azahar)) throw new Error(`Falta ${azahar}: compílalo con tools/core/azahar/build-android.sh.`);
  copyFileSync(azahar, join(dir, 'libazahar_libretro.so'));
  extract(await archive(downloads, NODE), `bin/${ABI}/libnode.so`, join(dir, 'libnode.so'));
  extract(await archive(downloads, KOFFI), 'package/android_arm64/koffi.node', join(dir, 'libkoffi.so'));
}
