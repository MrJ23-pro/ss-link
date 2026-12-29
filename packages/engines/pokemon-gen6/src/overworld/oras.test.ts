import type { Actor } from '@ss-link/family-pokemon';
import { beforeEach, describe, expect, test } from 'vitest';
import { ORAS } from '../test/fake-game';
import { BLOCK, FakeMap } from '../test/fake-map';
import { texts } from '../texts';
import { createOverworld } from './overworld';

// El mapa de Rubí Omega y Zafiro Alfa: el mismo que el de X e Y con otros sitios. Lo que hace cada pieza está en `overworld.test.ts`.
const [LITTLEROOT, ROUTE101] = [6, 23];
let game: FakeMap;
let overworld: ReturnType<typeof createOverworld>;
let friends: Map<string, Actor>;
let seen: string[];

const run = (frames: number) => {
  for (let i = 0; i < frames; i++) {
    seen = overworld.show(friends);
    game.tick();
  }
};
const exact = (x: number, y: number) => ({ x: x * 16 + 8, y: y * 16 + 8, height: 131 });
const put = (change: Partial<Actor> = {}, frames = 8) => {
  const { x = 93, y = 173 } = change;
  friends = new Map([['ana', { world: 'hoenn', mapId: LITTLEROOT, x, y, outdoors: true, area: 8, facing: 'down', look: 'girl', pace: 'walk', exact: exact(x, y), ...change }]]);
  run(frames);
};

beforeEach(() => {
  game = new FakeMap(ORAS);
  game.enter({ map: LITTLEROOT, x: 94, y: 172 });
  friends = new Map();
  overworld = createOverworld({ memory: game.memory, region: 'main', version: ORAS.version, texts: texts.es }, () => ({ block: BLOCK, area: () => 8 }));
});

describe('los amigos en el mapa de Hoenn', () => {
  test('cómo se te ve: Bruno o Aura', () => {
    expect(overworld.self()).toEqual({ world: 'hoenn', mapId: LITTLEROOT, x: 94, y: 172, outdoors: true, area: 8, facing: 'down', look: 'boy', pace: 'walk', exact: exact(94, 172) });
    game.look(171);
    expect(overworld.self()).toMatchObject({ look: 'girl' });
  });

  test('aparece donde está, fuera de la partida, con el modelo del rival que toca', () => {
    put();
    expect(game.friends).toMatchObject([{ id: 0x8000, zone: LITTLEROOT, model: 314, position: [93 * 18 + 9, 131 * 1.125, 173 * 18 + 9], saved: false, collides: false }]);
    expect(seen).toEqual(['ana']);
    put({ look: 'boy' });
    expect(game.friends).toMatchObject([{ model: 315 }]);
  });

  test('anda, mira hacia donde va, y se para', () => {
    put();
    put({ x: 95, facing: 'right' }, 7);
    expect(game.friends).toMatchObject([{ facing: 3, action: 26 }]);
    run(40);
    expect(game.friends).toMatchObject([{ position: [95 * 18 + 9, 131 * 1.125, 173 * 18 + 9], tile: [95, 173], ground: [95, 173], facing: 3, action: 1 }]);
    expect(game.created).toBe(1);
  });

  test('se quita al irse, y vuelve al pasar a otra zona o de un combate', () => {
    put();
    game.cross({ map: ROUTE101, x: 94, y: 160 });
    run(8);
    expect([game.created, seen]).toEqual([1, ['ana']]);
    game.modules();
    run(3);
    game.modules('DllField');
    game.undress();
    run(9);
    expect([game.created, game.friends.length, seen]).toEqual([2, 1, ['ana']]);
    friends.clear();
    run(3);
    expect(game.friends).toEqual([]);
  });

  test.each([[100_000, 700_000, 3_000_000], [900_000, 100_000, 3_000_000], [900_000, 700_000, 900_000]])('sin sitio para su modelo (%i, %i, %i) no se crea', (...free) => {
    game.heaps(...free);
    put({}, 80);
    expect(game.created).toBe(0);
    game.heaps(900_000, 700_000);
    run(80);
    expect(game.created).toBe(1);
  });

  test('no se ve a quien está en Kalos', () => {
    put({ world: 'kalos' });
    expect(game.friends).toEqual([]);
  });

  test('se le habla', () => {
    put({ x: 94, y: 173 });
    overworld.talk.listen();
    game.pad(1);
    run(3);
    game.pad(0);
    run(6);
    expect([overworld.talk.peer, game.currentEvent !== 0]).toEqual(['ana', true]);
    overworld.talk.cancel();
    run(3);
    expect(game.currentEvent).toBe(0);
  });

  test('dónde sale en la pantalla', () => {
    put();
    const { self, friends: spots } = overworld.where();
    expect(spots.get('ana')!.x - self!.x).toBeCloseTo(-1.8);
  });
});
