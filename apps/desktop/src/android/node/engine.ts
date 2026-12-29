// El proceso del motor en Android: el mismo de la app de escritorio, con un WebSocket local en vez de un MessagePort.
// Uno por ROM (ADR 0005); lo arranca main.ts con `fork`.
import './compat';
import { GlesRender, openEmulator } from '@ss-link/adapter-libretro-desktop';
import { FsStorage } from '@ss-link/adapter-storage-fs';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { RequestListener } from 'node:http';
import { join } from 'node:path';
import { consoleFor } from '../../engine/console-for';
import { EngineHost, everyTick } from '../../engine/host';
import { runEngineProcess, type ParentLike } from '../../engine/process';
import { romFile } from '../../engine/rom-file';
import { plugins } from '../../plugins';
import { EnginePort } from './engine-port';
import { allowed, listenLocal, requestUrl } from './socket';

let host: EngineHost | null = null;
let paused = false;
/** El que dibuja a más resolución que la consola, si se ha pedido y este teléfono puede. */
let gles: GlesRender | null = null;
const port = new EnginePort((on) => {
  paused = on;
  // Android puede cerrar la app en segundo plano sin avisar: la partida va al disco antes de parar.
  if (on) host?.saveNow().catch((err) => console.error('No se pudo guardar al pasar a segundo plano:', err));
}, () => gles?.detail ?? null);

type Listener = Parameters<ParentLike['on']>[1];
let toEngine: Listener = () => {};
const parent: ParentLike = {
  on: (_event, cb) => void (toEngine = cb),
  postMessage: (m) => void process.send!(m as object),
};

runEngineProcess(parent, (config, post, romPath) => {
  const system = consoleFor(romPath, plugins, config.cores, { release: true, locale: config.locale, exists: existsSync });
  const emulator = openEmulator(system, config.cores, { system: config.system, save: config.saves }, {
    resolution: config.resolution,
    locale: config.locale,
    openGl: () => {
      if (process.env.SSLINK_NO_GL) throw new Error('Con esta versión de la app, el juego se cerró al dibujar a más resolución');
      return (gles = new GlesRender(join(config.cores, 'libsslinkgl.so'), config.resolution));
    },
  });
  host = new EngineHost({
    emulator,
    coreVersion: emulator.coreVersion(),
    resolution: () => ({ wanted: config.resolution, shown: emulator.resolution }),
    storage: new FsStorage(config.storageRoot),
    plugins,
    post,
    readRom: async (path) => new Uint8Array(await readFile(path)),
    romFile,
    locale: config.locale,
    // En segundo plano el juego se queda quieto: sin ventana no llegan refrescos, y el bucle de repuesto no avanza.
    schedule: (tick) => everyTick(() => !paused && tick()),
  });
  return host;
});

process.on('message', (m) => toEngine({ data: m, ports: [] }));
process.on('disconnect', () => process.exit()); // sin la app no queda nadie a quien servir
process.on('unhandledRejection', (err) => console.error('Rechazo sin capturar en el motor:', err));

const token = process.env.SSLINK_TOKEN!;
const serve: RequestListener = (req, res) => {
  const url = requestUrl(req.url);
  if (url?.pathname !== '/frames' || !allowed(url, token)) return void res.writeHead(404).end();
  // La página viene del otro proceso, que tiene otro puerto.
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.flushHeaders();
  req.socket.setNoDelay(true);
  port.stream(res);
};

void listenLocal({ token, ports: [0], serve, onSocket: (ws) => port.attach(ws) }).then(({ port: number }) => {
  toEngine({ data: { t: 'port' }, ports: [port] });
  process.send!({ t: 'listening', port: number });
});
