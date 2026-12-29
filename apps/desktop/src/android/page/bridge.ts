// Lo que hace la parte de Java de la app (MainActivity): abrir el selector de archivos y guardar un archivo fuera.
import type { Picked } from '../node/imports';

/** Lo que `MainActivity` pone en `window.SslinkAndroid`. Contesta después, llamando a `window.sslinkAnswer`. */
interface Native {
  pickFile(id: number): void;
  saveFile(id: number, path: string, name: string): void;
  /** ¿Hay otra pantalla donde poner una ventana? */
  hasSecondScreen(): boolean;
}

declare global {
  interface Window {
    SslinkAndroid: Native;
    sslinkAnswer(id: number, json: string): void;
    /** `MainActivity` avisa de que se ha puesto o quitado una pantalla. */
    sslinkScreens(): void;
    /** La ventana de la segunda pantalla ya ha cargado (second.ts). */
    sslinkSecondReady?(where: Window): void;
  }
}

let last = 0;
const waiting = new Map<number, (answer: unknown) => void>();
window.sslinkAnswer = (id, json) => {
  waiting.get(id)?.(JSON.parse(json));
  waiting.delete(id);
};
const ask = <T>(order: (id: number) => void) =>
  new Promise<T>((resolve) => {
    waiting.set(++last, resolve as (answer: unknown) => void);
    order(last);
  });

type Answer<T> = T | { error: string } | null;
async function result<T extends object>(answer: Promise<Answer<T>>): Promise<T | null> {
  const a = await answer;
  if (a && 'error' in a) throw new Error(a.error);
  return a as T | null;
}

/** El archivo que elige el jugador, ya copiado en la carpeta de la app; null si no elige ninguno. */
export const pickFile = () => result<Picked>(ask((id) => window.SslinkAndroid.pickFile(id)));
/** Guarda una copia donde diga el jugador; null si no dice dónde. */
export const saveFile = ({ path, name }: Picked) => result<{ done: true }>(ask((id) => window.SslinkAndroid.saveFile(id, path, name)));
