// Si la página no llega a arrancar, lo dice en vez de quedarse vacía. Va en su propio archivo, delante de renderer.js: así
// también avisa cuando aquel ni se puede leer.
interface Place {
  root(): { childElementCount: number; textContent: string | null } | null;
  language: string;
  agent: string;
}

const HELP = {
  es: 'ss-link no puede arrancar. Actualiza «Android System WebView» en Play Store y vuelve a abrir la app. Si sigue igual, manda una foto de esto a quien te la dio:',
  en: 'ss-link cannot start. Update “Android System WebView” in the Play Store and open the app again. If it stays the same, send a photo of this to whoever gave you the app:',
};

/** Escribe el error, solo si no hay nada en pantalla. */
export function guard({ root, language, agent }: Place): (error: string) => void {
  return (error) => {
    const at = root();
    if (at && !at.childElementCount) at.textContent = `${HELP[language.startsWith('es') ? 'es' : 'en']}\n\n${error}\n\n${agent}`;
  };
}

/** Lo que se espera a que aparezca algo: si la conexión con Node no contesta, tampoco hay error que contar. */
const PATIENCE_MS = 15_000;

if (typeof document !== 'undefined') {
  const say = guard({ root: () => document.getElementById('root'), language: navigator.language, agent: navigator.userAgent });
  let last = '';
  const note = (error: unknown) => {
    last = String((error as Error | undefined)?.stack ?? error);
    setTimeout(() => say(last), 500); // React vacía la página después de contar el error
  };
  window.addEventListener('error', (e) => note(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => note(e.reason));
  setTimeout(() => say(last || 'Sin respuesta / No answer'), PATIENCE_MS);
}
