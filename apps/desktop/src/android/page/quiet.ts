/**
 * Con dos pantallas se juega con los botones de verdad, y los iconos de arriba sobran casi siempre: tras un rato sin tocar esa
 * pantalla se atenúan (`.quiet` en android.css). Siguen ahí: tocarlos los pulsa. Los botones de la consola no los devuelven.
 */
export function quietWhenIdle(win: Window, ms = 4000): () => void {
  const { document: doc } = win;
  const set = (on: boolean) => doc.documentElement.classList.toggle('quiet', on);
  let timer = 0;
  const wait = () => {
    win.clearTimeout(timer);
    timer = win.setTimeout(() => (doc.querySelector('.popover') ? wait() : set(true)), ms);
  };
  const touched = () => {
    set(false);
    wait();
  };
  doc.addEventListener('pointerdown', touched, true);
  wait();
  return () => {
    win.clearTimeout(timer);
    doc.removeEventListener('pointerdown', touched, true);
    set(false);
  };
}
