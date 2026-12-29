// Lo que se dicen la página y el proceso principal de Node: lo que en el escritorio hacen el preload y `ipcMain`.
import type { LanguageState } from '../locale';

export type ToMain = { t: 'call'; id: number; name: string; args: unknown[] } | { t: 'answer'; id: number; choice: number };

export type FromMain =
  /** Lo primero que llega: la página no pinta nada hasta saber su idioma. */
  | { t: 'hello'; language: LanguageState }
  | { t: 'reply'; id: number; value: unknown }
  | { t: 'reply'; id: number; error: string }
  /** Un motor nuevo escucha en ese puerto. */
  | { t: 'engine'; port: number }
  | { t: 'engine-crashed'; code: number }
  /** Una pregunta al jugador, con sus respuestas; se contesta con `answer` (-1: cancelar). */
  | { t: 'ask'; id: number; message: string; choices: string[] };
