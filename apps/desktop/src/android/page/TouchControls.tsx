// Los botones de la DS, encima de la app o debajo del juego, según cómo se coja el teléfono.
import { useEffect, useReducer, type PointerEvent, type ReactNode } from 'react';
import { crossAt, PAD, type VirtualPad } from './pad';

type Find = (e: PointerEvent<HTMLElement>) => number[];

/** El botón (o los dos vecinos) más cercano al dedo, para poder deslizarlo de uno a otro. */
const FACE = [
  { id: PAD.X, x: 0, y: -1, name: 'X' },
  { id: PAD.A, x: 1, y: 0, name: 'A' },
  { id: PAD.B, x: 0, y: 1, name: 'B' },
  { id: PAD.Y, x: -1, y: 0, name: 'Y' },
];

const fromCenter = (e: PointerEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 };
};
const faceAt: Find = (e) => {
  const { x, y } = fromCenter(e);
  const near = FACE.map((b) => ({ id: b.id, d: Math.hypot(x - b.x * 0.62, y - b.y * 0.62) })).sort((a, b) => a.d - b.d);
  return [near[0].id];
};
const cross: Find = (e) => {
  const { x, y } = fromCenter(e);
  return crossAt(x, y);
};

export function TouchControls({ pad }: { pad: VirtualPad }) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const drop = () => {
      pad.releaseAll();
      redraw();
    };
    document.addEventListener('visibilitychange', drop);
    return () => {
      document.removeEventListener('visibilitychange', drop);
      pad.releaseAll();
    };
  }, [pad]);

  const zone = (className: string, find: Find, children: ReactNode) => {
    const press = (e: PointerEvent<HTMLElement>, first: boolean) => {
      const before = pad.held;
      const buttons = find(e);
      if (!first && buttons.length === 0) return pad.release(e.pointerId), redraw();
      if (!first && buttons.every((b) => before.has(b)) && buttons.length === before.size) return;
      pad.hold(e.pointerId, buttons);
      if (buttons.some((b) => !before.has(b))) navigator.vibrate?.(8);
      redraw();
    };
    const end = (e: PointerEvent<HTMLElement>) => {
      pad.release(e.pointerId);
      redraw();
    };
    return (
      <div
        className={className}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId); // el dedo puede salirse sin soltar
          press(e, true);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) press(e, false);
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onContextMenu={(e) => e.preventDefault()}
      >
        {children}
      </div>
    );
  };
  const { held } = pad;
  const on = (id: number) => (held.has(id) ? 'on' : undefined);
  const single = (className: string, id: number, name: string) => zone(`key ${className} ${on(id) ?? ''}`, () => [id], name);

  return (
    <div id="pad" aria-hidden="true">
      {single('key-l', PAD.L, 'L')}
      {single('key-r', PAD.R, 'R')}
      {zone('cross', cross, <>
        <i className={`up ${on(PAD.UP) ?? ''}`} />
        <i className={`down ${on(PAD.DOWN) ?? ''}`} />
        <i className={`left ${on(PAD.LEFT) ?? ''}`} />
        <i className={`right ${on(PAD.RIGHT) ?? ''}`} />
      </>)}
      {zone('face', faceAt, FACE.map((b) => <i key={b.name} className={`face-${b.name.toLowerCase()} ${on(b.id) ?? ''}`}>{b.name}</i>))}
      {single('key-select', PAD.SELECT, 'SELECT')}
      {single('key-start', PAD.START, 'START')}
    </div>
  );
}
