// @vitest-environment jsdom
// La pantalla táctil en otra ventana: la de abajo de una consola Android de dos pantallas (ADR 0080).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { SslinkApi } from '../../src/preload/preload';
import { App, type AppExtras } from '../../src/renderer/App';
import { engineArrives, fakeGl, sessionOf, stubBrowser, type Painted } from './fake-engine';

let painted: Painted[];
let second: Window;

beforeEach(() => {
  cleanup();
  window.localStorage.clear();
  ({ painted } = stubBrowser());
  window.sslink = {
    library: { catalog: async () => ({ games: [], entries: [] }) },
    language: { choice: null, locale: 'es' },
    onEngineCrashed: () => {},
    onAutoload: () => {},
    onUpdateReady: () => {},
    appInfo: async () => ({ version: '0.2.0', roomsUrl: null, joinRoom: null, speed: null }),
  } as unknown as SslinkApi;
  second = document.body.appendChild(document.createElement('iframe')).contentWindow!;
  Object.assign(second, { innerWidth: 620, innerHeight: 540 });
  // Cada ventana tiene sus lienzos: los de esta también apuntan lo que se pinta.
  const { HTMLCanvasElement: Far } = second as Window & typeof globalThis;
  Far.prototype.getContext = HTMLCanvasElement.prototype.getContext;
});
afterEach(() => vi.unstubAllGlobals());

const extras = (touchWindow: Window | null): AppExtras => ({ arrange: (a) => a, render: () => null, homeKey: 0, touchWindow });
const canvasesOf = (d: ParentNode) => Array.from(d.querySelectorAll<HTMLCanvasElement>('#game > canvas:not(.game-overlay)'));
const box = ({ style }: HTMLElement) => [style.left, style.top, style.width, style.height];

test('la de arriba llena su ventana y la táctil, la otra, sin deformarse', async () => {
  const { container } = render(<App extras={extras(second)} />);
  await act(async () => {});
  const { engine } = engineArrives();
  engine(sessionOf());
  expect(canvasesOf(container).map(box)).toEqual([['0px', '9px', '1000px', '750px']]); // el hueco es de 1000×768
  expect(canvasesOf(second.document).map(box)).toEqual([['0px', '38px', '620px', '465px']]);
});

test('cada ventana pinta su pantalla y el dedo de la otra llega al juego', async () => {
  const { container, rerender } = render(<App extras={extras(null)} />);
  await act(async () => {});
  const { engine, sent } = engineArrives();
  engine(sessionOf());
  expect(canvasesOf(container)).toHaveLength(2);

  rerender(<App extras={extras(second)} />); // la segunda pantalla se abre con el juego ya en marcha
  const [touch] = canvasesOf(second.document);
  touch.getBoundingClientRect = () => ({ left: 0, top: 0, width: 256, height: 192 }) as DOMRect;
  act(() => void touch.dispatchEvent(new MouseEvent('mousedown', { clientX: 128, clientY: 96, bubbles: true })));
  expect(sent('input').at(-1)).toMatchObject({ state: { pointer: { pressed: true, x: 0 } } });

  painted.length = 0;
  engine({ t: 'frame', rgba: new ArrayBuffer(256 * 384 * 4), width: 256, height: 384, wide: null } as never);
  await act(async () => void (await new Promise((r) => setTimeout(r, 50))));
  expect(painted.map((p) => p.canvas.ownerDocument === second.document)).toEqual([false, true]);

  rerender(<App extras={extras(null)} />); // y si se quita, todo vuelve a una
  expect(canvasesOf(container)).toHaveLength(2);
});

test('lo que cambia en un teléfono: botones en la portada, la velocidad se avisa siempre y no se ofrece la resolución', async () => {
  const faster = () => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Period', bubbles: true })));
  const notices = () => Array.from(document.querySelectorAll('#game .notice'), (n) => n.textContent);
  const videoTab = () => {
    fireEvent.click(screen.getByRole('button', { name: /^Opciones/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ajustes' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Vídeo' }));
    return Array.from(document.querySelectorAll('fieldset.video legend'), (l) => l.textContent);
  };
  for (const phone of [true, false]) {
    render(<App extras={phone ? { ...extras(null), homeActions: <button>Partidas</button> } : undefined} />);
    await act(async () => {});
    expect(screen.queryByRole('button', { name: 'Partidas' }) !== null).toBe(phone);
    engineArrives().engine(sessionOf());
    expect(screen.queryByRole('button', { name: 'Partidas' })).toBeNull();
    faster();
    expect(notices()).toEqual(phone ? ['1,5×'] : []);
    expect(videoTab().includes('Resolución')).toBe(!phone);
    cleanup();
    window.localStorage.clear();
  }
});

test('si la pantalla con más detalle deja de llegar, se quita: se ve la del juego, y no la última que llegó', async () => {
  const get = HTMLCanvasElement.prototype.getContext;
  const card = fakeGl();
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
    return type === 'webgl2' ? card.gl : get.call(this, type as '2d');
  } as never;
  const { container } = render(<App extras={extras(null)} />);
  await act(async () => {});
  const { engine } = engineArrives();
  engine({ ...sessionOf(), resolution: { wanted: 6, shown: 6 } });
  const top = () => container.querySelector<HTMLCanvasElement>('canvas.filtered')!;
  const frame = async (detail?: object) => {
    engine({ t: 'frame', rgba: new ArrayBuffer(256 * 384 * 4), width: 256, height: 384, wide: null, detail } as never);
    await act(async () => void (await new Promise((r) => setTimeout(r, 50))));
  };
  await frame({ data: new Uint8Array(1024 * 768 * 2), width: 1024, height: 768 });
  expect([top().hidden, card.of('drawArrays').length]).toEqual([false, 1]);
  await frame();
  expect(top().hidden).toBe(true);
  HTMLCanvasElement.prototype.getContext = get;
});
