// El proceso principal en Android: hace lo que `main.ts` en el escritorio, sin Electron. Sirve la página al WebView,
// lleva la biblioteca de ROMs y arranca un motor por juego. Lo lanza MainActivity, y vive lo que ella.
import './compat';
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import type { RequestListener } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { FsStorage } from '@ss-link/adapter-storage-fs';
import { systemFor } from '@ss-link/core';
import type { WebSocket } from 'ws';
import apk from '../../../android/version.json';
import rooms from '../../../rooms.json';
import { contentSecurityPolicy } from '../../build/csp';
import type { EngineConfig } from '../../engine/process';
import { ANDROID_RESOLUTIONS } from '../../engine/protocol';
import { romFile } from '../../engine/rom-file';
import { Closing } from '../../main/closing';
import { cover } from '../../main/covers';
import { Language } from '../../main/language';
import { desktopLibrary } from '../../main/library-file';
import { LibrarySession } from '../../main/rom-library';
import { RomAccess } from '../../main/rom-access';
import { pickRoomsUrl } from '../../main/rooms-url';
import { EngineSupervisor, type ChildLike } from '../../main/supervisor';
import { plugins, romExtensions } from '../../plugins';
import type { FromMain, ToMain } from '../protocol';
import { texts } from '../texts';
import { decode, encode } from '../wire';
import { importSave, keepRom, pickedFile, pruneRoms, readSave } from './imports';
import { listenLocal, requestUrl } from './socket';
import { roomVersion } from './version';

