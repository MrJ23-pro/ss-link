// El táctil de la consola con el dedo. La ventana del escritorio escucha el ratón, y un navegador solo lo imita al
// levantar el dedo, sin arrastrar: aquí cada toque en las pantallas del juego se cuenta como ratón al momento.

const MOUSE: Record<string, string> = { pointerdown: 'mousedown', pointermove: 'mousemove', pointerup: 'mouseup', pointercancel: 'mouseup' };

export function stylus(target: Window): void {
  /** El dedo que hace de lápiz: los demás van a los botones. */
  let finger: number | null = null;
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    const at = e.target as Element; // sin `instanceof`: en la segunda pantalla, los elementos son de otra ventana
    if (e.type === 'pointerdown') {
      if (finger !== null || !(at.tagName === 'CANVAS') || !at.closest('#game')) return;
      finger = e.pointerId;
    }
    if (e.pointerId !== finger) return;
    if (e.type !== 'pointerdown' && e.type !== 'pointermove') finger = null;
    at.dispatchEvent(new MouseEvent(MOUSE[e.type], { bubbles: true, cancelable: true, button: 0, clientX: e.clientX, clientY: e.clientY }));
  };
  for (const type of Object.keys(MOUSE)) target.addEventListener(type, (e) => onPointer(e as PointerEvent));
  // El ratón imitado del navegador llegaría después y repetiría el toque.
  target.addEventListener('touchend', (e) => {
    if ((e.target as Element).closest?.('#game')) e.preventDefault();
  }, { passive: false });
}
