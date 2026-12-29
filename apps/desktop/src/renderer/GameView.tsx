// El hueco del juego: un lienzo por pantalla, colocados según la disposición elegida (ADR 0022).
import type { PlacedScreen, ScreenArea } from '@ss-link/core';
import { useEffect, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { isShader, type ImageFilter } from './image-filter';
import type { Notice } from './notices';
import { fitInside, mainScreen, placeScreens, type Arrangement, type Box } from './screen-layout';

export interface GameViewProps {
  /** Las pantallas de la consola; vacío si no hay juego. */
  screens: ScreenArea[];
  arrangement: Arrangement;
  /** Lo que se dice mientras no hay juego («Cargando…»). */
  status: string;
  /** Cuánto del hueco ocupan, en %. */
  size: number;
  /** Con la panorámica elegida (ADR 0064), la proporción del hueco de la pantalla principal; null sin ella. */
  wide: number | null;
  /** La proporción que lleva la imagen de ahora; null: la suya. */
  shownWide: number | null;
  filter: ImageFilter | null;
  notices: Notice[];
  /** Solo a pantalla completa: fuera ya sale arriba. */
  error: string | null;
  box: RefObject<HTMLDivElement | null>;
  canvases: RefObject<(HTMLCanvasElement | null)[]>;
  /** Los de la imagen con filtro, si el elegido los usa: uno encima de cada pantalla. */
  filtered: RefObject<(HTMLCanvasElement | null)[]>;
  /** La imagen trae una pantalla con más detalle (Android): va en esos mismos lienzos, también sin filtro. */
  detailed?: boolean;
  /** La ventana que enseña la pantalla táctil, si no va en esta. */
  touchWindow?: Window | null;
  /** Lo que se dibuja encima de las pantallas de esta ventana (ADR 0048), sabiendo dónde está cada una y cuánto mide el hueco. */
  over?: (screens: PlacedScreen[], size: { width: number; height: number }) => ReactNode;
}

export function GameView({ screens, status, arrangement, size, wide, shownWide, filter, notices, error, box, canvases, filtered, over, detailed = false, touchWindow = null }: GameViewProps) {
  const [space, setSpace] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setSpace({ width: e.contentRect.width, height: e.contentRect.height }));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, [box]);

  const [full, setFull] = useState(false);
  useEffect(() => {
    const changed = () => setFull(document.fullscreenElement !== null && document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, [box]);

  const far = useWindowSize(touchWindow);
  const away = (s: ScreenArea) => far !== null && s.touch;
  /** Con dos ventanas, cada una coloca lo suyo como si no hubiera más. */
  const place = (room: { width: number; height: number }, own: ScreenArea[]) => {
    const placed = own.length ? placeScreens(room, own, arrangement, size, wide) : [];
    return new Map(own.map((s, i) => [s, placed[i]]));
  };
  const here = screens.filter((s) => !away(s));
  const places = new Map([...place(space, here), ...place(far ?? space, screens.filter(away))]);
  const slots = screens.map((s) => places.get(s)!);
  // El hueco ancho no cambia al entrar en un combate o en un menú: la imagen se queda en medio, con negro a los lados.
  const main = wide === null ? -1 : mainScreen(screens);
  const sides: Box | undefined = slots[main];
  const boxes = slots.map((slot, i) => (i === main ? fitInside(slot, shownWide ?? screens[i].width / screens[i].height) : slot));
  const draw = (which: (s: ScreenArea) => boolean) => (
    <>
      {screens.map((s, i) => which(s) && (
        <canvas
          key={i}
          className={filter === 'smooth' ? 'smooth' : undefined}
          ref={(c) => {
            canvases.current[i] = c;
          }}
          width={s.width}
          height={s.height}
          style={boxes[i]}
        />
      ))}
      {(detailed || isShader(filter)) &&
        screens.map((s, i) => which(s) && (
          <canvas
            key={i}
            className="filtered"
            ref={(c) => {
              filtered.current[i] = c;
            }}
            style={boxes[i]}
          />
        ))}
    </>
  );
  return (
    <div id="game" ref={box} tabIndex={-1}>
      {screens.length === 0 && <p className="muted">{status}</p>}
      {sides && <div className="wide-sides" style={{ ...sides }} />}
      {draw((s) => !away(s))}
      {over && screens.length > 0 && over(here.map((area) => ({ area, ...boxes[screens.indexOf(area)] })), space)}
      {far && createPortal(<div id="game">{draw(away)}</div>, touchWindow!.document.body)}
      {full && error && <p className="alert">{error}</p>}
      <div className="notices" role="status">
        {notices.map((n) => (
          <p key={n.id} className={n.failed ? 'notice failed' : 'notice'} style={{ '--ms': `${n.ms}ms` } as CSSProperties}>
            {n.text}
          </p>
        ))}
      </div>
    </div>
  );
}

/** Lo que mide otra ventana, al día; null si no hay. */
function useWindowSize(other: Window | null): { width: number; height: number } | null {
  const [, changed] = useState(0);
  useEffect(() => {
    if (!other) return;
    const resized = () => changed((n) => n + 1);
    resized(); // pudo cambiar entre el dibujo y este momento
    other.addEventListener('resize', resized);
    return () => other.removeEventListener('resize', resized);
  }, [other]);
  return other && { width: other.innerWidth, height: other.innerHeight };
}
