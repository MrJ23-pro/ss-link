// Las versiones de los juegos como datos (ADR 0008). Para añadir una: un JSON en versions/ y una línea aquí.
import { games, type Layout, layoutOf } from '../game';
import { hex } from '../num';
import xEu from '../../versions/x-eu.json';
import yEu from '../../versions/y-eu.json';
import asEu from '../../versions/alpha-sapphire-eu.json';

export interface GameVersion {
  id: string;
  label: string;
  sha1: string;
  gameId: string;
  gameCode: string;
  /** El número con el que el propio juego dice cuál es: lo miran los guiones. */
  number: number;
  /** Dirección fija con el puntero que lleva al juego en marcha. Nulo mientras la consola arranca. */
  gamePointer: number;
  /** Dirección fija con el puntero a la primera pieza del programa, de la que cuelgan las demás. */
  modulesPointer: number;
  /** Lo primero de un objeto dice de qué clase es: con otro número, lo que se ha encontrado es otra cosa. */
  gameDataClass: number;
  pokemonClass: number;
  characterClass: number;
  /** El salto del bucle principal que el juego da en cada vuelta, y a qué función va: de ahí se le piden las cosas (ADR 0074). */
  loopSite: number;
  loopStep: number;
  /** La lista de los objetos ocultos, y la de los Pokémon de los cubos de basura, que solo mira `n3ds`. Solo en X e Y. */
  hiddenItems?: number;
  trashLists?: number;
  /** Cómo son por dentro los objetos de su programa. */
  layout: Layout;
}

const ADDRESSES = ['gamePointer', 'modulesPointer', 'gameDataClass', 'pokemonClass', 'characterClass', 'loopSite', 'loopStep'] as const;
type Address = (typeof ADDRESSES)[number];
type List = 'hiddenItems' | 'trashLists';
type VersionJson = Omit<GameVersion, Address | List | 'layout'> & Record<Address, string> & Partial<Record<List, string>>;

/** Convierte los JSON en datos validados. Lanza si alguno está mal o sin rellenar. */
export function parseVersions(raw: VersionJson[]): GameVersion[] {
  return raw.map(({ hiddenItems, trashLists, ...v }) => {
    if (!games.find((g) => g.id === v.gameId)?.prefixes.some((p) => v.gameCode.startsWith(p))) throw new Error(`Datos del juego: ${v.id}.gameId no es el de su código`);
    const addresses = Object.fromEntries(ADDRESSES.map((a) => [a, hex(v[a], `${v.id}.${a}`)])) as Record<Address, number>;
    const lists = Object.fromEntries(Object.entries({ hiddenItems, trashLists }).flatMap(([a, at]) => (at === undefined ? [] : [[a, hex(at, `${v.id}.${a}`)]]))) as Partial<Record<List, number>>;
    return { ...v, ...addresses, ...lists, sha1: v.sha1.toLowerCase(), layout: layoutOf(v.gameId) };
  });
}

export const loadVersions = (): GameVersion[] => parseVersions([xEu, yEu, asEu]);
