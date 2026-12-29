// `window.sslink` y el canal del motor, por WebSockets locales: a la ventana del escritorio le parecen los de Electron.
import { DISCORD_URL } from '../../main/links';
import type { SslinkApi } from '../../preload/preload';
import type { Picked } from '../node/imports';
import type { FromMain, ToMain } from '../protocol';
import { decode, encode } from '../wire';
import { pickFile } from './bridge';
import { readFrames } from './frames';

export interface AndroidApi {
  importSave(id: string, picked: Picked): Promise<void>;
  exportSave(id: string): Promise<Picked>;
}

export interface ConnectionEvents {
  ask(message: string, choices: string[]): Promise<number>;
  lost(): void;
}

const open = (port: string | number, token: string) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/?k=${token}`);
  ws.binaryType = 'arraybuffer';
  return ws;
};

/** Une el WebSocket de un motor con un MessagePort, que es lo que espera la ventana. */
function engineChannel(ws: WebSocket, token: string): void {
  const { port1, port2 } = new MessageChannel();
  const early: Uint8Array<ArrayBuffer>[] = [];
  ws.onopen = () => early.splice(0).forEach((m) => ws.send(m));
  const receive = (data: Uint8Array) => {
    const m = decode(data) as { t?: string; rgba?: ArrayBuffer; samples?: ArrayBuffer; detail?: { data: Uint8Array<ArrayBuffer> } };
    const heavy = [m.rgba ?? m.samples, m.detail?.data.buffer].filter((b): b is ArrayBuffer => b instanceof ArrayBuffer);
    port1.postMessage(m, heavy);
  };
  ws.onmessage = (e: MessageEvent<ArrayBuffer>) => receive(new Uint8Array(e.data));
  readFrames(`http://127.0.0.1:${new URL(ws.url).port}/frames?k=${token}`, receive).catch((err) => console.error('Sin imágenes con más detalle:', err));
  port1.onmessage = (e) => {
    const m = encode(e.data);
    if (ws.readyState === WebSocket.OPEN) ws.send(m);
    else if (ws.readyState === WebSocket.CONNECTING) early.push(m);
  };
  window.postMessage('engine-port', '*', [port2]);
}

export function connect(events: ConnectionEvents): Promise<SslinkApi & { android: AndroidApi }> {
  const token = new URL(location.href).searchParams.get('k') ?? '';
  const main = open(location.port, token);
  const send = (m: ToMain) => main.send(encode(m));
  const replies = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>();
  let crashed: (code: number) => void = () => {};
  let engine: WebSocket | null = null;
  let calls = 0;
  const call = <T>(name: string, ...args: unknown[]) =>
    new Promise<T>((resolve, reject) => {
      replies.set(++calls, { resolve: resolve as (v: unknown) => void, reject });
      send({ t: 'call', id: calls, name, args });
    });

  // Con la app en segundo plano el juego se para, y sus partidas van al disco.
  document.addEventListener('visibilitychange', () => {
    if (engine?.readyState === WebSocket.OPEN) engine.send(encode({ t: 'app-pause', on: document.hidden }));
  });

  return new Promise((ready) => {
    main.onclose = () => events.lost();
    main.onmessage = (e: MessageEvent<ArrayBuffer>) => {
      const m = decode(new Uint8Array(e.data)) as FromMain;
      switch (m.t) {
        case 'reply': {
          const waiting = replies.get(m.id);
          replies.delete(m.id);
          if ('error' in m) waiting?.reject(new Error(m.error));
          else waiting?.resolve(m.value);
          return;
        }
        case 'engine':
          engine = open(m.port, token);
          return engineChannel(engine, token);
        case 'engine-crashed':
          return crashed(m.code);
        case 'ask':
          return void events.ask(m.message, m.choices).then((choice) => send({ t: 'answer', id: m.id, choice }));
        case 'hello':
          return ready({
            language: m.language,
            library: {
              cover: (id) => call('cover', id),
              catalog: () => call('catalog'),
              preview: async () => {
                const picked = await pickFile();
                return picked && call('preview-rom', picked);
              },
              accept: (id) => call('accept-rom', id),
              remove: (id) => call('remove-rom', id),
              path: (id) => call('library-path', id),
            },
            setLanguage: (choice) => call('set-language', choice),
            changeGame: () => call('change-game'),
            loadRom: (path, resolution) => call('load-rom', path, resolution),
            onEngineCrashed: (cb) => void (crashed = cb),
            onAutoload: () => {},
            appInfo: () => call('app-info'),
            // Aquí no hay actualizaciones automáticas: cada versión es un APK nuevo.
            onUpdateReady: () => {},
            openUpdateNews: async () => {},
            openDiscord: async () => void (location.href = DISCORD_URL), // MainActivity lo abre en el navegador
            restartToUpdate: async () => {},
            android: { importSave: (id, picked) => call('import-save', id, picked), exportSave: (id) => call('export-save', id) },
          });
      }
    };
  });
}
