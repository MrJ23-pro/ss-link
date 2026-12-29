import { expect, test, vi } from 'vitest';
import { SecondScreen, type SecondWindow } from '../../src/android/page/second-screen';

function device(there = true) {
  const opened: SecondWindow[] = [];
  const shown: (SecondWindow | null)[] = [];
  const has = vi.fn(() => there);
  const open = () => {
    const w = { close: vi.fn() } as unknown as SecondWindow;
    opened.push(w);
    return w;
  };
  const screen = new SecondScreen<SecondWindow>({ has, open, changed: (w) => shown.push(w) });
  return { screen, opened, shown, plug: (on: boolean) => ((there = on), screen.update()) };
}

test('con el juego en marcha y otra pantalla, se abre su ventana, y se usa cuando está lista', () => {
  const { screen, opened, shown } = device();
  screen.want(false);
  expect(opened).toHaveLength(0);
  screen.want(true);
  screen.want(true); // cada dibujo lo repite
  expect(opened).toHaveLength(1);
  expect(shown).toEqual([]);
  screen.ready(opened[0]);
  expect(shown).toEqual([opened[0]]);
});

test('sin otra pantalla no se abre nada, y si se quita, el táctil vuelve antes de cerrar su ventana', () => {
  const { screen, opened, shown, plug } = device(false);
  screen.want(true);
  expect(opened).toHaveLength(0);
  plug(true);
  screen.ready(opened[0]);
  vi.mocked(opened[0].close).mockImplementation(() => expect(shown.at(-1)).toBeNull());
  plug(false);
  expect(opened[0].close).toHaveBeenCalledOnce();
  plug(true);
  expect(opened).toHaveLength(2);
});

test('al salir del juego se cierra, y una ventana que llega tarde también', () => {
  const { screen, opened, shown } = device();
  screen.want(true);
  screen.want(false);
  expect(opened[0].close).toHaveBeenCalledOnce();
  screen.ready(opened[0]);
  expect(opened[0].close).toHaveBeenCalledTimes(2);
  expect(shown).toEqual([]);
});

test('si la app no deja abrirla, todo sigue en una pantalla y se prueba otra vez con el siguiente juego', () => {
  const shown: unknown[] = [];
  const open = vi.fn(() => null);
  const screen = new SecondScreen({ has: () => true, open, changed: (w) => shown.push(w) });
  screen.want(true);
  screen.want(true);
  screen.want(false);
  screen.want(true);
  expect(open).toHaveBeenCalledTimes(2);
  expect(shown).toEqual([]);
});

test('si Android cierra la ventana con la pantalla puesta, se abre otra, pero no sin parar', () => {
  const { screen, opened, shown } = device();
  screen.want(true);
  screen.ready(opened[0]);
  for (let i = 0; i < 10; i++) {
    Object.assign(opened.at(-1)!, { closed: true });
    screen.update();
  }
  expect(opened).toHaveLength(3);
  expect(shown.at(-1)).toBeNull();
});

test('si el jugador quiere las dos juntas (la otra es una tele, que no se toca), se cierra y no vuelve a abrirse', () => {
  const { screen, opened, shown } = device();
  screen.want(true);
  screen.ready(opened[0]);
  screen.allow(false);
  expect(opened[0].close).toHaveBeenCalledOnce();
  expect(shown.at(-1)).toBeNull();
  screen.want(false);
  screen.want(true);
  expect(opened).toHaveLength(1);
  screen.allow(true);
  expect(opened).toHaveLength(2);
});