const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Falta ${name}`);
  return value;
};
/** La carpeta de datos (partidas, ROMs, ajustes) y la de los núcleos, que es la de las bibliotecas de la app. */
const root = env('SSLINK_ROOT');
const cores = env('SSLINK_CORES');
const token = env('SSLINK_TOKEN');

/**
 * El navegador guarda los ajustes por dirección, puerto incluido: con otro puerto en cada arranque se perderían. Los otros
 * son por si está ocupado.
 */
const PORTS = process.env.SSLINK_PORT ? [Number(process.env.SSLINK_PORT)] : [47823, 47824, 47825, 0];

interface Config {
  lastRom?: string;
  language?: string | null;
  /** La versión de la app con la que el juego se cerró al dibujar a más resolución: con ella no se vuelve a intentar. */
  noGl?: string;
}
const configPath = join(root, 'config.json');
function readConfig(): Config {
  try {
    return JSON.parse(readFileSync(configPath, 'utf8')) as Config;
  } catch {
    return {};
  }
}
function writeConfig(patch: Config): void {
  const temp = `${configPath}.tmp`; // Android puede matar el proceso a mitad de una escritura
  writeFileSync(temp, JSON.stringify({ ...readConfig(), ...patch }, null, 2));
  renameSync(temp, configPath);
}

mkdirSync(join(root, 'saves'), { recursive: true });
mkdirSync(join(root, 'system'), { recursive: true });
rmSync(join(root, 'imports'), { recursive: true, force: true }); // lo que quedara a medias
mkdirSync(join(root, 'imports'));

/** La página abierta: solo hay una. */
let page: WebSocket | null = null;
const send = (m: FromMain) => page?.send(encode(m));

const language = new Language({
  saved: readConfig().language,
  system: () => (process.env.SSLINK_LANGUAGES ?? '').split(','),
  save: (choice) => writeConfig({ language: choice }),
});
const locale = () => language.locale;

let resolution = 1;
let startedAt = 0;
/** Si el motor se cae nada más abrir el juego con OpenGL ES, la culpa es suya casi seguro. */
const GL_TRIAL_MS = 30_000;
const supervisor = new EngineSupervisor(
  () => {
    // Sin su salida de error: el núcleo escribe ahí una línea por cada lectura de la memoria. Lo nuestro va por la otra (compat.ts).
    const child = fork(join(__dirname, 'engine.js'), [], {
      stdio: ['ignore', 'inherit', 'ignore', 'ipc'],
      env: { ...process.env, SSLINK_NO_GL: readConfig().noGl === apk.version ? '1' : '' },
    });
    startedAt = Date.now();
    child.on('message', (m) => {
      const { t, port } = m as { t: string; port: number };
      if (t === 'listening') send({ t: 'engine', port });
    });
    return {
      postMessage: (m) => void (child.connected && child.send(m as object)),
      on: (event: string, cb: (x: never) => void) => void child.on(event, (x) => cb(x as never)),
      kill: () => void child.kill('SIGKILL'),
    } as ChildLike;
  },
  (e) => {
    if (resolution > 1 && Date.now() - startedAt < GL_TRIAL_MS) writeConfig({ noGl: apk.version });
    send({ t: 'engine-crashed', code: e.code });
  },
  (child) =>
    child.postMessage({ t: 'config', cores, system: join(root, 'system'), saves: join(root, 'saves'), storageRoot: root, resolution, locale: locale() } satisfies EngineConfig & { t: 'config' }),
  locale,
);
const closing = new Closing((changing) => supervisor.stop(3000, changing), locale);

let questions = 0;
const asked = new Map<number, (choice: number) => void>();
const library = desktopLibrary(
  root,
  (message, choices) =>
    new Promise((answer) => {
      const id = ++questions;
      asked.set(id, answer);
      send({ t: 'ask', id, message, choices });
    }),
  locale,
);
const session = new LibrarySession(library, readConfig().lastRom);
// Con la lista dañada no se sabe qué sobra: no se borra nada.
const pruned = session.list().then(
  (entries) => pruneRoms(root, entries.map((e) => e.path)),
  (err) => console.error('No se pudo leer la biblioteca:', err),
);
const storage = new FsStorage(root);
const roms = new RomAccess({
  locale,
  rememberLastRom: (lastRom) => writeConfig({ lastRom }),
  exists: existsSync,
  load: async (path) => {
    const { id, save, sha1 } = await session.load(resolve(path));
    await supervisor.load(path, { save, sha1 });
    return id;
  },
});

const allGames = plugins.engines.flatMap((e) => e.games);
const { url: roomsUrl } = pickRoomsUrl(process.env.SSLINK_ROOMS_URL, rooms.url);
const isPng = (b: Buffer) => b.length >= 24 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(16) <= 2048 && b.readUInt32BE(20) <= 2048;

/** El nombre de la partida de un juego de la biblioteca. */
async function saveOf(id: unknown): Promise<string> {
  const entry = (await session.list()).find((e) => e.id === id);
  if (!entry) throw new Error(texts[locale()].noGame);
  return entry.save;
}

const calls: Record<string, (...args: never[]) => unknown> = {
  'app-info': () => ({ version: roomVersion, roomsUrl, joinRoom: null, speed: null }),
  'set-language': (choice: unknown) => language.choose(choice),
  cover: (id: string) => {
    const game = allGames.find((g) => g.id === id);
    return game ? cover(join(root, 'covers'), game.coverUrl, fetch, isPng) : null;
  },
  catalog: async () => ({ games: allGames.map(({ id, name }) => ({ id, name })), entries: await session.list() }),
  'preview-rom': async (picked: unknown) => {
    await pruned;
    const file = pickedFile(root, picked);
    if (!romExtensions(plugins).includes(extname(file.name).slice(1).toLowerCase())) {
      rmSync(file.path);
      throw new Error(texts[locale()].notRom);
    }
    return session.preview(await keepRom(root, file, romFile));
  },
  'accept-rom': async (id?: string) => (await session.accept(id))?.id ?? null,
  'remove-rom': (id: string) => session.remove(id),
  'library-path': async (id: string) => roms.allow(await session.path(id)),
  'load-rom': (path: unknown, wanted: unknown) => {
    // En 3DS, a la de la consola: falta medir si el dispositivo llega a más.
    const ds = typeof path === 'string' && systemFor(path, plugins)?.id === 'nds';
    resolution = ds && ANDROID_RESOLUTIONS.includes(wanted as number) ? (wanted as number) : 1;
    return roms.load(path);
  },
  'change-game': () => closing.changeGame(),
  'import-save': async (id: unknown, picked: unknown) => {
    const { path } = pickedFile(root, picked);
    try {
      if (supervisor.running) throw new Error(texts[locale()].closeFirst);
      const bytes = readSave(path, systemFor(await session.path(id as string), plugins)?.id);
      if (!bytes) throw new Error(texts[locale()].notSave);
      await importSave(root, await saveOf(id), bytes, (key, data) => storage.put(key, data));
    } finally {
      rmSync(path, { force: true });
    }
  },
  'export-save': async (id: unknown) => {
    const save = await saveOf(id);
    const path = join(root, 'saves', `${save}.sav`);
    if (!existsSync(path)) throw new Error(texts[locale()].noSave);
    return { path, name: `${save}.sav` };
  },
};

async function call(ws: WebSocket, { id, name, args }: Extract<ToMain, { t: 'call' }>): Promise<void> {
  let reply: FromMain;
  try {
    if (!Object.hasOwn(calls, name)) throw new Error(`Orden desconocida: ${name}`);
    reply = { t: 'reply', id, value: await calls[name](...(args as never[])) };
  } catch (err) {
    reply = { t: 'reply', id, error: err instanceof Error ? err.message : String(err) };
  }
  if (ws.readyState === ws.OPEN) ws.send(encode(reply));
}

/** Una página nueva (la primera, o porque el WebView se ha reiniciado): empieza sin juego, así que el que hubiera se guarda y se cierra. */
async function open(ws: WebSocket): Promise<void> {
  page?.close();
  page = ws;
  for (const answer of asked.values()) answer(-1);
  asked.clear();
  ws.on('close', () => {
    if (page === ws) page = null;
  });
  ws.on('message', (data: Buffer) => {
    const m = decode(data) as ToMain;
    if (m.t === 'call') return void call(ws, m);
    asked.get(m.id)?.(m.choice);
    asked.delete(m.id);
  });
  if (supervisor.running) await closing.changeGame().catch((err) => console.error('No se pudo cerrar el juego anterior:', err));
  if (page === ws) send({ t: 'hello', language: language.state });
}

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
const www = join(__dirname, 'www');
const serve: RequestListener = (req, res) => {
  const url = requestUrl(req.url);
  if (!url) return void res.writeHead(404).end();
  const name = url.pathname.slice(1) || 'index.html';
  const file = join(www, name);
  if (!/^[\w.-]+$/.test(name) || !existsSync(file)) return void res.writeHead(404).end();
  res.writeHead(200, {
    'Content-Type': TYPES[extname(name)] ?? 'application/octet-stream',
    'Content-Security-Policy': contentSecurityPolicy(rooms.url, { engine: 'http://127.0.0.1:*' }),
    'Cache-Control': 'no-store', // tras actualizar la app, el puerto es el mismo y los archivos no
  });
  res.end(readFileSync(file));
};

// La app cierra esta entrada al morir, aunque Android la mate: los procesos no se quedan sueltos.
process.stdin.resume();
process.stdin.on('end', () => void closing.shutdown().finally(() => process.exit()));
process.on('unhandledRejection', (err) => console.error('Rechazo sin capturar:', err));

void listenLocal({ token, ports: PORTS, serve, onSocket: (ws) => void open(ws) }).then(
  // MainActivity espera esta línea para abrir la página.
  ({ port }) => console.log(`SSLINK_READY http://127.0.0.1:${port}/?k=${token}`),
  (err) => {
    console.error('No se pudo abrir el servidor local:', err);
    process.exit(1);
  },
);
