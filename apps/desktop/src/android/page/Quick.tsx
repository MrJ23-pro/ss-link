// Lo que se cambia a menudo jugando en una consola de mano, a un toque: la velocidad y cómo se amplía la imagen.
import type { Locale } from '@ss-link/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ANDROID_RESOLUTIONS, SPEEDS } from '../../engine/protocol';
import { canFilter, isShader } from '../../renderer/image-filter';
import type { Settings } from '../../renderer/settings';
import { times } from '../../renderer/Toolbar';
import { FILTERS } from '../../renderer/VideoTab';
import { texts as appTexts } from '../../texts';
import { texts } from '../texts';

type Chosen = Pick<Settings, 'speed' | 'filter' | 'resolution'>;

export interface QuickProps {
  locale: Locale;
  settings: Chosen;
  realSpeed: number | null;
  /** La resolución que se pidió al abrir el juego y la que tiene. */
  opened: { wanted: number; shown: number } | null;
  /** Se puede elegir la resolución: en 3DS, no. */
  detail: boolean;
  onChange(patch: Partial<Chosen>): void;
}

export function Quick({ locale, settings: s, realSpeed, opened, detail, onChange }: QuickProps) {
  const t = texts[locale];
  const { options, video } = appTexts[locale];
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  const needsGpu = isShader(s.filter);
  const missing = useMemo(() => needsGpu && !canFilter(), [needsGpu]);
  /** Lo mismo que da por bueno el icono de opciones: por debajo, el dispositivo no llega. */
  const slow = realSpeed !== null && s.speed > 1 && realSpeed < s.speed * 0.95;
  return (
    <div className="quick" ref={box}>
      <button type="button" aria-label={t.quick(times(s.speed, locale))} aria-expanded={open} title={options.speed} onClick={() => setOpen(!open)}>
        <b>{times(s.speed, locale)}</b>
      </button>
      {open && (
        <div className="popover">
          <strong>{options.speed}</strong>
          <div className="choices">
            {SPEEDS.map((speed) => (
              <button key={speed} type="button" aria-pressed={speed === s.speed} onClick={() => onChange({ speed })}>
                {times(speed, locale)}
              </button>
            ))}
          </div>
          <p className="muted">{slow ? t.slow(times(realSpeed, locale)) : t.speedHint}</p>
          {detail && (
            <>
              <strong>{t.detail}</strong>
              <div className="choices">
                {ANDROID_RESOLUTIONS.map((n) => (
                  <button key={n} type="button" aria-pressed={n === s.resolution} onClick={() => onChange({ resolution: n })}>
                    {`x${n}`}
                  </button>
                ))}
              </div>
              <p className="muted">{!opened || opened.shown === s.resolution ? t.detailHint : opened.wanted === s.resolution ? t.noDetail : t.detailNext}</p>
            </>
          )}
          <strong>{t.picture}</strong>
          <div className="choices">
            {FILTERS.map((id) => (
              <button key={id} type="button" aria-pressed={id === s.filter} onClick={() => onChange({ filter: id })}>
                {video.filters[id ?? 'pixels']}
              </button>
            ))}
          </div>
          <p className="muted">{missing ? video.noFilter : t.pictureHint}</p>
        </div>
      )}
    </div>
  );
}
