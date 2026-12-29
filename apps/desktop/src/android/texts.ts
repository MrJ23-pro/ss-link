// Lo que la app de Android le dice al jugador y no está en la de escritorio (ADR 0075).
import type { Locale } from '@ss-link/core';

const es = {
  notNds: 'Elige un archivo .nds. Si está dentro de un .zip, descomprímelo antes.',
  notSave: 'Ese archivo no parece una partida de DS (.sav).',
  noSave: 'Este juego aún no tiene partida guardada.',
  noGame: 'Ese juego ya no está en la biblioteca.',
  closeFirst: 'Cierra antes el juego.',
  cancel: 'Cancelar',
  close: 'Cerrar',
  lost: 'La app se ha parado. Ciérrala y vuelve a abrirla.',
  panel: 'Sala y equipo',
  hidePad: 'Ocultar los botones',
  showPad: 'Mostrar los botones',
  together: 'Una pantalla',
  apart: 'Dos pantallas',
  saves: 'Partidas',
  savesDetail: 'Trae una partida (.sav) de otro emulador o guarda una copia de la tuya.',
  importSave: 'Importar',
  exportSave: 'Exportar',
  replace: (name: string) => `¿Cambiar la partida de ${name}? Si la quieres conservar, expórtala antes.`,
  imported: 'Partida importada.',
  exported: 'Copia guardada.',
  noRoms: 'Abre antes un juego.',
};
export type AndroidTexts = typeof es;

const en: AndroidTexts = {
  notNds: 'Choose a .nds file. If it is inside a .zip, extract it first.',
  notSave: "That file doesn't look like a DS save (.sav).",
  noSave: 'This game has no save yet.',
  noGame: 'That game is no longer in the library.',
  closeFirst: 'Close the game first.',
  cancel: 'Cancel',
  close: 'Close',
  lost: 'The app has stopped. Close it and open it again.',
  panel: 'Room and team',
  hidePad: 'Hide buttons',
  showPad: 'Show buttons',
  together: 'One screen',
  apart: 'Two screens',
  saves: 'Saves',
  savesDetail: 'Bring a save (.sav) from another emulator or keep a copy of yours.',
  importSave: 'Import',
  exportSave: 'Export',
  replace: (name) => `Replace the save of ${name}? If you want to keep it, export it first.`,
  imported: 'Save imported.',
  exported: 'Copy saved.',
  noRoms: 'Open a game first.',
};

export const texts: Record<Locale, AndroidTexts> = { es, en };
